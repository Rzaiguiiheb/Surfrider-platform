import { describe, expect, it, vi } from "vitest";
import { Prisma, type PrismaClient } from "@prisma/client";
import { ReportService, ReportServiceError } from "../src/reports/report-service.js";

const reporterId="verified-subject";
const payload={
 clientReportId:"b8f3b67d-6f2c-4b2e-9f9b-9e8f9c8a1234",
 category:"plastic",
 description:" Plastic fragments ",
 location:{kind:"coordinates",coordinates:{latitude:36.800001,longitude:10.180009}},
 observedAt:"2026-12-04T10:30:00+01:00"
};
const row={
 id:"d5c8f51a-bb51-4b95-a7d1-9f7e7c8a1234",
 reporterId,clientReportId:payload.clientReportId,payloadHash:"hash",
 category:"plastic",description:"Plastic fragments",
 location:{kind:"coordinates",coordinates:{latitude:36.8,longitude:10.18001}},
 observedAt:new Date("2026-12-04T09:30:00.000Z"),
 createdAt:new Date("2026-12-04T09:31:00.000Z")
};
const uniqueConflict=()=>new Prisma.PrismaClientKnownRequestError("Unique constraint failed",{code:"P2002",clientVersion:"test"});

function serviceWith(create:ReturnType<typeof vi.fn>,findUnique=vi.fn().mockResolvedValue(row)) {
 const db={report:{create,findUnique,findMany:vi.fn().mockResolvedValue([row])}};
 return {service:new ReportService(db as unknown as PrismaClient),db};
}
describe("ReportService idempotency",()=>{
 it("creates one normalized record and returns the canonical receipt",async()=>{
  const create=vi.fn().mockResolvedValue(row),{service}=serviceWith(create);
  const result=await service.create(reporterId,payload,payload.clientReportId);
  expect(result.replay).toBe(false);
  expect(result.receipt.id).toBe(row.id);
  expect(create.mock.calls[0][0].data.location.coordinates).toEqual({latitude:36.8,longitude:10.18001});
  expect(create.mock.calls[0][0].data.observedAt.toISOString()).toBe("2026-12-04T09:30:00.000Z");
 });
 it("returns the original receipt after a unique-key race with the same payload",async()=>{
  const seedCreate=vi.fn().mockResolvedValue(row);
  const {service:seedService}=serviceWith(seedCreate);
  await seedService.create(reporterId,payload,payload.clientReportId);
  const canonicalHash=seedCreate.mock.calls[0][0].data.payloadHash;
  const create=vi.fn().mockRejectedValue(uniqueConflict());
  const findUnique=vi.fn().mockResolvedValue({...row,payloadHash:canonicalHash});
  const {service,db}=serviceWith(create,findUnique);
  const result=await service.create(reporterId,payload,payload.clientReportId);
  expect(result.replay).toBe(true);
  expect(db.report.findUnique).toHaveBeenCalledTimes(1);
 });
 it("returns 409 when the same key is reused with a different payload",async()=>{
  const create=vi.fn().mockRejectedValue(uniqueConflict());
  const findUnique=vi.fn().mockResolvedValue({...row,payloadHash:"different-hash"});
  const {service}=serviceWith(create,findUnique);
  await expect(service.create(reporterId,payload,payload.clientReportId)).rejects.toMatchObject({statusCode:409,code:"REPORT_IDEMPOTENCY_CONFLICT"});
 });
 it("rejects a mismatched Idempotency-Key",async()=>{
  const {service}=serviceWith(vi.fn());
  await expect(service.create(reporterId,payload,"different-key")).rejects.toBeInstanceOf(ReportServiceError);
 });
 it("isolates listing by verified reporter subject",async()=>{
  const {service,db}=serviceWith(vi.fn());
  await service.listOwn(reporterId);
  expect(db.report.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{reporterId}}));
 });
});

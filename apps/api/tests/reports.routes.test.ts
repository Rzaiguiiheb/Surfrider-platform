import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createReportsRouter } from "../src/routes/reports.js";
import type { ReportService } from "../src/reports/report-service.js";

const identity = { subject: "verified-user-1" };
const receipt = {
 id:"d5c8f51a-bb51-4b95-a7d1-9f7e7c8a1234",
 clientReportId:"b8f3b67d-6f2c-4b2e-9f9b-9e8f9c8a1234",
 category:"plastic", description:"Plastic fragments",
 location:{kind:"manual",description:"Near harbour"},
 observedAt:"2026-12-04T09:30:00.000Z",
 receivedAt:"2026-12-04T09:31:00.000Z",status:"received"
};

describe("report API authorization and idempotency boundary",()=>{
 const service={
  create:vi.fn().mockResolvedValue({receipt,replay:false}),
  listOwn:vi.fn().mockResolvedValue([receipt]),
  listAll:vi.fn().mockResolvedValue([receipt])
 } as unknown as ReportService;
 const verifyToken=vi.fn(async(token:string)=>{if(token!=="valid")throw new Error("invalid");return identity;});
 const app=createApp({checkDatabase:async()=>{},reportService:service,verifyToken,adminSubjects:new Set(["admin-subject"])});

 it("rejects missing or invalid bearer tokens",async()=>{
  expect((await request(app).post("/api/reports").send({})).status).toBe(401);
  expect((await request(app).post("/api/reports").set("Authorization","Bearer invalid").send({})).status).toBe(401);
 });
 it("derives reporter identity from verified token and returns 201 then 200 replay",async()=>{
  service.create=vi.fn()
   .mockResolvedValueOnce({receipt,replay:false})
   .mockResolvedValueOnce({receipt,replay:true});
  const payload={clientReportId:receipt.clientReportId};
  const first=await request(app).post("/api/reports").set("Authorization","Bearer valid").set("Idempotency-Key",receipt.clientReportId).send(payload);
  const replay=await request(app).post("/api/reports").set("Authorization","Bearer valid").set("Idempotency-Key",receipt.clientReportId).send(payload);
  expect(first.status).toBe(201);
  expect(replay.status).toBe(200);
  expect(service.create).toHaveBeenNthCalledWith(1,identity.subject,payload,receipt.clientReportId);
 });
 it("forbids non-admin access and allows configured server-side admin subject",async()=>{
  const nonAdmin=await request(app).get("/api/reports/admin").set("Authorization","Bearer valid");
  expect(nonAdmin.status).toBe(403);
  const adminApp=createApp({checkDatabase:async()=>{},reportService:service,verifyToken:async()=>({subject:"admin-subject"}),adminSubjects:new Set(["admin-subject"])});
  expect((await request(adminApp).get("/api/reports/admin").set("Authorization","Bearer valid")).status).toBe(200);
 });
});

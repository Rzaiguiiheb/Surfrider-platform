import { describe, expect, it } from "vitest";
import { CreateReportRequestSchema, ReportReceiptSchema } from "@ocean-pulse/shared/report";

const validRequest = {
  clientReportId: "b8f3b67d-6f2c-4b2e-9f9b-9e8f9c8a1234",
  category: "plastic",
  description: "Plastic fragments observed near the shoreline.",
  location: { kind: "coordinates", coordinates: { latitude: 36.8, longitude: 10.18 } },
  observedAt: "2026-12-04T10:30:00+01:00",
};

describe("approved M1 report contract", () => {
  it("accepts a valid UUID request and manual location fallback", () => {
    expect(CreateReportRequestSchema.safeParse(validRequest).success).toBe(true);
    expect(CreateReportRequestSchema.safeParse({
      ...validRequest,
      location: { kind: "manual", description: "Near the old harbour entrance" },
    }).success).toBe(true);
  });

  it("rejects non-UUID idempotency identifiers, unknown fields and invalid coordinates", () => {
    expect(CreateReportRequestSchema.safeParse({ ...validRequest, clientReportId: "report-1" }).success).toBe(false);
    expect(CreateReportRequestSchema.safeParse({ ...validRequest, reporterId: "untrusted" }).success).toBe(false);
    expect(CreateReportRequestSchema.safeParse({
      ...validRequest,
      location: { kind: "coordinates", coordinates: { latitude: 120, longitude: 10 } },
    }).success).toBe(false);
  });

  it("accepts the flat canonical receipt shape", () => {
    expect(ReportReceiptSchema.safeParse({
      id: "d5c8f51a-bb51-4b95-a7d1-9f7e7c8a1234",
      clientReportId: validRequest.clientReportId,
      category: validRequest.category,
      description: validRequest.description,
      location: validRequest.location,
      observedAt: validRequest.observedAt,
      receivedAt: "2026-12-04T09:31:00.000Z",
      status: "received",
    }).success).toBe(true);
  });
});

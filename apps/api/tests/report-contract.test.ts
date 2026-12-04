import { describe, expect, it } from "vitest";
import {
  ApiErrorResponseSchema,
  CreateReportRequestSchema,
  ReportReceiptSchema,
} from "@ocean-pulse/shared/report";

const validRequest = {
  clientReportId: "client-report-001",
  category: "plastic",
  description: "Plastic fragments observed near the shoreline.",
  location: {
    kind: "coordinates",
    coordinates: { latitude: 36.8, longitude: 10.18 },
  },
  observedAt: "2026-12-04T10:30:00+01:00",
};

describe("shared M1 report contract", () => {
  it("accepts a valid coordinate-based report request", () => {
    expect(CreateReportRequestSchema.safeParse(validRequest).success).toBe(true);
  });

  it("accepts a manual location when GPS is unavailable", () => {
    const result = CreateReportRequestSchema.safeParse({
      ...validRequest,
      location: { kind: "manual", description: "Near the old harbour entrance" },
    });
    expect(result.success).toBe(true);
  });

  it("rejects out-of-range coordinates", () => {
    const result = CreateReportRequestSchema.safeParse({
      ...validRequest,
      location: {
        kind: "coordinates",
        coordinates: { latitude: 120, longitude: 10 },
      },
    });
    expect(result.success).toBe(false);
  });

  it("rejects unknown categories and untrusted reporter fields", () => {
    expect(
      CreateReportRequestSchema.safeParse({
        ...validRequest,
        category: "unknown",
      }).success,
    ).toBe(false);
    expect(
      CreateReportRequestSchema.safeParse({
        ...validRequest,
        reporterId: "client-controlled-user",
      }).success,
    ).toBe(false);
  });

  it("validates a canonical receipt and stable conflict error", () => {
    expect(
      ReportReceiptSchema.safeParse({
        id: "server-report-001",
        clientReportId: validRequest.clientReportId,
        category: validRequest.category,
        description: validRequest.description,
        location: validRequest.location,
        observedAt: validRequest.observedAt,
        receivedAt: "2026-12-04T10:31:00+01:00",
        status: "received",
      }).success,
    ).toBe(true);

    expect(
      ApiErrorResponseSchema.safeParse({
        error: {
          code: "REPORT_IDEMPOTENCY_CONFLICT",
          message: "The idempotency key was already used with a different payload.",
        },
      }).success,
    ).toBe(true);
  });
});

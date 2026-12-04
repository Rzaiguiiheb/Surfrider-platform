import { z } from "zod";

/**
 * M1 report wire contract proposal.
 *
 * Category values and location requirements remain subject to the official
 * challenge brief and explicit review in Issue #6. Do not treat the provisional
 * category list as an authoritative Surfrider taxonomy.
 */
export const REPORT_CATEGORIES = ["plastic", "oil", "waste", "other"] as const;
export const ReportCategorySchema = z.enum(REPORT_CATEGORIES);
export type ReportCategory = z.infer<typeof ReportCategorySchema>;

export const CoordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
}).strict();

export const ReportLocationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("coordinates"),
    coordinates: CoordinatesSchema,
  }).strict(),
  z.object({
    kind: z.literal("manual"),
    description: z.string().trim().min(3).max(200),
  }).strict(),
]);

export const CreateReportRequestSchema = z.object({
  clientReportId: z.string().trim().min(1).max(128),
  category: ReportCategorySchema,
  description: z.string().trim().min(1).max(2_000),
  location: ReportLocationSchema,
  observedAt: z.string().datetime({ offset: true }),
}).strict();

export type CreateReportRequest = z.infer<typeof CreateReportRequestSchema>;

export const ReportReceiptSchema = z.object({
  id: z.string().min(1),
  clientReportId: z.string().min(1),
  category: ReportCategorySchema,
  description: z.string(),
  location: ReportLocationSchema,
  observedAt: z.string().datetime({ offset: true }),
  receivedAt: z.string().datetime({ offset: true }),
  status: z.literal("received"),
}).strict();

export type ReportReceipt = z.infer<typeof ReportReceiptSchema>;

export const ApiErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "AUTHENTICATION_REQUIRED",
  "FORBIDDEN",
  "REPORT_IDEMPOTENCY_CONFLICT",
  "RESOURCE_NOT_FOUND",
  "RATE_LIMITED",
  "INTERNAL_SERVER_ERROR",
]);

export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export const ApiErrorResponseSchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string(),
    requestId: z.string().optional(),
    details: z.unknown().optional(),
  }).strict(),
}).strict();

export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

/** Identity must be constructed only after server-side token verification. */
export interface VerifiedIdentity {
  subject: string;
}

/** Admin role is resolved server-side; it is never accepted from client data. */
export type ServerRole = "reporter" | "admin";

CREATE TABLE "reports" (
"id" UUID NOT NULL, "reporterId" TEXT NOT NULL, "clientReportId" UUID NOT NULL,
"payloadHash" CHAR(64) NOT NULL, "category" TEXT NOT NULL, "description" VARCHAR(2000) NOT NULL,
"location" JSONB NOT NULL, "observedAt" TIMESTAMPTZ(3) NOT NULL,
"createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "reports_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "reports_reporter_client_report_id_key" ON "reports"("reporterId","clientReportId");
CREATE INDEX "reports_reporterId_createdAt_idx" ON "reports"("reporterId","createdAt");

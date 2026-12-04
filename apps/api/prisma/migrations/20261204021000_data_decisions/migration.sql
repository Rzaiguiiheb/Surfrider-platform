CREATE TABLE "data_decisions" (
  "id" UUID NOT NULL,
  "ownerId" TEXT NOT NULL,
  "clientId" UUID NOT NULL,
  "payloadHash" CHAR(64) NOT NULL,
  "source" VARCHAR(200) NOT NULL,
  "metric" VARCHAR(100) NOT NULL,
  "originalValue" DOUBLE PRECISION NOT NULL,
  "proposedValue" DOUBLE PRECISION NOT NULL,
  "action" VARCHAR(20) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "data_decisions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "data_decisions_ownerId_clientId_key" ON "data_decisions"("ownerId", "clientId");
CREATE INDEX "data_decisions_ownerId_createdAt_idx" ON "data_decisions"("ownerId", "createdAt");

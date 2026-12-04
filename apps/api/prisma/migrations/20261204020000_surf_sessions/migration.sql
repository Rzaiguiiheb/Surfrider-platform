CREATE TABLE "surf_sessions" (
  "id" UUID NOT NULL,
  "ownerId" TEXT NOT NULL,
  "clientId" UUID NOT NULL,
  "payloadHash" CHAR(64) NOT NULL,
  "spot" VARCHAR(100) NOT NULL,
  "minutes" INTEGER NOT NULL,
  "notes" VARCHAR(500) NOT NULL,
  "recordedAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "surf_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "surf_sessions_ownerId_clientId_key" ON "surf_sessions"("ownerId", "clientId");
CREATE INDEX "surf_sessions_ownerId_recordedAt_idx" ON "surf_sessions"("ownerId", "recordedAt");

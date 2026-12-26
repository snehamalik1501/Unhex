CREATE TABLE "ScanRun" (
  "id" UUID PRIMARY KEY,
  "project" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "revision" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "toolVersion" TEXT NOT NULL,
  "direct" JSONB NOT NULL,
  "report" JSONB NOT NULL
);
CREATE INDEX "ScanRun_project_createdAt_idx" ON "ScanRun"("project", "createdAt");

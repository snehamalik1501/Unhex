CREATE TABLE "ScanRetention" (
  "project" TEXT PRIMARY KEY,
  "keep" INTEGER NOT NULL CHECK ("keep" IN (5, 10, 25, 50, 100))
);

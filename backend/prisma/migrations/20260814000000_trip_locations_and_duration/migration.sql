ALTER TABLE "Organizer"
  ADD COLUMN "agencyWilaya" TEXT,
  ADD COLUMN "agencyCity" TEXT,
  ADD COLUMN "agencyAddress" TEXT,
  ADD COLUMN "agencyLatitude" DECIMAL(10,7),
  ADD COLUMN "agencyLongitude" DECIMAL(10,7);

ALTER TABLE "Trip"
  ADD COLUMN "departureWilaya" TEXT,
  ADD COLUMN "departureInstructions" TEXT,
  ADD COLUMN "destinationWilaya" TEXT,
  ADD COLUMN "destinationCity" TEXT,
  ADD COLUMN "durationDays" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "durationNights" INTEGER NOT NULL DEFAULT 0;

UPDATE "Trip"
SET
  "durationDays" = GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("endAt" - "startAt")) / 86400.0)::INTEGER),
  "durationNights" = GREATEST(0, CEIL(EXTRACT(EPOCH FROM ("endAt" - "startAt")) / 86400.0)::INTEGER - 1),
  "destinationCity" = "destinationNameSnapshot"
WHERE "durationDays" = 1 AND "durationNights" = 0;

CREATE INDEX "Trip_departureWilaya_departureCity_idx" ON "Trip"("departureWilaya", "departureCity");
CREATE INDEX "Trip_destinationWilaya_destinationCity_idx" ON "Trip"("destinationWilaya", "destinationCity");
CREATE INDEX "Trip_durationDays_idx" ON "Trip"("durationDays");

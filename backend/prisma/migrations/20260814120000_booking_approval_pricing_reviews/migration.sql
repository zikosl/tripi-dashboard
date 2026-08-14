ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'PENDING_APPROVAL';
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'APPROVED';
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
CREATE TYPE "PassengerType" AS ENUM ('ADULT', 'CHILD', 'INFANT');

ALTER TABLE "Organizer" ADD COLUMN "isVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "verifiedAt" TIMESTAMP(3), ADD COLUMN "verifiedById" TEXT,
  ADD COLUMN "verificationNotes" TEXT,
  ADD COLUMN "reservationDecisionHours" INTEGER NOT NULL DEFAULT 48,
  ADD COLUMN "maxTravelersPerBooking" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "Booking" ADD COLUMN "approvalDeadline" TIMESTAMP(3),
  ADD COLUMN "approvedAt" TIMESTAMP(3), ADD COLUMN "rejectedAt" TIMESTAMP(3),
  ADD COLUMN "rejectionReason" TEXT;
ALTER TABLE "Traveler" ALTER COLUMN "firstName" DROP NOT NULL, ALTER COLUMN "lastName" DROP NOT NULL,
  ADD COLUMN "passengerType" "PassengerType" NOT NULL DEFAULT 'ADULT',
  ADD COLUMN "unitPrice" DECIMAL(12,2), ADD COLUMN "occupiesSeat" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "TripPassengerPrice" ("id" TEXT NOT NULL, "tripId" TEXT NOT NULL, "passengerType" "PassengerType" NOT NULL, "price" DECIMAL(12,2) NOT NULL, "occupiesSeat" BOOLEAN NOT NULL DEFAULT true, "isEnabled" BOOLEAN NOT NULL DEFAULT true, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "TripPassengerPrice_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "TripPassengerPrice_tripId_passengerType_key" ON "TripPassengerPrice"("tripId", "passengerType");
ALTER TABLE "TripPassengerPrice" ADD CONSTRAINT "TripPassengerPrice_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
INSERT INTO "TripPassengerPrice" ("id", "tripId", "passengerType", "price", "occupiesSeat", "updatedAt") SELECT gen_random_uuid()::text, "id", 'ADULT', "pricePerPerson", true, CURRENT_TIMESTAMP FROM "Trip" ON CONFLICT DO NOTHING;

CREATE TABLE "TripReview" ("id" TEXT NOT NULL, "bookingId" TEXT NOT NULL, "tripId" TEXT NOT NULL, "customerId" TEXT NOT NULL, "rating" INTEGER NOT NULL, "comment" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "TripReview_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "TripReview_bookingId_key" ON "TripReview"("bookingId"); CREATE INDEX "TripReview_tripId_createdAt_idx" ON "TripReview"("tripId", "createdAt");
ALTER TABLE "TripReview" ADD CONSTRAINT "TripReview_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE; ALTER TABLE "TripReview" ADD CONSTRAINT "TripReview_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE; ALTER TABLE "TripReview" ADD CONSTRAINT "TripReview_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "AgencyReview" ("id" TEXT NOT NULL, "bookingId" TEXT NOT NULL, "organizerId" TEXT NOT NULL, "customerId" TEXT NOT NULL, "rating" INTEGER NOT NULL, "comment" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "AgencyReview_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "AgencyReview_bookingId_key" ON "AgencyReview"("bookingId"); CREATE INDEX "AgencyReview_organizerId_createdAt_idx" ON "AgencyReview"("organizerId", "createdAt");
ALTER TABLE "AgencyReview" ADD CONSTRAINT "AgencyReview_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE; ALTER TABLE "AgencyReview" ADD CONSTRAINT "AgencyReview_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "Organizer"("id") ON DELETE CASCADE ON UPDATE CASCADE; ALTER TABLE "AgencyReview" ADD CONSTRAINT "AgencyReview_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

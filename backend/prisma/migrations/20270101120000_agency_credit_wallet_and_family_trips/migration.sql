CREATE TYPE "CreditTransactionType" AS ENUM ('TOP_UP', 'VALIDATION_DEDUCTION', 'REVERSAL', 'ADJUSTMENT');
CREATE TYPE "BookingSource" AS ENUM ('APP', 'MANUAL');

-- Replace legacy commission/settlement tables with Agency Credit Wallet
DROP TABLE IF EXISTS "SettlementPayment";
DROP TABLE IF EXISTS "SettlementLine";
DROP TABLE IF EXISTS "Settlement";
DROP TABLE IF EXISTS "FinancialEntry";
DROP TYPE IF EXISTS "SettlementStatus";
DROP TYPE IF EXISTS "LedgerStatus";
DROP TYPE IF EXISTS "LedgerDirection";

-- Organizer credit wallet configuration
ALTER TABLE "Organizer"
  ADD COLUMN "creditBalance" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "creditPerValidatedSeat" DECIMAL(12,2) NOT NULL DEFAULT 500,
  ADD COLUMN "creditExempt" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "allowNegativeCredit" BOOLEAN NOT NULL DEFAULT false;

-- Family-only flag on trips
ALTER TABLE "Trip"
  ADD COLUMN "isFamilyOnly" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "Trip_isFamilyOnly_idx" ON "Trip"("isFamilyOnly");

-- Manual participant bookings & credit deduction tracking
ALTER TABLE "Booking"
  ADD COLUMN "source" "BookingSource" NOT NULL DEFAULT 'APP',
  ADD COLUMN "manualCustomerName" TEXT,
  ADD COLUMN "manualCustomerPhone" TEXT,
  ADD COLUMN "creditDeducted" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ALTER COLUMN "customerId" DROP NOT NULL;

-- Immutable agency credit transaction ledger
CREATE TABLE "AgencyCreditTransaction" (
  "id" TEXT NOT NULL,
  "organizerId" TEXT NOT NULL,
  "bookingId" TEXT,
  "type" "CreditTransactionType" NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "balanceAfter" DECIMAL(12,2) NOT NULL,
  "seatCount" INTEGER,
  "note" TEXT,
  "actorUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AgencyCreditTransaction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AgencyCreditTransaction_organizerId_createdAt_idx" ON "AgencyCreditTransaction"("organizerId", "createdAt");
CREATE INDEX "AgencyCreditTransaction_bookingId_idx" ON "AgencyCreditTransaction"("bookingId");

ALTER TABLE "AgencyCreditTransaction"
  ADD CONSTRAINT "AgencyCreditTransaction_organizerId_fkey"
  FOREIGN KEY ("organizerId") REFERENCES "Organizer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AgencyCreditTransaction"
  ADD CONSTRAINT "AgencyCreditTransaction_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

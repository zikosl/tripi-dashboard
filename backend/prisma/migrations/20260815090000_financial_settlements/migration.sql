CREATE TYPE "LedgerDirection" AS ENUM ('AGENCY_OWES_TRIPI', 'TRIPI_OWES_AGENCY');
CREATE TYPE "LedgerStatus" AS ENUM ('PENDING', 'ELIGIBLE', 'PARTIALLY_SETTLED', 'SETTLED', 'REVERSED', 'DISPUTED');
CREATE TYPE "SettlementStatus" AS ENUM ('DRAFT', 'APPROVED', 'PARTIALLY_PAID', 'SETTLED', 'CANCELLED');

CREATE TABLE "FinancialEntry" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "organizerId" TEXT NOT NULL,
  "tripId" TEXT NOT NULL,
  "paymentMethod" "PaymentMethod" NOT NULL,
  "direction" "LedgerDirection" NOT NULL,
  "status" "LedgerStatus" NOT NULL DEFAULT 'PENDING',
  "currency" TEXT NOT NULL DEFAULT 'DZD',
  "grossBookingAmount" DECIMAL(12,2) NOT NULL,
  "commissionRate" DECIMAL(5,2) NOT NULL,
  "commissionAmount" DECIMAL(12,2) NOT NULL,
  "agencyBenefitAmount" DECIMAL(12,2) NOT NULL,
  "amountDue" DECIMAL(12,2) NOT NULL,
  "settledAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "eligibleAt" TIMESTAMP(3),
  "reversedAt" TIMESTAMP(3),
  "reversalReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FinancialEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FinancialEntry_bookingId_key" ON "FinancialEntry"("bookingId");
CREATE INDEX "FinancialEntry_organizerId_status_direction_idx" ON "FinancialEntry"("organizerId", "status", "direction");
CREATE INDEX "FinancialEntry_tripId_idx" ON "FinancialEntry"("tripId");
CREATE INDEX "FinancialEntry_eligibleAt_idx" ON "FinancialEntry"("eligibleAt");

CREATE TABLE "Settlement" (
  "id" TEXT NOT NULL, "reference" TEXT NOT NULL, "organizerId" TEXT NOT NULL,
  "direction" "LedgerDirection" NOT NULL, "status" "SettlementStatus" NOT NULL DEFAULT 'DRAFT',
  "currency" TEXT NOT NULL DEFAULT 'DZD', "periodStart" TIMESTAMP(3) NOT NULL, "periodEnd" TIMESTAMP(3) NOT NULL,
  "grossAmount" DECIMAL(12,2) NOT NULL, "commissionAmount" DECIMAL(12,2) NOT NULL,
  "agencyBenefitAmount" DECIMAL(12,2) NOT NULL, "settlementAmount" DECIMAL(12,2) NOT NULL,
  "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0, "notes" TEXT, "approvedAt" TIMESTAMP(3),
  "approvedById" TEXT, "settledAt" TIMESTAMP(3), "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Settlement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Settlement_reference_key" ON "Settlement"("reference");
CREATE INDEX "Settlement_organizerId_status_idx" ON "Settlement"("organizerId", "status");
CREATE INDEX "Settlement_periodStart_periodEnd_idx" ON "Settlement"("periodStart", "periodEnd");

CREATE TABLE "SettlementLine" (
  "id" TEXT NOT NULL, "settlementId" TEXT NOT NULL, "financialEntryId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SettlementLine_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SettlementLine_settlementId_financialEntryId_key" ON "SettlementLine"("settlementId", "financialEntryId");
CREATE INDEX "SettlementLine_financialEntryId_idx" ON "SettlementLine"("financialEntryId");

CREATE TABLE "SettlementPayment" (
  "id" TEXT NOT NULL, "settlementId" TEXT NOT NULL, "amount" DECIMAL(12,2) NOT NULL,
  "transactionReference" TEXT, "proofUrl" TEXT, "notes" TEXT, "recordedById" TEXT NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SettlementPayment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SettlementPayment_settlementId_paidAt_idx" ON "SettlementPayment"("settlementId", "paidAt");

ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "Organizer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "Organizer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SettlementLine" ADD CONSTRAINT "SettlementLine_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "Settlement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SettlementLine" ADD CONSTRAINT "SettlementLine_financialEntryId_fkey" FOREIGN KEY ("financialEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SettlementPayment" ADD CONSTRAINT "SettlementPayment_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "Settlement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

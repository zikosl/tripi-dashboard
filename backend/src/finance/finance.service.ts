import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { LedgerDirection, LedgerStatus, Prisma, SettlementStatus } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { AuthUser } from '../common/auth.js';
import { PrismaService } from '../prisma/prisma.service.js';

const terminalBookings = ['REJECTED', 'EXPIRED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_ORGANIZER'] as const;

@Injectable()
export class FinanceService {
  constructor(private readonly db: PrismaService) {}

  async syncBooking(bookingId: string) {
    const booking = await this.db.booking.findUnique({
      where: { id: bookingId },
      include: { organizer: true, trip: true, payments: { orderBy: { createdAt: 'asc' } }, financialEntry: true },
    });
    if (!booking) throw new NotFoundException();
    if (terminalBookings.includes(booking.status as (typeof terminalBookings)[number])) {
      if (booking.financialEntry && !['SETTLED', 'REVERSED'].includes(booking.financialEntry.status)) {
        return this.db.financialEntry.update({ where: { id: booking.financialEntry.id }, data: { status: 'REVERSED', reversedAt: new Date(), reversalReason: `Booking ${booking.status}` } });
      }
      return booking.financialEntry;
    }
    const recognized = ['CONFIRMED', 'COMPLETED'].includes(booking.status) || booking.paymentStatus === 'PAID';
    if (!recognized) return booking.financialEntry;
    const payment = booking.payments.find((item) => item.status === 'PAID') ?? booking.payments[0];
    if (!payment) return booking.financialEntry;
    const online = payment.method === 'ONLINE';
    if (online && payment.status !== 'PAID') return booking.financialEntry;
    const now = new Date();
    const eligible = online || booking.status === 'COMPLETED' || booking.trip.endAt <= now;
    const gross = new Prisma.Decimal(booking.totalAmount);
    const rate = new Prisma.Decimal(booking.organizer.commissionRate);
    const commission = gross.mul(rate).div(100).toDecimalPlaces(2);
    const agencyBenefit = gross.sub(commission).toDecimalPlaces(2);
    const direction: LedgerDirection = online ? 'TRIPI_OWES_AGENCY' : 'AGENCY_OWES_TRIPI';
    const amountDue = online ? agencyBenefit : commission;
    if (booking.financialEntry) {
      return this.db.financialEntry.update({
        where: { id: booking.financialEntry.id },
        data: eligible && booking.financialEntry.status === 'PENDING' ? { status: 'ELIGIBLE', eligibleAt: now } : {},
      });
    }
    return this.db.financialEntry.create({
      data: {
        bookingId: booking.id,
        organizerId: booking.organizerId,
        tripId: booking.tripId,
        paymentMethod: payment.method,
        direction,
        status: eligible ? 'ELIGIBLE' : 'PENDING',
        currency: booking.currency,
        grossBookingAmount: gross,
        commissionRate: rate,
        commissionAmount: commission,
        agencyBenefitAmount: agencyBenefit,
        amountDue,
        eligibleAt: eligible ? now : undefined,
      },
    });
  }

  @Cron('*/2 * * * *')
  async synchronizeLedger() {
    const bookings = await this.db.booking.findMany({
      where: { OR: [{ status: { in: ['CONFIRMED', 'COMPLETED'] } }, { paymentStatus: 'PAID' }], financialEntry: null },
      select: { id: true },
      take: 500,
    });
    const pending = await this.db.financialEntry.findMany({ where: { status: 'PENDING', booking: { trip: { endAt: { lte: new Date() } } } }, select: { bookingId: true }, take: 500 });
    for (const item of [...bookings.map((value) => ({ bookingId: value.id })), ...pending]) await this.syncBooking(item.bookingId);
  }

  async summary(user: AuthUser) {
    await this.synchronizeLedger();
    const organizerId = await this.scope(user);
    const where = { ...(organizerId ? { organizerId } : {}), status: { not: LedgerStatus.REVERSED } };
    const entries = await this.db.financialEntry.findMany({ where, select: { direction: true, status: true, grossBookingAmount: true, commissionAmount: true, agencyBenefitAmount: true, amountDue: true, settledAmount: true } });
    const total = (pick: (entry: (typeof entries)[number]) => Prisma.Decimal) => entries.reduce((sum, entry) => sum.add(pick(entry)), new Prisma.Decimal(0));
    const eligible = entries.filter((entry) => ['ELIGIBLE', 'PARTIALLY_SETTLED'].includes(entry.status));
    const outstanding = (direction: LedgerDirection) => eligible.filter((entry) => entry.direction === direction).reduce((sum, entry) => sum.add(entry.amountDue).sub(entry.settledAmount), new Prisma.Decimal(0));
    return {
      grossBookings: total((entry) => entry.grossBookingAmount),
      tripiCommission: total((entry) => entry.commissionAmount),
      agencyBenefits: total((entry) => entry.agencyBenefitAmount),
      agencyOwesTripi: outstanding('AGENCY_OWES_TRIPI'),
      tripiOwesAgency: outstanding('TRIPI_OWES_AGENCY'),
      unresolvedAmount: entries.filter((entry) => ['PENDING', 'DISPUTED'].includes(entry.status)).reduce((sum, entry) => sum.add(entry.amountDue).sub(entry.settledAmount), new Prisma.Decimal(0)),
      settledAmount: total((entry) => entry.settledAmount),
      entryCount: entries.length,
    };
  }

  async entries(user: AuthUser) {
    const organizerId = await this.scope(user);
    return this.db.financialEntry.findMany({
      where: organizerId ? { organizerId } : {},
      orderBy: { createdAt: 'desc' },
      take: 250,
      include: { organizer: { select: { id: true, name: true } }, booking: { select: { bookingReference: true, totalAmount: true, paymentStatus: true } } },
    });
  }

  async settlements(user: AuthUser) {
    const organizerId = await this.scope(user);
    return this.db.settlement.findMany({ where: organizerId ? { organizerId } : {}, orderBy: { createdAt: 'desc' }, include: { organizer: { select: { id: true, name: true } }, lines: true, payments: { orderBy: { paidAt: 'desc' } } }, take: 100 });
  }

  async createSettlement(user: AuthUser, input: { organizerId: string; direction: LedgerDirection; periodStart: string; periodEnd: string; notes?: string }) {
    this.admin(user);
    const start = validDate(input.periodStart);
    const end = validDate(input.periodEnd);
    if (end <= start) throw new BadRequestException('Settlement period is invalid.');
    return this.db.$transaction(async (tx) => {
      const entries = await tx.financialEntry.findMany({ where: { organizerId: input.organizerId, direction: input.direction, status: { in: ['ELIGIBLE', 'PARTIALLY_SETTLED'] }, eligibleAt: { gte: start, lte: end }, settlementLines: { none: { settlement: { status: { not: 'CANCELLED' } } } } } });
      if (!entries.length) throw new BadRequestException('No eligible financial entries exist for this period.');
      const sum = (pick: (entry: (typeof entries)[number]) => Prisma.Decimal) => entries.reduce((total, entry) => total.add(pick(entry)), new Prisma.Decimal(0));
      const settlementAmount = entries.reduce((total, entry) => total.add(entry.amountDue).sub(entry.settledAmount), new Prisma.Decimal(0));
      return tx.settlement.create({ data: { reference: settlementReference(), organizerId: input.organizerId, direction: input.direction, periodStart: start, periodEnd: end, grossAmount: sum((entry) => entry.grossBookingAmount), commissionAmount: sum((entry) => entry.commissionAmount), agencyBenefitAmount: sum((entry) => entry.agencyBenefitAmount), settlementAmount, notes: input.notes?.trim(), createdById: user.sub, lines: { create: entries.map((entry) => ({ financialEntryId: entry.id, amount: entry.amountDue.sub(entry.settledAmount) })) } }, include: { lines: true, organizer: true } });
    });
  }

  async approve(user: AuthUser, id: string) {
    this.admin(user);
    const settlement = await this.db.settlement.findUnique({ where: { id } });
    if (!settlement || settlement.status !== 'DRAFT') throw new BadRequestException('Only draft settlements can be approved.');
    return this.db.settlement.update({ where: { id }, data: { status: 'APPROVED', approvedAt: new Date(), approvedById: user.sub } });
  }

  async recordPayment(user: AuthUser, id: string, input: { amount: number; transactionReference?: string; notes?: string; paidAt?: string }) {
    this.admin(user);
    const settlement = await this.db.settlement.findFirst({ where: { id }, include: { lines: { include: { financialEntry: true } } } });
    if (!settlement || !['APPROVED', 'PARTIALLY_PAID'].includes(settlement.status)) throw new BadRequestException('Settlement is not ready for payment.');
    const amount = new Prisma.Decimal(input.amount);
    const remaining = settlement.settlementAmount.sub(settlement.paidAmount);
    if (amount.lte(0) || amount.gt(remaining)) throw new BadRequestException('Payment amount exceeds the outstanding settlement balance.');
    return this.db.$transaction(async (tx) => {
      await tx.settlementPayment.create({ data: { settlementId: id, amount, transactionReference: input.transactionReference?.trim(), notes: input.notes?.trim(), recordedById: user.sub, paidAt: input.paidAt ? validDate(input.paidAt) : new Date() } });
      let allocation = amount;
      for (const line of settlement.lines) {
        if (allocation.lte(0)) break;
        const available = line.financialEntry.amountDue.sub(line.financialEntry.settledAmount);
        if (available.lte(0)) continue;
        const applied = Prisma.Decimal.min(available, allocation);
        const settledAmount = line.financialEntry.settledAmount.add(applied);
        await tx.financialEntry.update({ where: { id: line.financialEntryId }, data: { settledAmount, status: settledAmount.gte(line.financialEntry.amountDue) ? 'SETTLED' : 'PARTIALLY_SETTLED' } });
        allocation = allocation.sub(applied);
      }
      const paidAmount = settlement.paidAmount.add(amount);
      const complete = paidAmount.gte(settlement.settlementAmount);
      return tx.settlement.update({ where: { id }, data: { paidAmount, status: complete ? 'SETTLED' : 'PARTIALLY_PAID', settledAt: complete ? new Date() : undefined }, include: { payments: true } });
    });
  }

  private async scope(user: AuthUser) {
    if (user.role === 'SUPER_ADMIN') return undefined;
    if (!['ORGANIZER_ADMIN', 'ORGANIZER_STAFF'].includes(user.role)) throw new ForbiddenException();
    const member = await this.db.organizerMember.findFirst({ where: { userId: user.sub }, select: { organizerId: true } });
    if (!member) throw new ForbiddenException();
    return member.organizerId;
  }
  private admin(user: AuthUser) { if (user.role !== 'SUPER_ADMIN') throw new ForbiddenException(); }
}

function validDate(value: string) { const date = new Date(value); if (Number.isNaN(date.getTime())) throw new BadRequestException('Date is invalid.'); return date; }
function settlementReference() { return `STL-${new Date().getUTCFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`; }

import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, PassengerType, Prisma } from '@prisma/client';
import { Cron } from '@nestjs/schedule';
import { randomBytes } from 'node:crypto';
import { CreditService } from '../credit/credit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

type TravelerInput = { firstName?: string; lastName?: string; passengerType?: PassengerType };

@Injectable()
export class BookingsService {
  constructor(private readonly db: PrismaService, private readonly credit: CreditService) {}

  async create(customerId: string, idempotencyKey: string | undefined, input: { tripId: string; paymentMethod: 'CASH'|'BANK_TRANSFER'|'PAYMENT_PROOF'; travelers: TravelerInput[] }) {
    if (!idempotencyKey || idempotencyKey.length > 100) throw new BadRequestException('A valid Idempotency-Key header is required.');
    if (!input.travelers.length) throw new BadRequestException('Add at least one traveler.');
    const existing = await this.db.booking.findUnique({ where: { customerId_idempotencyKey: { customerId, idempotencyKey } }, include: { travelers: true, payments: true } });
    if (existing) return existing;
    return this.db.$transaction(async (tx) => {
      const [trip, customer] = await Promise.all([
        tx.trip.findUnique({ where: { id: input.tripId }, include: { organizer: true, passengerPrices: { where: { isEnabled: true } } } }),
        tx.user.findUnique({ where: { id: customerId } }),
      ]);
      if (!trip || !customer || trip.organizer.status !== 'APPROVED' || !['PUBLISHED', 'FULL'].includes(trip.status) || trip.startAt <= new Date() || trip.bookingDeadline <= new Date()) throw new BadRequestException('This trip is not available for booking.');
      if (input.travelers.length > trip.organizer.maxTravelersPerBooking) throw new BadRequestException(`A booking is limited to ${trip.organizer.maxTravelersPerBooking} travelers.`);
      const rules = new Map(trip.passengerPrices.map((price) => [price.passengerType, price]));
      if (!rules.has('ADULT')) rules.set('ADULT', { price: trip.pricePerPerson, occupiesSeat: true } as never);
      const priced = input.travelers.map((traveler, index) => {
        const passengerType = traveler.passengerType ?? PassengerType.ADULT;
        const rule = rules.get(passengerType);
        if (!rule) throw new BadRequestException(`${passengerType.toLowerCase()} pricing is not available for this trip.`);
        return { firstName: traveler.firstName?.trim() || (index === 0 ? customer.firstName : null), lastName: traveler.lastName?.trim() || (index === 0 ? customer.lastName : null), passengerType, unitPrice: rule.price, occupiesSeat: rule.occupiesSeat, isPrimary: index === 0 };
      });
      const seatCount = priced.filter((traveler) => traveler.occupiesSeat).length;
      if (seatCount < 1) throw new BadRequestException('At least one traveler must occupy a seat.');
      const creditCheck = this.credit.evaluateCapacity(trip.organizer, seatCount);
      if (!creditCheck.canBook) {
        throw new BadRequestException('This agency is temporarily unable to accept new reservations.');
      }
      const changed = await tx.$executeRaw`UPDATE "Trip" SET "reservedSeats" = "reservedSeats" + ${seatCount}, "status" = CASE WHEN "reservedSeats" + ${seatCount} = "totalSeats" THEN 'FULL'::"TripStatus" ELSE "status" END WHERE "id" = ${input.tripId} AND "status" IN ('PUBLISHED','FULL') AND "reservedSeats" + ${seatCount} <= "totalSeats"`;
      if (changed !== 1) throw new ConflictException('There are not enough seats available.');
      const subtotal = priced.reduce((sum, traveler) => sum.add(traveler.unitPrice), new Prisma.Decimal(0));
      const deadline = new Date(Date.now() + trip.organizer.reservationDecisionHours * 3_600_000);
      return tx.booking.create({ data: { bookingReference: reference(), customerId, tripId: trip.id, organizerId: trip.organizerId, seatCount, unitPrice: trip.pricePerPerson, subtotal, serviceFee: 0, discountAmount: 0, totalAmount: subtotal, currency: trip.currency, status: 'PENDING_APPROVAL', paymentStatus: 'UNPAID', approvalDeadline: deadline, idempotencyKey, travelers: { create: priced }, payments: { create: { amount: subtotal, currency: trip.currency, method: input.paymentMethod, status: 'UNPAID' } }, history: { create: { newStatus: 'PENDING_APPROVAL', actorUserId: customerId } } }, include: { travelers: true, payments: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async list(customerId: string, input: { page?: string; pageSize?: string; scope?: 'current'|'history'|'all'; status?: string; destinationCity?: string } = {}) {
    const page = Math.max(Number(input.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(input.pageSize) || 20, 1), 50);
    const now = new Date();
    const terminal = ['REJECTED','EXPIRED','CANCELLED_BY_CUSTOMER','CANCELLED_BY_ORGANIZER'] as BookingStatus[];
    const statusWhere = customerStatusWhere(input.status, now);
    const scopeWhere: Prisma.BookingWhereInput = input.scope === 'history'
      ? { OR: [{ status: { in: terminal } }, { trip: { endAt: { lte: now } } }] }
      : input.scope === 'current'
        ? { status: { notIn: terminal }, trip: { endAt: { gt: now } } }
        : {};
    const where: Prisma.BookingWhereInput = {
      customerId,
      AND: [
        scopeWhere,
        statusWhere,
        ...(input.destinationCity
          ? [{ trip: { destinationCity: input.destinationCity } }]
          : []),
      ],
    };
    const [items, total] = await this.db.$transaction([
      this.db.booking.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], include: { trip: { include: { translations: true, images: { take: 1 }, organizer: { select: { name: true, isVerified: true } } } }, payments: true, travelers: true, tripReview: true, agencyReview: true } }),
      this.db.booking.count({ where }),
    ]);
    return { items: items.map((item) => ({ ...item, customerStatus: customerStatus(item.status, item.trip.startAt, item.trip.endAt, now), canReview: ['CONFIRMED', 'COMPLETED'].includes(item.status) && item.trip.endAt <= now && !item.tripReview && !item.agencyReview })), pagination: { page, pageSize, total, hasNextPage: page * pageSize < total } };
  }
  async legacyList(customerId: string) {
    const items = await this.db.booking.findMany({ where: { customerId }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], include: { trip: { include: { translations: true, images: { take: 1 }, organizer: { select: { name: true, isVerified: true } } } }, payments: true, travelers: true, tripReview: true, agencyReview: true } });
    const now = new Date();
    return items.map((item) => ({ ...item, customerStatus: customerStatus(item.status, item.trip.startAt, item.trip.endAt, now), canReview: ['CONFIRMED', 'COMPLETED'].includes(item.status) && item.trip.endAt <= now && !item.tripReview && !item.agencyReview }));
  }
  async get(customerId: string, id: string) { const booking = await this.db.booking.findFirst({ where: { id, customerId }, include: { trip: { include: { translations: true, images: true, organizer: { select: { name: true, isVerified: true } } } }, travelers: true, payments: true, history: { orderBy: { createdAt: 'asc' } }, tripReview: true, agencyReview: true } }); if (!booking) throw new NotFoundException(); return { ...booking, canReview: ['CONFIRMED', 'COMPLETED'].includes(booking.status) && booking.trip.endAt <= new Date() && !booking.tripReview && !booking.agencyReview }; }

  async cancel(customerId: string, id: string) { return this.db.$transaction(async (tx) => { const booking = await tx.booking.findFirst({ where: { id, customerId } }); if (!booking || !['PENDING_APPROVAL','APPROVED','PENDING_PAYMENT','PAYMENT_REVIEW','CONFIRMED'].includes(booking.status)) throw new BadRequestException('Booking cannot be cancelled.'); await tx.booking.update({ where: { id }, data: { status: 'CANCELLED_BY_CUSTOMER', cancelledAt: new Date(), history: { create: { previousStatus: booking.status, newStatus: 'CANCELLED_BY_CUSTOMER', actorUserId: customerId } } } }); await this.releaseSeats(tx, booking.tripId, booking.seatCount); return { cancelled: true }; }); }

  async review(customerId: string, id: string, input: { tripRating: number; agencyRating: number; tripComment?: string; agencyComment?: string }) {
    return this.db.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({ where: { id, customerId }, include: { tripReview: true, agencyReview: true, trip: true } });
      if (!booking) throw new NotFoundException();
      if (!['CONFIRMED', 'COMPLETED'].includes(booking.status) || booking.trip.endAt > new Date()) throw new BadRequestException('Reviews become available after the completed trip.');
      if (booking.tripReview || booking.agencyReview) throw new ConflictException('This booking has already been reviewed.');
      await tx.tripReview.create({ data: { bookingId: id, tripId: booking.tripId, customerId, rating: input.tripRating, comment: input.tripComment } });
      await tx.agencyReview.create({ data: { bookingId: id, organizerId: booking.organizerId, customerId, rating: input.agencyRating, comment: input.agencyComment } });
      return { reviewed: true };
    });
  }

  @Cron('*/5 * * * *') async expire() { const expired = await this.db.booking.findMany({ where: { status: 'PENDING_APPROVAL', approvalDeadline: { lte: new Date() } }, select: { id: true } }); for (const item of expired) await this.expireOne(item.id); }
  @Cron('*/15 * * * *') async completeEndedTrips() {
    const now = new Date();
    await this.db.booking.updateMany({ where: { status: 'CONFIRMED', trip: { endAt: { lte: now } } }, data: { status: 'COMPLETED' } });
    await this.db.trip.updateMany({ where: { status: { in: ['PUBLISHED','FULL','IN_PROGRESS'] }, endAt: { lte: now } }, data: { status: 'COMPLETED' } });
    await this.db.trip.updateMany({ where: { status: { in: ['PUBLISHED','FULL'] }, startAt: { lte: now }, endAt: { gt: now } }, data: { status: 'IN_PROGRESS' } });
  }
  private async expireOne(id: string) { await this.db.$transaction(async (tx) => { const booking = await tx.booking.findUnique({ where: { id } }); if (!booking || booking.status !== 'PENDING_APPROVAL' || !booking.approvalDeadline || booking.approvalDeadline > new Date()) return; const changed = await tx.booking.updateMany({ where: { id, status: 'PENDING_APPROVAL' }, data: { status: BookingStatus.EXPIRED } }); if (changed.count !== 1) return; await this.releaseSeats(tx, booking.tripId, booking.seatCount); await tx.bookingStatusHistory.create({ data: { bookingId: id, previousStatus: 'PENDING_APPROVAL', newStatus: 'EXPIRED', reason: 'No organizer decision before the approval deadline.' } }); }); }
  private async releaseSeats(tx: Prisma.TransactionClient, tripId: string, count: number) { await tx.$executeRaw`UPDATE "Trip" SET "reservedSeats" = GREATEST("reservedSeats" - ${count}, 0), "status" = CASE WHEN "status" = 'FULL' THEN 'PUBLISHED'::"TripStatus" ELSE "status" END WHERE "id" = ${tripId}`; }
}
function reference() { return `TRP-${new Date().getUTCFullYear()}-${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}`; }
function customerStatus(status: BookingStatus, startAt: Date, endAt: Date, now: Date) {
  if (status === 'REJECTED' || status === 'EXPIRED') return 'REJECTED';
  if (status === 'CANCELLED_BY_CUSTOMER' || status === 'CANCELLED_BY_ORGANIZER') return 'CANCELED';
  if (endAt <= now || status === 'COMPLETED') return 'COMPLETED';
  if (startAt <= now) return 'ACTIVE';
  if (status === 'PENDING_APPROVAL') return 'PENDING';
  return 'UPCOMING';
}
function customerStatusWhere(status: string | undefined, now: Date): Prisma.BookingWhereInput {
  switch (status?.toUpperCase()) {
    case 'COMPLETED': return { OR: [{ status: 'COMPLETED' }, { trip: { endAt: { lte: now } } }] };
    case 'REJECTED': return { status: { in: ['REJECTED','EXPIRED'] } };
    case 'CANCELED': return { status: { in: ['CANCELLED_BY_CUSTOMER','CANCELLED_BY_ORGANIZER'] } };
    case 'ACTIVE': return { status: { notIn: ['REJECTED','EXPIRED','CANCELLED_BY_CUSTOMER','CANCELLED_BY_ORGANIZER','COMPLETED'] }, trip: { startAt: { lte: now }, endAt: { gt: now } } };
    case 'UPCOMING': return { status: { notIn: ['PENDING_APPROVAL','REJECTED','EXPIRED','CANCELLED_BY_CUSTOMER','CANCELLED_BY_ORGANIZER','COMPLETED'] }, trip: { startAt: { gt: now } } };
    case 'PENDING': return { status: 'PENDING_APPROVAL' };
    default: return {};
  }
}

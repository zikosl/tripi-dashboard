import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../common/auth.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type OrganizerCreditConfig = {
  id: string;
  creditBalance: Prisma.Decimal;
  creditPerValidatedSeat: Prisma.Decimal;
  creditExempt: boolean;
  allowNegativeCredit: boolean;
};

@Injectable()
export class CreditService {
  constructor(private readonly db: PrismaService) {}

  evaluateCapacity(organizer: OrganizerCreditConfig, seatCount = 1) {
    const seats = Math.max(seatCount, 1);
    const feePerSeat = new Prisma.Decimal(organizer.creditPerValidatedSeat);
    const balance = new Prisma.Decimal(organizer.creditBalance);
    const required = organizer.creditExempt
      ? new Prisma.Decimal(0)
      : feePerSeat.mul(seats).toDecimalPlaces(2);

    if (organizer.creditExempt) {
      return {
        canBook: true,
        lowCreditAlert: false,
        required,
        balance,
        mode: 'FREE' as const,
      };
    }
    if (organizer.allowNegativeCredit) {
      return {
        canBook: true,
        lowCreditAlert: balance.lte(0),
        required,
        balance,
        mode: 'ALLOW_NEGATIVE' as const,
      };
    }
    const hasEnough = required.lte(0) ? true : balance.gte(required);
    return {
      canBook: hasEnough,
      lowCreditAlert: !hasEnough || balance.lte(feePerSeat.mul(2)),
      required,
      balance,
      mode: 'PREPAID' as const,
    };
  }

  async deductForValidation(
    tx: Prisma.TransactionClient,
    organizerId: string,
    bookingId: string,
    seatCount: number,
    actorUserId: string,
    note?: string,
  ): Promise<Prisma.Decimal> {
    const organizer = await tx.organizer.findUnique({
      where: { id: organizerId },
      select: {
        id: true,
        creditBalance: true,
        creditPerValidatedSeat: true,
        creditExempt: true,
        allowNegativeCredit: true,
      },
    });
    if (!organizer) throw new NotFoundException('Agency not found.');

    const fee = organizer.creditExempt
      ? new Prisma.Decimal(0)
      : new Prisma.Decimal(organizer.creditPerValidatedSeat)
          .mul(Math.max(seatCount, 1))
          .toDecimalPlaces(2);

    if (fee.lte(0)) return new Prisma.Decimal(0);

    if (!organizer.allowNegativeCredit) {
      const updated = await tx.$executeRaw`
        UPDATE "Organizer"
        SET "creditBalance" = "creditBalance" - ${fee}
        WHERE "id" = ${organizerId} AND "creditBalance" >= ${fee}
      `;
      if (updated !== 1) {
        throw new BadRequestException(
          'Insufficient agency credit balance. Please add credit before validating this participant.',
        );
      }
    } else {
      await tx.organizer.update({
        where: { id: organizerId },
        data: { creditBalance: { decrement: fee } },
      });
    }

    const refreshed = await tx.organizer.findUniqueOrThrow({
      where: { id: organizerId },
      select: { creditBalance: true },
    });

    await tx.agencyCreditTransaction.create({
      data: {
        organizerId,
        bookingId,
        type: 'VALIDATION_DEDUCTION',
        amount: fee.neg(),
        balanceAfter: refreshed.creditBalance,
        seatCount,
        note: note ?? `Validated ${seatCount} seat(s)`,
        actorUserId,
      },
    });

    return fee;
  }

  async reverseForBooking(
    tx: Prisma.TransactionClient,
    booking: { id: string; organizerId: string; creditDeducted: Prisma.Decimal },
    actorUserId: string,
    reason?: string,
  ) {
    const deducted = new Prisma.Decimal(booking.creditDeducted);
    if (deducted.lte(0)) return;

    const updated = await tx.organizer.update({
      where: { id: booking.organizerId },
      data: { creditBalance: { increment: deducted } },
      select: { creditBalance: true },
    });

    await tx.agencyCreditTransaction.create({
      data: {
        organizerId: booking.organizerId,
        bookingId: booking.id,
        type: 'REVERSAL',
        amount: deducted,
        balanceAfter: updated.creditBalance,
        note: reason ?? 'Booking cancelled — credit refunded',
        actorUserId,
      },
    });
  }

  async summary(user: AuthUser) {
    if (user.role === 'SUPER_ADMIN') {
      const [organizers, totals] = await Promise.all([
        this.db.organizer.findMany({
          where: { deletedAt: null },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            isVerified: true,
            creditBalance: true,
            creditPerValidatedSeat: true,
            creditExempt: true,
            allowNegativeCredit: true,
          },
        }),
        this.db.agencyCreditTransaction.groupBy({
          by: ['type'],
          _sum: { amount: true },
        }),
      ]);

      const totalBalance = organizers.reduce(
        (sum, item) => sum.add(item.creditBalance),
        new Prisma.Decimal(0),
      );
      const totalToppedUp =
        totals.find((t) => t.type === 'TOP_UP')?._sum.amount ??
        new Prisma.Decimal(0);
      const totalDeducted = (
        totals.find((t) => t.type === 'VALIDATION_DEDUCTION')?._sum.amount ??
        new Prisma.Decimal(0)
      ).abs();

      const agencies = organizers.map((item) => {
        const status = this.evaluateCapacity(item, 1);
        return {
          ...item,
          creditMode: status.mode,
          canAcceptBookings: status.canBook,
          lowCreditAlert: status.lowCreditAlert,
        };
      });

      return {
        scope: 'ADMIN' as const,
        totalBalance,
        totalToppedUp,
        totalDeducted,
        blockedAgenciesCount: agencies.filter((a) => !a.canAcceptBookings)
          .length,
        exemptAgenciesCount: agencies.filter((a) => a.creditExempt).length,
        negativeAllowedCount: agencies.filter((a) => a.allowNegativeCredit)
          .length,
        agencies,
      };
    }

    const organizerId = await this.scope(user);
    const [organizer, totals] = await Promise.all([
      this.db.organizer.findUniqueOrThrow({
        where: { id: organizerId },
        select: {
          id: true,
          name: true,
          status: true,
          isVerified: true,
          creditBalance: true,
          creditPerValidatedSeat: true,
          creditExempt: true,
          allowNegativeCredit: true,
        },
      }),
      this.db.agencyCreditTransaction.groupBy({
        by: ['type'],
        where: { organizerId },
        _sum: { amount: true },
      }),
    ]);

    const status = this.evaluateCapacity(organizer, 1);
    const totalToppedUp =
      totals.find((t) => t.type === 'TOP_UP')?._sum.amount ??
      new Prisma.Decimal(0);
    const totalDeducted = (
      totals.find((t) => t.type === 'VALIDATION_DEDUCTION')?._sum.amount ??
      new Prisma.Decimal(0)
    ).abs();

    return {
      scope: 'ORGANIZER' as const,
      ...organizer,
      creditMode: status.mode,
      canAcceptBookings: status.canBook,
      lowCreditAlert: status.lowCreditAlert,
      totalToppedUp,
      totalDeducted,
    };
  }

  async transactions(user: AuthUser, organizerIdFilter?: string) {
    const organizerId =
      user.role === 'SUPER_ADMIN'
        ? organizerIdFilter || undefined
        : await this.scope(user);
    return this.db.agencyCreditTransaction.findMany({
      where: organizerId ? { organizerId } : {},
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        organizer: { select: { id: true, name: true } },
        booking: { select: { id: true, bookingReference: true } },
      },
    });
  }

  async topUp(
    user: AuthUser,
    organizerId: string,
    input: { amount: number; note?: string },
  ) {
    this.admin(user);
    const amount = new Prisma.Decimal(input.amount).toDecimalPlaces(2);
    if (amount.eq(0)) {
      throw new BadRequestException('Amount must not be zero.');
    }
    return this.db.$transaction(async (tx) => {
      const organizer = await tx.organizer.findUnique({
        where: { id: organizerId },
      });
      if (!organizer) throw new NotFoundException('Agency not found.');
      const updated = await tx.organizer.update({
        where: { id: organizerId },
        data: { creditBalance: { increment: amount } },
        select: {
          id: true,
          name: true,
          creditBalance: true,
          creditPerValidatedSeat: true,
          creditExempt: true,
          allowNegativeCredit: true,
        },
      });
      const txRow = await tx.agencyCreditTransaction.create({
        data: {
          organizerId,
          type: amount.gt(0) ? 'TOP_UP' : 'ADJUSTMENT',
          amount,
          balanceAfter: updated.creditBalance,
          note: input.note?.trim() || (amount.gt(0) ? 'Admin credit top-up' : 'Admin balance adjustment'),
          actorUserId: user.sub,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.sub,
          action: amount.gt(0) ? 'CREDIT_TOP_UP' : 'CREDIT_ADJUSTMENT',
          resourceType: 'Organizer',
          resourceId: organizerId,
          metadata: { amount: amount.toString(), balanceAfter: updated.creditBalance.toString() },
        },
      });
      return { organizer: updated, transaction: txRow };
    });
  }

  async updateSettings(
    user: AuthUser,
    organizerId: string,
    input: {
      creditPerValidatedSeat?: number;
      creditExempt?: boolean;
      allowNegativeCredit?: boolean;
    },
  ) {
    this.admin(user);
    const organizer = await this.db.organizer.findUnique({
      where: { id: organizerId },
    });
    if (!organizer) throw new NotFoundException('Agency not found.');
    const updated = await this.db.organizer.update({
      where: { id: organizerId },
      data: {
        ...(input.creditPerValidatedSeat !== undefined
          ? { creditPerValidatedSeat: input.creditPerValidatedSeat }
          : {}),
        ...(input.creditExempt !== undefined
          ? { creditExempt: input.creditExempt }
          : {}),
        ...(input.allowNegativeCredit !== undefined
          ? { allowNegativeCredit: input.allowNegativeCredit }
          : {}),
      },
      select: {
        id: true,
        name: true,
        creditBalance: true,
        creditPerValidatedSeat: true,
        creditExempt: true,
        allowNegativeCredit: true,
      },
    });
    await this.db.auditLog.create({
      data: {
        actorUserId: user.sub,
        action: 'UPDATE_CREDIT_SETTINGS',
        resourceType: 'Organizer',
        resourceId: organizerId,
        metadata: input,
      },
    });
    return updated;
  }

  private async scope(user: AuthUser) {
    if (!['ORGANIZER_ADMIN', 'ORGANIZER_STAFF'].includes(user.role)) {
      throw new ForbiddenException();
    }
    const member = await this.db.organizerMember.findFirst({
      where: { userId: user.sub },
      select: { organizerId: true },
    });
    if (!member) throw new ForbiddenException();
    return member.organizerId;
  }

  private admin(user: AuthUser) {
    if (user.role !== 'SUPER_ADMIN') throw new ForbiddenException();
  }
}

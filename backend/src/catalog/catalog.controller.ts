import { Controller, Get, Headers, Param, Query } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { CreditService } from '../credit/credit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { algeriaWilayas } from './algeria-locations.js';

@Controller('public')
export class CatalogController {
  constructor(
    private readonly db: PrismaService,
    private readonly credit: CreditService,
  ) {}

  @Get('locations')
  locations() {
    return { country: 'DZ', wilayas: algeriaWilayas };
  }

  @Get('trips')
  async trips(
    @Headers('accept-language') language = 'en',
    @Query('page') page = '1',
    @Query('pageSize') size = '20',
    @Query('search') search?: string,
    @Query('departureWilaya') departureWilaya?: string,
    @Query('departureCity') departureCity?: string,
    @Query('destinationWilaya') destinationWilaya?: string,
    @Query('destinationCity') destinationCity?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('minDuration') minDuration?: string,
    @Query('maxDuration') maxDuration?: string,
    @Query('familyOnly') familyOnly?: string,
    @Query('verifiedOnly') verifiedOnly?: string,
    @Query('categoryId') categoryId?: string,
    @Query('travelers') travelers?: string,
    @Query('sort') sort = 'recommended',
  ) {
    const locale: 'AR' | 'EN' = language.toLowerCase().startsWith('ar')
      ? 'AR'
      : 'EN';
    const pageSize = Math.min(Math.max(Number(size) || 20, 1), 50);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * pageSize;
    const durationMin = positiveInteger(minDuration);
    const durationMax = positiveInteger(maxDuration);
    const requiredSeats = positiveInteger(travelers) ?? 1;
    const startFrom = optionalDate(dateFrom);
    const startTo = optionalDate(dateTo, true);
    const normalized = search ? normalizeSearch(search) : undefined;
    const where: Prisma.TripWhereInput = {
      status: { in: ['PUBLISHED', 'FULL'] },
      visibility: 'PUBLIC',
      organizer: {
        status: 'APPROVED',
        ...(verifiedOnly === 'true' ? { isVerified: true } : {}),
      },
      ...(familyOnly === 'true' ? { isFamilyOnly: true } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(departureWilaya ? { departureWilaya } : {}),
      ...(departureCity ? { departureCity } : {}),
      ...(destinationWilaya ? { destinationWilaya } : {}),
      ...(destinationCity ? { destinationCity } : {}),
      ...(startFrom || startTo
        ? {
            startAt: {
              ...(startFrom ? { gte: startFrom } : {}),
              ...(startTo ? { lte: startTo } : {}),
            },
          }
        : {}),
      ...(durationMin || durationMax
        ? {
            durationDays: {
              ...(durationMin ? { gte: durationMin } : {}),
              ...(durationMax ? { lte: durationMax } : {}),
            },
          }
        : {}),
      ...(normalized
        ? {
            OR: [
              {
                translations: {
                  some: {
                    normalizedTitle: {
                      contains: normalized,
                      mode: 'insensitive',
                    },
                  },
                },
              },
              { departureCity: { contains: search, mode: 'insensitive' } },
              { departureWilaya: { contains: search, mode: 'insensitive' } },
              { destinationCity: { contains: search, mode: 'insensitive' } },
              { destinationWilaya: { contains: search, mode: 'insensitive' } },
              {
                destinationNameSnapshot: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };
    const include = {
      translations: { where: { locale } },
      images: { orderBy: { sortOrder: 'asc' as const }, take: 1 },
      organizer: {
        select: {
          id: true,
          name: true,
          slug: true,
          isVerified: true,
          creditBalance: true,
          creditPerValidatedSeat: true,
          creditExempt: true,
          allowNegativeCredit: true,
        },
      },
      passengerPrices: { where: { isEnabled: true } },
      destination: { include: { translations: { where: { locale } } } },
      category: { include: { translations: { where: { locale } } } },
    };

    const orderBy: Prisma.TripOrderByWithRelationInput[] =
      sort === 'newest'
        ? [{ createdAt: 'desc' }, { id: 'desc' }]
        : sort === 'price_asc'
          ? [{ pricePerPerson: 'asc' }, { startAt: 'asc' }]
          : sort === 'price_desc'
            ? [{ pricePerPerson: 'desc' }, { startAt: 'asc' }]
            : sort === 'departure'
              ? [{ startAt: 'asc' }, { id: 'asc' }]
              : [
                  { organizer: { isVerified: 'desc' } },
                  { startAt: 'asc' },
                  { id: 'asc' },
                ];

    const [rawItems, total] = await this.db.$transaction([
      this.db.trip.findMany({
        where,
        skip,
        take: pageSize,
        orderBy,
        include,
      }),
      this.db.trip.count({ where }),
    ]);

    const items = rawItems
      .filter((trip) => trip.totalSeats - trip.reservedSeats >= requiredSeats || requiredSeats <= 1)
      .map((trip) => {
        const credit = this.credit.evaluateCapacity(trip.organizer, requiredSeats);
        const seatsLeft = Math.max(trip.totalSeats - trip.reservedSeats, 0);
        return {
          ...trip,
          organizer: {
            name: trip.organizer.name,
            slug: trip.organizer.slug,
            isVerified: trip.organizer.isVerified,
          },
          seatsLeft,
          canBook: credit.canBook && seatsLeft >= requiredSeats && trip.status === 'PUBLISHED',
        };
      });

    return {
      items,
      localeUsed: locale,
      pagination: {
        page: Math.floor(skip / pageSize) + 1,
        pageSize,
        total,
        hasNextPage: skip + rawItems.length < total,
      },
    };
  }

  @Get('trips/:slug')
  async trip(
    @Param('slug') slug: string,
    @Headers('accept-language') language = 'en',
  ) {
    const locale: 'AR' | 'EN' = language.toLowerCase().startsWith('ar')
      ? 'AR'
      : 'EN';
    const trip = await this.db.trip.findFirstOrThrow({
      where: {
        slug,
        status: { in: ['PUBLISHED', 'FULL'] },
        organizer: { status: 'APPROVED' },
      },
      include: {
        translations: { where: { locale } },
        images: { orderBy: { sortOrder: 'asc' } },
        organizer: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            isVerified: true,
            reservationDecisionHours: true,
            maxTravelersPerBooking: true,
            creditBalance: true,
            creditPerValidatedSeat: true,
            creditExempt: true,
            allowNegativeCredit: true,
          },
        },
        passengerPrices: { where: { isEnabled: true } },
        destination: { include: { translations: { where: { locale } } } },
        category: { include: { translations: { where: { locale } } } },
      },
    });
    const credit = this.credit.evaluateCapacity(trip.organizer, 1);
    const seatsLeft = Math.max(trip.totalSeats - trip.reservedSeats, 0);
    return {
      ...trip,
      organizer: {
        name: trip.organizer.name,
        slug: trip.organizer.slug,
        logoUrl: trip.organizer.logoUrl,
        isVerified: trip.organizer.isVerified,
        reservationDecisionHours: trip.organizer.reservationDecisionHours,
        maxTravelersPerBooking: trip.organizer.maxTravelersPerBooking,
      },
      seatsLeft,
      canBook: credit.canBook && seatsLeft > 0 && trip.status === 'PUBLISHED',
    };
  }

  @Get('trip-by-id/:id')
  async tripById(@Param('id') id: string, @Headers('accept-language') language = 'en') {
    const locale: 'AR' | 'EN' = language.toLowerCase().startsWith('ar') ? 'AR' : 'EN';
    const trip = await this.db.trip.findFirstOrThrow({
      where: {
        id,
        status: { in: ['PUBLISHED', 'FULL'] },
        organizer: { status: 'APPROVED' },
      },
      include: {
        translations: { where: { locale } },
        images: { orderBy: { sortOrder: 'asc' } },
        organizer: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            isVerified: true,
            reservationDecisionHours: true,
            maxTravelersPerBooking: true,
            creditBalance: true,
            creditPerValidatedSeat: true,
            creditExempt: true,
            allowNegativeCredit: true,
          },
        },
        passengerPrices: { where: { isEnabled: true } },
        destination: { include: { translations: { where: { locale } } } },
      },
    });
    const credit = this.credit.evaluateCapacity(trip.organizer, 1);
    const seatsLeft = Math.max(trip.totalSeats - trip.reservedSeats, 0);
    return {
      ...trip,
      organizer: {
        name: trip.organizer.name,
        slug: trip.organizer.slug,
        logoUrl: trip.organizer.logoUrl,
        isVerified: trip.organizer.isVerified,
        reservationDecisionHours: trip.organizer.reservationDecisionHours,
        maxTravelersPerBooking: trip.organizer.maxTravelersPerBooking,
      },
      seatsLeft,
      canBook: credit.canBook && seatsLeft > 0 && trip.status === 'PUBLISHED',
    };
  }

  @Get('destinations')
  destinations() {
    return this.db.destination.findMany({
      where: { isActive: true },
      include: { translations: true },
    });
  }

  @Get('categories')
  categories() {
    return this.db.tripCategory.findMany({
      where: { isActive: true },
      include: { translations: true },
    });
  }
}

function normalizeSearch(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function positiveInteger(value?: string) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function optionalDate(value?: string, endOfDay = false) {
  if (!value) return undefined;
  const date = new Date(
    endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T23:59:59.999+01:00`
      : value,
  );
  return Number.isNaN(date.getTime()) ? undefined : date;
}

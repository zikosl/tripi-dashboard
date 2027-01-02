import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  ComplaintStatus,
  OrganizerStatus,
  PaymentStatus,
  Prisma,
  TripStatus,
  UserRole,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { AuthService } from '../auth/auth.service.js';
import type { AuthUser } from '../common/auth.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LocalStorageService } from '../uploads/local-storage.service.js';
import { CreditService } from '../credit/credit.service.js';

@Injectable()
export class DashboardService {
  constructor(
    private readonly db: PrismaService,
    private readonly storage: LocalStorageService,
    private readonly credit: CreditService,
    private readonly auth: AuthService,
  ) {}

  async section(user: AuthUser, role: string, section: string) {
    if (role === 'admin') {
      this.admin(user);
      return this.adminSection(section);
    }
    if (role === 'organizer') {
      const organizerId = await this.organizer(user);
      return this.organizerSection(organizerId, section);
    }
    throw new NotFoundException('Dashboard section not found.');
  }

  async createOrganizer(
    user: AuthUser,
    input: {
      name: string;
      slug: string;
      email: string;
      city?: string;
      ownerFirstName: string;
      ownerLastName: string;
      ownerEmail: string;
      ownerPassword: string;
      creditBalance?: number;
      creditPerValidatedSeat?: number;
      creditExempt?: boolean;
      allowNegativeCredit?: boolean;
    },
  ) {
    this.admin(user);
    const organizer = await this.db.$transaction(async (tx) => {
      const created = await tx.organizer.create({
        data: {
          name: input.name,
          slug: slugify(input.slug),
          email: input.email,
          city: input.city,
          status: 'PENDING',
          creditBalance: input.creditBalance ?? 0,
          creditPerValidatedSeat: input.creditPerValidatedSeat ?? 500,
          creditExempt: input.creditExempt ?? false,
          allowNegativeCredit: input.allowNegativeCredit ?? false,
        },
      });
      const normalizedEmail = input.ownerEmail.trim().toLowerCase();
      const owner = await tx.user.create({
        data: {
          firstName: input.ownerFirstName,
          lastName: input.ownerLastName,
          email: input.ownerEmail,
          normalizedEmail,
          passwordHash: await argon2.hash(input.ownerPassword),
          role: 'ORGANIZER_ADMIN',
          status: 'ACTIVE',
        },
      });
      await tx.organizerMember.create({
        data: {
          organizerId: created.id,
          userId: owner.id,
          isOwner: true,
          permissions: [
            'VIEW_DASHBOARD',
            'MANAGE_TRIPS',
            'PUBLISH_TRIPS',
            'VIEW_BOOKINGS',
            'MANAGE_BOOKINGS',
            'VERIFY_PAYMENTS',
            'EXPORT_PASSENGERS',
            'VIEW_ANALYTICS',
            'MANAGE_TEAM',
          ],
        },
      });
      return created;
    });
    await this.audit(user, 'CREATE', 'Organizer', organizer.id);
    return organizer;
  }
  async updateOrganizer(
    user: AuthUser,
    id: string,
    input: {
      name?: string;
      email?: string;
      city?: string;
      commissionRate?: number;
    },
  ) {
    this.admin(user);
    const item = await this.db.organizer.update({ where: { id }, data: input });
    await this.audit(user, 'UPDATE', 'Organizer', id);
    return item;
  }

  async updateAgencyLocation(
    user: AuthUser,
    input: {
      agencyWilaya: string;
      agencyCity: string;
      agencyAddress: string;
      agencyLatitude: number;
      agencyLongitude: number;
      reservationDecisionHours?: number;
      maxTravelersPerBooking?: number;
    },
  ) {
    const organizerId = await this.organizer(user, true);
    const item = await this.db.organizer.update({
      where: { id: organizerId },
      data: input,
    });
    await this.audit(user, 'UPDATE', 'AgencyLocation', organizerId, input);
    return item;
  }

  async updateAgencyProfile(
    user: AuthUser,
    input: {
      name?: string;
      description?: string;
      phone?: string;
      city?: string;
      agencyWilaya?: string;
      agencyCity?: string;
      cancellationPolicy?: string;
    },
  ) {
    const organizerId = await this.organizer(user, true);
    let cleanPhone: string | undefined;
    if (input.phone !== undefined) {
      const digits = input.phone.replace(/\D/g, '');
      if (digits && !/^0[567]\d{8}$/.test(digits)) {
        throw new BadRequestException(
          'Phone must be a valid Algerian mobile number.',
        );
      }
      cleanPhone = digits || undefined;
    }
    const item = await this.db.organizer.update({
      where: { id: organizerId },
      data: {
        ...(input.name?.trim() ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.phone !== undefined ? { phone: cleanPhone ?? null } : {}),
        ...(input.city !== undefined
          ? { city: input.city.trim() || null }
          : {}),
        ...(input.agencyWilaya !== undefined
          ? { agencyWilaya: input.agencyWilaya.trim() || null }
          : {}),
        ...(input.agencyCity !== undefined
          ? { agencyCity: input.agencyCity.trim() || null }
          : {}),
        ...(input.cancellationPolicy !== undefined
          ? { cancellationPolicy: input.cancellationPolicy.trim() || null }
          : {}),
      },
    });
    await this.audit(user, 'UPDATE_AGENCY_PROFILE', 'Organizer', organizerId);
    return item;
  }

  async requestAgencyEmailOtp(
    user: AuthUser,
    newEmail: string,
    localeHeader?: string,
  ) {
    const organizerId = await this.organizer(user, true);
    const normalized = newEmail.trim().toLowerCase();
    const org = await this.db.organizer.findUniqueOrThrow({
      where: { id: organizerId },
      select: { email: true },
    });
    if (org.email.trim().toLowerCase() === normalized) {
      throw new BadRequestException(
        'This is already your current agency email address.',
      );
    }
    return this.auth.issueOtp(newEmail, localeHeader);
  }

  async confirmAgencyEmailOtp(
    user: AuthUser,
    input: { newEmail: string; code: string },
  ) {
    const organizerId = await this.organizer(user, true);
    const normalized = await this.auth.consumeOtp(input.newEmail, input.code);
    const item = await this.db.organizer.update({
      where: { id: organizerId },
      data: { email: normalized },
    });
    await this.audit(user, 'UPDATE_AGENCY_EMAIL', 'Organizer', organizerId, {
      newEmail: normalized,
    });
    return item;
  }

  async createCategory(
    user: AuthUser,
    input: { slug: string; nameAr: string; nameEn: string; icon?: string },
  ) {
    this.admin(user);
    const category = await this.db.tripCategory.create({
      data: {
        slug: slugify(input.slug),
        icon: input.icon,
        translations: {
          create: [
            { locale: 'AR', name: input.nameAr },
            { locale: 'EN', name: input.nameEn },
          ],
        },
      },
      include: { translations: true },
    });
    await this.audit(user, 'CREATE', 'TripCategory', category.id);
    return category;
  }

  async updateCategory(
    user: AuthUser,
    id: string,
    input: { slug?: string; nameAr?: string; nameEn?: string; icon?: string },
  ) {
    this.admin(user);
    const category = await this.db.tripCategory.update({
      where: { id },
      data: {
        slug: input.slug ? slugify(input.slug) : undefined,
        icon: input.icon,
        translations: {
          update: [
            ...(input.nameAr
              ? [
                  {
                    where: {
                      categoryId_locale: {
                        categoryId: id,
                        locale: 'AR' as const,
                      },
                    },
                    data: { name: input.nameAr },
                  },
                ]
              : []),
            ...(input.nameEn
              ? [
                  {
                    where: {
                      categoryId_locale: {
                        categoryId: id,
                        locale: 'EN' as const,
                      },
                    },
                    data: { name: input.nameEn },
                  },
                ]
              : []),
          ],
        },
      },
      include: { translations: true },
    });
    await this.audit(user, 'UPDATE', 'TripCategory', id);
    return category;
  }

  async createDestination(
    user: AuthUser,
    input: {
      slug: string;
      nameAr: string;
      nameEn: string;
      city?: string;
      stateOrProvince?: string;
    },
  ) {
    this.admin(user);
    const destination = await this.db.destination.create({
      data: {
        slug: slugify(input.slug),
        city: input.city ?? input.nameEn,
        stateOrProvince: input.stateOrProvince,
        translations: {
          create: [
            { locale: 'AR', name: input.nameAr },
            { locale: 'EN', name: input.nameEn },
          ],
        },
      },
      include: { translations: true },
    });
    await this.audit(user, 'CREATE', 'Destination', destination.id);
    return destination;
  }

  async updateDestination(
    user: AuthUser,
    id: string,
    input: {
      slug?: string;
      nameAr?: string;
      nameEn?: string;
      city?: string;
      stateOrProvince?: string;
    },
  ) {
    this.admin(user);
    const destination = await this.db.destination.update({
      where: { id },
      data: {
        slug: input.slug ? slugify(input.slug) : undefined,
        city: input.city,
        stateOrProvince: input.stateOrProvince,
        translations: {
          update: [
            ...(input.nameAr
              ? [
                  {
                    where: {
                      destinationId_locale: {
                        destinationId: id,
                        locale: 'AR' as const,
                      },
                    },
                    data: { name: input.nameAr },
                  },
                ]
              : []),
            ...(input.nameEn
              ? [
                  {
                    where: {
                      destinationId_locale: {
                        destinationId: id,
                        locale: 'EN' as const,
                      },
                    },
                    data: { name: input.nameEn },
                  },
                ]
              : []),
          ],
        },
      },
      include: { translations: true },
    });
    await this.audit(user, 'UPDATE', 'Destination', id);
    return destination;
  }

  async createComplaint(
    user: AuthUser,
    input: {
      subject: string;
      description: string;
      organizerId?: string;
      bookingId?: string;
    },
  ) {
    this.admin(user);
    const complaint = await this.db.complaint.create({ data: input });
    await this.audit(user, 'CREATE', 'Complaint', complaint.id);
    return complaint;
  }

  async createTrip(
    user: AuthUser,
    input: {
      titleAr: string;
      titleEn: string;
      descriptionAr: string;
      descriptionEn: string;
      slug: string;
      departureWilaya: string;
      departureCity: string;
      destinationWilaya: string;
      destinationCity: string;
      departureAddress: string;
      departureLatitude: number;
      departureLongitude: number;
      departureInstructions?: string;
      departureDate: string;
      departureTime: string;
      durationDays: number;
      durationNights: number;
      bookingDeadline: string;
      pricePerPerson: number;
      childPrice?: number;
      infantPrice?: number;
      infantOccupiesSeat?: boolean;
      totalSeats: number;
      isFamilyOnly?: boolean;
      includedItems?: string[];
      excludedItems?: string[];
      organizerId?: string;
    },
  ) {
    const organizerId =
      user.role === 'SUPER_ADMIN'
        ? input.organizerId || (await this.platformOrganizer(user.sub)).id
        : await this.organizer(user);
    if (user.role !== 'SUPER_ADMIN') {
      await this.assertApprovedOrganizer(organizerId);
    }
    const startAt = tripStart(input.departureDate, input.departureTime);
    const endAt = new Date(startAt.getTime() + input.durationDays * 86_400_000);
    const bookingDeadline = validDate(input.bookingDeadline);
    if (!(bookingDeadline < startAt && startAt < endAt))
      throw new BadRequestException(
        'Booking deadline, start, and end dates are invalid.',
      );
    const trip = await this.db.trip.create({
      data: {
        organizerId,
        slug: slugify(input.slug),
        departureWilaya: input.departureWilaya,
        departureCity: input.departureCity,
        departureAddress: input.departureAddress,
        departureLatitude: input.departureLatitude,
        departureLongitude: input.departureLongitude,
        departureInstructions: input.departureInstructions,
        destinationWilaya: input.destinationWilaya,
        destinationCity: input.destinationCity,
        destinationNameSnapshot: input.destinationCity,
        startAt,
        endAt,
        durationDays: input.durationDays,
        durationNights: Math.min(input.durationNights, input.durationDays),
        bookingDeadline,
        pricePerPerson: input.pricePerPerson,
        passengerPrices: {
          create: [
            { passengerType: 'ADULT', price: input.pricePerPerson, occupiesSeat: true },
            ...(input.childPrice === undefined ? [] : [{ passengerType: 'CHILD' as const, price: input.childPrice, occupiesSeat: true }]),
            ...(input.infantPrice === undefined ? [] : [{ passengerType: 'INFANT' as const, price: input.infantPrice, occupiesSeat: input.infantOccupiesSeat ?? false }]),
          ],
        },
        totalSeats: input.totalSeats,
        isFamilyOnly: input.isFamilyOnly ?? false,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        createdById: user.sub,
        translations: {
          create: [
            {
              locale: 'AR',
              title: input.titleAr,
              description: input.descriptionAr,
              includedItems: input.includedItems ?? undefined,
              excludedItems: input.excludedItems ?? undefined,
              normalizedTitle: normalize(input.titleAr),
            },
            {
              locale: 'EN',
              title: input.titleEn,
              description: input.descriptionEn,
              includedItems: input.includedItems ?? undefined,
              excludedItems: input.excludedItems ?? undefined,
              normalizedTitle: normalize(input.titleEn),
            },
          ],
        },
      },
      include: { translations: true, passengerPrices: true },
    });
    await this.audit(user, 'CREATE', 'Trip', trip.id);
    return trip;
  }

  private platformOrganizer(verifiedById: string) {
    return this.db.organizer.upsert({
      where: { slug: 'tripi-platform' },
      update: {
        status: 'APPROVED',
        isVerified: true,
        verifiedAt: new Date(),
        verifiedById,
        deletedAt: null,
      },
      create: {
        name: 'Tripi',
        slug: 'tripi-platform',
        description: 'Events organized directly by Tripi.',
        email: 'events@tripi.local',
        status: 'APPROVED',
        isVerified: true,
        verifiedAt: new Date(),
        verifiedById,
        approvedAt: new Date(),
        approvedById: verifiedById,
        defaultLocale: 'AR',
      },
    });
  }

  async updateTrip(
    user: AuthUser,
    id: string,
    input: {
      titleAr?: string;
      titleEn?: string;
      descriptionAr?: string;
      descriptionEn?: string;
      departureWilaya?: string;
      departureCity?: string;
      destinationWilaya?: string;
      destinationCity?: string;
      departureAddress?: string;
      departureLatitude?: number;
      departureLongitude?: number;
      departureInstructions?: string;
      departureDate?: string;
      departureTime?: string;
      durationDays?: number;
      durationNights?: number;
      bookingDeadline?: string;
      pricePerPerson?: number;
      childPrice?: number;
      infantPrice?: number;
      infantOccupiesSeat?: boolean;
      totalSeats?: number;
      isFamilyOnly?: boolean;
      includedItems?: string[];
      excludedItems?: string[];
    },
  ) {
    const organizerId =
      user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    if (organizerId) {
      await this.assertApprovedOrganizer(organizerId);
    }
    const existing = await this.db.trip.findFirst({
      where: { id, ...(organizerId ? { organizerId } : {}) },
      include: { translations: true },
    });
    if (!existing) throw new NotFoundException();
    if (
      input.totalSeats !== undefined &&
      input.totalSeats < existing.reservedSeats
    )
      throw new BadRequestException(
        'Capacity cannot be lower than reserved seats.',
      );
    const currentDate = existing.startAt.toISOString().slice(0, 10);
    const currentTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: existing.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(existing.startAt);
    const startAt =
      input.departureDate || input.departureTime
        ? tripStart(
            input.departureDate ?? currentDate,
            input.departureTime ?? currentTime,
          )
        : existing.startAt;
    const durationDays = input.durationDays ?? existing.durationDays;
    const endAt = new Date(startAt.getTime() + durationDays * 86_400_000);
    const item = await this.db.trip.update({
      where: { id },
      data: {
        departureWilaya: input.departureWilaya,
        departureCity: input.departureCity,
        destinationWilaya: input.destinationWilaya,
        destinationCity: input.destinationCity,
        destinationNameSnapshot: input.destinationCity,
        departureAddress: input.departureAddress,
        departureLatitude: input.departureLatitude,
        departureLongitude: input.departureLongitude,
        departureInstructions: input.departureInstructions,
        startAt,
        endAt,
        durationDays,
        durationNights:
          input.durationNights === undefined
            ? existing.durationNights
            : Math.min(input.durationNights, durationDays),
        bookingDeadline: input.bookingDeadline
          ? validDate(input.bookingDeadline)
          : undefined,
        pricePerPerson: input.pricePerPerson,
        totalSeats: input.totalSeats,
        ...(input.isFamilyOnly !== undefined
          ? { isFamilyOnly: input.isFamilyOnly }
          : {}),
        translations: {
          update: [
            ...(input.titleAr || input.descriptionAr || input.includedItems !== undefined || input.excludedItems !== undefined
              ? [
                  {
                    where: {
                      tripId_locale: { tripId: id, locale: 'AR' as const },
                    },
                    data: {
                      title: input.titleAr,
                      description: input.descriptionAr,
                      ...(input.includedItems !== undefined
                        ? { includedItems: input.includedItems }
                        : {}),
                      ...(input.excludedItems !== undefined
                        ? { excludedItems: input.excludedItems }
                        : {}),
                      normalizedTitle: input.titleAr
                        ? normalize(input.titleAr)
                        : undefined,
                    },
                  },
                ]
              : []),
            ...(input.titleEn || input.descriptionEn || input.includedItems !== undefined || input.excludedItems !== undefined
              ? [
                  {
                    where: {
                      tripId_locale: { tripId: id, locale: 'EN' as const },
                    },
                    data: {
                      title: input.titleEn,
                      description: input.descriptionEn,
                      ...(input.includedItems !== undefined
                        ? { includedItems: input.includedItems }
                        : {}),
                      ...(input.excludedItems !== undefined
                        ? { excludedItems: input.excludedItems }
                        : {}),
                      normalizedTitle: input.titleEn
                        ? normalize(input.titleEn)
                        : undefined,
                    },
                  },
                ]
              : []),
          ],
        },
      },
      include: { translations: true, passengerPrices: true },
    });
    const priceUpdates = [
      input.pricePerPerson === undefined ? undefined : { type: 'ADULT' as const, price: input.pricePerPerson, occupiesSeat: true },
      input.childPrice === undefined ? undefined : { type: 'CHILD' as const, price: input.childPrice, occupiesSeat: true },
      input.infantPrice === undefined ? undefined : { type: 'INFANT' as const, price: input.infantPrice, occupiesSeat: input.infantOccupiesSeat ?? false },
    ].filter((value): value is NonNullable<typeof value> => Boolean(value));
    for (const price of priceUpdates) {
      await this.db.tripPassengerPrice.upsert({
        where: { tripId_passengerType: { tripId: id, passengerType: price.type } },
        create: { tripId: id, passengerType: price.type, price: price.price, occupiesSeat: price.occupiesSeat },
        update: { price: price.price, occupiesSeat: price.occupiesSeat, isEnabled: true },
      });
    }
    await this.audit(user, 'UPDATE', 'Trip', id);
    return item;
  }

  async uploadTripImage(user: AuthUser, tripId: string, file?: { originalname: string; mimetype: string; size: number; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Select an image to upload.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype) || !validImageSignature(file.buffer, file.mimetype)) throw new BadRequestException('Trip images must be valid JPEG, PNG, or WebP files.');
    if (file.size < 1 || file.size > 8 * 1024 * 1024) throw new BadRequestException('Trip images must be smaller than 8 MB.');
    const organizerId = user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    const trip = await this.db.trip.findFirst({ where: { id: tripId, ...(organizerId ? { organizerId } : {}) }, include: { _count: { select: { images: true } } } });
    if (!trip) throw new NotFoundException('Trip not found.');
    if (trip._count.images >= 8) throw new BadRequestException('A trip can contain up to 8 images.');
    const stored = await this.storage.save('trip-images', file.originalname, file.buffer);
    try {
      const image = await this.db.tripImage.create({ data: { tripId, url: stored.publicUrl!, storageKey: stored.key, altText: trip.destinationNameSnapshot, sortOrder: trip._count.images, isCover: trip._count.images === 0 } });
      await this.audit(user, 'UPLOAD_IMAGE', 'Trip', tripId, { imageId: image.id });
      return image;
    } catch (error) {
      await this.storage.remove(stored.key);
      throw error;
    }
  }

  async deleteTripImage(user: AuthUser, tripId: string, imageId: string) {
    const organizerId = user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    const image = await this.db.tripImage.findFirst({ where: { id: imageId, tripId, trip: organizerId ? { organizerId } : undefined } });
    if (!image) throw new NotFoundException('Trip image not found.');
    await this.db.$transaction(async (tx) => {
      await tx.tripImage.delete({ where: { id: imageId } });
      if (image.isCover) {
        const next = await tx.tripImage.findFirst({ where: { tripId }, orderBy: { sortOrder: 'asc' } });
        if (next) await tx.tripImage.update({ where: { id: next.id }, data: { isCover: true } });
      }
    });
    await this.storage.remove(image.storageKey);
    await this.audit(user, 'DELETE_IMAGE', 'Trip', tripId, { imageId });
    return { id: imageId };
  }

  async createManagedBooking(
    user: AuthUser,
    role: string,
    input: {
      customerEmail?: string;
      manualCustomerName?: string;
      manualCustomerPhone?: string;
      tripId: string;
      seatCount: number;
      travelers: Array<{ firstName?: string; lastName?: string; passengerType?: 'ADULT'|'CHILD'|'INFANT'; phone?: string }>;
      paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'PAYMENT_PROOF';
      deductCredit?: boolean;
      notes?: string;
    },
  ) {
    if (role === 'admin') this.admin(user);
    else if (role !== 'organizer') throw new NotFoundException();
    const organizerId =
      user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);

    let customerId: string | undefined;
    if (input.customerEmail?.trim()) {
      const customer = await this.db.user.findUnique({
        where: { normalizedEmail: input.customerEmail.trim().toLowerCase() },
      });
      if (!customer || customer.role !== 'CUSTOMER') {
        throw new BadRequestException(
          'A customer account with this email is required, or leave email blank for a manual participant.',
        );
      }
      customerId = customer.id;
    } else if (!input.manualCustomerName?.trim()) {
      throw new BadRequestException(
        'Provide either a customer email or a manual participant name.',
      );
    }

    if (!input.travelers.length)
      throw new BadRequestException('Add at least one traveler.');

    const booking = await this.db.$transaction(async (tx) => {
      const trip = await tx.trip.findFirst({
        where: { id: input.tripId, ...(organizerId ? { organizerId } : {}) },
        include: { passengerPrices: { where: { isEnabled: true } } },
      });
      if (!trip) throw new NotFoundException('Trip not found.');
      const travelers = input.travelers.map((traveler, index) => {
        const passengerType = traveler.passengerType ?? 'ADULT';
        const rule = this.travelerRule(trip, passengerType);
        const fallbackName = input.manualCustomerName?.trim()?.split(/\s+/) ?? [];
        return {
          firstName: traveler.firstName?.trim() || (index === 0 ? fallbackName[0] || null : null),
          lastName: traveler.lastName?.trim() || (index === 0 ? fallbackName.slice(1).join(' ') || null : null),
          phone: traveler.phone?.trim() || (index === 0 ? input.manualCustomerPhone?.trim() || null : null),
          passengerType,
          unitPrice: rule.price,
          occupiesSeat: rule.occupiesSeat,
        };
      });
      const actualSeats = travelers.filter((t) => t.occupiesSeat).length || input.seatCount;
      const changed = await tx.$executeRaw`
        UPDATE "Trip"
        SET "reservedSeats" = "reservedSeats" + ${actualSeats},
            "status" = CASE WHEN "reservedSeats" + ${actualSeats} = "totalSeats" THEN 'FULL'::"TripStatus" ELSE "status" END
        WHERE "id" = ${trip.id} AND "reservedSeats" + ${actualSeats} <= "totalSeats"
      `;
      if (changed !== 1)
        throw new BadRequestException('Not enough seats are available.');
      const subtotal = travelers.reduce((sum, traveler) => sum.add(traveler.unitPrice), new Prisma.Decimal(0));
      const now = new Date();
      const created = await tx.booking.create({
        data: {
          bookingReference: `TRP-${new Date().getUTCFullYear()}-${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}`,
          source: 'MANUAL',
          customerId: customerId ?? null,
          manualCustomerName: input.manualCustomerName?.trim() || null,
          manualCustomerPhone: input.manualCustomerPhone?.trim() || null,
          tripId: trip.id,
          organizerId: trip.organizerId,
          seatCount: actualSeats,
          unitPrice: trip.pricePerPerson,
          subtotal,
          serviceFee: 0,
          discountAmount: 0,
          totalAmount: subtotal,
          currency: trip.currency,
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
          approvedAt: now,
          confirmedAt: now,
          organizerNotes: input.notes?.trim() || null,
          idempotencyKey: `manual-${randomBytes(12).toString('hex')}`,
          travelers: {
            create: travelers.map((traveler, index) => ({
              ...traveler,
              isPrimary: index === 0,
            })),
          },
          payments: {
            create: {
              amount: subtotal,
              currency: trip.currency,
              method: input.paymentMethod,
              status: 'PAID',
              verifiedAt: now,
              verifiedById: user.sub,
            },
          },
          history: {
            create: {
              newStatus: 'CONFIRMED',
              actorUserId: user.sub,
              reason: 'Manual participant added by agency',
            },
          },
        },
        include: { travelers: true, payments: true },
      });

      if (input.deductCredit !== false) {
        const fee = await this.credit.deductForValidation(
          tx,
          trip.organizerId,
          created.id,
          actualSeats,
          user.sub,
          `Manual participant (${created.bookingReference})`,
        );
        if (fee.gt(0)) {
          await tx.booking.update({
            where: { id: created.id },
            data: { creditDeducted: fee },
          });
        }
      }
      return created;
    });
    await this.audit(user, 'CREATE_MANUAL', 'Booking', booking.id);
    return booking;
  }

  async deleteBooking(user: AuthUser, id: string) {
    const organizerId =
      user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    const result = await this.db.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({
        where: { id, ...(organizerId ? { organizerId } : {}) },
      });
      if (!booking) throw new NotFoundException('Booking not found.');
      if (new Prisma.Decimal(booking.creditDeducted).gt(0)) {
        await this.credit.reverseForBooking(tx, booking, user.sub, 'Booking deleted — credit refunded');
      }
      if (
        !booking.status.startsWith('CANCELLED') &&
        !['EXPIRED', 'REJECTED'].includes(booking.status)
      ) {
        await tx.$executeRaw`
          UPDATE "Trip"
          SET "reservedSeats" = GREATEST("reservedSeats" - ${booking.seatCount}, 0),
              "status" = CASE WHEN "status" = 'FULL' THEN 'PUBLISHED'::"TripStatus" ELSE "status" END
          WHERE "id" = ${booking.tripId}
        `;
      }
      await tx.booking.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          actorUserId: user.sub,
          action: 'DELETE',
          resourceType: 'Booking',
          resourceId: id,
          metadata: { bookingReference: booking.bookingReference },
        },
      });
      return { id };
    });
    return result;
  }

  async decideBooking(user: AuthUser, id: string, input: { decision: 'ACCEPT' | 'REJECT'; reason?: string }) {
    const organizerId = user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    return this.db.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({ where: { id, ...(organizerId ? { organizerId } : {}) } });
      if (!booking) throw new NotFoundException('Booking not found.');
      if (booking.status !== 'PENDING_APPROVAL') throw new BadRequestException('Only pending reservations can be decided.');
      if (input.decision === 'REJECT' && !input.reason?.trim()) throw new BadRequestException('A rejection reason is required.');

      const now = new Date();
      let creditDeducted = new Prisma.Decimal(0);
      if (input.decision === 'ACCEPT') {
        creditDeducted = await this.credit.deductForValidation(
          tx,
          booking.organizerId,
          booking.id,
          booking.seatCount,
          user.sub,
          `Validated booking ${booking.bookingReference}`,
        );
      } else {
        await tx.$executeRaw`UPDATE "Trip" SET "reservedSeats" = GREATEST("reservedSeats" - ${booking.seatCount}, 0), "status" = CASE WHEN "status" = 'FULL' THEN 'PUBLISHED'::"TripStatus" ELSE "status" END WHERE "id" = ${booking.tripId}`;
      }

      const status = input.decision === 'ACCEPT' ? ('CONFIRMED' as const) : ('REJECTED' as const);
      const updated = await tx.booking.update({
        where: { id },
        data: {
          status,
          creditDeducted: input.decision === 'ACCEPT' ? creditDeducted : undefined,
          approvedAt: input.decision === 'ACCEPT' ? now : undefined,
          confirmedAt: input.decision === 'ACCEPT' ? now : undefined,
          rejectedAt: input.decision === 'REJECT' ? now : undefined,
          rejectionReason: input.decision === 'REJECT' ? input.reason?.trim() : undefined,
          approvalDeadline: null,
          history: {
            create: {
              previousStatus: booking.status,
              newStatus: status,
              actorUserId: user.sub,
              reason: input.reason?.trim(),
            },
          },
        },
        include: { travelers: true, payments: true, trip: { include: { translations: true } } },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.sub,
          action: input.decision,
          resourceType: 'Booking',
          resourceId: id,
          metadata: { creditDeducted: creditDeducted.toString() },
        },
      });
      return updated;
    });
  }

  async extendBookingDeadline(
    user: AuthUser,
    id: string,
    input: { hours: number; reason?: string },
  ) {
    const organizerId =
      user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    const booking = await this.db.booking.findFirst({
      where: { id, ...(organizerId ? { organizerId } : {}) },
    });
    if (!booking) throw new NotFoundException('Booking not found.');
    if (booking.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException(
        'Only pending reservations can have their validation deadline extended.',
      );
    }
    const base =
      booking.approvalDeadline && booking.approvalDeadline > new Date()
        ? booking.approvalDeadline
        : new Date();
    const nextDeadline = new Date(base.getTime() + input.hours * 3_600_000);
    const updated = await this.db.booking.update({
      where: { id },
      data: {
        approvalDeadline: nextDeadline,
        history: {
          create: {
            previousStatus: booking.status,
            newStatus: booking.status,
            actorUserId: user.sub,
            reason:
              input.reason?.trim() ||
              `Validation deadline extended by +${input.hours}h`,
          },
        },
      },
      include: { travelers: true, payments: true },
    });
    await this.audit(user, 'EXTEND_DEADLINE', 'Booking', id, {
      hours: input.hours,
      nextDeadline: nextDeadline.toISOString(),
    });
    return updated;
  }

  async tripParticipants(user: AuthUser, tripId: string) {
    const organizerId =
      user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    const trip = await this.db.trip.findFirst({
      where: { id: tripId, ...(organizerId ? { organizerId } : {}) },
      include: {
        translations: true,
        organizer: {
          select: {
            id: true,
            name: true,
            isVerified: true,
            creditBalance: true,
            creditPerValidatedSeat: true,
            creditExempt: true,
            allowNegativeCredit: true,
          },
        },
        passengerPrices: { where: { isEnabled: true } },
      },
    });
    if (!trip) throw new NotFoundException('Trip not found.');
    const bookings = await this.db.booking.findMany({
      where: { tripId },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        customer: {
          select: { id: true, firstName: true, lastName: true, email: true, phone: true },
        },
        travelers: true,
        payments: true,
        history: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });
    return {
      trip,
      creditStatus: this.credit.evaluateCapacity(trip.organizer, 1),
      participants: bookings,
    };
  }

  async addBookingTraveler(user: AuthUser, bookingId: string, input: { firstName?: string; lastName?: string; passengerType?: 'ADULT'|'CHILD'|'INFANT' }) {
    return this.mutateTraveler(user, bookingId, async (tx, booking) => {
      const rule = this.travelerRule(booking.trip, input.passengerType ?? 'ADULT');
      return tx.traveler.create({ data: { bookingId, firstName: input.firstName?.trim() || null, lastName: input.lastName?.trim() || null, passengerType: input.passengerType ?? 'ADULT', unitPrice: rule.price, occupiesSeat: rule.occupiesSeat } });
    });
  }
  async updateBookingTraveler(user: AuthUser, bookingId: string, travelerId: string, input: { firstName?: string; lastName?: string; passengerType?: 'ADULT'|'CHILD'|'INFANT' }) {
    return this.mutateTraveler(user, bookingId, async (tx, booking) => {
      const current = await tx.traveler.findFirst({ where: { id: travelerId, bookingId } });
      if (!current) throw new NotFoundException('Traveler not found.');
      const type = input.passengerType ?? current.passengerType;
      const rule = this.travelerRule(booking.trip, type);
      return tx.traveler.update({ where: { id: travelerId }, data: { firstName: input.firstName === undefined ? undefined : input.firstName.trim() || null, lastName: input.lastName === undefined ? undefined : input.lastName.trim() || null, passengerType: type, unitPrice: rule.price, occupiesSeat: rule.occupiesSeat } });
    });
  }
  async deleteBookingTraveler(user: AuthUser, bookingId: string, travelerId: string) {
    return this.mutateTraveler(user, bookingId, async (tx) => {
      const traveler = await tx.traveler.findFirst({ where: { id: travelerId, bookingId } });
      if (!traveler) throw new NotFoundException('Traveler not found.');
      if (await tx.traveler.count({ where: { bookingId } }) <= 1) throw new BadRequestException('A booking must keep at least one traveler.');
      return tx.traveler.delete({ where: { id: travelerId } });
    });
  }

  async verifyOrganizer(user: AuthUser, id: string, input: { verified: boolean; notes?: string }) {
    this.admin(user);
    const current = await this.db.organizer.findUniqueOrThrow({ where: { id } });
    const now = new Date();
    const shouldApprove = input.verified && current.status === 'PENDING';
    const item = await this.db.organizer.update({
      where: { id },
      data: {
        isVerified: input.verified,
        verifiedAt: input.verified ? now : null,
        verifiedById: input.verified ? user.sub : null,
        verificationNotes: input.notes?.trim() || null,
        ...(shouldApprove
          ? { status: 'APPROVED', approvedAt: now, approvedById: user.sub }
          : {}),
      },
    });
    await this.audit(user, input.verified ? 'VERIFY' : 'UNVERIFY', 'Organizer', id);
    return item;
  }

  private async mutateTraveler<T>(user: AuthUser, bookingId: string, operation: (tx: Prisma.TransactionClient, booking: any) => Promise<T>) {
    const organizerId = user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    return this.db.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({ where: { id: bookingId, ...(organizerId ? { organizerId } : {}) }, include: { trip: { include: { passengerPrices: { where: { isEnabled: true } } } } } });
      if (!booking) throw new NotFoundException('Booking not found.');
      if (['REJECTED','EXPIRED','CANCELLED_BY_CUSTOMER','CANCELLED_BY_ORGANIZER','COMPLETED'].includes(booking.status)) throw new BadRequestException('Travelers cannot be changed for this booking.');
      const result = await operation(tx, booking);
      const travelers = await tx.traveler.findMany({ where: { bookingId } });
      const nextSeats = travelers.filter((traveler) => traveler.occupiesSeat).length;
      const difference = nextSeats - booking.seatCount;
      if (difference > 0) {
        const changed = await tx.trip.updateMany({ where: { id: booking.tripId, reservedSeats: { lte: booking.trip.totalSeats - difference } }, data: { reservedSeats: { increment: difference } } });
        if (changed.count !== 1) throw new BadRequestException('Not enough seats are available.');
      } else if (difference < 0) await tx.trip.update({ where: { id: booking.tripId }, data: { reservedSeats: { decrement: -difference }, status: booking.trip.status === 'FULL' ? 'PUBLISHED' : undefined } });
      const subtotal = travelers.reduce((sum, traveler) => sum.add(traveler.unitPrice ?? booking.unitPrice), new Prisma.Decimal(0));
      await tx.booking.update({ where: { id: bookingId }, data: { seatCount: nextSeats, subtotal, totalAmount: subtotal.add(booking.serviceFee).sub(booking.discountAmount), payments: { updateMany: { where: { status: { not: 'PAID' } }, data: { amount: subtotal.add(booking.serviceFee).sub(booking.discountAmount) } } } } });
      return result;
    });
  }
  private travelerRule(trip: { pricePerPerson: any; passengerPrices: Array<{ passengerType: string; price: any; occupiesSeat: boolean }> }, type: string) {
    const rule = trip.passengerPrices.find((item) => item.passengerType === type);
    if (rule) return rule;
    if (type === 'ADULT') return { price: trip.pricePerPerson, occupiesSeat: true };
    throw new BadRequestException(`${type.toLowerCase()} pricing is not available for this trip.`);
  }

  async updateBooking(
    user: AuthUser,
    id: string,
    input: {
      seatCount?: number;
      organizerNotes?: string;
      status?:
        | 'PENDING_APPROVAL'
        | 'APPROVED'
        | 'REJECTED'
        | 'PENDING_PAYMENT'
        | 'PAYMENT_REVIEW'
        | 'CONFIRMED'
        | 'CANCELLED_BY_ORGANIZER'
        | 'COMPLETED';
    },
  ) {
    const organizerId =
      user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
    const result = await this.db.$transaction(async (tx) => {
      const existing = await tx.booking.findFirst({
        where: { id, ...(organizerId ? { organizerId } : {}) },
        include: { payments: true },
      });
      if (!existing) throw new NotFoundException();
      if (
        input.seatCount !== undefined &&
        input.seatCount !== existing.seatCount
      ) {
        const difference = input.seatCount - existing.seatCount;
        const trip = await tx.trip.findUniqueOrThrow({
          where: { id: existing.tripId },
        });
        if (difference > 0 && trip.reservedSeats + difference > trip.totalSeats)
          throw new BadRequestException('Not enough seats are available.');
        await tx.trip.update({
          where: { id: trip.id },
          data: { reservedSeats: { increment: difference } },
        });
      }
      const confirmed = input.status === 'CONFIRMED';
      const cancelled =
        input.status === 'CANCELLED_BY_ORGANIZER' &&
        !existing.status.startsWith('CANCELLED');
      if (cancelled)
        await tx.trip.update({
          where: { id: existing.tripId },
          data: { reservedSeats: { decrement: existing.seatCount } },
        });
      const item = await tx.booking.update({
        where: { id },
        data: {
          seatCount: input.seatCount,
          organizerNotes: input.organizerNotes,
          status: input.status,
          confirmedAt: confirmed ? new Date() : undefined,
          cancelledAt: cancelled ? new Date() : undefined,
          paymentStatus: confirmed ? 'PAID' : undefined,
          history: input.status
            ? {
                create: {
                  previousStatus: existing.status,
                  newStatus: input.status,
                  actorUserId: user.sub,
                },
              }
            : undefined,
        },
        include: { travelers: true, payments: true },
      });
      if (confirmed)
        await tx.payment.updateMany({
          where: { bookingId: id },
          data: {
            status: 'PAID',
            verifiedAt: new Date(),
            verifiedById: user.sub,
          },
        });
      return item;
    });
    return result;
  }

  async createMember(
    user: AuthUser,
    input: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
    },
  ) {
    const organizerId = await this.organizer(user, true);
    const normalizedEmail = input.email.trim().toLowerCase();
    const member = await this.db.$transaction(async (tx) => {
      const account = await tx.user.create({
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          normalizedEmail,
          passwordHash: await argon2.hash(input.password),
          role: UserRole.ORGANIZER_STAFF,
        },
      });
      return tx.organizerMember.create({
        data: {
          organizerId,
          userId: account.id,
          permissions: ['VIEW_DASHBOARD', 'VIEW_BOOKINGS'],
        },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              status: true,
            },
          },
        },
      });
    });
    await this.audit(user, 'CREATE', 'OrganizerMember', member.id);
    return member;
  }

  async updateCommission(user: AuthUser, id: string, commissionRate: number) {
    this.admin(user);
    const organizer = await this.db.organizer.update({
      where: { id },
      data: { commissionRate },
    });
    await this.audit(user, 'UPDATE_COMMISSION', 'Organizer', id, {
      commissionRate,
    });
    return organizer;
  }

  async updateStatus(
    user: AuthUser,
    resource: string,
    id: string,
    input: { status: string; reason?: string },
  ) {
    if (resource === 'organizers') {
      this.admin(user);
      assertEnum(input.status, OrganizerStatus);
      const item = await this.db.organizer.update({
        where: { id },
        data: {
          status: input.status as OrganizerStatus,
          approvedAt: input.status === 'APPROVED' ? new Date() : undefined,
          approvedById: input.status === 'APPROVED' ? user.sub : undefined,
        },
      });
      await this.audit(user, 'STATUS_CHANGE', 'Organizer', id, input);
      return item;
    }
    if (resource === 'trips') {
      const organizerId =
        user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
      if (organizerId) {
        await this.assertApprovedOrganizer(organizerId);
      }
      assertEnum(input.status, TripStatus);
      const existing = await this.db.trip.findFirst({
        where: { id, ...(organizerId ? { organizerId } : {}) },
      });
      if (!existing) throw new NotFoundException();
      const item = await this.db.trip.update({
        where: { id },
        data: {
          status: input.status as TripStatus,
          publishedAt: input.status === 'PUBLISHED' ? new Date() : undefined,
          cancelledAt: input.status === 'CANCELLED' ? new Date() : undefined,
          cancellationReason:
            input.status === 'CANCELLED' ? input.reason : undefined,
        },
      });
      await this.audit(user, 'STATUS_CHANGE', 'Trip', id, input);
      return item;
    }
    if (resource === 'bookings') {
      const organizerId =
        user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
      assertEnum(input.status, BookingStatus);
      const existing = await this.db.booking.findFirst({
        where: { id, ...(organizerId ? { organizerId } : {}) },
      });
      if (!existing) throw new NotFoundException();
      const confirmed = input.status === 'CONFIRMED';
      const cancelled =
        input.status === 'CANCELLED_BY_ORGANIZER' &&
        !existing.status.startsWith('CANCELLED');
      const item = await this.db.booking.update({
        where: { id },
        data: {
          status: input.status as BookingStatus,
          confirmedAt: confirmed ? new Date() : undefined,
          cancelledAt: cancelled ? new Date() : undefined,
          paymentStatus: confirmed ? 'PAID' : undefined,
          cancellationReason: input.reason,
          history: {
            create: {
              previousStatus: existing.status,
              newStatus: input.status as BookingStatus,
              actorUserId: user.sub,
              reason: input.reason,
            },
          },
        },
      });
      if (confirmed)
        await this.db.payment.updateMany({
          where: { bookingId: id },
          data: {
            status: 'PAID',
            verifiedAt: new Date(),
            verifiedById: user.sub,
          },
        });
      if (cancelled) {
        await this.db.trip.update({
          where: { id: existing.tripId },
          data: { reservedSeats: { decrement: existing.seatCount } },
        });
        if (new Prisma.Decimal(existing.creditDeducted).gt(0)) {
          await this.db.$transaction((tx) =>
            this.credit.reverseForBooking(tx, existing, user.sub, input.reason),
          );
        }
      }
      await this.audit(user, 'STATUS_CHANGE', 'Booking', id, input);
      return item;
    }
    if (resource === 'payments') {
      const organizerId =
        user.role === 'SUPER_ADMIN' ? undefined : await this.organizer(user);
      assertEnum(input.status, PaymentStatus);
      const existing = await this.db.payment.findFirst({
        where: { id, ...(organizerId ? { booking: { organizerId } } : {}) },
      });
      if (!existing) throw new NotFoundException();
      const item = await this.db.payment.update({
        where: { id },
        data: {
          status: input.status as PaymentStatus,
          verifiedAt: ['PAID', 'REJECTED'].includes(input.status)
            ? new Date()
            : undefined,
          verifiedById: user.sub,
          rejectionReason:
            input.status === 'REJECTED' ? input.reason : undefined,
        },
      });
      await this.db.booking.update({
        where: { id: existing.bookingId },
        data: {
          paymentStatus: input.status as PaymentStatus,
          status: input.status === 'PAID' ? 'CONFIRMED' : undefined,
          confirmedAt: input.status === 'PAID' ? new Date() : undefined,
        },
      });
      await this.audit(user, 'STATUS_CHANGE', 'Payment', id, input);
      return item;
    }
    if (resource === 'complaints') {
      this.admin(user);
      assertEnum(input.status, ComplaintStatus);
      const item = await this.db.complaint.update({
        where: { id },
        data: {
          status: input.status as ComplaintStatus,
          resolution: input.reason,
          resolvedAt: input.status === 'RESOLVED' ? new Date() : undefined,
        },
      });
      await this.audit(user, 'STATUS_CHANGE', 'Complaint', id, input);
      return item;
    }
    if (resource === 'categories' || resource === 'destinations') {
      this.admin(user);
      if (!['ACTIVE', 'INACTIVE'].includes(input.status))
        throw new BadRequestException('Unsupported catalog status.');
      const item =
        resource === 'categories'
          ? await this.db.tripCategory.update({
              where: { id },
              data: { isActive: input.status === 'ACTIVE' },
            })
          : await this.db.destination.update({
              where: { id },
              data: { isActive: input.status === 'ACTIVE' },
            });
      await this.audit(
        user,
        'STATUS_CHANGE',
        resource === 'categories' ? 'TripCategory' : 'Destination',
        id,
        input,
      );
      return item;
    }
    if (resource === 'team') {
      const organizerId = await this.organizer(user, true);
      if (!['ACTIVE', 'DISABLED'].includes(input.status))
        throw new BadRequestException('Unsupported member status.');
      const membership = await this.db.organizerMember.findFirst({
        where: { id, organizerId, isOwner: false },
      });
      if (!membership) throw new NotFoundException();
      const item = await this.db.user.update({
        where: { id: membership.userId },
        data: { status: input.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED' },
      });
      await this.audit(user, 'STATUS_CHANGE', 'OrganizerMember', id, input);
      return item;
    }
    throw new NotFoundException('Resource not found.');
  }

  private async adminSection(section: string) {
    switch (section) {
      case 'overview': {
        const [organizers, trips, bookings, revenue, capacity] =
          await Promise.all([
            this.db.organizer.count({
              where: { status: 'APPROVED', deletedAt: null },
            }),
            this.db.trip.count({
              where: { status: 'PUBLISHED', deletedAt: null },
            }),
            this.db.booking.count({ where: { status: 'CONFIRMED' } }),
            this.db.payment.aggregate({
              where: { status: 'PAID' },
              _sum: { amount: true },
            }),
            this.db.trip.aggregate({
              where: { deletedAt: null },
              _sum: { reservedSeats: true, totalSeats: true },
            }),
          ]);
        const occupancy = capacity._sum.totalSeats
          ? Math.round(
              ((capacity._sum.reservedSeats ?? 0) / capacity._sum.totalSeats) *
                100,
            )
          : 0;
        return {
          metrics: {
            organizers,
            trips,
            bookings,
            revenue: `${revenue._sum.amount ?? 0} DZD`,
            occupancy: `${occupancy}%`,
          },
          items: await this.db.auditLog.findMany({
            take: 5,
            orderBy: { createdAt: 'desc' },
          }),
        };
      }
      case 'organizers':
        return {
          items: await this.db.organizer.findMany({
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            include: {
              _count: {
                select: { trips: true, bookings: true, members: true },
              },
            },
          }),
        };
      case 'trips':
        return {
          items: await this.db.trip.findMany({
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            include: {
              organizer: { select: { name: true } },
              translations: true,
              images: { orderBy: { sortOrder: 'asc' } },
            },
          }),
        };
      case 'bookings':
        return { items: await this.bookings() };
      case 'payments':
        return { items: await this.payments() };
      case 'categories':
        return {
          items: await this.db.tripCategory.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
              translations: true,
              _count: { select: { trips: true } },
            },
          }),
        };
      case 'destinations':
        return {
          items: await this.db.destination.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
              translations: true,
              _count: { select: { trips: true } },
            },
          }),
        };
      case 'complaints':
        return {
          items: await this.db.complaint.findMany({
            orderBy: { createdAt: 'desc' },
          }),
        };
      case 'commissions':
        return {
          items: await this.db.organizer.findMany({
            where: { deletedAt: null },
            orderBy: { name: 'asc' },
            select: {
              id: true,
              name: true,
              commissionRate: true,
              updatedAt: true,
              status: true,
            },
          }),
        };
      case 'audit-logs':
        return {
          items: await this.db.auditLog.findMany({
            take: 200,
            orderBy: { createdAt: 'desc' },
          }),
        };
      default:
        throw new NotFoundException('Dashboard section not found.');
    }
  }

  private async organizerSection(organizerId: string, section: string) {
    switch (section) {
      case 'overview': {
        const [organizer, trips, bookings, pendingApprovals, revenue, capacity] =
          await Promise.all([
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
            this.db.trip.count({
              where: { organizerId, status: { in: ['PUBLISHED', 'FULL'] } },
            }),
            this.db.booking.count({
              where: { organizerId, status: 'CONFIRMED' },
            }),
            this.db.booking.count({
              where: { organizerId, status: 'PENDING_APPROVAL' },
            }),
            this.db.payment.aggregate({
              where: { booking: { organizerId }, status: 'PAID' },
              _sum: { amount: true },
            }),
            this.db.trip.aggregate({
              where: { organizerId },
              _sum: { reservedSeats: true, totalSeats: true },
            }),
          ]);
        const occupancy = capacity._sum.totalSeats
          ? Math.round(
              ((capacity._sum.reservedSeats ?? 0) / capacity._sum.totalSeats) *
                100,
            )
          : 0;
        const creditStatus = this.credit.evaluateCapacity(organizer, 1);
        return {
          metrics: {
            trips,
            bookings,
            pendingApprovals,
            creditBalance: `${organizer.creditBalance} DZD`,
            revenue: `${revenue._sum.amount ?? 0} DZD`,
            occupancy: `${occupancy}%`,
          },
          credit: {
            ...organizer,
            creditMode: creditStatus.mode,
            canAcceptBookings: creditStatus.canBook,
            lowCreditAlert: creditStatus.lowCreditAlert,
          },
          items: await this.bookings(organizerId).then((items) =>
            items.slice(0, 8),
          ),
        };
      }
      case 'trips':
        return {
          items: await this.db.trip.findMany({
            where: { organizerId, deletedAt: null },
            orderBy: { createdAt: 'desc' },
            include: { translations: true, images: { orderBy: { sortOrder: 'asc' } } },
          }),
        };
      case 'bookings':
        return { items: await this.bookings(organizerId) };
      case 'travelers':
        return {
          items: await this.db.traveler.findMany({
            where: { booking: { organizerId } },
            orderBy: { createdAt: 'desc' },
            include: {
              booking: {
                select: {
                  bookingReference: true,
                  trip: { select: { translations: true } },
                },
              },
            },
          }),
        };
      case 'payments':
        return { items: await this.payments(organizerId) };
      case 'team':
        return {
          items: await this.db.organizerMember.findMany({
            where: { organizerId },
            orderBy: { createdAt: 'desc' },
            include: {
              user: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  email: true,
                  role: true,
                  status: true,
                },
              },
            },
          }),
        };
      case 'analytics':
        return this.analytics(organizerId);
      case 'settings': {
        const org = await this.db.organizer.findUniqueOrThrow({
          where: { id: organizerId },
          select: {
            id: true,
            name: true,
            slug: true,
            email: true,
            phone: true,
            city: true,
            description: true,
            cancellationPolicy: true,
            status: true,
            isVerified: true,
            creditBalance: true,
            creditPerValidatedSeat: true,
            creditExempt: true,
            allowNegativeCredit: true,
            agencyWilaya: true,
            agencyCity: true,
            agencyAddress: true,
            agencyLatitude: true,
            agencyLongitude: true,
            reservationDecisionHours: true,
            maxTravelersPerBooking: true,
          },
        });
        const creditStatus = this.credit.evaluateCapacity(org, 1);
        return {
          items: [
            {
              ...org,
              creditMode: creditStatus.mode,
              canAcceptBookings: creditStatus.canBook,
              lowCreditAlert: creditStatus.lowCreditAlert,
            },
          ],
        };
      }
      default:
        throw new NotFoundException('Dashboard section not found.');
    }
  }

  async organizerWorkspace(user: AuthUser, organizerId: string) {
    this.admin(user);
    const organizer = await this.db.organizer.findFirst({
      where: { id: organizerId, deletedAt: null },
      include: {
        members: {
          orderBy: [{ isOwner: 'desc' }, { createdAt: 'asc' }],
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                role: true,
                status: true,
                lastLoginAt: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });
    if (!organizer) throw new NotFoundException('Organizer not found.');

    const [trips, bookings, agencyReviews, tripReviews, complaints, creditTransactions] =
      await Promise.all([
        this.db.trip.findMany({
          where: { organizerId, deletedAt: null },
          orderBy: { updatedAt: 'desc' },
          take: 100,
          include: {
            translations: true,
            images: { where: { isCover: true }, take: 1 },
            _count: { select: { bookings: true, reviews: true } },
          },
        }),
        this.db.booking.findMany({
          where: { organizerId },
          orderBy: { updatedAt: 'desc' },
          take: 150,
          include: {
            customer: { select: { firstName: true, lastName: true, email: true } },
            trip: { select: { translations: true, startAt: true, endAt: true } },
            payments: { orderBy: { createdAt: 'desc' } },
            travelers: true,
          },
        }),
        this.db.agencyReview.findMany({
          where: { organizerId },
          orderBy: { createdAt: 'desc' },
          take: 100,
          include: {
            customer: { select: { firstName: true, lastName: true } },
            booking: { select: { bookingReference: true } },
          },
        }),
        this.db.tripReview.findMany({
          where: { trip: { organizerId } },
          orderBy: { createdAt: 'desc' },
          take: 100,
          include: {
            customer: { select: { firstName: true, lastName: true } },
            trip: { select: { translations: true } },
            booking: { select: { bookingReference: true } },
          },
        }),
        this.db.complaint.findMany({
          where: { organizerId },
          orderBy: { updatedAt: 'desc' },
          take: 100,
        }),
        this.db.agencyCreditTransaction.findMany({
          where: { organizerId },
          orderBy: { createdAt: 'desc' },
          take: 250,
          include: { booking: { select: { bookingReference: true } } },
        }),
      ]);

    const resourceIds = [organizerId, ...trips.map((item) => item.id), ...bookings.map((item) => item.id)];
    const activity = await this.db.auditLog.findMany({
      where: { resourceId: { in: resourceIds } },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    const paidRevenue = bookings
      .filter((booking) => booking.paymentStatus === 'PAID')
      .reduce((total, booking) => total + Number(booking.totalAmount), 0);
    const occupied = trips.reduce((total, trip) => total + trip.reservedSeats, 0);
    const capacity = trips.reduce((total, trip) => total + trip.totalSeats, 0);
    const allRatings = [...agencyReviews, ...tripReviews].map((review) => review.rating);
    const creditStatus = this.credit.evaluateCapacity(organizer, 1);

    return {
      organizer,
      metrics: {
        trips: trips.length,
        bookings: bookings.length,
        paidRevenue,
        occupancy: capacity ? Math.round((occupied / capacity) * 100) : 0,
        averageRating: allRatings.length
          ? Number((allRatings.reduce((total, rating) => total + rating, 0) / allRatings.length).toFixed(1))
          : 0,
        reviewCount: allRatings.length,
      },
      credit: {
        creditBalance: organizer.creditBalance,
        creditPerValidatedSeat: organizer.creditPerValidatedSeat,
        creditExempt: organizer.creditExempt,
        allowNegativeCredit: organizer.allowNegativeCredit,
        creditMode: creditStatus.mode,
        canAcceptBookings: creditStatus.canBook,
        lowCreditAlert: creditStatus.lowCreditAlert,
      },
      trips,
      bookings,
      reviews: { agency: agencyReviews, trips: tripReviews },
      complaints,
      creditTransactions,
      activity,
    };
  }

  private bookings(organizerId?: string) {
    return this.db.booking.findMany({
      where: organizerId ? { organizerId } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { firstName: true, lastName: true, email: true } },
        trip: { select: { translations: true } },
        payments: true,
        travelers: true,
      },
    });
  }
  private payments(organizerId?: string) {
    return this.db.payment.findMany({
      where: organizerId ? { booking: { organizerId } } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        booking: {
          select: {
            bookingReference: true,
            customer: { select: { firstName: true, lastName: true } },
            organizer: { select: { name: true } },
          },
        },
      },
    });
  }
  private async analytics(organizerId: string) {
    const [trips, bookings, revenue] = await Promise.all([
      this.db.trip.count({ where: { organizerId } }),
      this.db.booking.count({ where: { organizerId } }),
      this.db.payment.aggregate({
        where: { status: 'PAID', booking: { organizerId } },
        _sum: { amount: true },
      }),
    ]);
    return {
      metrics: { trips, bookings, revenue: revenue._sum.amount ?? 0 },
      items: await this.db.trip.findMany({
        where: { organizerId },
        include: { translations: true, _count: { select: { bookings: true } } },
        orderBy: { startAt: 'desc' },
      }),
    };
  }
  private admin(user: AuthUser) {
    if (user.role !== 'SUPER_ADMIN')
      throw new ForbiddenException('Super-admin access is required.');
  }
  private async assertApprovedOrganizer(organizerId: string) {
    const org = await this.db.organizer.findUnique({
      where: { id: organizerId },
      select: { status: true },
    });
    if (!org || org.status !== 'APPROVED') {
      throw new ForbiddenException(
        'Your agency account is awaiting admin validation. Only validated agencies can create or publish trips.',
      );
    }
  }
  private async organizer(user: AuthUser, owner = false) {
    if (!['ORGANIZER_ADMIN', 'ORGANIZER_STAFF'].includes(user.role))
      throw new ForbiddenException('Organizer access is required.');
    const membership = await this.db.organizerMember.findFirst({
      where: { userId: user.sub, ...(owner ? { isOwner: true } : {}) },
    });
    if (!membership)
      throw new ForbiddenException('Organizer membership is required.');
    return membership.organizerId;
  }
  private audit(
    user: AuthUser,
    action: string,
    resourceType: string,
    resourceId?: string,
    metadata?: object,
  ) {
    return this.db.auditLog.create({
      data: {
        actorUserId: user.sub,
        action,
        resourceType,
        resourceId,
        metadata,
      },
    });
  }
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
function normalize(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .trim()
    .toLowerCase();
}
function validDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime()))
    throw new BadRequestException('A valid date is required.');
  return date;
}
function tripStart(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))
    throw new BadRequestException(
      'A valid departure date and time are required.',
    );
  return validDate(`${date}T${time}:00+01:00`);
}
function validImageSignature(buffer: Buffer, mime: string) {
  if (mime === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === 'image/png') return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
}
function assertEnum(value: string, values: object): void {
  if (!Object.values(values).includes(value))
    throw new BadRequestException(`Unsupported status: ${value}`);
}

import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { DashboardService } from './dashboard.service.js';

describe('DashboardService authorization', () => {
  const db = {
    organizerMember: { findFirst: jest.fn() },
    organizer: { findMany: jest.fn(), findUnique: jest.fn() },
  };
  const storage = {};
  const credit = { evaluateCapacity: jest.fn() };
  const auth = {};
  const service = new DashboardService(db as never, storage as never, credit as never, auth as never);

  beforeEach(() => jest.clearAllMocks());

  it('blocks PENDING unvalidated agencies from creating trips', async () => {
    db.organizerMember.findFirst.mockResolvedValue({ organizerId: 'org-pending' });
    db.organizer.findUnique.mockResolvedValue({ status: 'PENDING' });
    await expect(
      service.createTrip(
        { sub: 'owner-1', role: 'ORGANIZER_ADMIN' },
        {
          titleAr: 'رحلة',
          titleEn: 'Trip',
          descriptionAr: 'وصف',
          descriptionEn: 'Desc',
          slug: 'test-trip',
          departureWilaya: 'Algiers',
          departureCity: 'Algiers',
          destinationWilaya: 'Djanet',
          destinationCity: 'Djanet',
          departureAddress: 'Centre',
          departureLatitude: 36.75,
          departureLongitude: 3.05,
          departureDate: '2027-06-10',
          departureTime: '08:00',
          durationDays: 3,
          durationNights: 2,
          bookingDeadline: '2027-06-08T12:00:00Z',
          pricePerPerson: 15000,
          totalSeats: 20,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects organizer users from admin sections', async () => {
    await expect(service.section({ sub: 'user-1', role: 'ORGANIZER_ADMIN' }, 'admin', 'organizers')).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.organizer.findMany).not.toHaveBeenCalled();
  });

  it('rejects users without an organizer membership', async () => {
    db.organizerMember.findFirst.mockResolvedValue(null);
    await expect(service.section({ sub: 'user-1', role: 'ORGANIZER_STAFF' }, 'organizer', 'trips')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects unknown dashboard roles', async () => {
    await expect(service.section({ sub: 'admin-1', role: 'SUPER_ADMIN' }, 'unknown', 'trips')).rejects.toBeInstanceOf(NotFoundException);
  });
});

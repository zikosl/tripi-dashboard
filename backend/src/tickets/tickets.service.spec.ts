import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { TicketsService } from './tickets.service.js';

describe('TicketsService', () => {
  const db = {
    organizerMember: { findFirst: jest.fn() },
    supportTicket: {
      findMany: jest.fn(),
      groupBy: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new TicketsService(db as never);

  beforeEach(() => jest.clearAllMocks());

  it('rejects ticket creation from users without organizer membership', async () => {
    db.organizerMember.findFirst.mockResolvedValue(null);
    await expect(
      service.create(
        { sub: 'user-1', role: 'ORGANIZER_ADMIN' },
        { subject: 'Validate agency', message: 'Please validate our account' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects short ticket subject', async () => {
    db.organizerMember.findFirst.mockResolvedValue({ organizerId: 'org-1' });
    await expect(
      service.create(
        { sub: 'user-1', role: 'ORGANIZER_ADMIN' },
        { subject: 'Hi', message: 'Please validate our account' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents non-admin from setting IN_PROGRESS status', async () => {
    db.organizerMember.findFirst.mockResolvedValue({ organizerId: 'org-1' });
    db.supportTicket.findFirst.mockResolvedValue({ id: 't-1', status: 'OPEN' });
    await expect(
      service.updateStatus(
        { sub: 'user-1', role: 'ORGANIZER_ADMIN' },
        't-1',
        { status: 'IN_PROGRESS' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

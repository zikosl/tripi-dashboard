import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreditService } from './credit.service.js';

describe('CreditService capacity rules', () => {
  const db = {} as never;
  const service = new CreditService(db);

  it('allows bookings in FREE mode even with zero credit', () => {
    const result = service.evaluateCapacity(
      {
        id: 'org-1',
        creditBalance: new Prisma.Decimal(0),
        creditPerValidatedSeat: new Prisma.Decimal(500),
        creditExempt: true,
        allowNegativeCredit: false,
      },
      3,
    );
    expect(result.canBook).toBe(true);
    expect(result.lowCreditAlert).toBe(false);
    expect(result.mode).toBe('FREE');
  });

  it('blocks bookings in PREPAID mode when credit is insufficient', () => {
    const result = service.evaluateCapacity(
      {
        id: 'org-2',
        creditBalance: new Prisma.Decimal(400),
        creditPerValidatedSeat: new Prisma.Decimal(500),
        creditExempt: false,
        allowNegativeCredit: false,
      },
      1,
    );
    expect(result.canBook).toBe(false);
    expect(result.lowCreditAlert).toBe(true);
    expect(result.mode).toBe('PREPAID');
  });

  it('allows bookings in ALLOW_NEGATIVE mode below zero while raising alert', () => {
    const result = service.evaluateCapacity(
      {
        id: 'org-3',
        creditBalance: new Prisma.Decimal(-200),
        creditPerValidatedSeat: new Prisma.Decimal(500),
        creditExempt: false,
        allowNegativeCredit: true,
      },
      2,
    );
    expect(result.canBook).toBe(true);
    expect(result.lowCreditAlert).toBe(true);
    expect(result.mode).toBe('ALLOW_NEGATIVE');
  });

  it('throws on zero top-up amount', async () => {
    await expect(
      service.topUp({ sub: 'admin-1', role: 'SUPER_ADMIN' }, 'org-1', { amount: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

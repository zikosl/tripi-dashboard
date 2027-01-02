import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { AuthUser } from '../common/auth.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class TicketsService {
  constructor(private readonly db: PrismaService) {}

  async list(
    user: AuthUser,
    filters: { status?: string; category?: string; organizerId?: string } = {},
  ) {
    const scopedOrganizerId =
      user.role === 'SUPER_ADMIN'
        ? filters.organizerId || undefined
        : await this.organizerScope(user);

    const statusFilter =
      filters.status &&
      Object.values(TicketStatus).includes(filters.status as TicketStatus)
        ? (filters.status as TicketStatus)
        : undefined;

    const categoryFilter =
      filters.category &&
      Object.values(TicketCategory).includes(filters.category as TicketCategory)
        ? (filters.category as TicketCategory)
        : undefined;

    const baseWhere: Prisma.SupportTicketWhereInput = {
      ...(scopedOrganizerId ? { organizerId: scopedOrganizerId } : {}),
    };

    const where: Prisma.SupportTicketWhereInput = {
      ...baseWhere,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(categoryFilter ? { category: categoryFilter } : {}),
    };

    const [items, grouped] = await Promise.all([
      this.db.supportTicket.findMany({
        where,
        orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
        take: 150,
        include: {
          organizer: {
            select: {
              id: true,
              name: true,
              slug: true,
              status: true,
              isVerified: true,
            },
          },
          createdBy: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              body: true,
              senderRole: true,
              createdAt: true,
            },
          },
          _count: { select: { messages: true } },
        },
      }),
      this.db.supportTicket.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const countFor = (st: TicketStatus) =>
      grouped.find((g) => g.status === st)?._count._all ?? 0;
    const total = grouped.reduce((sum, g) => sum + g._count._all, 0);

    return {
      items,
      counts: {
        total,
        open: countFor('OPEN'),
        inProgress: countFor('IN_PROGRESS'),
        waitingOnAgency: countFor('WAITING_ON_AGENCY'),
        resolved: countFor('RESOLVED') + countFor('CLOSED'),
      },
    };
  }

  async get(user: AuthUser, id: string) {
    const scopedOrganizerId =
      user.role === 'SUPER_ADMIN' ? undefined : await this.organizerScope(user);

    const ticket = await this.db.supportTicket.findFirst({
      where: {
        id,
        ...(scopedOrganizerId ? { organizerId: scopedOrganizerId } : {}),
      },
      include: {
        organizer: {
          select: {
            id: true,
            name: true,
            slug: true,
            email: true,
            phone: true,
            city: true,
            status: true,
            isVerified: true,
            creditBalance: true,
            creditPerValidatedSeat: true,
            creditExempt: true,
            allowNegativeCredit: true,
          },
        },
        createdBy: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                role: true,
              },
            },
          },
        },
      },
    });

    if (!ticket) throw new NotFoundException('Support ticket not found.');
    return ticket;
  }

  async create(
    user: AuthUser,
    input: {
      subject: string;
      category?: TicketCategory;
      priority?: TicketPriority;
      message: string;
    },
  ) {
    const organizerId = await this.organizerScope(user);
    const subject = input.subject.trim();
    const body = input.message.trim();
    if (subject.length < 3) {
      throw new BadRequestException('Subject must be at least 3 characters.');
    }
    if (body.length < 3) {
      throw new BadRequestException('Message must be at least 3 characters.');
    }

    const now = new Date();
    const reference = `TKT-${now.getUTCFullYear()}-${randomBytes(4)
      .toString('hex')
      .slice(0, 6)
      .toUpperCase()}`;

    const ticket = await this.db.$transaction(async (tx) => {
      const created = await tx.supportTicket.create({
        data: {
          reference,
          organizerId,
          createdById: user.sub,
          subject,
          category: input.category ?? 'OTHER',
          priority: input.priority ?? 'NORMAL',
          status: 'OPEN',
          lastMessageAt: now,
          messages: {
            create: {
              senderId: user.sub,
              senderRole: user.role as UserRole,
              body,
            },
          },
        },
        include: {
          organizer: { select: { id: true, name: true, status: true } },
          messages: true,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.sub,
          action: 'CREATE_TICKET',
          resourceType: 'SupportTicket',
          resourceId: created.id,
          metadata: { reference, category: created.category },
        },
      });
      return created;
    });

    return ticket;
  }

  async reply(user: AuthUser, id: string, input: { body: string }) {
    const body = input.body.trim();
    if (!body) throw new BadRequestException('Reply message cannot be empty.');

    const isAdmin = user.role === 'SUPER_ADMIN';
    const scopedOrganizerId = isAdmin
      ? undefined
      : await this.organizerScope(user);

    const existing = await this.db.supportTicket.findFirst({
      where: {
        id,
        ...(scopedOrganizerId ? { organizerId: scopedOrganizerId } : {}),
      },
    });
    if (!existing) throw new NotFoundException('Support ticket not found.');
    if (existing.status === 'CLOSED' && !isAdmin) {
      throw new BadRequestException('This ticket is closed. Open a new ticket if needed.');
    }

    const nextStatus: TicketStatus = isAdmin
      ? existing.status === 'RESOLVED' || existing.status === 'CLOSED'
        ? 'IN_PROGRESS'
        : 'WAITING_ON_AGENCY'
      : 'OPEN';

    const now = new Date();
    await this.db.$transaction([
      this.db.supportTicketMessage.create({
        data: {
          ticketId: id,
          senderId: user.sub,
          senderRole: user.role as UserRole,
          body,
        },
      }),
      this.db.supportTicket.update({
        where: { id },
        data: {
          status: nextStatus,
          lastMessageAt: now,
          resolvedAt: nextStatus === 'OPEN' || nextStatus === 'IN_PROGRESS' ? null : existing.resolvedAt,
        },
      }),
    ]);

    return this.get(user, id);
  }

  async updateStatus(
    user: AuthUser,
    id: string,
    input: { status: TicketStatus },
  ) {
    if (!Object.values(TicketStatus).includes(input.status)) {
      throw new BadRequestException('Invalid ticket status.');
    }
    const isAdmin = user.role === 'SUPER_ADMIN';
    const scopedOrganizerId = isAdmin
      ? undefined
      : await this.organizerScope(user);

    const existing = await this.db.supportTicket.findFirst({
      where: {
        id,
        ...(scopedOrganizerId ? { organizerId: scopedOrganizerId } : {}),
      },
    });
    if (!existing) throw new NotFoundException('Support ticket not found.');

    if (!isAdmin && !['OPEN', 'RESOLVED', 'CLOSED'].includes(input.status)) {
      throw new ForbiddenException('You cannot set this ticket status.');
    }

    const updated = await this.db.supportTicket.update({
      where: { id },
      data: {
        status: input.status,
        resolvedAt: ['RESOLVED', 'CLOSED'].includes(input.status)
          ? new Date()
          : null,
      },
    });

    await this.db.auditLog.create({
      data: {
        actorUserId: user.sub,
        action: 'TICKET_STATUS_CHANGE',
        resourceType: 'SupportTicket',
        resourceId: id,
        metadata: { previous: existing.status, next: input.status },
      },
    });

    return updated;
  }

  private async organizerScope(user: AuthUser) {
    if (!['ORGANIZER_ADMIN', 'ORGANIZER_STAFF'].includes(user.role)) {
      throw new ForbiddenException('Agency membership is required.');
    }
    const member = await this.db.organizerMember.findFirst({
      where: { userId: user.sub },
      select: { organizerId: true },
    });
    if (!member) throw new ForbiddenException('Agency membership is required.');
    return member.organizerId;
  }
}

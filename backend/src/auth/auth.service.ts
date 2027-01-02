import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import {
  createHash,
  createPublicKey,
  createVerify,
  randomBytes,
  randomInt,
  timingSafeEqual,
  type JsonWebKey,
} from 'node:crypto';
import type { Request } from 'express';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const OTP_TTL_MS = 10 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_COOLDOWN_MS = 45_000;

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  async register(
    input: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      password: string;
    },
    request: Request,
  ) {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (await this.db.user.findUnique({ where: { normalizedEmail } })) {
      throw new ConflictException('An account with this email already exists.');
    }
    const localPhone = input.phone.replace(/\D/g, '');
    const normalizedPhone = `+213${localPhone.slice(1)}`;
    if (await this.db.user.findFirst({ where: { normalizedPhone } })) {
      throw new ConflictException(
        'An account with this phone number already exists.',
      );
    }
    const user = await this.db.user.create({
      data: {
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        email: input.email.trim(),
        normalizedEmail,
        phone: localPhone,
        normalizedPhone,
        passwordHash: await argon2.hash(input.password),
      },
    });
    return this.createSession(user, request);
  }

  async login(input: { email: string; password: string }, request: Request) {
    const user = await this.db.user.findUnique({
      where: { normalizedEmail: input.email.trim().toLowerCase() },
    });
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      !(await argon2.verify(user.passwordHash, input.password))
    ) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (user.role === 'CUSTOMER') {
      throw new ForbiddenException(
        'Customer accounts must sign in through the Tripi mobile app.',
      );
    }
    await this.db.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    return this.createSession(user, request);
  }

  async issueOtp(email: string, localeHeader?: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const recent = await this.db.emailOtp.findFirst({
      where: {
        normalizedEmail,
        createdAt: { gt: new Date(Date.now() - OTP_COOLDOWN_MS) },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (recent) {
      throw new BadRequestException(
        'Please wait a few seconds before requesting a new code.',
      );
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const codeHash = this.hashOtp(normalizedEmail, code);

    await this.db.emailOtp.updateMany({
      where: { normalizedEmail, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await this.db.emailOtp.create({
      data: {
        normalizedEmail,
        codeHash,
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    const locale: 'ar' | 'en' = localeHeader?.toLowerCase().startsWith('ar')
      ? 'ar'
      : 'en';
    await this.mail.sendOtpEmail(email.trim(), code, locale);

    return { sent: true, expiresInSeconds: OTP_TTL_MS / 1000 };
  }

  async consumeOtp(email: string, code: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const otp = await this.db.emailOtp.findFirst({
      where: {
        normalizedEmail,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new UnauthorizedException('Invalid or expired verification code.');
    }

    const expected = Buffer.from(otp.codeHash, 'hex');
    const actual = Buffer.from(
      this.hashOtp(normalizedEmail, code.trim()),
      'hex',
    );
    const valid =
      expected.length === actual.length && timingSafeEqual(expected, actual);

    if (!valid) {
      await this.db.emailOtp.update({
        where: { id: otp.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid verification code.');
    }

    await this.db.emailOtp.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    });

    return normalizedEmail;
  }

  async requestOtp(email: string, localeHeader?: string) {
    return this.issueOtp(email, localeHeader);
  }

  private assertCustomerAppRole(role: string) {
    if (role === 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Admin accounts must sign in through the Tripi Dashboard (https://tripi.openzey.com).',
      );
    }
    if (role === 'ORGANIZER_ADMIN' || role === 'ORGANIZER_STAFF') {
      throw new ForbiddenException(
        'Agency accounts must sign in through the Tripi Dashboard (https://tripi.openzey.com).',
      );
    }
  }

  async verifyOtp(input: { email: string; code: string }, request: Request) {
    const normalizedEmail = await this.consumeOtp(input.email, input.code);

    const user = await this.db.user.findUnique({ where: { normalizedEmail } });
    if (user) {
      if (user.status !== 'ACTIVE') {
        throw new UnauthorizedException('This account is not active.');
      }
      this.assertCustomerAppRole(user.role);
      await this.db.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        },
      });
      const tokens = await this.createSession(user, request);
      return {
        needsProfile: false as const,
        ...tokens,
        hasPhone: Boolean(user.phone),
      };
    }

    const onboardingToken = await this.jwt.signAsync(
      { email: normalizedEmail, purpose: 'otp_onboarding' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '15m' },
    );
    return { needsProfile: true as const, onboardingToken };
  }

  async completeOtpProfile(
    input: { onboardingToken: string; fullName: string; phone: string },
    request: Request,
  ) {
    let claims: { email: string; purpose?: string };
    try {
      claims = await this.jwt.verifyAsync(input.onboardingToken, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      throw new UnauthorizedException(
        'Verification session expired. Please try again.',
      );
    }
    if (claims.purpose !== 'otp_onboarding' || !claims.email) {
      throw new UnauthorizedException('Invalid onboarding token.');
    }

    const normalizedEmail = claims.email.trim().toLowerCase();
    const parts = input.fullName.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      throw new BadRequestException('Full name is required.');
    }
    const firstName = parts[0]!;
    const lastName = parts.slice(1).join(' ') || '-';

    const localPhone = input.phone.replace(/\D/g, '');
    if (!/^0[567]\d{8}$/.test(localPhone)) {
      throw new BadRequestException(
        'Phone must be a valid Algerian mobile number.',
      );
    }
    const normalizedPhone = `+213${localPhone.slice(1)}`;
    if (await this.db.user.findFirst({ where: { normalizedPhone } })) {
      throw new ConflictException(
        'An account with this phone number already exists.',
      );
    }

    const existing = await this.db.user.findUnique({
      where: { normalizedEmail },
    });
    if (existing) {
      const tokens = await this.createSession(existing, request);
      return { ...tokens, hasPhone: Boolean(existing.phone) };
    }

    const randomPassword = randomBytes(24).toString('base64url');
    const user = await this.db.user.create({
      data: {
        firstName,
        lastName,
        email: normalizedEmail,
        normalizedEmail,
        phone: localPhone,
        normalizedPhone,
        emailVerifiedAt: new Date(),
        lastLoginAt: new Date(),
        passwordHash: await argon2.hash(randomPassword),
        role: 'CUSTOMER',
        status: 'ACTIVE',
      },
    });

    const tokens = await this.createSession(user, request);
    return { ...tokens, hasPhone: Boolean(user.phone) };
  }

  // === Social OAuth (Google & Apple ID Token Verification) ===
  private jwksCache = new Map<string, { expiresAt: number; keys: Array<JsonWebKey & { kid?: string }> }>();

  private async getJwksKeys(url: string) {
    const cached = this.jwksCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.keys;
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      throw new ServiceUnavailableException('Could not fetch identity provider keys.');
    }
    const data = (await res.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
    const keys = data.keys ?? [];
    this.jwksCache.set(url, { expiresAt: Date.now() + 60 * 60 * 1000, keys });
    return keys;
  }

  private async verifyExternalIdToken(
    token: string,
    options: {
      jwksUrl: string;
      allowedIssuers: string[];
      allowedAudiences: string[];
      providerLabel: string;
    },
  ): Promise<Record<string, unknown>> {
    const segments = token.split('.');
    if (segments.length !== 3) {
      throw new UnauthorizedException(`Invalid ${options.providerLabel} token.`);
    }
    const [headerB64, payloadB64, signatureB64] = segments as [string, string, string];
    let header: { kid?: string; alg?: string };
    let payload: Record<string, unknown>;
    try {
      header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
      payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    } catch {
      throw new UnauthorizedException(`Malformed ${options.providerLabel} token.`);
    }
    if (header.alg !== 'RS256' || !header.kid) {
      throw new UnauthorizedException(`Unsupported ${options.providerLabel} token algorithm.`);
    }

    const keys = await this.getJwksKeys(options.jwksUrl);
    const matchingKey = keys.find((k) => k.kid === header.kid);
    if (!matchingKey) {
      throw new UnauthorizedException(`${options.providerLabel} signing key not found.`);
    }

    const publicKey = createPublicKey({ key: matchingKey, format: 'jwk' });
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureValid = verifier.verify(
      publicKey,
      Buffer.from(signatureB64, 'base64url'),
    );
    if (!signatureValid) {
      throw new UnauthorizedException(`Invalid ${options.providerLabel} token signature.`);
    }

    const iss = String(payload.iss ?? '');
    if (!options.allowedIssuers.includes(iss)) {
      throw new UnauthorizedException(`Invalid ${options.providerLabel} token issuer.`);
    }
    const aud = payload.aud;
    const audiences = Array.isArray(aud) ? aud.map(String) : [String(aud ?? '')];
    if (!audiences.some((a) => options.allowedAudiences.includes(a))) {
      throw new UnauthorizedException(`Invalid ${options.providerLabel} token audience.`);
    }
    const exp = Number(payload.exp ?? 0);
    if (!Number.isFinite(exp) || exp * 1000 < Date.now()) {
      throw new UnauthorizedException(`${options.providerLabel} token has expired.`);
    }
    return payload;
  }

  private async finishSocialLogin(
    email: string,
    suggestedName: string | undefined,
    request: Request,
  ) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.db.user.findUnique({ where: { normalizedEmail } });
    if (user) {
      if (user.status !== 'ACTIVE') {
        throw new UnauthorizedException('This account is not active.');
      }
      this.assertCustomerAppRole(user.role);
      await this.db.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        },
      });
      const tokens = await this.createSession(user, request);
      return {
        needsProfile: false as const,
        ...tokens,
        hasPhone: Boolean(user.phone),
      };
    }

    const onboardingToken = await this.jwt.signAsync(
      { email: normalizedEmail, purpose: 'otp_onboarding' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '15m' },
    );
    return {
      needsProfile: true as const,
      onboardingToken,
      suggestedName: suggestedName?.trim() || undefined,
    };
  }

  async signInWithGoogle(idToken: string, request: Request) {
    const allowedAudiences = (process.env.GOOGLE_CLIENT_IDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!allowedAudiences.length) {
      throw new ServiceUnavailableException(
        'Google sign-in is not configured on this server (missing GOOGLE_CLIENT_IDS).',
      );
    }
    const payload = await this.verifyExternalIdToken(idToken, {
      jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
      allowedIssuers: ['https://accounts.google.com', 'accounts.google.com'],
      allowedAudiences,
      providerLabel: 'Google',
    });
    const email = typeof payload.email === 'string' ? payload.email : '';
    const emailVerified =
      payload.email_verified === true || payload.email_verified === 'true';
    if (!email || !emailVerified) {
      throw new UnauthorizedException('Google account email is not verified.');
    }
    const suggestedName = typeof payload.name === 'string' ? payload.name : undefined;
    return this.finishSocialLogin(email, suggestedName, request);
  }

  async signInWithApple(
    identityToken: string,
    fullName: string | undefined,
    request: Request,
  ) {
    const allowedAudiences = (process.env.APPLE_CLIENT_IDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!allowedAudiences.length) {
      throw new ServiceUnavailableException(
        'Apple sign-in is not configured on this server (missing APPLE_CLIENT_IDS).',
      );
    }
    const payload = await this.verifyExternalIdToken(identityToken, {
      jwksUrl: 'https://appleid.apple.com/auth/keys',
      allowedIssuers: ['https://appleid.apple.com'],
      allowedAudiences,
      providerLabel: 'Apple',
    });
    const email = typeof payload.email === 'string' ? payload.email : '';
    if (!email) {
      throw new UnauthorizedException(
        'Apple did not share an email address for this account.',
      );
    }
    return this.finishSocialLogin(email, fullName, request);
  }

  // === Agency Self-Registration with Mandatory Email OTP ===
  async requestAgencyRegistrationOtp(email: string, localeHeader?: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await this.db.user.findUnique({
      where: { normalizedEmail },
    });
    if (existing) {
      throw new ConflictException(
        'An account with this email already exists. Please sign in instead.',
      );
    }
    return this.issueOtp(email, localeHeader);
  }

  async verifyAgencyRegistrationOtp(input: { email: string; code: string }) {
    const normalizedEmail = await this.consumeOtp(input.email, input.code);
    const existing = await this.db.user.findUnique({
      where: { normalizedEmail },
    });
    if (existing) {
      throw new ConflictException(
        'An account with this email already exists. Please sign in instead.',
      );
    }
    const registrationToken = await this.jwt.signAsync(
      { email: normalizedEmail, purpose: 'agency_registration' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '20m' },
    );
    return { verified: true, registrationToken };
  }

  async completeAgencyRegistration(
    input: {
      registrationToken: string;
      agencyName: string;
      agencyPhone: string;
      agencyWilaya?: string;
      agencyCity?: string;
      agencyAddress?: string;
      description?: string;
      ownerFirstName: string;
      ownerLastName: string;
      ownerPassword: string;
    },
    request: Request,
  ) {
    let claims: { email: string; purpose?: string };
    try {
      claims = await this.jwt.verifyAsync(input.registrationToken, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      throw new UnauthorizedException(
        'Email verification session expired. Please verify your email again.',
      );
    }
    if (claims.purpose !== 'agency_registration' || !claims.email) {
      throw new UnauthorizedException('Invalid registration token.');
    }

    const normalizedEmail = claims.email.trim().toLowerCase();
    if (await this.db.user.findUnique({ where: { normalizedEmail } })) {
      throw new ConflictException('An account with this email already exists.');
    }

    const localPhone = input.agencyPhone.replace(/\D/g, '');
    if (!/^0[567]\d{8}$/.test(localPhone)) {
      throw new BadRequestException(
        'Phone must be a valid Algerian mobile number.',
      );
    }
    const normalizedPhone = `+213${localPhone.slice(1)}`;
    if (await this.db.user.findFirst({ where: { normalizedPhone } })) {
      throw new ConflictException(
        'An account with this phone number already exists.',
      );
    }

    const baseSlug =
      input.agencyName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'agency';
    const existingSlug = await this.db.organizer.findUnique({
      where: { slug: baseSlug },
    });
    const slug = existingSlug
      ? `${baseSlug}-${randomBytes(3).toString('hex')}`
      : baseSlug;

    const passwordHash = await argon2.hash(input.ownerPassword);
    const now = new Date();

    const { owner, organizer } = await this.db.$transaction(async (tx) => {
      const createdOrganizer = await tx.organizer.create({
        data: {
          name: input.agencyName.trim(),
          slug,
          email: normalizedEmail,
          phone: localPhone,
          city: input.agencyCity?.trim() || input.agencyWilaya?.trim() || null,
          agencyWilaya: input.agencyWilaya?.trim() || null,
          agencyCity: input.agencyCity?.trim() || null,
          agencyAddress: input.agencyAddress?.trim() || null,
          description: input.description?.trim() || null,
          status: 'PENDING',
          isVerified: false,
        },
      });
      const createdOwner = await tx.user.create({
        data: {
          firstName: input.ownerFirstName.trim(),
          lastName: input.ownerLastName.trim(),
          email: normalizedEmail,
          normalizedEmail,
          phone: localPhone,
          normalizedPhone,
          passwordHash,
          emailVerifiedAt: now,
          lastLoginAt: now,
          role: 'ORGANIZER_ADMIN',
          status: 'ACTIVE',
        },
      });
      await tx.organizerMember.create({
        data: {
          organizerId: createdOrganizer.id,
          userId: createdOwner.id,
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
      await tx.auditLog.create({
        data: {
          actorUserId: createdOwner.id,
          action: 'AGENCY_SELF_REGISTER',
          resourceType: 'Organizer',
          resourceId: createdOrganizer.id,
          metadata: { slug, email: normalizedEmail },
        },
      });
      return { owner: createdOwner, organizer: createdOrganizer };
    });

    const tokens = await this.createSession(owner, request);
    return {
      ...tokens,
      organizer: {
        id: organizer.id,
        name: organizer.name,
        status: organizer.status,
      },
    };
  }

  // === Mandatory OTP for Profile Email Edits ===
  async requestEmailChangeOtp(
    userId: string,
    newEmail: string,
    localeHeader?: string,
  ) {
    const normalizedEmail = newEmail.trim().toLowerCase();
    const current = await this.db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { normalizedEmail: true },
    });
    if (current.normalizedEmail === normalizedEmail) {
      throw new BadRequestException('This is already your current email address.');
    }
    const conflict = await this.db.user.findUnique({
      where: { normalizedEmail },
    });
    if (conflict) {
      throw new ConflictException(
        'Another account is already using this email address.',
      );
    }
    return this.issueOtp(newEmail, localeHeader);
  }

  async confirmEmailChangeOtp(
    userId: string,
    input: { newEmail: string; code: string },
  ) {
    const normalizedEmail = await this.consumeOtp(input.newEmail, input.code);
    const conflict = await this.db.user.findUnique({
      where: { normalizedEmail },
    });
    if (conflict && conflict.id !== userId) {
      throw new ConflictException(
        'Another account is already using this email address.',
      );
    }

    const updated = await this.db.user.update({
      where: { id: userId },
      data: {
        email: input.newEmail.trim(),
        normalizedEmail,
        emailVerifiedAt: new Date(),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        locale: true,
      },
    });

    await this.db.auditLog.create({
      data: {
        actorUserId: userId,
        action: 'UPDATE_USER_EMAIL',
        resourceType: 'User',
        resourceId: userId,
        metadata: { newEmail: normalizedEmail },
      },
    });

    return updated;
  }

  async updatePassword(
    userId: string,
    input: { currentPassword: string; newPassword: string },
  ) {
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (!(await argon2.verify(user.passwordHash, input.currentPassword))) {
      throw new UnauthorizedException('Current password is incorrect.');
    }
    await this.db.user.update({
      where: { id: userId },
      data: { passwordHash: await argon2.hash(input.newPassword) },
    });
    return { updated: true };
  }

  async refresh(raw: string, request: Request) {
    let claims: { sub: string; sid: string };
    try {
      claims = await this.jwt.verifyAsync(raw, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
    } catch {
      throw new UnauthorizedException();
    }
    const session = await this.db.session.findUnique({
      where: { id: claims.sid },
      include: { user: true },
    });
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt < new Date() ||
      !(await argon2.verify(session.refreshTokenHash, raw))
    ) {
      throw new UnauthorizedException();
    }
    await this.db.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    return this.createSession(session.user, request);
  }

  async logout(raw: string) {
    try {
      const claims = await this.jwt.verifyAsync<{ sid: string }>(raw, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
      await this.db.session.updateMany({
        where: { id: claims.sid, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      // Ignore invalid logout token
    }
    return { loggedOut: true };
  }

  async me(id: string, _locale?: string) {
    return this.db.user.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        locale: true,
        memberships: {
          select: { organizerId: true, permissions: true, isOwner: true },
        },
      },
    });
  }

  async updateMe(
    id: string,
    input: {
      firstName?: string;
      lastName?: string;
      fullName?: string;
      phone?: string;
    },
  ) {
    let firstName = input.firstName?.trim();
    let lastName = input.lastName?.trim();
    if (input.fullName?.trim()) {
      const parts = input.fullName.trim().split(/\s+/).filter(Boolean);
      if (parts.length) {
        firstName = parts[0];
        lastName = parts.slice(1).join(' ') || '-';
      }
    }

    let localPhone: string | undefined;
    let normalizedPhone: string | undefined;
    if (input.phone !== undefined && input.phone.trim() !== '') {
      localPhone = input.phone.replace(/\D/g, '');
      if (!/^0[567]\d{8}$/.test(localPhone)) {
        throw new BadRequestException(
          'Phone must be a valid Algerian mobile number.',
        );
      }
      normalizedPhone = `+213${localPhone.slice(1)}`;
      const conflict = await this.db.user.findFirst({
        where: { normalizedPhone, id: { not: id } },
      });
      if (conflict) {
        throw new ConflictException(
          'An account with this phone number already exists.',
        );
      }
    }

    return this.db.user.update({
      where: { id },
      data: {
        ...(firstName ? { firstName } : {}),
        ...(lastName ? { lastName } : {}),
        ...(localPhone ? { phone: localPhone, normalizedPhone } : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        locale: true,
      },
    });
  }

  private hashOtp(normalizedEmail: string, code: string) {
    const secret = process.env.JWT_ACCESS_SECRET ?? 'tripi-otp-salt';
    return createHash('sha256')
      .update(`${secret}:${normalizedEmail}:${code}`)
      .digest('hex');
  }

  private async createSession(
    user: { id: string; role: string },
    request: Request,
  ) {
    const session = await this.db.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: 'pending',
        userAgent: request.get('user-agent'),
        ipAddress: request.ip,
        expiresAt: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '15m' },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, sid: session.id },
      { secret: process.env.JWT_REFRESH_SECRET, expiresIn: '30d' },
    );
    await this.db.session.update({
      where: { id: session.id },
      data: { refreshTokenHash: await argon2.hash(refreshToken) },
    });
    return { accessToken, refreshToken };
  }
}

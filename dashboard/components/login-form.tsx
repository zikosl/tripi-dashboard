'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { PwaInstallButton } from './shell/pwa-install-button';

type Locale = 'ar' | 'en';
type Mode = 'login' | 'register';
type RegStep = 'email' | 'otp' | 'details';

type AuthTokens = { accessToken: string; refreshToken: string };
type CurrentUser = {
  role: 'SUPER_ADMIN' | 'ORGANIZER_ADMIN' | 'ORGANIZER_STAFF' | 'CUSTOMER';
};
type Success<T> = { success: true; data: T };
type Failure = {
  success: false;
  error: { message: string | string[]; code?: string };
};

export function LoginForm({ locale }: { locale: Locale }) {
  const ar = locale === 'ar';
  const router = useRouter();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

  const [mode, setMode] = useState<Mode>('login');
  const [regStep, setRegStep] = useState<RegStep>('email');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Agency registration state
  const [regEmail, setRegEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [agencyName, setAgencyName] = useState('');
  const [agencyPhone, setAgencyPhone] = useState('');
  const [agencyCity, setAgencyCity] = useState('');
  const [ownerFirstName, setOwnerFirstName] = useState('');
  const [ownerLastName, setOwnerLastName] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setSubmitting(false);
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');

    try {
      const loginResponse = await fetch(`${apiUrl}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': locale,
        },
        body: JSON.stringify({ email, password }),
      });
      const loginBody = (await loginResponse.json()) as
        | Success<AuthTokens>
        | Failure;
      if (!loginResponse.ok || !loginBody.success) {
        throw new Error(
          readError(
            loginBody,
            ar
              ? 'تعذر تسجيل الدخول. تحقق من بياناتك.'
              : 'Unable to sign in. Check your details.',
          ),
        );
      }

      const meResponse = await fetch(`${apiUrl}/auth/me`, {
        headers: {
          Authorization: `Bearer ${loginBody.data.accessToken}`,
          'Accept-Language': locale,
        },
      });
      const meBody = (await meResponse.json()) as
        | Success<CurrentUser>
        | Failure;
      if (!meResponse.ok || !meBody.success) {
        throw new Error(
          readError(
            meBody,
            ar ? 'تعذر التحقق من الحساب.' : 'Could not verify account.',
          ),
        );
      }

      if (meBody.data.role === 'CUSTOMER') {
        throw new Error(
          ar
            ? 'يجب تسجيل دخول العملاء عبر تطبيق تريبي.'
            : 'Customer accounts must sign in through the Tripi app.',
        );
      }

      sessionStorage.setItem('tripi.accessToken', loginBody.data.accessToken);
      sessionStorage.setItem('tripi.refreshToken', loginBody.data.refreshToken);
      router.replace(
        meBody.data.role === 'SUPER_ADMIN'
          ? `/${locale}/admin`
          : `/${locale}/organizer`,
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Request failed');
      setSubmitting(false);
    }
  }

  async function requestAgencyOtp(event?: FormEvent) {
    event?.preventDefault();
    if (submitting || !regEmail.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${apiUrl}/auth/agency/register/request-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': locale,
        },
        body: JSON.stringify({ email: regEmail.trim().toLowerCase() }),
      });
      const body = (await res.json()) as Success<{ sent: boolean }> | Failure;
      if (!res.ok || !body.success) {
        throw new Error(
          readError(
            body,
            ar ? 'تعذر إرسال رمز التحقق.' : 'Could not send verification code.',
          ),
        );
      }
      setRegStep('otp');
      setOtpCode('');
      setCooldown(45);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyAgencyOtp(event: FormEvent) {
    event.preventDefault();
    if (submitting || otpCode.trim().length !== 6) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${apiUrl}/auth/agency/register/verify-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': locale,
        },
        body: JSON.stringify({
          email: regEmail.trim().toLowerCase(),
          code: otpCode.trim(),
        }),
      });
      const body = (await res.json()) as
        | Success<{ registrationToken: string }>
        | Failure;
      if (!res.ok || !body.success) {
        throw new Error(
          readError(body, ar ? 'رمز التحقق غير صحيح.' : 'Invalid OTP code.'),
        );
      }
      setRegistrationToken(body.data.registrationToken);
      setRegStep('details');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invalid code');
    } finally {
      setSubmitting(false);
    }
  }

  async function completeAgencyRegistration(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    const cleanPhone = agencyPhone.replace(/\D/g, '');
    if (!/^0[567]\d{8}$/.test(cleanPhone)) {
      setError(
        ar
          ? 'أدخل رقم هاتف جزائري صحيح يبدأ بـ 05 أو 06 أو 07.'
          : 'Enter a valid Algerian mobile phone starting with 05, 06, or 07.',
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${apiUrl}/auth/agency/register/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': locale,
        },
        body: JSON.stringify({
          registrationToken,
          agencyName: agencyName.trim(),
          agencyPhone: cleanPhone,
          agencyCity: agencyCity.trim() || undefined,
          ownerFirstName: ownerFirstName.trim(),
          ownerLastName: ownerLastName.trim(),
          ownerPassword,
        }),
      });
      const body = (await res.json()) as Success<AuthTokens> | Failure;
      if (!res.ok || !body.success) {
        throw new Error(
          readError(
            body,
            ar ? 'تعذر إنشاء حساب الوكالة.' : 'Could not register agency.',
          ),
        );
      }
      sessionStorage.setItem('tripi.accessToken', body.data.accessToken);
      sessionStorage.setItem('tripi.refreshToken', body.data.refreshToken);
      router.replace(`/${locale}/organizer`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Registration failed');
      setSubmitting(false);
    }
  }

  return (
    <main className="login">
      <section
        className="card"
        style={
          mode === 'register' && regStep === 'details'
            ? { width: 'min(480px, 100%)' }
            : undefined
        }
      >
        <div className="login-top-actions">
          <PwaInstallButton ar={ar} />
          <Link
            className="login-language-link"
            href={`/${ar ? 'en' : 'ar'}/login`}
          >
            {ar ? 'English' : 'العربية'}
          </Link>
        </div>

        <div className="login-brand">
          <span className="brand-mark" aria-hidden="true">
            T
          </span>
          <span className="brand">Tripi</span>
        </div>

        <div className="agency-tabs" style={{ marginBottom: 18 }}>
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            style={{ flex: 1 }}
            onClick={() => switchMode('login')}
          >
            {ar ? 'تسجيل الدخول' : 'Sign in'}
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            style={{ flex: 1 }}
            onClick={() => switchMode('register')}
          >
            {ar ? 'إنشاء حساب وكالة' : 'Create agency'}
          </button>
        </div>

        {mode === 'login' ? (
          <>
            <p className="muted">
              {ar ? 'مرحبًا بك في لوحة تريبي' : 'Welcome to Tripi Dashboard'}
            </p>
            <h1>{ar ? 'تسجيل الدخول' : 'Sign in'}</h1>
            <form onSubmit={submitLogin} aria-busy={submitting}>
              <label>
                {ar ? 'البريد الإلكتروني' : 'Email'}
                <input
                  disabled={submitting}
                  name="email"
                  type="email"
                  autoComplete="email"
                  dir="ltr"
                  required
                />
              </label>
              <label>
                {ar ? 'كلمة المرور' : 'Password'}
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  disabled={submitting}
                  required
                />
              </label>
              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button
                className={submitting ? 'is-pending' : ''}
                type="submit"
                disabled={submitting}
              >
                {submitting && <span aria-hidden="true" className="spinner" />}
                <span>
                  {submitting
                    ? ar
                      ? 'جارٍ الدخول…'
                      : 'Signing in…'
                    : ar
                      ? 'متابعة'
                      : 'Continue'}
                </span>
              </button>
            </form>
          </>
        ) : regStep === 'email' ? (
          <>
            <p className="muted">
              {ar ? 'الخطوة 1 من 3 · تأكيد البريد' : 'Step 1 of 3 · Verify email'}
            </p>
            <h1>{ar ? 'سجّل وكالتك السياحية' : 'Register your agency'}</h1>
            <p className="muted" style={{ marginTop: -12, marginBottom: 14 }}>
              {ar
                ? 'أدخل البريد الرسمي للوكالة لإرسال رمز التحقق (OTP). بعد التسجيل، يقوم المشرف بتفعيل الحساب لنشر الرحلات.'
                : 'Verify your agency email with a 6-digit OTP. Once submitted, an admin validates your agency before you publish trips.'}
            </p>
            <form onSubmit={(e) => void requestAgencyOtp(e)} aria-busy={submitting}>
              <label>
                {ar ? 'البريد الإلكتروني للوكالة' : 'Agency email'}
                <input
                  type="email"
                  dir="ltr"
                  required
                  disabled={submitting}
                  placeholder="contact@agency.dz"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                />
              </label>
              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button type="submit" disabled={submitting}>
                {submitting && <span aria-hidden="true" className="spinner" />}
                <span>
                  {submitting
                    ? ar
                      ? 'جارٍ الإرسال…'
                      : 'Sending code…'
                    : ar
                      ? 'إرسال رمز التحقق'
                      : 'Send OTP code'}
                </span>
              </button>
            </form>
          </>
        ) : regStep === 'otp' ? (
          <>
            <p className="muted">
              {ar ? 'الخطوة 2 من 3 · رمز التحقق' : 'Step 2 of 3 · Enter OTP'}
            </p>
            <h1>{ar ? 'تأكيد البريد الإلكتروني' : 'Confirm your email'}</h1>
            <p className="muted" style={{ marginTop: -12, marginBottom: 14 }}>
              {ar
                ? `تم إرسال رمز من 6 أرقام إلى ${regEmail}`
                : `Enter the 6-digit verification code sent to ${regEmail}`}
            </p>
            <form onSubmit={(e) => void verifyAgencyOtp(e)} aria-busy={submitting}>
              <label>
                {ar ? 'رمز التحقق (6 أرقام)' : '6-digit OTP code'}
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={6}
                  required
                  placeholder="000000"
                  style={{
                    textAlign: 'center',
                    letterSpacing: '6px',
                    fontSize: '20px',
                    fontWeight: 700,
                  }}
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                />
              </label>
              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={submitting || otpCode.length !== 6}
              >
                {submitting && <span aria-hidden="true" className="spinner" />}
                <span>{ar ? 'تأكيد الرمز' : 'Verify code'}</span>
              </button>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 6,
                }}
              >
                <button
                  type="button"
                  className="secondary-action"
                  style={{ width: 'auto', minHeight: 34 }}
                  onClick={() => {
                    setError(null);
                    setRegStep('email');
                  }}
                >
                  {ar ? 'تغيير البريد' : 'Change email'}
                </button>
                <button
                  type="button"
                  className="secondary-action"
                  style={{ width: 'auto', minHeight: 34 }}
                  disabled={cooldown > 0 || submitting}
                  onClick={() => void requestAgencyOtp()}
                >
                  {cooldown > 0
                    ? ar
                      ? `إعادة بعد ${cooldown}ث`
                      : `Resend in ${cooldown}s`
                    : ar
                      ? 'إعادة إرسال'
                      : 'Resend OTP'}
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <p className="muted">
              {ar ? 'الخطوة 3 من 3 · بيانات الوكالة' : 'Step 3 of 3 · Agency details'}
            </p>
            <h1>{ar ? 'أكمل ملف الوكالة' : 'Complete agency profile'}</h1>
            <form
              onSubmit={(e) => void completeAgencyRegistration(e)}
              aria-busy={submitting}
            >
              <label>
                {ar ? 'اسم الوكالة' : 'Agency name'}
                <input
                  required
                  minLength={2}
                  disabled={submitting}
                  placeholder={ar ? 'مثال: صحارى ديسكفري' : 'e.g. Sahara Discovery'}
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                />
              </label>
              <div className="modal-row-2">
                <label>
                  {ar ? 'هاتف الوكالة' : 'Agency phone'}
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    maxLength={10}
                    placeholder="0555123456"
                    value={agencyPhone}
                    onChange={(e) =>
                      setAgencyPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                  />
                </label>
                <label>
                  {ar ? 'المدينة / الولاية' : 'City / Wilaya'}
                  <input
                    placeholder={ar ? 'الجزائر' : 'Algiers'}
                    value={agencyCity}
                    onChange={(e) => setAgencyCity(e.target.value)}
                  />
                </label>
              </div>
              <div className="modal-row-2">
                <label>
                  {ar ? 'الاسم الأول للمسؤول' : 'Owner first name'}
                  <input
                    required
                    minLength={2}
                    value={ownerFirstName}
                    onChange={(e) => setOwnerFirstName(e.target.value)}
                  />
                </label>
                <label>
                  {ar ? 'لقب المسؤول' : 'Owner last name'}
                  <input
                    required
                    minLength={2}
                    value={ownerLastName}
                    onChange={(e) => setOwnerLastName(e.target.value)}
                  />
                </label>
              </div>
              <label>
                {ar ? 'كلمة المرور (10 أحرف على الأقل)' : 'Password (min 10 characters)'}
                <input
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                />
              </label>
              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button type="submit" disabled={submitting}>
                {submitting && <span aria-hidden="true" className="spinner" />}
                <span>
                  {submitting
                    ? ar
                      ? 'جارٍ إنشاء الحساب…'
                      : 'Creating agency…'
                    : ar
                      ? 'إنشاء الحساب وإرسال للمراجعة'
                      : 'Create agency account'}
                </span>
              </button>
            </form>
          </>
        )}

        <Link className="login-legal-link" href={`/${locale}/privacy`}>
          {ar ? 'سياسة الخصوصية' : 'Privacy Policy'}
        </Link>
      </section>
    </main>
  );
}

function readError(body: Success<unknown> | Failure, fallback: string) {
  if (body.success) return fallback;
  return Array.isArray(body.error.message)
    ? body.error.message.join(' ')
    : body.error.message || fallback;
}

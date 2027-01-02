'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { PwaInstallButton } from './shell/pwa-install-button';

type Locale = 'ar' | 'en';
type RegStep = 'email' | 'otp' | 'details';
type AuthTokens = { accessToken: string; refreshToken: string };
type Success<T> = { success: true; data: T };
type Failure = {
  success: false;
  error: { message: string | string[]; code?: string };
};

type Wilaya = {
  code: string;
  nameEn: string;
  nameAr: string;
  cities: Array<{ code?: string; nameEn: string; nameAr: string }>;
};

export function AgencyRegisterForm({ locale }: { locale: Locale }) {
  const ar = locale === 'ar';
  const router = useRouter();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

  const [step, setStep] = useState<RegStep>('email');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [regEmail, setRegEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [agencyName, setAgencyName] = useState('');
  const [agencyPhone, setAgencyPhone] = useState('');
  const [agencyWilaya, setAgencyWilaya] = useState('');
  const [agencyCity, setAgencyCity] = useState('');
  const [wilayas, setWilayas] = useState<Wilaya[]>([]);
  const [ownerFirstName, setOwnerFirstName] = useState('');
  const [ownerLastName, setOwnerLastName] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`${apiUrl}/public/locations`)
      .then((res) => res.json())
      .then((payload) => {
        if (!active) return;
        const list = (payload?.data?.wilayas ?? payload?.wilayas ?? []) as Wilaya[];
        setWilayas(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        // Keep selector empty if offline
      });
    return () => {
      active = false;
    };
  }, [apiUrl]);

  const selectedWilaya = wilayas.find(
    (item) => item.nameEn === agencyWilaya || item.nameAr === agencyWilaya,
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function requestOtp(event?: FormEvent) {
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
      setStep('otp');
      setOtpCode('');
      setCooldown(45);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyOtp(event: FormEvent) {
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
      setStep('details');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invalid code');
    } finally {
      setSubmitting(false);
    }
  }

  async function completeRegistration(event: FormEvent) {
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
          agencyWilaya: agencyWilaya.trim() || undefined,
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

  const stepNum = step === 'email' ? 1 : step === 'otp' ? 2 : 3;

  return (
    <main className="login">
      <section
        className="card"
        style={step === 'details' ? { width: 'min(500px, 100%)' } : undefined}
      >
        <div className="login-top-actions">
          <PwaInstallButton ar={ar} />
          <Link
            className="login-language-link"
            href={`/${ar ? 'en' : 'ar'}/register`}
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

        <div className="wizard-progress" style={{ marginBottom: 16 }}>
          <span style={{ width: `${(stepNum / 3) * 100}%` }} />
        </div>

        {step === 'email' && (
          <>
            <p className="muted" style={{ margin: 0 }}>
              {ar ? 'الخطوة 1 من 3 · تأكيد البريد' : 'Step 1 of 3 · Verify email'}
            </p>
            <h1>{ar ? 'إنشاء حساب وكالة' : 'Create agency account'}</h1>
            <p className="muted" style={{ marginTop: -10, marginBottom: 14, fontSize: 12.5 }}>
              {ar
                ? 'أدخل البريد الرسمي للوكالة لإرسال رمز التحقق (OTP). بعد التسجيل يتم تفعيل الحساب من طرف الإدارة لنشر الرحلات.'
                : 'Enter your official agency email to receive a 6-digit OTP. An admin validates your account before publishing trips.'}
            </p>
            <form onSubmit={(e) => void requestOtp(e)} aria-busy={submitting}>
              <label>
                {ar ? 'البريد الإلكتروني للوكالة' : 'Agency email'}
                <input
                  type="email"
                  dir="ltr"
                  required
                  autoComplete="email"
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
        )}

        {step === 'otp' && (
          <>
            <p className="muted" style={{ margin: 0 }}>
              {ar ? 'الخطوة 2 من 3 · رمز التحقق' : 'Step 2 of 3 · Enter OTP'}
            </p>
            <h1>{ar ? 'تأكيد البريد الإلكتروني' : 'Confirm your email'}</h1>
            <p className="muted" style={{ marginTop: -10, marginBottom: 14, fontSize: 12.5 }}>
              {ar
                ? `تم إرسال رمز من 6 أرقام إلى ${regEmail}`
                : `Enter the 6-digit verification code sent to ${regEmail}`}
            </p>
            <form onSubmit={(e) => void verifyOtp(e)} aria-busy={submitting}>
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
                    letterSpacing: '8px',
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
                  gap: 8,
                  marginTop: 6,
                }}
              >
                <button
                  type="button"
                  className="secondary-action"
                  style={{ width: 'auto', minHeight: 34 }}
                  onClick={() => {
                    setError(null);
                    setStep('email');
                  }}
                >
                  {ar ? 'تغيير البريد' : 'Change email'}
                </button>
                <button
                  type="button"
                  className="secondary-action"
                  style={{ width: 'auto', minHeight: 34 }}
                  disabled={cooldown > 0 || submitting}
                  onClick={() => void requestOtp()}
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
        )}

        {step === 'details' && (
          <>
            <p className="muted" style={{ margin: 0 }}>
              {ar ? 'الخطوة 3 من 3 · بيانات الوكالة' : 'Step 3 of 3 · Agency details'}
            </p>
            <h1>{ar ? 'أكمل ملف الوكالة' : 'Complete agency profile'}</h1>
            <form
              onSubmit={(e) => void completeRegistration(e)}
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
              <div className="modal-row-2">
                <label>
                  {ar ? 'الولاية' : 'Wilaya'}
                  <select
                    required
                    disabled={submitting || wilayas.length === 0}
                    value={agencyWilaya}
                    onChange={(e) => {
                      setAgencyWilaya(e.target.value);
                      setAgencyCity('');
                    }}
                  >
                    <option value="">
                      {ar ? 'اختر الولاية' : 'Select wilaya'}
                    </option>
                    {wilayas.map((item) => (
                      <option key={item.code} value={item.nameEn}>
                        {item.code} · {ar ? item.nameAr : item.nameEn}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {ar ? 'المدينة / البلدية' : 'City / Commune'}
                  <select
                    required
                    disabled={submitting || !selectedWilaya}
                    value={agencyCity}
                    onChange={(e) => setAgencyCity(e.target.value)}
                  >
                    <option value="">
                      {ar ? 'اختر المدينة' : 'Select city'}
                    </option>
                    {(selectedWilaya?.cities ?? []).map((city) => (
                      <option key={city.code ?? city.nameEn} value={city.nameEn}>
                        {ar ? city.nameAr : city.nameEn}
                      </option>
                    ))}
                  </select>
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

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            fontSize: 12.5,
          }}
        >
          <span className="muted">
            {ar ? 'لديك حساب بالفعل؟' : 'Already have an account?'}
          </span>
          <Link
            href={`/${locale}/login`}
            style={{ fontWeight: 700, color: 'var(--brand)' }}
          >
            {ar ? 'تسجيل الدخول' : 'Sign in'}
          </Link>
        </div>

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

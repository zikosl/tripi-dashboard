'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { PwaInstallButton } from './shell/pwa-install-button';

type Locale = 'ar' | 'en';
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

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  return (
    <main className="login">
      <section className="card">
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

        <p className="muted" style={{ margin: 0 }}>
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
            {ar ? 'وكالة سياحية جديدة؟' : 'New travel agency?'}
          </span>
          <Link
            href={`/${locale}/register`}
            style={{ fontWeight: 700, color: 'var(--brand)' }}
          >
            {ar ? 'إنشاء حساب وكالة' : 'Create agency account'}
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

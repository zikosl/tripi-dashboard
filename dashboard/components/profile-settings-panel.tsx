'use client';

import { KeyRound, Mail, UserCheck } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';

type MeProfile = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
};

export function ProfileSettingsPanel({ ar }: { ar: boolean }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
  const [me, setMe] = useState<MeProfile | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // Email change with mandatory OTP
  const [newEmail, setNewEmail] = useState('');
  const [emailOtpStep, setEmailOtpStep] = useState<'idle' | 'verify'>('idle');
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [emailErr, setEmailErr] = useState<string | null>(null);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [pwdErr, setPwdErr] = useState<string | null>(null);

  useEffect(() => {
    const token = sessionStorage.getItem('tripi.accessToken');
    fetch(`${apiUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then((res) => res.json())
      .then((payload) => {
        const data = (payload.data ?? payload) as MeProfile;
        if (data?.id) {
          setMe(data);
          setFirstName(data.firstName ?? '');
          setLastName(data.lastName ?? '');
          setPhone(data.phone ?? '');
        }
      })
      .catch(() => undefined);
  }, [apiUrl]);

  async function savePersonal(e: FormEvent) {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const updated = await authed<MeProfile>(`${apiUrl}/auth/me`, ar, {
        method: 'PATCH',
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim() || undefined,
        }),
      });
      setMe(updated);
      setProfileMsg(
        ar ? 'تم تحديث المعلومات الشخصية.' : 'Personal information updated.',
      );
    } catch (cause) {
      setProfileErr(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setProfileSaving(false);
    }
  }

  async function requestEmailOtp(e: FormEvent) {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setEmailBusy(true);
    setEmailErr(null);
    setEmailMsg(null);
    try {
      await authed(`${apiUrl}/auth/me/email/request-otp`, ar, {
        method: 'POST',
        body: JSON.stringify({ newEmail: newEmail.trim().toLowerCase() }),
      });
      setEmailOtpStep('verify');
      setEmailOtpCode('');
      setEmailMsg(
        ar
          ? `تم إرسال رمز التحقق إلى ${newEmail.trim()}`
          : `Verification code sent to ${newEmail.trim()}`,
      );
    } catch (cause) {
      setEmailErr(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setEmailBusy(false);
    }
  }

  async function confirmEmailOtp(e: FormEvent) {
    e.preventDefault();
    if (emailOtpCode.trim().length !== 6) return;
    setEmailBusy(true);
    setEmailErr(null);
    setEmailMsg(null);
    try {
      const updated = await authed<MeProfile>(
        `${apiUrl}/auth/me/email/confirm`,
        ar,
        {
          method: 'POST',
          body: JSON.stringify({
            newEmail: newEmail.trim().toLowerCase(),
            code: emailOtpCode.trim(),
          }),
        },
      );
      setMe(updated);
      setNewEmail('');
      setEmailOtpCode('');
      setEmailOtpStep('idle');
      setEmailMsg(
        ar
          ? 'تم تأكيد وتحديث بريد تسجيل الدخول بنجاح.'
          : 'Login email verified and updated.',
      );
    } catch (cause) {
      setEmailErr(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setEmailBusy(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwdBusy(true);
    setPwdErr(null);
    setPwdMsg(null);
    try {
      await authed(`${apiUrl}/auth/me/password`, ar, {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwdMsg(ar ? 'تم تغيير كلمة المرور.' : 'Password updated.');
    } catch (cause) {
      setPwdErr(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPwdBusy(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Personal Profile */}
      <form className="card settings-form" onSubmit={(e) => void savePersonal(e)}>
        <div className="settings-heading">
          <UserCheck size={18} />
          <div>
            <h2>{ar ? 'الملف الشخصي للمستخدم' : 'Personal profile'}</h2>
            <p className="muted">
              {ar
                ? 'تحديث الاسم ورقم الهاتف الخاص بحسابك.'
                : 'Update your account name and mobile phone number.'}
            </p>
          </div>
        </div>
        {profileMsg && <div className="notice">{profileMsg}</div>}
        {profileErr && <p className="form-error">{profileErr}</p>}
        <div className="settings-grid">
          <label className="field-stack">
            <span>{ar ? 'الاسم الأول' : 'First name'}</span>
            <input
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </label>
          <label className="field-stack">
            <span>{ar ? 'اللقب' : 'Last name'}</span>
            <input
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </label>
          <label className="field-stack">
            <span>{ar ? 'رقم الهاتف' : 'Phone number'}</span>
            <input
              dir="ltr"
              placeholder="0555123456"
              maxLength={10}
              value={phone}
              onChange={(e) =>
                setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
              }
            />
          </label>
        </div>
        <div>
          <button
            className="primary-action"
            disabled={profileSaving}
            type="submit"
          >
            {profileSaving
              ? ar
                ? 'جارٍ الحفظ…'
                : 'Saving…'
              : ar
                ? 'حفظ الملف الشخصي'
                : 'Save profile'}
          </button>
        </div>
      </form>

      {/* Login Email Change (Mandatory OTP) */}
      <div className="card settings-form">
        <div className="settings-heading">
          <Mail size={18} />
          <div>
            <h2>
              {ar
                ? 'تغيير بريد تسجيل الدخول (يتطلب رمز OTP)'
                : 'Change login email (OTP required)'}
            </h2>
            <p className="muted">
              {ar
                ? `البريد الحالي: ${me?.email ?? '—'}`
                : `Current login email: ${me?.email ?? '—'}`}
            </p>
          </div>
        </div>
        {emailMsg && <div className="notice">{emailMsg}</div>}
        {emailErr && <p className="form-error">{emailErr}</p>}

        {emailOtpStep === 'idle' ? (
          <form
            className="settings-grid"
            onSubmit={(e) => void requestEmailOtp(e)}
          >
            <label className="field-stack">
              <span>{ar ? 'البريد الإلكتروني الجديد' : 'New email address'}</span>
              <input
                type="email"
                dir="ltr"
                required
                placeholder="new-email@example.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </label>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button
                className="primary-action"
                disabled={emailBusy || !newEmail.trim()}
                type="submit"
              >
                {emailBusy
                  ? ar
                    ? 'جارٍ الإرسال…'
                    : 'Sending OTP…'
                  : ar
                    ? 'إرسال رمز التحقق (OTP)'
                    : 'Send verification OTP'}
              </button>
            </div>
          </form>
        ) : (
          <form
            className="settings-grid"
            onSubmit={(e) => void confirmEmailOtp(e)}
          >
            <label className="field-stack">
              <span>
                {ar
                  ? `رمز التحقق المرسل إلى ${newEmail}`
                  : `6-digit OTP sent to ${newEmail}`}
              </span>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                maxLength={6}
                required
                placeholder="000000"
                value={emailOtpCode}
                onChange={(e) =>
                  setEmailOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
              />
            </label>
            <div
              className="row-actions"
              style={{ alignItems: 'flex-end', paddingBottom: 2 }}
            >
              <button
                className="primary-action"
                disabled={emailBusy || emailOtpCode.length !== 6}
                type="submit"
              >
                {emailBusy
                  ? ar
                    ? 'جارٍ التأكيد…'
                    : 'Verifying…'
                  : ar
                    ? 'تأكيد وتحديث البريد'
                    : 'Verify & update email'}
              </button>
              <button
                className="secondary-action"
                type="button"
                onClick={() => {
                  setEmailOtpStep('idle');
                  setEmailOtpCode('');
                }}
              >
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Password Change */}
      <form
        className="card settings-form"
        onSubmit={(e) => void changePassword(e)}
      >
        <div className="settings-heading">
          <KeyRound size={18} />
          <div>
            <h2>{ar ? 'تغيير كلمة المرور' : 'Change password'}</h2>
            <p className="muted">
              {ar
                ? 'استخدم كلمة مرور قوية لا تقل عن 10 أحرف.'
                : 'Use a strong password of at least 10 characters.'}
            </p>
          </div>
        </div>
        {pwdMsg && <div className="notice">{pwdMsg}</div>}
        {pwdErr && <p className="form-error">{pwdErr}</p>}
        <div className="settings-grid">
          <label className="field-stack">
            <span>{ar ? 'كلمة المرور الحالية' : 'Current password'}</span>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </label>
          <label className="field-stack">
            <span>{ar ? 'كلمة المرور الجديدة' : 'New password'}</span>
            <input
              type="password"
              required
              minLength={10}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
        </div>
        <div>
          <button className="secondary-action" disabled={pwdBusy} type="submit">
            {pwdBusy
              ? ar
                ? 'جارٍ التحديث…'
                : 'Updating…'
              : ar
                ? 'تحديث كلمة المرور'
                : 'Update password'}
          </button>
        </div>
      </form>
    </div>
  );
}

async function authed<T = unknown>(
  url: string,
  ar: boolean,
  init?: RequestInit,
): Promise<T> {
  const token = sessionStorage.getItem('tripi.accessToken');
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'Accept-Language': ar ? 'ar' : 'en',
      ...init?.headers,
    },
  });
  const payload = (await res.json().catch(() => ({}))) as {
    data?: T;
    error?: { message?: string | string[] };
    message?: string;
  };
  if (!res.ok) {
    throw new Error(
      Array.isArray(payload.error?.message)
        ? payload.error.message.join(' ')
        : (payload.error?.message ?? payload.message ?? 'Request failed.'),
    );
  }
  return payload.data ?? (payload as T);
}

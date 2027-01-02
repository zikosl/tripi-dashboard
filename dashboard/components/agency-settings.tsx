'use client';

import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  LifeBuoy,
  Mail,
  MapPin,
  UserCog,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { LocationMapPicker } from './location-map-picker';
import { ProfileSettingsPanel } from './profile-settings-panel';
import { EmptyState, LoadingState, PageHeader } from './ui/dashboard-ui';
import { useToast } from './ui/toast';

type Wilaya = {
  code: string;
  nameEn: string;
  nameAr: string;
  cities: Array<{ nameEn: string; nameAr: string }>;
};

type Agency = {
  id?: string;
  name?: string;
  slug?: string;
  email?: string;
  phone?: string;
  city?: string;
  description?: string;
  cancellationPolicy?: string;
  status?: 'PENDING' | 'APPROVED' | 'SUSPENDED' | 'REJECTED';
  isVerified?: boolean;
  creditBalance?: string;
  creditPerValidatedSeat?: string;
  creditExempt?: boolean;
  allowNegativeCredit?: boolean;
  creditMode?: 'PREPAID' | 'FREE' | 'ALLOW_NEGATIVE';
  canAcceptBookings?: boolean;
  lowCreditAlert?: boolean;
  agencyWilaya?: string;
  agencyCity?: string;
  agencyAddress?: string;
  agencyLatitude?: string;
  agencyLongitude?: string;
  reservationDecisionHours?: number;
  maxTravelersPerBooking?: number;
};

type Tab = 'agency' | 'location' | 'profile';

export function AgencySettings({ ar }: { ar: boolean }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
  const locale = ar ? 'ar' : 'en';
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('agency');
  const [agency, setAgency] = useState<Agency>();
  const [wilayas, setWilayas] = useState<Wilaya[]>([]);
  const [wilaya, setWilaya] = useState('');
  const [error, setError] = useState<string>();

  // Agency profile form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [description, setDescription] = useState('');
  const [cancellationPolicy, setCancellationPolicy] = useState('');
  const [infoSaving, setInfoSaving] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string>();
  const [infoErr, setInfoErr] = useState<string>();

  // Agency contact email OTP change
  const [newAgencyEmail, setNewAgencyEmail] = useState('');
  const [agencyEmailStep, setAgencyEmailStep] = useState<'idle' | 'verify'>('idle');
  const [agencyOtpCode, setAgencyOtpCode] = useState('');
  const [agencyEmailBusy, setAgencyEmailBusy] = useState(false);
  const [agencyEmailMsg, setAgencyEmailMsg] = useState<string>();
  const [agencyEmailErr, setAgencyEmailErr] = useState<string>();

  // Location form
  const [locSaving, setLocSaving] = useState(false);
  const [locSaved, setLocSaved] = useState(false);
  const [locErr, setLocErr] = useState<string>();

  const selected = wilayas.find(
    (item) => item.nameEn === wilaya || item.nameAr === wilaya,
  );

  const load = useCallback(async () => {
    const token = sessionStorage.getItem('tripi.accessToken');
    try {
      const [locationsRes, settingsRes] = await Promise.all([
        fetch(`${apiUrl}/public/locations`).then((r) => r.json()),
        fetch(`${apiUrl}/dashboard/organizer/settings`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }).then((r) => r.json()),
      ]);
      setWilayas(locationsRes.data?.wilayas ?? locationsRes.wilayas ?? []);
      const value = (settingsRes.data?.items?.[0] ??
        settingsRes.items?.[0]) as Agency | undefined;
      if (value) {
        setAgency(value);
        setWilaya(value.agencyWilaya ?? '');
        setName(value.name ?? '');
        setPhone(value.phone ?? '');
        setCity(value.agencyCity ?? value.city ?? '');
        setDescription(value.description ?? '');
        setCancellationPolicy(value.cancellationPolicy ?? '');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }, [apiUrl]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveAgencyInfo(event: FormEvent) {
    event.preventDefault();
    setInfoSaving(true);
    setInfoMsg(undefined);
    setInfoErr(undefined);
    try {
      await authed(`${apiUrl}/dashboard/organizer/settings/profile`, locale, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          city: city.trim(),
          agencyWilaya: wilaya.trim(),
          agencyCity: city.trim(),
          description: description.trim(),
          cancellationPolicy: cancellationPolicy.trim(),
        }),
      });
      await load();
      const ok = ar ? 'تم حفظ معلومات الوكالة بنجاح.' : 'Agency information saved.';
      setInfoMsg(ok);
      toast.success(ok);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : String(cause);
      setInfoErr(msg);
      toast.error(msg);
    } finally {
      setInfoSaving(false);
    }
  }

  async function requestAgencyEmailOtp(event: FormEvent) {
    event.preventDefault();
    if (!newAgencyEmail.trim()) return;
    setAgencyEmailBusy(true);
    setAgencyEmailErr(undefined);
    setAgencyEmailMsg(undefined);
    try {
      await authed(
        `${apiUrl}/dashboard/organizer/settings/email/request-otp`,
        locale,
        {
          method: 'POST',
          body: JSON.stringify({
            newEmail: newAgencyEmail.trim().toLowerCase(),
          }),
        },
      );
      setAgencyEmailStep('verify');
      setAgencyOtpCode('');
      const ok = ar
        ? `تم إرسال رمز التحقق إلى ${newAgencyEmail.trim()}`
        : `Verification code sent to ${newAgencyEmail.trim()}`;
      setAgencyEmailMsg(ok);
      toast.info(ok);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : String(cause);
      setAgencyEmailErr(msg);
      toast.error(msg);
    } finally {
      setAgencyEmailBusy(false);
    }
  }

  async function confirmAgencyEmailOtp(event: FormEvent) {
    event.preventDefault();
    if (agencyOtpCode.length !== 6) return;
    setAgencyEmailBusy(true);
    setAgencyEmailErr(undefined);
    setAgencyEmailMsg(undefined);
    try {
      await authed(
        `${apiUrl}/dashboard/organizer/settings/email/confirm`,
        locale,
        {
          method: 'POST',
          body: JSON.stringify({
            newEmail: newAgencyEmail.trim().toLowerCase(),
            code: agencyOtpCode.trim(),
          }),
        },
      );
      setNewAgencyEmail('');
      setAgencyOtpCode('');
      setAgencyEmailStep('idle');
      await load();
      const ok = ar
        ? 'تم تأكيد وتحديث البريد الرسمي للوكالة.'
        : 'Agency contact email verified and updated.';
      setAgencyEmailMsg(ok);
      toast.success(ok);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : String(cause);
      setAgencyEmailErr(msg);
      toast.error(msg);
    } finally {
      setAgencyEmailBusy(false);
    }
  }

  async function saveLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocSaving(true);
    setLocSaved(false);
    setLocErr(undefined);
    const body: Record<string, unknown> = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    body.agencyLatitude = Number(body.agencyLatitude);
    body.agencyLongitude = Number(body.agencyLongitude);
    body.reservationDecisionHours = Number(body.reservationDecisionHours);
    body.maxTravelersPerBooking = Number(body.maxTravelersPerBooking);
    try {
      await authed(`${apiUrl}/dashboard/organizer/settings/location`, locale, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setLocSaved(true);
      toast.success(ar ? 'تم حفظ إعدادات الموقع.' : 'Location settings saved.');
      await load();
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : String(cause);
      setLocErr(msg);
      toast.error(msg);
    } finally {
      setLocSaving(false);
    }
  }

  if (error && !agency) {
    return (
      <EmptyState
        error
        title={ar ? 'تعذر تحميل الإعدادات' : 'Could not load settings'}
        description={error}
      />
    );
  }
  if (!agency) {
    return (
      <LoadingState
        label={ar ? 'جارٍ تحميل إعدادات الوكالة…' : 'Loading agency settings…'}
      />
    );
  }

  const isApproved = agency.status === 'APPROVED';

  return (
    <div className="credit-workspace">
      <PageHeader
        eyebrow={ar ? 'الإعدادات والملف' : 'Settings & profile'}
        title={ar ? 'إعدادات الوكالة والحساب' : 'Agency & profile settings'}
        description={
          ar
            ? 'عدّل معلومات الوكالة، موقع الانطلاق الافتراضي، وبيانات حسابك الشخصي مع حماية البريد برمز OTP.'
            : 'Manage agency information, default departure point, and your personal profile with OTP-protected email updates.'
        }
        action={
          <Link className="secondary-action" href={`/${locale}/organizer/support`}>
            <LifeBuoy size={15} />
            <span>{ar ? 'التواصل مع الإدارة' : 'Contact admin'}</span>
          </Link>
        }
      />

      {!isApproved && (
        <div className="credit-alert warning" role="alert">
          <AlertCircle size={20} />
          <div style={{ flex: 1 }}>
            <strong>
              {ar
                ? 'حساب الوكالة بانتظار التفعيل من طرف الإدارة'
                : 'Agency account pending admin validation'}
            </strong>
            <p>
              {ar
                ? 'يمكنك إكمال معلومات وكالتك والتواصل مع الإدارة عبر التذاكر. يُسمح بإنشاء ونشر الرحلات فقط بعد اعتماد الحساب.'
                : 'Complete your agency details below or open a support ticket. Creating and publishing trips is unlocked once an admin validates your account.'}
            </p>
          </div>
          <Link
            className="row-action"
            href={`/${locale}/organizer/support`}
          >
            {ar ? 'فتح تذكرة' : 'Open ticket'}
          </Link>
        </div>
      )}

      {/* Agency Credit Summary */}
      <section className="card">
        <div className="panel-head" style={{ marginBottom: 10 }}>
          <div>
            <h2>{ar ? 'حالة الحساب والرصيد' : 'Account & credit status'}</h2>
            <p className="muted">
              {agency.creditExempt
                ? ar
                  ? 'الوكالة تعمل بالوضع المجاني بدون خصم رصيد.'
                  : 'Your agency operates in free mode (no credit deducted).'
                : agency.allowNegativeCredit
                  ? ar
                    ? 'مسموح بالعمل برصيد سالب.'
                    : 'Negative credit balance is enabled.'
                  : ar
                    ? 'يُخصم الرصيد تلقائيًا عند تأكيد كل مقعد.'
                    : 'Credit is deducted per validated seat.'}
            </p>
          </div>
          <div className="row-actions">
            <span
              className={`badge status-badge ${
                isApproved ? 'status-approved' : 'status-pending'
              }`}
            >
              {isApproved
                ? ar
                  ? 'حساب مفعّل'
                  : 'Validated agency'
                : ar
                  ? 'قيد المراجعة'
                  : 'Pending validation'}
            </span>
            <span
              className={`badge status-badge ${
                agency.canAcceptBookings ? 'status-active' : 'status-suspended'
              }`}
            >
              {agency.canAcceptBookings
                ? ar
                  ? 'مفتوح للحجز'
                  : 'Accepting bookings'
                : ar
                  ? 'متوقف (أضف رصيد)'
                  : 'Blocked (no credit)'}
            </span>
          </div>
        </div>
        <div className="agency-metrics">
          <div className="card" style={{ padding: 14 }}>
            <span>{ar ? 'الرصيد الحالي' : 'Current balance'}</span>
            <strong className="ltr-data">
              {new Intl.NumberFormat('fr-DZ', {
                maximumFractionDigits: 2,
              }).format(Number(agency.creditBalance ?? 0))}{' '}
              DZD
            </strong>
          </div>
          <div className="card" style={{ padding: 14 }}>
            <span>{ar ? 'الرسوم / مقعد مؤكد' : 'Fee / validated seat'}</span>
            <strong className="ltr-data">
              {agency.creditExempt
                ? ar
                  ? 'مجاني'
                  : 'Free'
                : `${new Intl.NumberFormat('fr-DZ', {
                    maximumFractionDigits: 2,
                  }).format(Number(agency.creditPerValidatedSeat ?? 0))} DZD`}
            </strong>
          </div>
        </div>
      </section>

      <nav className="agency-tabs" aria-label={ar ? 'أقسام الإعدادات' : 'Settings tabs'}>
        <button
          type="button"
          className={tab === 'agency' ? 'active' : ''}
          onClick={() => setTab('agency')}
        >
          <Building2 size={15} />
          <span>{ar ? 'معلومات الوكالة' : 'Agency info'}</span>
        </button>
        <button
          type="button"
          className={tab === 'location' ? 'active' : ''}
          onClick={() => setTab('location')}
        >
          <MapPin size={15} />
          <span>{ar ? 'موقع الانطلاق وقواعد الحجز' : 'Location & booking rules'}</span>
        </button>
        <button
          type="button"
          className={tab === 'profile' ? 'active' : ''}
          onClick={() => setTab('profile')}
        >
          <UserCog size={15} />
          <span>{ar ? 'حسابي والأمان' : 'My profile & security'}</span>
        </button>
      </nav>

      {tab === 'agency' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <form
            className="card settings-form"
            onSubmit={(e) => void saveAgencyInfo(e)}
          >
            <div className="settings-heading">
              <Building2 size={18} />
              <div>
                <h2>{ar ? 'البيانات العامة للوكالة' : 'General agency profile'}</h2>
                <p className="muted">
                  {ar
                    ? 'تظهر هذه المعلومات للعملاء ولإدارة المنصة عند مراجعة وتفعيل وكالتك.'
                    : 'Shown to travelers and used by platform admins when validating your business.'}
                </p>
              </div>
            </div>

            {infoMsg && <div className="notice">{infoMsg}</div>}
            {infoErr && <p className="form-error">{infoErr}</p>}

            <div className="settings-grid">
              <label className="field-stack">
                <span>{ar ? 'اسم الوكالة' : 'Agency name'}</span>
                <input
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="field-stack">
                <span>{ar ? 'هاتف التواصل' : 'Contact phone'}</span>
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
              <label className="field-stack">
                <span>{ar ? 'الولاية' : 'Wilaya'}</span>
                <select
                  value={wilaya}
                  onChange={(e) => {
                    setWilaya(e.target.value);
                    setCity('');
                  }}
                >
                  <option value="">{ar ? 'اختر الولاية' : 'Select wilaya'}</option>
                  {wilayas.map((item) => (
                    <option key={item.code} value={item.nameEn}>
                      {item.code} · {ar ? item.nameAr : item.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field-stack">
                <span>{ar ? 'المدينة / البلدية' : 'City / Commune'}</span>
                <select
                  disabled={!selected}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                >
                  <option value="">{ar ? 'اختر المدينة' : 'Select city'}</option>
                  {(selected?.cities ?? []).map((c) => (
                    <option key={c.nameEn} value={c.nameEn}>
                      {ar ? c.nameAr : c.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field-stack">
                <span>{ar ? 'المعرّف (Slug)' : 'Public handle'}</span>
                <input dir="ltr" disabled value={`@${agency.slug ?? ''}`} />
              </label>
              <label className="field-stack full-field">
                <span>{ar ? 'نبذة عن الوكالة' : 'Agency description'}</span>
                <textarea
                  rows={3}
                  placeholder={
                    ar
                      ? 'عرّف بوكالتك وخبراتك ورقم السجل التجاري إن وجد…'
                      : 'Describe your travel agency, specialties, and business registration details…'
                  }
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>
              <label className="field-stack full-field">
                <span>{ar ? 'سياسة الإلغاء' : 'Cancellation policy'}</span>
                <textarea
                  rows={3}
                  value={cancellationPolicy}
                  onChange={(e) => setCancellationPolicy(e.target.value)}
                />
              </label>
            </div>

            <div>
              <button
                className="primary-action"
                disabled={infoSaving}
                type="submit"
              >
                {infoSaving
                  ? ar
                    ? 'جارٍ الحفظ…'
                    : 'Saving…'
                  : ar
                    ? 'حفظ معلومات الوكالة'
                    : 'Save agency info'}
              </button>
            </div>
          </form>

          {/* Agency Official Email with Mandatory OTP */}
          <div className="card settings-form">
            <div className="settings-heading">
              <Mail size={18} />
              <div>
                <h2>
                  {ar
                    ? 'البريد الرسمي للوكالة (يتطلب رمز OTP)'
                    : 'Agency contact email (OTP required)'}
                </h2>
                <p className="muted">
                  {ar
                    ? `البريد الحالي: ${agency.email ?? '—'}`
                    : `Current agency email: ${agency.email ?? '—'}`}
                </p>
              </div>
            </div>

            {agencyEmailMsg && <div className="notice">{agencyEmailMsg}</div>}
            {agencyEmailErr && <p className="form-error">{agencyEmailErr}</p>}

            {agencyEmailStep === 'idle' ? (
              <form
                className="settings-grid"
                onSubmit={(e) => void requestAgencyEmailOtp(e)}
              >
                <label className="field-stack">
                  <span>{ar ? 'بريد الوكالة الجديد' : 'New agency email'}</span>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    placeholder="contact@agency.dz"
                    value={newAgencyEmail}
                    onChange={(e) => setNewAgencyEmail(e.target.value)}
                  />
                </label>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button
                    className="primary-action"
                    disabled={agencyEmailBusy || !newAgencyEmail.trim()}
                    type="submit"
                  >
                    {agencyEmailBusy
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
                onSubmit={(e) => void confirmAgencyEmailOtp(e)}
              >
                <label className="field-stack">
                  <span>
                    {ar
                      ? `أدخل الرمز المرسل إلى ${newAgencyEmail}`
                      : `6-digit OTP sent to ${newAgencyEmail}`}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={6}
                    required
                    placeholder="000000"
                    value={agencyOtpCode}
                    onChange={(e) =>
                      setAgencyOtpCode(
                        e.target.value.replace(/\D/g, '').slice(0, 6),
                      )
                    }
                  />
                </label>
                <div
                  className="row-actions"
                  style={{ alignItems: 'flex-end', paddingBottom: 2 }}
                >
                  <button
                    className="primary-action"
                    disabled={agencyEmailBusy || agencyOtpCode.length !== 6}
                    type="submit"
                  >
                    {agencyEmailBusy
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
                      setAgencyEmailStep('idle');
                      setAgencyOtpCode('');
                    }}
                  >
                    {ar ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'location' && (
        <form
          className="card settings-form"
          onSubmit={(event) => void saveLocation(event)}
        >
          <div className="settings-heading">
            <MapPin size={18} />
            <div>
              <h2>
                {ar
                  ? 'موقع الانطلاق الافتراضي وقواعد الحجز'
                  : 'Default departure address & booking rules'}
              </h2>
              <p className="muted">
                {ar
                  ? 'يُقترح هذا الموقع تلقائيًا عند إنشاء رحلة جديدة ويمكن تخصيصه لكل رحلة.'
                  : 'Suggested automatically when creating trips and customizable per trip.'}
              </p>
            </div>
          </div>

          {locSaved && (
            <div className="notice">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} />
                {ar ? 'تم حفظ إعدادات الموقع.' : 'Location settings saved.'}
              </span>
            </div>
          )}
          {locErr && <p className="form-error">{locErr}</p>}

          <div className="settings-grid">
            <label className="field-stack">
              <span>{ar ? 'الولاية' : 'Wilaya'}</span>
              <select
                name="agencyWilaya"
                required
                value={wilaya}
                onChange={(event) => setWilaya(event.target.value)}
              >
                <option value="">{ar ? 'اختر الولاية' : 'Select wilaya'}</option>
                {wilayas.map((item) => (
                  <option key={item.code} value={item.nameEn}>
                    {ar ? item.nameAr : item.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-stack">
              <span>{ar ? 'المدينة / البلدية' : 'City / Commune'}</span>
              <select
                name="agencyCity"
                required
                defaultValue={agency.agencyCity ?? ''}
                key={wilaya}
              >
                <option value="">{ar ? 'اختر المدينة' : 'Select city'}</option>
                {(selected?.cities ?? []).map((c) => (
                  <option key={c.nameEn} value={c.nameEn}>
                    {ar ? c.nameAr : c.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-stack full-field">
              <span>{ar ? 'العنوان الكامل' : 'Street address'}</span>
              <input
                name="agencyAddress"
                required
                defaultValue={agency.agencyAddress ?? ''}
              />
            </label>
            <label className="field-stack">
              <span>
                {ar
                  ? 'مهلة تأكيد الحجز (بالساعات)'
                  : 'Reservation decision window (hours)'}
              </span>
              <input
                name="reservationDecisionHours"
                type="number"
                min={1}
                max={168}
                defaultValue={agency.reservationDecisionHours ?? 48}
              />
            </label>
            <label className="field-stack">
              <span>
                {ar
                  ? 'الحد الأقصى للمقاعد في الحجز الواحد'
                  : 'Max seats per booking'}
              </span>
              <input
                name="maxTravelersPerBooking"
                type="number"
                min={1}
                max={20}
                defaultValue={agency.maxTravelersPerBooking ?? 10}
              />
            </label>
          </div>

          <LocationMapPicker
            ar={ar}
            defaultLatitude={
              agency.agencyLatitude ? Number(agency.agencyLatitude) : undefined
            }
            defaultLongitude={
              agency.agencyLongitude ? Number(agency.agencyLongitude) : undefined
            }
            latitudeName="agencyLatitude"
            longitudeName="agencyLongitude"
          />

          <div>
            <button
              className="primary-action"
              disabled={locSaving}
              type="submit"
            >
              {locSaving
                ? ar
                  ? 'جارٍ الحفظ…'
                  : 'Saving…'
                : ar
                  ? 'حفظ الموقع والقواعد'
                  : 'Save location & rules'}
            </button>
          </div>
        </form>
      )}

      {tab === 'profile' && <ProfileSettingsPanel ar={ar} />}
    </div>
  );
}

async function authed<T = unknown>(
  url: string,
  locale: string,
  init?: RequestInit,
): Promise<T> {
  const token = sessionStorage.getItem('tripi.accessToken');
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'Accept-Language': locale,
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

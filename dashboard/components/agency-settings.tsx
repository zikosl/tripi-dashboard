'use client';

import { FormEvent, useEffect, useState } from 'react';
import { IoCheckmarkCircleOutline, IoLocationOutline } from 'react-icons/io5';
import { LocationMapPicker } from './location-map-picker';
import { EmptyState, LoadingState, PageHeader } from './ui/dashboard-ui';

type Wilaya = {
  code: string;
  nameEn: string;
  nameAr: string;
  cities: Array<{ nameEn: string; nameAr: string }>;
};
type Agency = {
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

export function AgencySettings({ ar }: { ar: boolean }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
  const [agency, setAgency] = useState<Agency>();
  const [wilayas, setWilayas] = useState<Wilaya[]>([]);
  const [wilaya, setWilaya] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string>();
  const selected = wilayas.find(
    (item) => item.nameEn === wilaya || item.nameAr === wilaya,
  );

  useEffect(() => {
    const token = sessionStorage.getItem('tripi.accessToken');
    Promise.all([
      fetch(`${apiUrl}/public/locations`).then((response) => response.json()),
      fetch(`${apiUrl}/dashboard/organizer/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      }).then((response) => response.json()),
    ]).then(([locations, settings]) => {
      setWilayas(locations.data?.wilayas ?? locations.wilayas ?? []);
      const value = settings.data?.items?.[0] ?? settings.items?.[0];
      setAgency(value);
      setWilaya(value?.agencyWilaya ?? '');
    }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Request failed'));
  }, [apiUrl]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(undefined);
    const body: Record<string, unknown> = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    body.agencyLatitude = Number(body.agencyLatitude);
    body.agencyLongitude = Number(body.agencyLongitude);
    body.reservationDecisionHours = Number(body.reservationDecisionHours);
    body.maxTravelersPerBooking = Number(body.maxTravelersPerBooking);
    const token = sessionStorage.getItem('tripi.accessToken');
    const response = await fetch(
      `${apiUrl}/dashboard/organizer/settings/location`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      },
    );
    if (!response.ok) {
      setSaving(false);
      setError(ar ? 'تعذر حفظ إعدادات الوكالة.' : 'Could not save agency settings.');
      return;
    }
    setSaving(false);
    setSaved(true);
  }

  if (error && !agency) return <EmptyState error title={ar ? 'تعذر تحميل الإعدادات' : 'Could not load settings'} description={error} />;
  if (!agency) return <LoadingState label={ar ? 'جارٍ تحميل إعدادات الوكالة…' : 'Loading agency settings…'} />;

  return (
    <>
      <PageHeader
        eyebrow="Tripi Organizer"
        title={ar ? 'موقع الوكالة' : 'Agency location'}
        description={ar ? 'سيتم اقتراح هذا الموقع تلقائيًا كنقطة انطلاق عند إنشاء رحلة.' : 'This location will be suggested automatically when creating a trip.'}
      />
      <section className="card" style={{ marginBottom: 16 }}>
        <div className="panel-head" style={{ marginBottom: 10 }}>
          <div>
            <h2>{ar ? 'رصيد الوكالة' : 'Agency credit'}</h2>
            <p className="muted">
              {agency.creditExempt
                ? ar
                  ? 'الوكالة تعمل بالوضع المجاني بدون خصم رصيد.'
                  : 'Your agency is in free mode (no credit deducted).'
                : agency.allowNegativeCredit
                  ? ar
                    ? 'مسموح بالعمل برصيد سالب.'
                    : 'Negative balance is enabled for your agency.'
                  : ar
                    ? 'يُخصم الرصيد تلقائيًا عند تأكيد كل مشارك.'
                    : 'Credit is deducted per validated seat.'}
            </p>
          </div>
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
        <div className="agency-metrics">
          <div className="card" style={{ padding: 14 }}>
            <span>{ar ? 'الرصيد الحالي' : 'Current balance'}</span>
            <strong className="ltr-data">
              {new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 2 }).format(
                Number(agency.creditBalance ?? 0),
              )}{' '}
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
                : `${new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 2 }).format(
                    Number(agency.creditPerValidatedSeat ?? 0),
                  )} DZD`}
            </strong>
          </div>
        </div>
      </section>
      <form
        className="card settings-form"
        onSubmit={(event) => void save(event)}
      >
        <div className="settings-heading">
          <IoLocationOutline />
          <div>
            <h2>{ar ? 'العنوان الافتراضي' : 'Default departure address'}</h2>
            <p className="muted">
              {ar
                ? 'يمكن تغييره لكل رحلة.'
                : 'It can be changed for each trip.'}
            </p>
          </div>
        </div>
        <div className="settings-grid">
          <label>
            {ar ? 'الولاية' : 'Wilaya'}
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
          <label>
            {ar ? 'المدينة / البلدية' : 'City / commune'}
            <input
              defaultValue={agency?.agencyCity}
              list="agency-cities"
              name="agencyCity"
              required
            />
            <datalist id="agency-cities">
              {selected?.cities.map((city) => (
                <option
                  key={city.nameEn}
                  value={ar ? city.nameAr : city.nameEn}
                />
              ))}
            </datalist>
          </label>
          <label className="full-field">
            {ar ? 'العنوان' : 'Address'}
            <input
              defaultValue={agency?.agencyAddress}
              name="agencyAddress"
              placeholder={
                ar
                  ? 'اسم الشارع أو نقطة معروفة'
                  : 'Street or recognizable landmark'
              }
              required
            />
          </label>
          <label>
            {ar ? 'مهلة قبول الحجز (ساعة)' : 'Reservation decision time (hours)'}
            <input defaultValue={agency?.reservationDecisionHours ?? 48} min="1" max="168" name="reservationDecisionHours" required type="number" />
          </label>
          <label>
            {ar ? 'أقصى عدد مسافرين في الحجز' : 'Maximum travelers per booking'}
            <input defaultValue={agency?.maxTravelersPerBooking ?? 10} min="1" max="20" name="maxTravelersPerBooking" required type="number" />
          </label>
        </div>
        <LocationMapPicker
            ar={ar}
            latitudeName="agencyLatitude"
            longitudeName="agencyLongitude"
            defaultLatitude={Number(agency.agencyLatitude) || undefined}
            defaultLongitude={Number(agency.agencyLongitude) || undefined}
        />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="settings-save" disabled={saving} type="submit">
          {saved && <IoCheckmarkCircleOutline />}
          {saving
            ? ar
              ? 'جارٍ الحفظ…'
              : 'Saving…'
            : saved
              ? ar
                ? 'تم الحفظ'
                : 'Saved'
              : ar
                ? 'حفظ الموقع'
                : 'Save location'}
        </button>
      </form>
    </>
  );
}

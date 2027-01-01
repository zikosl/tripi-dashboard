'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  IoAlertCircleOutline,
  IoArrowBackOutline,
  IoCheckmarkCircleOutline,
  IoCloseCircleOutline,
  IoPeopleOutline,
  IoPersonAddOutline,
  IoRefreshOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import { enumLabel } from '../lib/enum-labels';
import {
  EmptyState,
  LoadingState,
  MetricCard,
  PageHeader,
  RetryButton,
  StatusBadge,
} from './ui/dashboard-ui';

type ParticipantBooking = {
  id: string;
  bookingReference: string;
  source: 'APP' | 'MANUAL';
  seatCount: number;
  totalAmount: string;
  creditDeducted: string;
  currency: string;
  status: string;
  approvalDeadline?: string | null;
  manualCustomerName?: string | null;
  manualCustomerPhone?: string | null;
  organizerNotes?: string | null;
  createdAt: string;
  customer?: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string | null;
  } | null;
  travelers: Array<{
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    passengerType: 'ADULT' | 'CHILD' | 'INFANT';
    phone?: string | null;
  }>;
};

type RosterData = {
  trip: {
    id: string;
    departureCity: string;
    destinationCity?: string | null;
    destinationNameSnapshot: string;
    startAt: string;
    totalSeats: number;
    reservedSeats: number;
    isFamilyOnly: boolean;
    pricePerPerson: string;
    translations: Array<{ locale: string; title: string }>;
    organizer: {
      id: string;
      name: string;
      creditBalance: string;
      creditPerValidatedSeat: string;
      creditExempt: boolean;
      allowNegativeCredit: boolean;
    };
  };
  creditStatus: {
    canBook: boolean;
    lowCreditAlert: boolean;
    mode: 'PREPAID' | 'FREE' | 'ALLOW_NEGATIVE';
  };
  participants: ParticipantBooking[];
};

const money = (value: unknown) =>
  `${new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 2 }).format(Number(value ?? 0))} DZD`;

function remainingHours(deadline?: string | null) {
  if (!deadline) return null;
  const diffMs = new Date(deadline).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 3_600_000));
}

export function TripParticipants({
  locale,
  role,
  tripId,
}: {
  locale: string;
  role: 'admin' | 'organizer';
  tripId: string;
}) {
  const ar = locale === 'ar';
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
  const [data, setData] = useState<RosterData>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);

  // Manual participant form
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [seatCount, setSeatCount] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setData(
        await api<RosterData>(`${apiUrl}/dashboard/trips/${tripId}/participants`),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [apiUrl, tripId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(bookingId: string, decision: 'ACCEPT' | 'REJECT') {
    let reason: string | undefined;
    if (decision === 'REJECT') {
      const entered = window.prompt(
        ar ? 'سبب الرفض:' : 'Reason for rejecting this participant:',
      );
      if (!entered?.trim()) return;
      reason = entered.trim();
    }
    setBusyId(bookingId);
    setError(undefined);
    try {
      await api(`${apiUrl}/dashboard/bookings/${bookingId}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, reason }),
      });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function extendDeadline(bookingId: string, hours: number) {
    setBusyId(bookingId);
    setError(undefined);
    try {
      await api(`${apiUrl}/dashboard/bookings/${bookingId}/extend`, {
        method: 'PATCH',
        body: JSON.stringify({
          hours,
          reason: ar
            ? `تمديد مهلة التأكيد بـ ${hours} ساعة`
            : `Extended validation window by +${hours}h`,
        }),
      });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function addManual(event: FormEvent) {
    event.preventDefault();
    if (!manualName.trim()) return;
    setBusyId('manual');
    setError(undefined);
    try {
      const parts = manualName.trim().split(/\s+/);
      const travelers = Array.from({ length: Math.max(seatCount, 1) }, (_, idx) => ({
        firstName: idx === 0 ? parts[0] : `${parts[0]} #${idx + 1}`,
        lastName: idx === 0 ? parts.slice(1).join(' ') : '',
        phone: idx === 0 ? manualPhone.trim() || undefined : undefined,
        passengerType: 'ADULT' as const,
      }));
      await api(`${apiUrl}/dashboard/${role}/bookings`, {
        method: 'POST',
        body: JSON.stringify({
          tripId,
          manualCustomerName: manualName.trim(),
          manualCustomerPhone: manualPhone.trim() || undefined,
          seatCount: Math.max(seatCount, 1),
          travelers,
          paymentMethod,
          notes: notes.trim() || undefined,
        }),
      });
      setShowManual(false);
      setManualName('');
      setManualPhone('');
      setSeatCount(1);
      setNotes('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <LoadingState
        label={ar ? 'جارٍ تحميل قائمة المشاركين…' : 'Loading participants…'}
      />
    );
  }
  if (!data) {
    return (
      <EmptyState
        error
        icon={<IoPeopleOutline />}
        title={ar ? 'تعذر تحميل المشاركين' : 'Could not load participants'}
        description={error}
        action={
          <RetryButton
            label={ar ? 'إعادة المحاولة' : 'Try again'}
            onClick={() => void load()}
          />
        }
      />
    );
  }

  const tripTitle =
    data.trip.translations.find((t) => t.locale === (ar ? 'AR' : 'EN'))?.title ??
    data.trip.translations[0]?.title ??
    'Trip';
  const pending = data.participants.filter((p) => p.status === 'PENDING_APPROVAL');
  const confirmed = data.participants.filter((p) =>
    ['CONFIRMED', 'APPROVED', 'COMPLETED'].includes(p.status),
  );
  const feePerSeat = data.trip.organizer.creditExempt
    ? 0
    : Number(data.trip.organizer.creditPerValidatedSeat);

  return (
    <div className="credit-workspace">
      <Link className="agency-back" href={`/${locale}/${role}/trips`}>
        <IoArrowBackOutline className="rtl-flip" />
        <span>{ar ? 'العودة إلى الرحلات' : 'Back to trips'}</span>
      </Link>

      <PageHeader
        eyebrow={`${data.trip.departureCity} → ${data.trip.destinationCity ?? data.trip.destinationNameSnapshot}`}
        title={tripTitle}
        description={
          ar
            ? `إدارة المشاركين وتأكيد الطلبات خلال 48 ساعة أو تمديد المهلة وإضافة مشاركين يدويًا.`
            : `Validate incoming participants within 48h, extend deadlines when needed, or add manual walk-in participants.`
        }
        action={
          <div className="row-actions">
            <button
              className="secondary-action"
              onClick={() => void load()}
              type="button"
            >
              <IoRefreshOutline />
              <span>{ar ? 'تحديث' : 'Refresh'}</span>
            </button>
            <button
              className="primary-action"
              onClick={() => setShowManual(true)}
              type="button"
            >
              <IoPersonAddOutline />
              <span>{ar ? 'إضافة مشارك يدوي' : 'Add manual participant'}</span>
            </button>
          </div>
        }
      />

      {error && (
        <div className="credit-alert danger" role="alert">
          <IoAlertCircleOutline size={20} />
          <span>{error}</span>
        </div>
      )}

      {data.creditStatus.lowCreditAlert && (
        <div
          className={`credit-alert ${data.creditStatus.canBook ? 'warning' : 'danger'}`}
          role="alert"
        >
          <IoAlertCircleOutline size={20} />
          <div>
            <strong>
              {ar
                ? `رصيد الوكالة الحالي: ${money(data.trip.organizer.creditBalance)}`
                : `Agency credit balance: ${money(data.trip.organizer.creditBalance)}`}
            </strong>
            <p>
              {ar
                ? 'أضف رصيدًا لتتمكن من تأكيد المشاركين الجدد دون انقطاع.'
                : 'Top up agency credit so you can keep validating participants without interruption.'}
            </p>
          </div>
        </div>
      )}

      <section className="grid metrics-grid">
        <MetricCard
          icon={<IoPeopleOutline />}
          label={ar ? 'المقاعد المحجوزة' : 'Seats occupied'}
          value={`${data.trip.reservedSeats} / ${data.trip.totalSeats}`}
        />
        <MetricCard
          icon={<IoTimeOutline />}
          label={ar ? 'بانتظار التأكيد (48 ساعة)' : 'Pending validation'}
          value={pending.length}
        />
        <MetricCard
          icon={<IoCheckmarkCircleOutline />}
          label={ar ? 'مؤكدون' : 'Validated'}
          value={confirmed.length}
        />
        <MetricCard
          icon={<IoAlertCircleOutline />}
          label={ar ? 'رسوم التأكيد / مقعد' : 'Validation fee / seat'}
          value={
            data.trip.organizer.creditExempt
              ? ar
                ? 'مجاني'
                : 'Free'
              : money(feePerSeat)
          }
        />
      </section>

      {pending.length > 0 && (
        <section className="card modern-panel">
          <div className="panel-head">
            <div>
              <h2>
                {ar
                  ? 'طلبات بانتظار التأكيد (مهلة 48 ساعة)'
                  : 'Pending validation queue (48h window)'}
              </h2>
              <p className="muted">
                {ar
                  ? 'قم بتأكيد المشارك لخصم الرسوم وتثبيت المقعد، أو مدّد المهلة عند الحاجة.'
                  : 'Validate to confirm seats and deduct credit, or extend the window if you need more time.'}
              </p>
            </div>
          </div>
          <div className="participant-list">
            {pending.map((item) => {
              const hrs = remainingHours(item.approvalDeadline);
              const name = item.customer
                ? `${item.customer.firstName} ${item.customer.lastName}`
                : (item.manualCustomerName ?? '—');
              const phone = item.customer?.phone ?? item.manualCustomerPhone;
              const fee = feePerSeat * item.seatCount;
              return (
                <article className="participant-card" key={item.id}>
                  <div className="participant-main">
                    <div className="participant-title">
                      <strong>{name}</strong>
                      <span className="pill-neutral ltr-data">{item.bookingReference}</span>
                      <span className="pill-warning">
                        <IoTimeOutline size={13} />
                        {hrs !== null
                          ? ar
                            ? `متبقي ${hrs} ساعة`
                            : `${hrs}h left`
                          : ar
                            ? 'قيد الانتظار'
                            : 'Pending'}
                      </span>
                    </div>
                    <p className="muted">
                      {item.seatCount} {ar ? 'مقعد' : 'seat(s)'} · {money(item.totalAmount)}
                      {phone ? ` · ${phone}` : ''}
                      {fee > 0
                        ? ` · ${ar ? `خصم التأكيد: ${money(fee)}` : `Credit fee: ${money(fee)}`}`
                        : ''}
                    </p>
                  </div>
                  <div className="row-actions">
                    <button
                      className="row-action"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item.id, 'ACCEPT')}
                      type="button"
                    >
                      <IoCheckmarkCircleOutline />
                      {ar ? 'تأكيد' : 'Validate'}
                    </button>
                    <button
                      className="row-action secondary-action"
                      disabled={busyId === item.id}
                      onClick={() => void extendDeadline(item.id, 24)}
                      type="button"
                    >
                      <IoTimeOutline />
                      {ar ? '+24 ساعة' : '+24h'}
                    </button>
                    <button
                      className="row-action secondary-action"
                      disabled={busyId === item.id}
                      onClick={() => void extendDeadline(item.id, 48)}
                      type="button"
                    >
                      {ar ? '+48 ساعة' : '+48h'}
                    </button>
                    <button
                      className="row-action danger-action"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item.id, 'REJECT')}
                      type="button"
                    >
                      <IoCloseCircleOutline />
                      {ar ? 'رفض' : 'Reject'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="card modern-panel">
        <div className="panel-head">
          <div>
            <h2>{ar ? 'كل المشاركين في هذه الرحلة' : 'All trip participants'}</h2>
          </div>
        </div>
        {data.participants.length === 0 ? (
          <p className="muted">
            {ar
              ? 'لا يوجد مشاركون في هذه الرحلة بعد.'
              : 'No participants registered for this trip yet.'}
          </p>
        ) : (
          <div className="participant-list">
            {data.participants.map((item) => {
              const name = item.customer
                ? `${item.customer.firstName} ${item.customer.lastName}`
                : (item.manualCustomerName ?? '—');
              const phone = item.customer?.phone ?? item.manualCustomerPhone;
              return (
                <article className="participant-card" key={item.id}>
                  <div className="participant-main">
                    <div className="participant-title">
                      <strong>{name}</strong>
                      <span className="pill-neutral ltr-data">{item.bookingReference}</span>
                      <span className="pill-neutral">
                        {item.source === 'MANUAL'
                          ? ar
                            ? 'يدوي'
                            : 'Manual'
                          : ar
                            ? 'تطبيق'
                            : 'App'}
                      </span>
                      <StatusBadge
                        value={item.status}
                        label={enumLabel(item.status, ar)}
                      />
                    </div>
                    <p className="muted">
                      {item.seatCount} {ar ? 'مقعد' : 'seat(s)'} · {money(item.totalAmount)}
                      {phone ? ` · ${phone}` : ''}
                      {Number(item.creditDeducted) > 0
                        ? ` · ${ar ? `الرصيد المخصوم: ${money(item.creditDeducted)}` : `Credit deducted: ${money(item.creditDeducted)}`}`
                        : ''}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {showManual && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="card modal-card" onSubmit={addManual}>
            <h3>{ar ? 'إضافة مشارك يدويًا' : 'Add manual participant'}</h3>
            <p className="muted">
              {ar
                ? 'أضف عميلاً حجز عبر الهاتف أو المكتب. سيتم حجز المقاعد وتأكيده مباشرة.'
                : 'Register a walk-in or phone client directly. Seats are reserved and confirmed immediately.'}
            </p>
            <label className="field-stack">
              <span>{ar ? 'الاسم الكامل' : 'Full name'}</span>
              <input
                required
                placeholder={ar ? 'مثال: كريم بن علي' : 'e.g. Karim Benali'}
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
              />
            </label>
            <label className="field-stack">
              <span>{ar ? 'رقم الهاتف' : 'Phone number'}</span>
              <input
                placeholder="0555 00 00 00"
                type="tel"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
              />
            </label>
            <div className="modal-row-2">
              <label className="field-stack">
                <span>{ar ? 'عدد المقاعد' : 'Seats'}</span>
                <input
                  min="1"
                  max={Math.max(data.trip.totalSeats - data.trip.reservedSeats, 1)}
                  required
                  type="number"
                  value={seatCount}
                  onChange={(e) => setSeatCount(Number(e.target.value))}
                />
              </label>
              <label className="field-stack">
                <span>{ar ? 'طريقة الدفع' : 'Payment'}</span>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as 'CASH' | 'BANK_TRANSFER')
                  }
                >
                  <option value="CASH">{ar ? 'نقدًا' : 'Cash'}</option>
                  <option value="BANK_TRANSFER">
                    {ar ? 'تحويل بنكي / CCP' : 'Bank / CCP transfer'}
                  </option>
                </select>
              </label>
            </div>
            <label className="field-stack">
              <span>{ar ? 'ملاحظات (اختياري)' : 'Notes (optional)'}</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            <div className="modal-actions">
              <button
                className="secondary-action"
                onClick={() => setShowManual(false)}
                type="button"
              >
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                className="primary-action"
                disabled={busyId === 'manual'}
                type="submit"
              >
                {busyId === 'manual'
                  ? ar
                    ? 'جارٍ الإضافة…'
                    : 'Adding…'
                  : ar
                    ? 'إضافة وتأكيد'
                    : 'Add & confirm'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const token = sessionStorage.getItem('tripi.accessToken');
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: T;
    error?: { message?: string | string[] };
    message?: string;
  };
  if (!response.ok) {
    throw new Error(
      Array.isArray(payload.error?.message)
        ? payload.error.message.join(' ')
        : (payload.error?.message ?? payload.message ?? 'Request failed.'),
    );
  }
  return payload.data ?? (payload as T);
}

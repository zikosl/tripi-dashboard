'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  IoAddCircleOutline,
  IoAlertCircleOutline,
  IoCheckmarkCircle,
  IoOptionsOutline,
  IoRefreshOutline,
  IoShieldCheckmarkOutline,
  IoWalletOutline,
} from 'react-icons/io5';
import {
  DataTable,
  EmptyState,
  LoadingState,
  MetricCard,
  PageHeader,
  RetryButton,
  StatusBadge,
} from './ui/dashboard-ui';

type AgencyCreditRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  isVerified: boolean;
  creditBalance: string;
  creditPerValidatedSeat: string;
  creditExempt: boolean;
  allowNegativeCredit: boolean;
  creditMode: 'PREPAID' | 'FREE' | 'ALLOW_NEGATIVE';
  canAcceptBookings: boolean;
  lowCreditAlert: boolean;
};

type AdminCreditSummary = {
  scope: 'ADMIN';
  totalBalance: string;
  totalToppedUp: string;
  totalDeducted: string;
  blockedAgenciesCount: number;
  exemptAgenciesCount: number;
  negativeAllowedCount: number;
  agencies: AgencyCreditRow[];
};

type OrganizerCreditSummary = {
  scope: 'ORGANIZER';
  id: string;
  name: string;
  isVerified: boolean;
  creditBalance: string;
  creditPerValidatedSeat: string;
  creditExempt: boolean;
  allowNegativeCredit: boolean;
  creditMode: 'PREPAID' | 'FREE' | 'ALLOW_NEGATIVE';
  canAcceptBookings: boolean;
  lowCreditAlert: boolean;
  totalToppedUp: string;
  totalDeducted: string;
};

type CreditTx = {
  id: string;
  type: 'TOP_UP' | 'VALIDATION_DEDUCTION' | 'REVERSAL' | 'ADJUSTMENT';
  amount: string;
  balanceAfter: string;
  seatCount?: number | null;
  note?: string | null;
  createdAt: string;
  organizer?: { id: string; name: string };
  booking?: { id: string; bookingReference: string } | null;
};

const money = (value: unknown) =>
  `${new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 2 }).format(Number(value ?? 0))} DZD`;

export function CreditDashboard({
  ar,
  role,
}: {
  ar: boolean;
  role: 'admin' | 'organizer';
}) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
  const [summary, setSummary] = useState<
    AdminCreditSummary | OrganizerCreditSummary
  >();
  const [transactions, setTransactions] = useState<CreditTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // Admin modals
  const [topUpTarget, setTopUpTarget] = useState<AgencyCreditRow | null>(null);
  const [topUpAmount, setTopUpAmount] = useState('5000');
  const [topUpNote, setTopUpNote] = useState('');

  const [settingsTarget, setSettingsTarget] = useState<AgencyCreditRow | null>(
    null,
  );
  const [feePerSeat, setFeePerSeat] = useState('500');
  const [creditExempt, setCreditExempt] = useState(false);
  const [allowNegativeCredit, setAllowNegativeCredit] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const [s, t] = await Promise.all([
        api<AdminCreditSummary | OrganizerCreditSummary>(
          `${apiUrl}/dashboard/credit/summary`,
        ),
        api<CreditTx[]>(`${apiUrl}/dashboard/credit/transactions`),
      ]);
      setSummary(s);
      setTransactions(t);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleTopUp(event: FormEvent) {
    event.preventDefault();
    if (!topUpTarget || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(`${apiUrl}/dashboard/admin/organizers/${topUpTarget.id}/credit/top-up`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(topUpAmount),
          note: topUpNote.trim() || undefined,
        }),
      });
      setTopUpTarget(null);
      setTopUpAmount('5000');
      setTopUpNote('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault();
    if (!settingsTarget || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(
        `${apiUrl}/dashboard/admin/organizers/${settingsTarget.id}/credit/settings`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            creditPerValidatedSeat: Number(feePerSeat),
            creditExempt,
            allowNegativeCredit,
          }),
        },
      );
      setSettingsTarget(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function openSettings(agency: AgencyCreditRow) {
    setSettingsTarget(agency);
    setFeePerSeat(String(Number(agency.creditPerValidatedSeat)));
    setCreditExempt(agency.creditExempt);
    setAllowNegativeCredit(agency.allowNegativeCredit);
  }

  if (loading) {
    return (
      <LoadingState
        label={ar ? 'جارٍ تحميل محفظة الرصيد…' : 'Loading credit wallet…'}
      />
    );
  }
  if (!summary) {
    return (
      <EmptyState
        error
        icon={<IoWalletOutline />}
        title={ar ? 'تعذر تحميل بيانات الرصيد' : 'Could not load credit data'}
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

  const modeLabel = (mode: AgencyCreditRow['creditMode']) => {
    if (mode === 'FREE') return ar ? 'مجاني (بدون رصيد)' : 'Free mode';
    if (mode === 'ALLOW_NEGATIVE')
      return ar ? 'يسمح بالرصيد السالب' : 'Negative allowed';
    return ar ? 'رصيد مسبق الدفع' : 'Prepaid credit';
  };

  const txLabel = (type: CreditTx['type']) => {
    if (type === 'TOP_UP') return ar ? 'شحن رصيد' : 'Top-up';
    if (type === 'VALIDATION_DEDUCTION')
      return ar ? 'خصم تأكيد مشارك' : 'Participant validation';
    if (type === 'REVERSAL') return ar ? 'استرجاع رصيد' : 'Refund';
    return ar ? 'تعديل يدوي' : 'Adjustment';
  };

  return (
    <div className="credit-workspace">
      <PageHeader
        eyebrow={ar ? 'محفظة الرصيد' : 'Credit wallet'}
        title={
          role === 'admin'
            ? ar
              ? 'إدارة رصيد الوكالات'
              : 'Agency credit management'
            : ar
              ? 'رصيد الوكالة'
              : 'My agency credit'
        }
        description={
          role === 'admin'
            ? ar
              ? 'تحكم في رصيد كل وكالة، رسوم كل مقعد مؤكد، الوضع المجاني، أو السماح بالرصيد السالب.'
              : 'Configure agency balances, per-validated-seat fees, free mode, or negative balance permissions.'
            : ar
              ? 'يُخصم الرصيد تلقائيًا عند تأكيد كل مشارك. تأكد من توفر رصيد كافٍ لاستقبال الحجوزات.'
              : 'Credit is deducted per validated seat. Keep your balance topped up so travelers can reserve your trips.'
        }
        action={
          <button
            className="secondary-action"
            onClick={() => void load()}
            type="button"
          >
            <IoRefreshOutline />
            <span>{ar ? 'تحديث' : 'Refresh'}</span>
          </button>
        }
      />

      {error && (
        <div className="credit-alert danger" role="alert">
          <IoAlertCircleOutline size={20} />
          <span>{error}</span>
        </div>
      )}

      {summary.scope === 'ORGANIZER' && summary.lowCreditAlert && (
        <div
          className={`credit-alert ${summary.canAcceptBookings ? 'warning' : 'danger'}`}
          role="alert"
        >
          <IoAlertCircleOutline size={22} />
          <div>
            <strong>
              {!summary.canAcceptBookings
                ? ar
                  ? 'رصيدك غير كافٍ — الحجوزات متوقفة مؤقتًا'
                  : 'Insufficient credit — new reservations are paused'
                : ar
                  ? 'تنبيه: رصيدك منخفض'
                  : 'Low credit balance alert'}
            </strong>
            <p>
              {!summary.canAcceptBookings
                ? ar
                  ? 'يرجى شحن رصيد الوكالة لدى إدارة تريبي حتى يتمكن العملاء من حجز رحلاتك.'
                  : 'Clients cannot reserve your trips until you add credit. Contact Tripi admin to top up your wallet.'
                : ar
                  ? 'أضف رصيدًا قريبًا لتجنب توقف استقبال الحجوزات الجديدة.'
                  : 'Top up your balance soon to avoid any interruption to new bookings.'}
            </p>
          </div>
        </div>
      )}

      {summary.scope === 'ADMIN' ? (
        <>
          <section className="grid metrics-grid">
            <MetricCard
              icon={<IoWalletOutline />}
              label={ar ? 'إجمالي أرصدة الوكالات' : 'Total agency balances'}
              value={money(summary.totalBalance)}
            />
            <MetricCard
              icon={<IoAddCircleOutline />}
              label={ar ? 'إجمالي الشحن' : 'Total topped up'}
              value={money(summary.totalToppedUp)}
            />
            <MetricCard
              icon={<IoCheckmarkCircle />}
              label={ar ? 'إجمالي الخصومات' : 'Total validated fees'}
              value={money(summary.totalDeducted)}
            />
            <MetricCard
              icon={<IoAlertCircleOutline />}
              label={ar ? 'وكالات بدون رصيد' : 'Blocked (no credit)'}
              value={summary.blockedAgenciesCount}
            />
          </section>

          <section className="card modern-panel">
            <div className="panel-head">
              <div>
                <h2>{ar ? 'أرصدة وإعدادات الوكالات' : 'Agencies & credit rules'}</h2>
                <p className="muted">
                  {ar
                    ? 'اضغط شحن لإضافة رصيد، أو إعدادات لضبط السعر للمقعد والوضع المجاني أو السالب.'
                    : 'Top up an agency wallet or configure per-seat fee, free mode, and negative balance access.'}
                </p>
              </div>
            </div>
            <DataTable
              emptyLabel={ar ? 'لا توجد وكالات.' : 'No agencies found.'}
              headers={[
                ar ? 'الوكالة' : 'Agency',
                ar ? 'الرصيد الحالي' : 'Balance',
                ar ? 'الرسوم / مقعد' : 'Fee / seat',
                ar ? 'الوضع' : 'Mode',
                ar ? 'حالة الحجز' : 'Booking status',
                ar ? 'إجراءات' : 'Actions',
              ]}
              rows={summary.agencies.map((agency) => [
                <div className="agency-cell" key={agency.id}>
                  <strong>{agency.name}</strong>
                  {agency.isVerified && (
                    <span className="pill-verified">
                      <IoShieldCheckmarkOutline size={13} />
                      {ar ? 'موثقة' : 'Verified'}
                    </span>
                  )}
                </div>,
                <strong
                  className={`ltr-data${Number(agency.creditBalance) <= 0 && !agency.creditExempt ? ' text-danger' : ''}`}
                  key="bal"
                >
                  {money(agency.creditBalance)}
                </strong>,
                <span className="ltr-data" key="fee">{money(agency.creditPerValidatedSeat)}</span>,
                <span className="pill-neutral" key="mode">
                  {modeLabel(agency.creditMode)}
                </span>,
                <StatusBadge
                  key="st"
                  value={agency.canAcceptBookings ? 'ACTIVE' : 'SUSPENDED'}
                  label={
                    agency.canAcceptBookings
                      ? ar
                        ? 'مفتوح للحجز'
                        : 'Accepting bookings'
                      : ar
                        ? 'متوقف (أضف رصيد)'
                        : 'Blocked (no credit)'
                  }
                />,
                <div className="row-actions" key="act">
                  <button
                    className="row-action"
                    onClick={() => {
                      setTopUpTarget(agency);
                      setTopUpAmount('5000');
                      setTopUpNote('');
                    }}
                    type="button"
                  >
                    <IoAddCircleOutline />
                    {ar ? 'شحن' : 'Top up'}
                  </button>
                  <button
                    className="row-action secondary-action"
                    onClick={() => openSettings(agency)}
                    type="button"
                  >
                    <IoOptionsOutline />
                    {ar ? 'إعدادات' : 'Settings'}
                  </button>
                </div>,
              ])}
            />
          </section>
        </>
      ) : (
        <section className="grid metrics-grid">
          <MetricCard
            icon={<IoWalletOutline />}
            label={ar ? 'الرصيد المتاح' : 'Available credit'}
            value={money(summary.creditBalance)}
          />
          <MetricCard
            icon={<IoOptionsOutline />}
            label={ar ? 'تكلفة كل مقعد مؤكد' : 'Fee per validated seat'}
            value={
              summary.creditExempt
                ? ar
                  ? 'مجاني'
                  : 'Free'
                : money(summary.creditPerValidatedSeat)
            }
          />
          <MetricCard
            icon={<IoShieldCheckmarkOutline />}
            label={ar ? 'نظام الرصيد' : 'Credit mode'}
            value={modeLabel(summary.creditMode)}
          />
          <MetricCard
            icon={<IoCheckmarkCircle />}
            label={ar ? 'إجمالي المستهلك' : 'Total used'}
            value={money(summary.totalDeducted)}
          />
        </section>
      )}

      <section className="card modern-panel">
        <div className="panel-head">
          <div>
            <h2>{ar ? 'سجل حركات الرصيد' : 'Credit transactions'}</h2>
            <p className="muted">
              {ar
                ? 'كل عمليات الشحن وخصم تأكيد المشاركين والاسترجاع.'
                : 'Every top-up, participant validation deduction, and refund.'}
            </p>
          </div>
        </div>
        <DataTable
          emptyLabel={ar ? 'لا توجد حركات رصيد بعد.' : 'No credit transactions yet.'}
          headers={[
            ...(role === 'admin' ? [ar ? 'الوكالة' : 'Agency'] : []),
            ar ? 'النوع' : 'Type',
            ar ? 'المبلغ' : 'Amount',
            ar ? 'الرصيد بعد العملية' : 'Balance after',
            ar ? 'المرجع / ملاحظة' : 'Reference / note',
            ar ? 'التاريخ' : 'Date',
          ]}
          rows={transactions.map((tx) => [
            ...(role === 'admin' ? [tx.organizer?.name ?? '—'] : []),
            <span className="pill-neutral" key="type">
              {txLabel(tx.type)}
            </span>,
            <strong
              className={`ltr-data${Number(tx.amount) < 0 ? ' text-danger' : ' text-success'}`}
              key="amt"
            >
              {Number(tx.amount) > 0 ? '+' : ''}
              {money(tx.amount)}
            </strong>,
            <span className="ltr-data" key="after">{money(tx.balanceAfter)}</span>,
            tx.booking?.bookingReference
              ? `${tx.booking.bookingReference}${tx.note ? ` · ${tx.note}` : ''}`
              : (tx.note ?? '—'),
            new Intl.DateTimeFormat(ar ? 'ar-DZ' : 'en-GB', {
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(new Date(tx.createdAt)),
          ])}
        />
      </section>

      {topUpTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="card modal-card" onSubmit={handleTopUp}>
            <h3>
              {ar
                ? `شحن رصيد · ${topUpTarget.name}`
                : `Top up credit · ${topUpTarget.name}`}
            </h3>
            <p className="muted">
              {ar
                ? `الرصيد الحالي: ${money(topUpTarget.creditBalance)}. يمكنك إدخال رقم موجب للشحن أو سالب للتعديل.`
                : `Current balance: ${money(topUpTarget.creditBalance)}. Enter a positive amount to top up or negative to adjust.`}
            </p>
            <label className="field-stack">
              <span>{ar ? 'المبلغ (DZD)' : 'Amount (DZD)'}</span>
              <input
                required
                step="50"
                type="number"
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
              />
            </label>
            <label className="field-stack">
              <span>{ar ? 'ملاحظة (اختياري)' : 'Note (optional)'}</span>
              <input
                placeholder={ar ? 'مثال: دفع نقدي / تحويل بريدي' : 'e.g. Cash / CCP transfer'}
                type="text"
                value={topUpNote}
                onChange={(e) => setTopUpNote(e.target.value)}
              />
            </label>
            <div className="modal-actions">
              <button
                className="secondary-action"
                onClick={() => setTopUpTarget(null)}
                type="button"
              >
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
              <button className="primary-action" disabled={busy} type="submit">
                {busy
                  ? ar
                    ? 'جارٍ الحفظ…'
                    : 'Saving…'
                  : ar
                    ? 'تأكيد الشحن'
                    : 'Apply credit'}
              </button>
            </div>
          </form>
        </div>
      )}

      {settingsTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="card modal-card" onSubmit={handleSaveSettings}>
            <h3>
              {ar
                ? `إعدادات الرصيد · ${settingsTarget.name}`
                : `Credit rules · ${settingsTarget.name}`}
            </h3>
            <label className="field-stack">
              <span>
                {ar
                  ? 'المبلغ المخصوم لكل مقعد مؤكد (DZD)'
                  : 'Fee per validated seat (DZD)'}
              </span>
              <input
                min="0"
                required
                step="50"
                type="number"
                value={feePerSeat}
                onChange={(e) => setFeePerSeat(e.target.value)}
              />
            </label>
            <label className="toggle-row">
              <input
                checked={creditExempt}
                onChange={(e) => setCreditExempt(e.target.checked)}
                type="checkbox"
              />
              <div>
                <strong>
                  {ar
                    ? 'الوضع المجاني (العمل بدون رصيد)'
                    : 'Free mode (work without credit)'}
                </strong>
                <small>
                  {ar
                    ? 'لا يتم خصم أي رصيد ويمكن للعملاء الحجز دائمًا.'
                    : 'No credit is deducted and reservations are never blocked.'}
                </small>
              </div>
            </label>
            <label className="toggle-row">
              <input
                checked={allowNegativeCredit}
                disabled={creditExempt}
                onChange={(e) => setAllowNegativeCredit(e.target.checked)}
                type="checkbox"
              />
              <div>
                <strong>
                  {ar
                    ? 'السماح بالعمل برصيد سالب'
                    : 'Allow working with negative balance'}
                </strong>
                <small>
                  {ar
                    ? 'يستمر استقبال وتأكيد الحجوزات حتى لو أصبح الرصيد أقل من صفر.'
                    : 'Agency can keep receiving and validating clients below 0 DZD.'}
                </small>
              </div>
            </label>
            <div className="modal-actions">
              <button
                className="secondary-action"
                onClick={() => setSettingsTarget(null)}
                type="button"
              >
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
              <button className="primary-action" disabled={busy} type="submit">
                {busy
                  ? ar
                    ? 'جارٍ الحفظ…'
                    : 'Saving…'
                  : ar
                    ? 'حفظ الإعدادات'
                    : 'Save rules'}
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
    cache: 'no-store',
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

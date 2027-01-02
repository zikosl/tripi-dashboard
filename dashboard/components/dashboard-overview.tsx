'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  IoAirplaneOutline,
  IoAlertCircleOutline,
  IoCalendarClearOutline,
  IoPeopleOutline,
  IoPulseOutline,
  IoTimeOutline,
  IoWalletOutline,
} from 'react-icons/io5';
import { AsyncButton } from './async-button';
import { EmptyState, MetricCard } from './ui/dashboard-ui';

type Data = {
  metrics: Record<string, number | string>;
  credit?: {
    status?: string;
    creditBalance: string;
    creditPerValidatedSeat: string;
    creditExempt: boolean;
    allowNegativeCredit: boolean;
    creditMode: 'PREPAID' | 'FREE' | 'ALLOW_NEGATIVE';
    canAcceptBookings: boolean;
    lowCreditAlert: boolean;
  };
  items: Array<Record<string, unknown>>;
};
type Envelope =
  | { success: true; data: Data }
  | { success: false; error: { message: string | string[] } };

const metricIcons = {
  organizers: IoPeopleOutline,
  trips: IoAirplaneOutline,
  bookings: IoCalendarClearOutline,
  pendingApprovals: IoTimeOutline,
  creditBalance: IoWalletOutline,
  payments: IoWalletOutline,
  revenue: IoWalletOutline,
  occupancy: IoPulseOutline,
};

export function DashboardOverview({
  locale,
  role,
}: {
  locale: string;
  role: 'admin' | 'organizer';
}) {
  const ar = locale === 'ar';
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const token = sessionStorage.getItem('tripi.accessToken');
    fetch(
      `${process.env.NEXT_PUBLIC_API_URL ?? '/api/v1'}/dashboard/${role}/overview`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal: controller.signal,
      },
    )
      .then(async (response) => {
        const body = (await response.json()) as Envelope;
        if (!response.ok || !body.success)
          throw new Error(
            body.success ? 'Request failed' : String(body.error.message),
          );
        setData(body.data);
      })
      .catch((cause) => {
        if (!(cause instanceof DOMException && cause.name === 'AbortError'))
          setError(cause instanceof Error ? cause.message : 'Request failed');
      });
    return () => controller.abort();
  }, [revision, role]);

  if (error)
    return (
      <EmptyState
        error
        title={ar ? 'تعذر تحميل لوحة التحكم' : 'Could not load the dashboard'}
        description={error}
        action={<AsyncButton
          className="secondary-action"
          onAction={() => {
            setError(null);
            setRevision((value) => value + 1);
          }}
          pendingLabel={ar ? 'جارٍ المحاولة…' : 'Retrying…'}
        >
          {ar ? 'إعادة المحاولة' : 'Retry'}
        </AsyncButton>}
      />
    );
  if (!data)
    return (
      <section className="grid metrics-grid" aria-busy="true">
        {[1, 2, 3, 4].map((item) => (
          <article className="card metric-placeholder" key={item} />
        ))}
      </section>
    );

  const labels =
    role === 'admin'
      ? {
          organizers: ['المنظمون النشطون', 'Active organizers'],
          trips: ['الرحلات المنشورة', 'Published trips'],
          bookings: ['الحجوزات المؤكدة', 'Confirmed bookings'],
          revenue: ['الإيرادات', 'Revenue'],
          occupancy: ['متوسط الإشغال', 'Average occupancy'],
        }
      : {
          trips: ['الرحلات القادمة', 'Upcoming trips'],
          bookings: ['الحجوزات المؤكدة', 'Confirmed bookings'],
          pendingApprovals: ['بانتظار التأكيد (48 ساعة)', 'Pending validation'],
          creditBalance: ['رصيد الوكالة', 'Agency credit'],
          revenue: ['الإيرادات', 'Revenue'],
          occupancy: ['متوسط الإشغال', 'Average occupancy'],
        };

  return (
    <>
      {role === 'organizer' && data.credit?.status && data.credit.status !== 'APPROVED' && (
        <div className="credit-alert warning" role="alert">
          <IoAlertCircleOutline size={22} />
          <div style={{ flex: 1 }}>
            <strong>
              {ar
                ? 'حساب الوكالة قيد المراجعة من طرف الإدارة'
                : 'Your agency account is pending admin validation'}
            </strong>
            <p>
              {ar
                ? 'أكمل معلومات وكالتك في الإعدادات أو تواصل مع الإدارة عبر التذاكر. يُفتح إنشاء الرحلات فور اعتماد حسابك.'
                : 'Complete your agency profile in Settings or open a support ticket. Trip creation unlocks once an admin validates your account.'}
            </p>
          </div>
          <Link className="row-action" href={`/${locale}/organizer/support`}>
            {ar ? 'التواصل مع الإدارة' : 'Contact admin'}
          </Link>
        </div>
      )}
      {role === 'organizer' && data.credit?.lowCreditAlert && (
        <div
          className={`credit-alert ${data.credit.canAcceptBookings ? 'warning' : 'danger'}`}
          role="alert"
        >
          <IoAlertCircleOutline size={22} />
          <div>
            <strong>
              {!data.credit.canAcceptBookings
                ? ar
                  ? 'رصيدك غير كافٍ — لا يمكن للعملاء حجز رحلاتك حاليًا'
                  : 'Insufficient credit — clients cannot reserve your trips'
                : ar
                  ? 'تنبيه: رصيد الوكالة منخفض'
                  : 'Low agency credit balance'}
            </strong>
            <p>
              {ar
                ? `الرصيد الحالي: ${data.credit.creditBalance} DZD. يرجى شحن الرصيد عبر إدارة تريبي.`
                : `Current balance: ${data.credit.creditBalance} DZD. Please contact Tripi admin to add credit.`}
            </p>
          </div>
        </div>
      )}
      <section className="grid metrics-grid">
        {Object.entries(data.metrics).map(([key, value]) => {
          const Icon =
            metricIcons[key as keyof typeof metricIcons] ?? IoPulseOutline;
          return (
            <MetricCard
              icon={<Icon />}
              key={key}
              label={labels[key as keyof typeof labels]?.[ar ? 0 : 1] ?? key}
              value={value}
            />
          );
        })}
      </section>
      <section className="card activity-card">
        <div className="section-heading">
          <div>
            <span className="section-kicker">{ar ? 'مباشر' : 'Live'}</span>
            <h2>{ar ? 'آخر النشاطات' : 'Recent activity'}</h2>
          </div>
          <IoTimeOutline aria-hidden="true" />
        </div>
        {data.items.length ? (
          <ul className="activity-list">
            {data.items.map((item, index) => (
              <li key={String(item.id ?? index)}>
                <span className="activity-dot" aria-hidden="true" />
                <strong>
                  {String(
                    item.action ??
                      item.bookingReference ??
                      (ar ? 'نشاط تريبي' : 'Tripi activity'),
                  )}
                </strong>
                <span className="muted">
                  {item.createdAt
                    ? new Date(String(item.createdAt)).toLocaleString(locale)
                    : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            {ar ? 'لا توجد نشاطات حديثة.' : 'No recent activity.'}
          </p>
        )}
      </section>
    </>
  );
}

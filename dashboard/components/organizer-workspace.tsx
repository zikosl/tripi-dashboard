'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  IoArrowBackOutline,
  IoBusinessOutline,
  IoCalendarOutline,
  IoCashOutline,
  IoCheckmarkCircle,
  IoDocumentTextOutline,
  IoLocationOutline,
  IoPeopleOutline,
  IoReceiptOutline,
  IoRefreshOutline,
  IoStar,
  IoTimeOutline,
  IoWalletOutline,
} from 'react-icons/io5';
import { enumLabel } from '../lib/enum-labels';
import { DataTable, EmptyState, LoadingState, RetryButton, StatusBadge } from './ui/dashboard-ui';

type Tab = 'overview' | 'finance' | 'trips' | 'bookings' | 'team' | 'reviews' | 'activity';
type Person = { id: string; firstName: string; lastName: string; email: string; phone?: string; role: string; status: string; lastLoginAt?: string };
type Workspace = {
  organizer: Record<string, unknown> & { id: string; name: string; slug: string; email: string; phone?: string; status: string; isVerified: boolean; commissionRate: string; agencyWilaya?: string; agencyCity?: string; agencyAddress?: string; reservationDecisionHours: number; maxTravelersPerBooking: number; members: Array<{ id: string; isOwner: boolean; user: Person }> };
  metrics: { trips: number; bookings: number; paidRevenue: number; occupancy: number; averageRating: number; reviewCount: number };
  finance: Record<string, number>;
  trips: Array<Record<string, unknown>>;
  bookings: Array<Record<string, unknown>>;
  reviews: { agency: Array<Record<string, unknown>>; trips: Array<Record<string, unknown>> };
  complaints: Array<Record<string, unknown>>;
  entries: Array<Record<string, unknown>>;
  settlements: Array<Record<string, unknown>>;
  activity: Array<Record<string, unknown>>;
};

const money = (value: unknown) => `${new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 2 }).format(Number(value ?? 0))} DZD`;
const date = (value: unknown, ar: boolean) => value ? new Intl.DateTimeFormat(ar ? 'ar-DZ' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(String(value))) : '—';
const title = (item: Record<string, unknown>, ar: boolean) => {
  const translations = (item.translations ?? []) as Array<Record<string, unknown>>;
  const match = translations.find((entry) => entry.locale === (ar ? 'AR' : 'EN')) ?? translations[0];
  return String(match?.title ?? match?.name ?? '—');
};

export function OrganizerWorkspace({ organizerId, locale }: { organizerId: string; locale: string }) {
  const ar = locale === 'ar';
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
  const [data, setData] = useState<Workspace>();
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const load = useCallback(async () => {
    setLoading(true); setError(undefined);
    try { setData(await api<Workspace>(`${apiUrl}/dashboard/admin/organizers/${organizerId}/workspace`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setLoading(false); }
  }, [apiUrl, organizerId]);
  useEffect(() => { void load(); }, [load]);

  const tabs: Array<[Tab, string, React.ReactNode]> = [
    ['overview', ar ? 'نظرة عامة' : 'Overview', <IoBusinessOutline key="o" />],
    ['finance', ar ? 'المالية' : 'Finance', <IoWalletOutline key="f" />],
    ['trips', ar ? 'الرحلات' : 'Trips', <IoCalendarOutline key="t" />],
    ['bookings', ar ? 'الحجوزات' : 'Bookings', <IoReceiptOutline key="b" />],
    ['team', ar ? 'الفريق' : 'Team', <IoPeopleOutline key="m" />],
    ['reviews', ar ? 'التقييمات' : 'Reviews', <IoStar key="r" />],
    ['activity', ar ? 'النشاط' : 'Activity', <IoTimeOutline key="a" />],
  ];
  if (loading) return <LoadingState label={ar ? 'جارٍ تحميل ملف الوكالة…' : 'Loading agency workspace…'} />;
  if (!data || error) return <EmptyState error icon={<IoBusinessOutline />} title={ar ? 'تعذر فتح ملف الوكالة' : 'Could not open agency workspace'} description={error} action={<RetryButton label={ar ? 'إعادة المحاولة' : 'Try again'} onClick={() => void load()} />} />;
  const { organizer } = data;

  return <div className="agency-workspace">
    <a className="agency-back" href={`/${locale}/admin/organizers`}><IoArrowBackOutline />{ar ? 'العودة إلى المنظمين' : 'Back to organizers'}</a>
    <header className="agency-hero card">
      <div className="agency-avatar">{organizer.name.slice(0, 2).toUpperCase()}</div>
      <div className="agency-identity"><div className="agency-title-line"><h1>{organizer.name}</h1>{organizer.isVerified && <span className="verified-badge"><IoCheckmarkCircle />{ar ? 'موثقة' : 'Verified'}</span>}</div><p>{organizer.email}{organizer.phone ? ` · ${organizer.phone}` : ''}</p><div className="agency-meta"><StatusBadge value={organizer.status} label={enumLabel(organizer.status, ar)} /><span>@{organizer.slug}</span><span>{Number(organizer.commissionRate)}% {ar ? 'عمولة' : 'commission'}</span></div></div>
      <button className="icon-button agency-refresh" onClick={() => void load()} aria-label={ar ? 'تحديث' : 'Refresh'}><IoRefreshOutline /></button>
    </header>
    <nav className="agency-tabs" aria-label={ar ? 'أقسام الوكالة' : 'Agency sections'}>{tabs.map(([key, label, icon]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{icon}<span>{label}</span></button>)}</nav>
    {tab === 'overview' && <Overview data={data} ar={ar} />}
    {tab === 'finance' && <Finance data={data} ar={ar} />}
    {tab === 'trips' && <Trips data={data} ar={ar} locale={locale} />}
    {tab === 'bookings' && <Bookings data={data} ar={ar} />}
    {tab === 'team' && <Team data={data} ar={ar} />}
    {tab === 'reviews' && <Reviews data={data} ar={ar} />}
    {tab === 'activity' && <Activity data={data} ar={ar} />}
  </div>;
}

function Overview({ data, ar }: { data: Workspace; ar: boolean }) {
  const metrics = [[ar?'الرحلات':'Trips',data.metrics.trips],[ar?'الحجوزات':'Bookings',data.metrics.bookings],[ar?'المبيعات المدفوعة':'Paid sales',money(data.metrics.paidRevenue)],[ar?'الإشغال':'Occupancy',`${data.metrics.occupancy}%`],[ar?'متوسط التقييم':'Average rating',data.metrics.averageRating || '—']];
  return <><div className="agency-metrics">{metrics.map(([label,value])=><div className="card" key={String(label)}><span>{label}</span><strong>{value}</strong></div>)}</div><div className="agency-overview-grid"><section className="card agency-panel"><h2><IoLocationOutline />{ar?'بيانات الوكالة':'Agency details'}</h2><dl><Detail label={ar?'الموقع':'Location'} value={[data.organizer.agencyCity,data.organizer.agencyWilaya].filter(Boolean).join(', ')}/><Detail label={ar?'العنوان':'Address'} value={data.organizer.agencyAddress}/><Detail label={ar?'مهلة القرار':'Decision window'} value={`${data.organizer.reservationDecisionHours} ${ar?'ساعة':'hours'}`}/><Detail label={ar?'الحد الأقصى للمسافرين':'Max travelers'} value={data.organizer.maxTravelersPerBooking}/></dl></section><section className="card agency-panel"><h2><IoDocumentTextOutline />{ar?'الصحة التشغيلية':'Operational health'}</h2><dl><Detail label={ar?'التقييمات':'Reviews'} value={data.metrics.reviewCount}/><Detail label={ar?'الشكاوى المفتوحة':'Open complaints'} value={data.complaints.filter(item=>['OPEN','IN_REVIEW'].includes(String(item.status))).length}/><Detail label={ar?'أعضاء الفريق':'Team members'} value={data.organizer.members.length}/><Detail label={ar?'مبلغ غير محسوم':'Unresolved'} value={money(data.finance.unresolvedAmount)}/></dl></section></div></>;
}
function Finance({ data, ar }: { data: Workspace; ar: boolean }) { const cards: Array<[string, string]>=[['grossBookings',ar?'إجمالي الحجوزات':'Gross bookings'],['tripiCommission',ar?'عمولة تريبي':'Tripi commission'],['agencyBenefits',ar?'مستحقات الوكالة':'Agency benefits'],['agencyOwesTripi',ar?'الوكالة مدينة لتريبي':'Agency owes Tripi'],['tripiOwesAgency',ar?'تريبي مدينة للوكالة':'Tripi owes agency'],['unresolvedAmount',ar?'غير محسوم':'Unresolved']]; const empty=ar?'لا توجد بيانات بعد.':'No data yet.'; return <><div className="agency-metrics finance">{cards.map(([key,label])=><div className="card" key={key}><span>{label}</span><strong>{money(data.finance[key])}</strong></div>)}</div><DataTable emptyLabel={empty} headers={[ar?'الحجز':'Booking',ar?'الاتجاه':'Direction',ar?'الإجمالي':'Gross',ar?'المستحق':'Due',ar?'الحالة':'Status']} rows={data.entries.map(item=>[String((item.booking as Record<string,unknown>)?.bookingReference??'—'),enumLabel(item.direction,ar),money(item.grossBookingAmount),money(item.amountDue),<StatusBadge key="status" value={item.status} label={enumLabel(item.status,ar)}/>])}/><h2 className="agency-section-title">{ar?'التسويات':'Settlements'}</h2><DataTable emptyLabel={empty} headers={[ar?'المرجع':'Reference',ar?'الفترة':'Period',ar?'المبلغ':'Amount',ar?'المدفوع':'Paid',ar?'الحالة':'Status']} rows={data.settlements.map(item=>[String(item.reference),`${date(item.periodStart,ar)} — ${date(item.periodEnd,ar)}`,money(item.settlementAmount),money(item.paidAmount),<StatusBadge key="status" value={item.status} label={enumLabel(item.status,ar)}/>])}/></>; }
function Trips({data,ar,locale}:{data:Workspace;ar:boolean;locale:string}){return <DataTable emptyLabel={ar?'لا توجد رحلات بعد.':'No trips yet.'} headers={[ar?'الرحلة':'Trip',ar?'الانطلاق':'Departure',ar?'الإشغال':'Occupancy',ar?'الحجوزات':'Bookings',ar?'الحالة':'Status']} rows={data.trips.map(item=>[<a key="trip" href={`/${locale}/admin/trips/${item.id}/edit`}>{title(item,ar)}</a>,date(item.startAt,ar),`${item.reservedSeats}/${item.totalSeats}`,String((item._count as Record<string,unknown>)?.bookings??0),<StatusBadge key="status" value={item.status} label={enumLabel(item.status,ar)}/>])}/>} 
function Bookings({data,ar}:{data:Workspace;ar:boolean}){return <DataTable emptyLabel={ar?'لا توجد حجوزات بعد.':'No bookings yet.'} headers={[ar?'المرجع':'Reference',ar?'العميل':'Customer',ar?'المقاعد':'Seats',ar?'المبلغ':'Amount',ar?'الدفع':'Payment',ar?'الحالة':'Status',ar?'آخر تحديث':'Updated']} rows={data.bookings.map(item=>{const customer=item.customer as Record<string,unknown>;return [String(item.bookingReference),`${customer?.firstName??''} ${customer?.lastName??''}`.trim(),String(item.seatCount),money(item.totalAmount),<StatusBadge key="payment" value={item.paymentStatus} label={enumLabel(item.paymentStatus,ar)}/>,<StatusBadge key="status" value={item.status} label={enumLabel(item.status,ar)}/>,date(item.updatedAt,ar)]})}/>} 
function Team({data,ar}:{data:Workspace;ar:boolean}){return <DataTable emptyLabel={ar?'لا يوجد أعضاء فريق بعد.':'No team members yet.'} headers={[ar?'العضو':'Member',ar?'البريد':'Email',ar?'الدور':'Role',ar?'الحالة':'Status',ar?'آخر دخول':'Last login']} rows={data.organizer.members.map(item=>[`${item.user.firstName} ${item.user.lastName}${item.isOwner?` · ${ar?'المالك':'Owner'}`:''}`,item.user.email,enumLabel(item.user.role,ar),<StatusBadge key="status" value={item.user.status} label={enumLabel(item.user.status,ar)}/>,date(item.user.lastLoginAt,ar)])}/>} 
function Reviews({data,ar}:{data:Workspace;ar:boolean}){const reviews: Array<Record<string, unknown> & { kind: string }>=[...data.reviews.agency.map(item=>({...item,kind:ar?'الوكالة':'Agency'})),...data.reviews.trips.map(item=>({...item,kind:ar?'الرحلة':'Trip'}))];return <><DataTable emptyLabel={ar?'لا توجد تقييمات بعد.':'No reviews yet.'} headers={[ar?'النوع':'Type',ar?'العميل':'Customer',ar?'التقييم':'Rating',ar?'التعليق':'Comment',ar?'التاريخ':'Date']} rows={reviews.map(item=>{const customer=item.customer as Record<string,unknown>;return [String(item.kind),`${customer?.firstName??''} ${customer?.lastName??''}`,`${item.rating}/5`,String(item.comment??'—'),date(item.createdAt,ar)]})}/>{data.complaints.length>0&&<><h2 className="agency-section-title">{ar?'الشكاوى':'Complaints'}</h2><DataTable emptyLabel={ar?'لا توجد شكاوى.':'No complaints.'} headers={[ar?'الموضوع':'Subject',ar?'الوصف':'Description',ar?'الحالة':'Status',ar?'آخر تحديث':'Updated']} rows={data.complaints.map(item=>[String(item.subject),String(item.description),<StatusBadge key="status" value={item.status} label={enumLabel(item.status,ar)}/>,date(item.updatedAt,ar)])}/></>}</>} 
function Activity({data,ar}:{data:Workspace;ar:boolean}){return <div className="card agency-activity">{data.activity.length?data.activity.map(item=><div key={String(item.id)}><span className="activity-dot"/><div><strong>{enumLabel(item.action,ar)}</strong><p>{enumLabel(item.resourceType,ar)} · {String(item.resourceId??'—')}</p></div><time>{date(item.createdAt,ar)}</time></div>):<p className="muted">{ar?'لا يوجد نشاط مسجل.':'No activity recorded.'}</p>}</div>}
function Detail({label,value}:{label:string;value:unknown}){return <div><dt>{label}</dt><dd>{String(value||'—')}</dd></div>}
async function api<T>(url:string):Promise<T>{const token=sessionStorage.getItem('tripi.accessToken');const response=await fetch(url,{headers:{Authorization:`Bearer ${token}`}});const payload=await response.json().catch(()=>({})) as {data?:T;error?:{message?:string|string[]};message?:string};if(!response.ok)throw new Error(Array.isArray(payload.error?.message)?payload.error.message.join(' '):payload.error?.message??payload.message??'Request failed.');return payload.data??payload as T}

'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { IoAdd, IoCheckmarkCircleOutline, IoClose, IoReceiptOutline, IoRefresh, IoWalletOutline } from 'react-icons/io5';
import { enumLabel } from '../lib/enum-labels';
import { SelectField, TextAreaField, TextField } from './ui/form-controls';
import { DatePickerField } from './ui/schedule-controls';
import { PageHeader } from './ui/dashboard-ui';

type Summary = { grossBookings: string; tripiCommission: string; agencyBenefits: string; agencyOwesTripi: string; tripiOwesAgency: string; unresolvedAmount: string; settledAmount: string; entryCount: number };
type Entry = { id: string; direction: string; status: string; paymentMethod: string; grossBookingAmount: string; commissionRate: string; commissionAmount: string; agencyBenefitAmount: string; amountDue: string; settledAmount: string; eligibleAt?: string; organizer: { id: string; name: string }; booking: { bookingReference: string } };
type Settlement = { id: string; reference: string; direction: string; status: string; settlementAmount: string; paidAmount: string; periodStart: string; periodEnd: string; organizer: { id: string; name: string }; lines: unknown[]; payments: unknown[] };
type Organizer = { id: string; name: string };

export function FinanceDashboard({ ar, role }: { ar: boolean; role: 'admin' | 'organizer' }) {
  const [summary, setSummary] = useState<Summary>();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [organizers, setOrganizers] = useState<Organizer[]>([]);
  const [tab, setTab] = useState<'ledger' | 'settlements'>('ledger');
  const [dialog, setDialog] = useState<'settlement' | 'payment' | null>(null);
  const [selected, setSelected] = useState<Settlement>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

  const load = useCallback(async () => {
    setLoading(true); setError(undefined);
    try {
      const [nextSummary, nextEntries, nextSettlements, nextOrganizers] = await Promise.all([
        api<Summary>(`${apiUrl}/dashboard/finance/summary`),
        api<Entry[]>(`${apiUrl}/dashboard/finance/entries`),
        api<Settlement[]>(`${apiUrl}/dashboard/finance/settlements`),
        role === 'admin' ? api<{ items: Organizer[] }>(`${apiUrl}/dashboard/admin/organizers`).then((value) => value.items) : Promise.resolve([]),
      ]);
      setSummary(nextSummary); setEntries(nextEntries); setSettlements(nextSettlements); setOrganizers(nextOrganizers);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setLoading(false); }
  }, [apiUrl, role]);
  useEffect(() => { void load(); }, [load]);

  async function createSettlement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(undefined);
    try { await api(`${apiUrl}/dashboard/finance/settlements`, { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); setDialog(null); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setSaving(false); }
  }
  async function approve(item: Settlement) { setSaving(true); try { await api(`${apiUrl}/dashboard/finance/settlements/${item.id}/approve`, { method: 'PATCH' }); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } finally { setSaving(false); } }
  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return; setSaving(true); setError(undefined);
    const body: Record<string, unknown> = Object.fromEntries(new FormData(event.currentTarget)); body.amount = Number(body.amount);
    try { await api(`${apiUrl}/dashboard/finance/settlements/${selected.id}/payments`, { method: 'POST', body: JSON.stringify(body) }); setDialog(null); setSelected(undefined); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setSaving(false); }
  }

  const metrics = [
    [ar ? 'إجمالي الحجوزات' : 'Gross bookings', summary?.grossBookings, 'neutral'],
    [ar ? 'عمولة تريبي' : 'Tripi commission', summary?.tripiCommission, 'brand'],
    [ar ? 'مستحق لتريبي' : 'Agency owes Tripi', summary?.agencyOwesTripi, 'positive'],
    [ar ? 'مستحق للوكالات' : 'Tripi owes agencies', summary?.tripiOwesAgency, 'warning'],
    [ar ? 'غير محلول' : 'Unresolved', summary?.unresolvedAmount, 'danger'],
    [ar ? 'تمت تسويته' : 'Settled', summary?.settledAmount, 'neutral'],
  ];

  return <>
    <PageHeader eyebrow={ar ? 'الحسابات' : 'Financial operations'} title={ar ? 'العمولات والتسويات' : 'Commissions & settlements'} description={ar ? 'تتبّع عمولة تريبي، أرباح الوكالات، والمبالغ المعلّقة حسب كل حجز.' : 'Track Tripi commission, agency benefits, and unresolved balances per booking.'} action={role === 'admin' ? <button className="primary-action" onClick={() => { setError(undefined); setDialog('settlement'); }}><IoAdd />{ar ? 'إنشاء تسوية' : 'Create settlement'}</button> : undefined}/>
    {error && <div className="notice finance-error"><span>{error}</span><button onClick={() => setError(undefined)}><IoClose /></button></div>}
    <section className="finance-metrics">{metrics.map(([label, amount, tone]) => <article className={`card finance-metric ${tone}`} key={label}><span>{label}</span><strong>{money(amount, ar)}</strong><small>DZD</small></article>)}</section>
    <div className="finance-tabs"><button className={tab === 'ledger' ? 'active' : ''} onClick={() => setTab('ledger')}><IoReceiptOutline />{ar ? 'سجل الحجوزات' : 'Booking ledger'}<span>{entries.length}</span></button><button className={tab === 'settlements' ? 'active' : ''} onClick={() => setTab('settlements')}><IoWalletOutline />{ar ? 'التسويات' : 'Settlements'}<span>{settlements.length}</span></button><button aria-label={ar ? 'تحديث' : 'Refresh'} className="finance-refresh" disabled={loading} onClick={() => void load()}><IoRefresh /></button></div>
    <section className="card table-card finance-table"><div className="table-scroll"><table><thead><tr>{(tab === 'ledger' ? [ar?'الحجز':'Booking',ar?'الوكالة':'Agency',ar?'طريقة الدفع':'Payment',ar?'المبلغ':'Gross',ar?'العمولة':'Commission',ar?'المستحق':'Due',ar?'الحالة':'Status'] : [ar?'المرجع':'Reference',ar?'الوكالة':'Agency',ar?'الاتجاه':'Direction',ar?'الفترة':'Period',ar?'المبلغ':'Amount',ar?'المدفوع':'Paid',ar?'الحالة':'Status',ar?'الإجراء':'Action']).map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>{tab === 'ledger' ? entries.map((entry) => <tr key={entry.id}><td><strong>{entry.booking.bookingReference}</strong></td><td>{entry.organizer.name}</td><td>{enumLabel(entry.paymentMethod,ar)}</td><td>{money(entry.grossBookingAmount,ar)}</td><td><strong>{money(entry.commissionAmount,ar)}</strong><small className="finance-rate">{entry.commissionRate}%</small></td><td>{money(new Number(entry.amountDue).valueOf()-new Number(entry.settledAmount).valueOf(),ar)}</td><td><span className={`badge finance-status ${entry.status.toLowerCase()}`}>{enumLabel(entry.status,ar)}</span></td></tr>) : settlements.map((item) => <tr key={item.id}><td><strong>{item.reference}</strong></td><td>{item.organizer.name}</td><td>{enumLabel(item.direction,ar)}</td><td>{shortDate(item.periodStart,ar)} – {shortDate(item.periodEnd,ar)}</td><td>{money(item.settlementAmount,ar)}</td><td>{money(item.paidAmount,ar)}</td><td><span className={`badge finance-status ${item.status.toLowerCase()}`}>{enumLabel(item.status,ar)}</span></td><td><div className="row-actions">{role === 'admin' && item.status === 'DRAFT' && <button className="row-action" disabled={saving} onClick={() => void approve(item)}><IoCheckmarkCircleOutline />{ar?'اعتماد':'Approve'}</button>}{role === 'admin' && ['APPROVED','PARTIALLY_PAID'].includes(item.status) && <button className="row-action secondary-action" onClick={() => { setSelected(item); setDialog('payment'); }}>{ar?'تسجيل دفعة':'Record payment'}</button>}</div></td></tr>)}</tbody></table></div>{!loading && !(tab === 'ledger' ? entries : settlements).length && <div className="empty-state"><IoWalletOutline className="empty-icon"/><strong>{ar?'لا توجد حركات مالية بعد':'No financial activity yet'}</strong><p>{ar?'ستظهر العمليات تلقائيًا عند تأكيد الحجوزات.':'Entries appear automatically when bookings are confirmed.'}</p></div>}</section>

    {dialog && <div className="traveler-dialog-backdrop" onMouseDown={() => !saving && setDialog(null)}><section className="traveler-dialog finance-dialog card" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true"><header><div><span className="modal-kicker">{dialog === 'settlement' ? (ar?'فترة مالية':'Financial period') : (ar?'حركة دفع':'Payment transaction')}</span><h3>{dialog === 'settlement' ? (ar?'إنشاء تسوية جديدة':'Create settlement') : (ar?'تسجيل دفعة':'Record payment')}</h3></div><button className="modal-close" disabled={saving} onClick={() => setDialog(null)}><IoClose /></button></header>{dialog === 'settlement' ? <form onSubmit={createSettlement}><div className="finance-form-grid"><SelectField label={ar?'الوكالة':'Agency'} name="organizerId" required><option value="">{ar?'اختر الوكالة':'Choose agency'}</option>{organizers.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</SelectField><SelectField label={ar?'اتجاه التسوية':'Settlement direction'} name="direction" required><option value="AGENCY_OWES_TRIPI">{ar?'الوكالة تدفع لتريبي':'Agency pays Tripi'}</option><option value="TRIPI_OWES_AGENCY">{ar?'تريبي تدفع للوكالة':'Tripi pays agency'}</option></SelectField><DatePickerField ar={ar} label={ar?'بداية الفترة':'Period start'} name="periodStart"/><DatePickerField ar={ar} label={ar?'نهاية الفترة':'Period end'} name="periodEnd"/><TextAreaField fullWidth label={ar?'ملاحظات (اختياري)':'Notes (optional)'} name="notes" required={false}/></div><DialogFooter ar={ar} saving={saving} close={()=>setDialog(null)} /></form> : <form onSubmit={recordPayment}><div className="finance-payment-summary"><span>{selected?.reference}</span><strong>{money(Number(selected?.settlementAmount??0)-Number(selected?.paidAmount??0),ar)} DZD</strong><small>{ar?'الرصيد المتبقي':'Outstanding balance'}</small></div><div className="finance-form-grid"><TextField label={ar?'مبلغ الدفعة':'Payment amount'} name="amount" min="0.01" step="0.01" type="number"/><TextField label={ar?'مرجع العملية':'Transaction reference'} name="transactionReference" required={false}/><TextAreaField fullWidth label={ar?'ملاحظات (اختياري)':'Notes (optional)'} name="notes" required={false}/></div><DialogFooter ar={ar} saving={saving} close={()=>setDialog(null)} /></form>}</section></div>}
  </>;
}

function DialogFooter({ar,saving,close}:{ar:boolean;saving:boolean;close:()=>void}){return <footer><button className="secondary-action" disabled={saving} onClick={close} type="button">{ar?'إلغاء':'Cancel'}</button><button className="primary-action" disabled={saving} type="submit">{saving&&<span className="spinner"/>}{saving?(ar?'جارٍ الحفظ…':'Saving…'):(ar?'حفظ':'Save')}</button></footer>}
async function api<T=unknown>(url:string,init?:RequestInit):Promise<T>{const token=sessionStorage.getItem('tripi.accessToken');const response=await fetch(url,{...init,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`,...init?.headers}});const payload=await response.json().catch(()=>({})) as {data?:T;error?:{message?:string|string[]};message?:string};if(!response.ok)throw new Error(Array.isArray(payload.error?.message)?payload.error.message.join(' '):payload.error?.message??payload.message??'Request failed.');return payload.data??payload as T}
function money(value:unknown,ar:boolean){return Number(value??0).toLocaleString(ar?'ar-DZ':'en-DZ',{minimumFractionDigits:0,maximumFractionDigits:2})}
function shortDate(value:string,ar:boolean){return new Intl.DateTimeFormat(ar?'ar-DZ':'en-DZ',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(value))}

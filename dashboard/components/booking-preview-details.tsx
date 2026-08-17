'use client';

import { FormEvent, useState } from 'react';
import { IoAdd, IoClose, IoCreateOutline, IoTrashOutline } from 'react-icons/io5';
import { enumLabel } from '../lib/enum-labels';

type Item = Record<string, unknown>;
type Envelope<T> =
  | { success: true; data: T }
  | { success: false; error: { message: string | string[] } };

export function BookingPreviewDetails({ item, ar, apiUrl, onChanged }: { item: Item; ar: boolean; apiUrl: string; onChanged: () => void }) {
  const [travelerEditor, setTravelerEditor] = useState<Item | null>(null);
  const [travelerSaving, setTravelerSaving] = useState(false);
  const [travelerError, setTravelerError] = useState<string>();
  const customer = item.customer as Item | undefined;
  const trip = item.trip as Item | undefined;
  const translations = (trip?.translations as Item[] | undefined) ?? [];
  const travelers = (item.travelers as Item[] | undefined) ?? [];
  const payments = (item.payments as Item[] | undefined) ?? [];

  async function saveTraveler(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (travelerSaving || !travelerEditor) return;
    setTravelerSaving(true);
    setTravelerError(undefined);
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await request(`${apiUrl}/dashboard/bookings/${item.id}/travelers${travelerEditor.id ? `/${travelerEditor.id}` : ''}`, {
        method: travelerEditor.id ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      });
      setTravelerEditor(null);
      onChanged();
    } catch (cause) {
      setTravelerError(errorMessage(cause, ar));
      setTravelerSaving(false);
    }
  }

  async function removeTraveler(traveler: Item) {
    if (!window.confirm(ar ? 'حذف هذا المسافر؟' : 'Remove this traveler?')) return;
    try {
      await request(`${apiUrl}/dashboard/bookings/${item.id}/travelers/${traveler.id}`, { method: 'DELETE' });
      onChanged();
    } catch (cause) {
      setTravelerError(errorMessage(cause, ar));
    }
  }

  const detail = (label: string, value: unknown) => <div><span className="muted">{label}</span><strong>{String(value ?? '—')}</strong></div>;

  return (
    <div className="preview-content">
      <div className="preview-grid">
        {detail(ar ? 'العميل' : 'Customer', `${customer?.firstName ?? ''} ${customer?.lastName ?? ''}`)}
        {detail(ar ? 'البريد' : 'Email', customer?.email)}
        {detail(ar ? 'الرحلة' : 'Trip', translations.find((value) => value.locale === (ar ? 'AR' : 'EN'))?.title)}
        {detail(ar ? 'المقاعد' : 'Seats', item.seatCount)}
        {detail(ar ? 'الحالة' : 'Status', enumLabel(item.status, ar))}
        {detail(ar ? 'الدفع' : 'Payment', enumLabel(item.paymentStatus, ar))}
        {detail(ar ? 'الإجمالي' : 'Total', `${item.totalAmount ?? 0} ${item.currency ?? ''}`)}
        {detail(ar ? 'تاريخ الإنشاء' : 'Created', new Date(String(item.createdAt)).toLocaleString(ar ? 'ar-DZ' : 'en-DZ'))}
      </div>

      <section className="preview-section">
        <div className="settings-heading">
          <h3>{ar ? 'المسافرون' : 'Travelers'}</h3>
          <button className="secondary-action" type="button" onClick={() => { setTravelerError(undefined); setTravelerEditor({}); }}><IoAdd />{ar ? 'إضافة' : 'Add traveler'}</button>
        </div>
        {travelerError && <p className="form-error" role="alert">{travelerError}</p>}
        <div className="preview-list">
          {travelers.map((traveler, index) => (
            <div key={String(traveler.id ?? index)}>
              <strong>{`${traveler.firstName ?? (ar ? 'بدون اسم' : 'Unnamed')} ${traveler.lastName ?? ''}`}</strong>
              <span className="muted">{traveler.isPrimary ? (ar ? 'المسافر الرئيسي' : 'Primary traveler') : (ar ? `المسافر ${index + 1}` : `Traveler ${index + 1}`)} · {enumLabel(traveler.passengerType ?? 'ADULT', ar)}</span>
              <div className="row-actions">
                <button className="row-action secondary-action" type="button" onClick={() => { setTravelerError(undefined); setTravelerEditor(traveler); }}><IoCreateOutline />{ar ? 'تعديل' : 'Edit'}</button>
                <button className="row-action danger-action" type="button" onClick={() => void removeTraveler(traveler)}><IoTrashOutline />{ar ? 'حذف' : 'Remove'}</button>
              </div>
            </div>
          ))}
          {!travelers.length && <p className="muted preview-empty">{ar ? 'لا يوجد مسافرون بعد.' : 'No travelers yet.'}</p>}
        </div>
      </section>

      <section className="preview-section">
        <h3>{ar ? 'المدفوعات' : 'Payments'}</h3>
        <div className="preview-list">
          {payments.map((payment, index) => <div key={String(payment.id ?? index)}><strong>{`${payment.amount ?? 0} ${payment.currency ?? ''}`}</strong><span className="muted">{`${enumLabel(payment.method, ar)} · ${enumLabel(payment.status, ar)}`}</span></div>)}
          {!payments.length && <p className="muted preview-empty">{ar ? 'لا توجد مدفوعات بعد.' : 'No payments yet.'}</p>}
        </div>
      </section>

      {travelerEditor && (
        <div className="traveler-dialog-backdrop" onMouseDown={() => !travelerSaving && setTravelerEditor(null)} role="presentation">
          <section aria-labelledby="traveler-dialog-title" aria-modal="true" className="traveler-dialog card" onMouseDown={(event) => event.stopPropagation()} role="dialog">
            <header>
              <div><span className="modal-kicker">{travelerEditor.id ? (ar ? 'تحديث المسافر' : 'Update traveler') : (ar ? 'مسافر جديد' : 'New traveler')}</span><h3 id="traveler-dialog-title">{travelerEditor.id ? (ar ? 'تعديل بيانات المسافر' : 'Edit traveler') : (ar ? 'إضافة مسافر' : 'Add traveler')}</h3></div>
              <button aria-label={ar ? 'إغلاق' : 'Close'} className="modal-close" disabled={travelerSaving} onClick={() => setTravelerEditor(null)} type="button"><IoClose /></button>
            </header>
            <form onSubmit={saveTraveler}>
              {travelerError && <p className="form-error" role="alert">{travelerError}</p>}
              <div className="traveler-dialog-grid">
                <label>{ar ? 'الاسم' : 'First name'}<input autoFocus defaultValue={String(travelerEditor.firstName ?? '')} disabled={travelerSaving} name="firstName" placeholder={ar ? 'اختياري' : 'Optional'} /></label>
                <label>{ar ? 'اللقب' : 'Last name'}<input defaultValue={String(travelerEditor.lastName ?? '')} disabled={travelerSaving} name="lastName" placeholder={ar ? 'اختياري' : 'Optional'} /></label>
                <label className="full-field">{ar ? 'نوع المسافر' : 'Traveler type'}<select defaultValue={String(travelerEditor.passengerType ?? 'ADULT')} disabled={travelerSaving} name="passengerType" required><option value="ADULT">{ar ? 'بالغ (12 سنة فأكثر)' : 'Adult (12+)'}</option><option value="CHILD">{ar ? 'طفل (2–11 سنة)' : 'Child (2–11)'}</option><option value="INFANT">{ar ? 'رضيع (أقل من سنتين)' : 'Infant (under 2)'}</option></select></label>
              </div>
              <footer><button className="secondary-action" disabled={travelerSaving} onClick={() => setTravelerEditor(null)} type="button">{ar ? 'إلغاء' : 'Cancel'}</button><button className="primary-action" disabled={travelerSaving} type="submit">{travelerSaving && <span className="spinner" />}{travelerSaving ? (ar ? 'جارٍ الحفظ…' : 'Saving…') : (ar ? 'حفظ المسافر' : 'Save traveler')}</button></footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

async function request<T = unknown>(url: string, options?: RequestInit): Promise<T> {
  const token = sessionStorage.getItem('tripi.accessToken');
  const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options?.headers } });
  const envelope = (await response.json()) as Envelope<T>;
  if (!response.ok || !envelope.success) throw new Error(envelope.success ? 'Request failed' : Array.isArray(envelope.error.message) ? envelope.error.message.join(' ') : envelope.error.message);
  return envelope.data;
}

function errorMessage(cause: unknown, ar: boolean) {
  return cause instanceof Error ? cause.message : ar ? 'تعذر إكمال العملية.' : 'The operation could not be completed.';
}

'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  IoAdd,
  IoClose,
  IoCloudOfflineOutline,
  IoCreateOutline,
  IoDownloadOutline,
  IoEyeOutline,
  IoFilterOutline,
  IoPowerOutline,
  IoRefresh,
  IoSearchOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { AsyncButton } from './async-button';
import { LocationMapPicker } from './location-map-picker';
import { enumLabel } from '../lib/enum-labels';

type Metric = { label: string; value: string };
type Item = Record<string, unknown>;
type Row = { id: string; cells: string[]; status?: string; item?: Item };
type Field = { name: string; label: string; type?: string; required?: boolean };
type Envelope<T> =
  | { success: true; data: T }
  | { success: false; error: { message: string | string[] } };
type CatalogOption = {
  id: string;
  name?: string;
  translations?: Array<{ locale: string; name?: string; title?: string }>;
  city?: string;
};
type WilayaOption = {
  code: string;
  nameEn: string;
  nameAr: string;
  cities: Array<{ nameEn: string; nameAr: string }>;
};

const createFields: Record<string, Field[]> = {
  'admin/organizers': [
    ...fields([
      'name',
      'slug',
      'email',
      'city',
      'ownerFirstName',
      'ownerLastName',
      'ownerEmail',
    ]),
    {
      name: 'ownerPassword',
      label: 'Owner password',
      type: 'password',
      required: true,
    },
  ],
  'admin/complaints': fields([
    'subject',
    'description',
    'organizerId',
    'bookingId',
  ]),
  'organizer/trips': [
    ...fields([
      'titleAr',
      'titleEn',
      'descriptionAr',
      'descriptionEn',
      'slug',
      'departureWilaya',
      'departureCity',
      'destinationWilaya',
      'destinationCity',
      'departureAddress',
      'departureInstructions',
    ]),
    {
      name: 'departureDate',
      label: 'Departure date',
      type: 'date',
      required: true,
    },
    {
      name: 'departureTime',
      label: 'Departure time',
      type: 'time',
      required: true,
    },
    {
      name: 'durationDays',
      label: 'Duration days',
      type: 'number',
      required: true,
    },
    {
      name: 'durationNights',
      label: 'Duration nights',
      type: 'number',
      required: true,
    },
    {
      name: 'bookingDeadline',
      label: 'Booking deadline',
      type: 'datetime-local',
      required: true,
    },
    {
      name: 'pricePerPerson',
      label: 'Adult price (12+)',
      type: 'number',
      required: true,
    },
    { name: 'childPrice', label: 'Child price (2–11)', type: 'number', required: false },
    { name: 'infantPrice', label: 'Infant price (under 2)', type: 'number', required: false },
    {
      name: 'totalSeats',
      label: 'Total seats',
      type: 'number',
      required: true,
    },
  ],
  'admin/trips': [
    ...fields([
      'titleAr',
      'titleEn',
      'descriptionAr',
      'descriptionEn',
      'slug',
      'organizerId',
      'departureWilaya',
      'departureCity',
      'destinationWilaya',
      'destinationCity',
      'departureAddress',
      'departureInstructions',
    ]),
    {
      name: 'departureDate',
      label: 'Departure date',
      type: 'date',
      required: true,
    },
    {
      name: 'departureTime',
      label: 'Departure time',
      type: 'time',
      required: true,
    },
    {
      name: 'durationDays',
      label: 'Duration days',
      type: 'number',
      required: true,
    },
    {
      name: 'durationNights',
      label: 'Duration nights',
      type: 'number',
      required: true,
    },
    {
      name: 'bookingDeadline',
      label: 'Booking deadline',
      type: 'datetime-local',
      required: true,
    },
    {
      name: 'pricePerPerson',
      label: 'Adult price (12+)',
      type: 'number',
      required: true,
    },
    { name: 'childPrice', label: 'Child price (2–11)', type: 'number', required: false },
    { name: 'infantPrice', label: 'Infant price (under 2)', type: 'number', required: false },
    {
      name: 'totalSeats',
      label: 'Total seats',
      type: 'number',
      required: true,
    },
  ],
  'admin/bookings': [
    ...fields(['customerEmail', 'tripId']),
    { name: 'seatCount', label: 'Seat count', type: 'number', required: true },
    { name: 'paymentMethod', label: 'Payment method', required: true },
  ],
  'organizer/bookings': [
    ...fields(['customerEmail', 'tripId']),
    { name: 'seatCount', label: 'Seat count', type: 'number', required: true },
    { name: 'paymentMethod', label: 'Payment method', required: true },
  ],
  'organizer/team': [
    ...fields(['firstName', 'lastName', 'email']),
    {
      name: 'password',
      label: 'Temporary password',
      type: 'password',
      required: true,
    },
  ],
};
const editFields: Record<string, Field[]> = {
  organizers: [
    ...fields(['name', 'email', 'city']),
    { name: 'commissionRate', label: 'Commission rate', type: 'number' },
  ],
  trips: [
    ...fields([
      'titleAr',
      'titleEn',
      'descriptionAr',
      'descriptionEn',
      'departureWilaya',
      'departureCity',
      'destinationWilaya',
      'destinationCity',
      'departureAddress',
      'departureInstructions',
    ]),
    { name: 'departureDate', label: 'Departure date', type: 'date' },
    { name: 'departureTime', label: 'Departure time', type: 'time' },
    { name: 'durationDays', label: 'Duration days', type: 'number' },
    { name: 'durationNights', label: 'Duration nights', type: 'number' },
    {
      name: 'bookingDeadline',
      label: 'Booking deadline',
      type: 'datetime-local',
    },
    { name: 'pricePerPerson', label: 'Adult price (12+)', type: 'number' },
    { name: 'childPrice', label: 'Child price (2–11)', type: 'number', required: false },
    { name: 'infantPrice', label: 'Infant price (under 2)', type: 'number', required: false },
    { name: 'totalSeats', label: 'Total seats', type: 'number' },
  ],
  bookings: [
    { name: 'organizerNotes', label: 'Organizer notes', required: false },
    { name: 'status', label: 'Booking status' },
  ],
};

export function DashboardSection({
  title,
  description,
  action,
  columns,
  metrics,
  ar,
  role,
  section,
}: {
  title: string;
  description: string;
  action?: string;
  columns: string[];
  metrics?: Metric[];
  ar: boolean;
  role: 'admin' | 'organizer';
  section: string;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [rows, setRows] = useState<Row[]>([]);
  const [liveMetrics, setLiveMetrics] = useState(metrics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [preview, setPreview] = useState<Row | null>(null);
  const [bookingSeats, setBookingSeats] = useState(1);
  const [departureWilaya, setDepartureWilaya] = useState('');
  const [destinationWilaya, setDestinationWilaya] = useState('');
  const [agencyLocation, setAgencyLocation] = useState<Item | undefined>();
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [catalog, setCatalog] = useState<{
    organizers: CatalogOption[];
    trips: CatalogOption[];
    wilayas: WilayaOption[];
  }>({
    organizers: [],
    trips: [],
    wilayas: [],
  });
  const key = `${role}/${section}`;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

  useEffect(() => {
    if (!modal && !preview) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || saving) return;
      setModal(false);
      setEditing(null);
      setPreview(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.body.style.overflow = '';
    };
  }, [modal, preview, saving]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{
        items?: Item[];
        metrics?: Record<string, unknown>;
      }>(`${apiUrl}/dashboard/${key}`);
      setRows(
        (data.items ?? []).map((item) => {
          const row = formatRow(section, item, ar);
          row.item = item;
          if (row.status)
            row.cells = row.cells.map((cell) =>
              cell === row.status ? enumLabel(cell, ar) : cell,
            );
          if (section === 'bookings')
            row.cells.splice(
              3,
              0,
              enumLabel(item.paymentStatus ?? 'UNPAID', ar),
            );
          return row;
        }),
      );
      if (data.metrics)
        setLiveMetrics(
          Object.entries(data.metrics).map(([label, value]) => ({
            label: translated(humanize(label), ar),
            value: money(value),
          })),
        );
    } catch (cause) {
      setError(message(cause, ar));
    } finally {
      setLoading(false);
    }
  }, [apiUrl, ar, key, section]);
  useEffect(() => {
    void load();
  }, [load, revision]);
  useEffect(() => {
    if (!modal) return;
    if (section === 'trips') {
      Promise.all([
        api<{ wilayas: WilayaOption[] }>(`${apiUrl}/public/locations`),
        role === 'admin'
          ? api<{ items: CatalogOption[] }>(
              `${apiUrl}/dashboard/admin/organizers`,
            ).then((value) => value.items)
          : Promise.resolve([]),
        role === 'organizer'
          ? api<{ items: Item[] }>(
              `${apiUrl}/dashboard/organizer/settings`,
            ).then((value) => value.items[0])
          : Promise.resolve(undefined),
      ])
        .then(([locations, organizers, agency]) => {
          setAgencyLocation(agency);
          if (!editing && agency?.agencyWilaya)
            setDepartureWilaya(String(agency.agencyWilaya));
          setCatalog((value) => ({
            ...value,
            organizers,
            wilayas: locations.wilayas,
          }));
        })
        .catch((cause) => setError(message(cause, ar)));
    }
    if (section === 'bookings') {
      api<{ items: CatalogOption[] }>(`${apiUrl}/dashboard/${role}/trips`)
        .then((value) =>
          setCatalog((current) => ({ ...current, trips: value.items })),
        )
        .catch((cause) => setError(message(cause, ar)));
    }
  }, [apiUrl, ar, modal, role, section]);
  const statuses = useMemo(
    () =>
      [...new Set(rows.map((row) => row.status).filter(Boolean))] as string[],
    [rows],
  );
  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        const q = query.trim().toLowerCase();
        return (
          (!q || row.cells.some((cell) => cell.toLowerCase().includes(q))) &&
          (status === 'all' || row.status === status)
        );
      }),
    [query, rows, status],
  );

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    const formData = new FormData(event.currentTarget);
    const tripImages = formData
      .getAll('tripImages')
      .filter((value): value is File => value instanceof File && value.size > 0);
    formData.delete('tripImages');
    const body: Record<string, unknown> = Object.fromEntries(formData);
    for (const name of [
      'pricePerPerson',
      'childPrice',
      'infantPrice',
      'totalSeats',
      'seatCount',
      'commissionRate',
      'durationDays',
      'durationNights',
      'departureLatitude',
      'departureLongitude',
    ])
      if (name in body) body[name] = Number(body[name]);
    if (section === 'bookings' && !editing) {
      body.travelers = Array.from(
        { length: Number(body.seatCount) },
        (_, index) => ({
          firstName: String(body[`travelerFirstName${index}`] ?? ''),
          lastName: String(body[`travelerLastName${index}`] ?? ''),
        }),
      );
      for (const name of Object.keys(body))
        if (
          name.startsWith('travelerFirstName') ||
          name.startsWith('travelerLastName')
        )
          delete body[name];
    }
    try {
      const saved = await api<Item>(
        editing
          ? `${apiUrl}/dashboard/${section}/${editing.id}`
          : `${apiUrl}/dashboard/${key}`,
        { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body) },
      );
      if (section === 'trips' && tripImages.length) {
        for (const image of tripImages)
          await uploadTripImage(apiUrl, String(saved.id), image);
      }
      setModal(false);
      setEditing(null);
      setNotice(ar ? 'تم الحفظ بنجاح.' : 'Saved successfully.');
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(message(cause, ar));
    } finally {
      setSaving(false);
    }
  }
  async function exportRows() {
    const csv = [columns, ...filtered.map((row) => row.cells)]
      .map((row) =>
        row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','),
      )
      .join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([`\uFEFF${csv}`], { type: 'text/csv' }),
    );
    link.download = `tripi-${section}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  async function statusAction(row: Row) {
    if (section === 'commissions') {
      const entered = window.prompt(
        ar
          ? 'أدخل نسبة العمولة من 0 إلى 100'
          : 'Enter a commission rate from 0 to 100',
        row.cells[1]?.replace('%', ''),
      );
      if (entered === null) return;
      const commissionRate = Number(entered);
      if (
        !Number.isFinite(commissionRate) ||
        commissionRate < 0 ||
        commissionRate > 100
      )
        throw new Error(
          ar ? 'نسبة العمولة غير صالحة.' : 'Invalid commission rate.',
        );
      await api(`${apiUrl}/dashboard/admin/organizers/${row.id}/commission`, {
        method: 'PATCH',
        body: JSON.stringify({ commissionRate }),
      });
      setRevision((value) => value + 1);
      return;
    }
    const next = nextStatus(section, row.status);
    if (!next) return;
    await api(`${apiUrl}/dashboard/${resource(section)}/${row.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    setRevision((value) => value + 1);
  }
  async function performStatus(row: Row) {
    setError(null);
    try {
      await statusAction(row);
      setNotice(ar ? 'تم تحديث الحالة.' : 'Status updated.');
    } catch (cause) {
      setNotice(null);
      setError(message(cause, ar));
    }
  }
  async function removeBooking(row: Row) {
    if (
      !window.confirm(
        ar
          ? 'حذف هذا الحجز نهائيًا؟ سيتم تحرير المقاعد المحجوزة.'
          : 'Permanently delete this booking? Reserved seats will be released.',
      )
    )
      return;
    setError(null);
    try {
      await api(`${apiUrl}/dashboard/bookings/${row.id}`, { method: 'DELETE' });
      setNotice(ar ? 'تم حذف الحجز.' : 'Booking deleted.');
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(message(cause, ar));
    }
  }
  async function decideBooking(row: Row, decision: 'ACCEPT'|'REJECT') {
    const reason = decision === 'REJECT' ? window.prompt(ar ? 'سبب الرفض' : 'Reason for declining') : undefined;
    if (decision === 'REJECT' && !reason?.trim()) return;
    await api(`${apiUrl}/dashboard/bookings/${row.id}/decision`, { method: 'PATCH', body: JSON.stringify({ decision, reason }) });
    setNotice(decision === 'ACCEPT' ? (ar ? 'تم قبول الحجز.' : 'Reservation approved.') : (ar ? 'تم رفض الحجز وتحرير المقاعد.' : 'Reservation declined and seats released.'));
    setRevision((value) => value + 1);
  }
  async function toggleVerification(row: Row) {
    const verified = !Boolean(row.item?.isVerified);
    await api(`${apiUrl}/dashboard/admin/organizers/${row.id}/verification`, { method: 'PATCH', body: JSON.stringify({ verified }) });
    setNotice(verified ? (ar ? 'تم توثيق المنظم.' : 'Organizer verified.') : (ar ? 'تم إلغاء التوثيق.' : 'Verification removed.'));
    setRevision((value) => value + 1);
  }
  const formFields = editing ? editFields[section] : createFields[key];
  const exportable = section === 'travelers';
  const selectedDepartureWilaya = catalog.wilayas.find(
    (item) => item.nameEn === departureWilaya,
  );
  const selectedDestinationWilaya = catalog.wilayas.find(
    (item) => item.nameEn === destinationWilaya,
  );

  return (
    <>
      <header className="page-header">
        <div>
          <h1>{title}</h1>
          <p className="muted">{description}</p>
        </div>
        {action && (createFields[key] || exportable) && (
          <AsyncButton
            className="primary-action"
            onAction={
              exportable
                ? exportRows
                : section === 'trips'
                  ? () => window.location.assign(`/${ar ? 'ar' : 'en'}/${role}/trips/new`)
                : () => {
                    setError(null);
                    setEditing(null);
                    setDepartureWilaya('');
                    setDestinationWilaya('');
                    setModal(true);
                  }
            }
            pendingLabel={ar ? 'جارٍ التنفيذ…' : 'Working…'}
          >
            {exportable ? (
              <IoDownloadOutline aria-hidden="true" />
            ) : (
              <IoAdd aria-hidden="true" />
            )}
            {action}
          </AsyncButton>
        )}
      </header>
      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button
            aria-label={ar ? 'إغلاق' : 'Dismiss'}
            className="notice-close"
            onClick={() => setNotice(null)}
            type="button"
          >
            <IoClose aria-hidden="true" />
          </button>
        </div>
      )}
      {liveMetrics && (
        <section className="grid metrics-grid">
          {liveMetrics.map((metric) => (
            <article className="card" key={metric.label}>
              <span className="muted">{metric.label}</span>
              <div className="metric">{metric.value}</div>
            </article>
          ))}
        </section>
      )}
      <section className="card table-card">
        <div className="table-tools">
          <label className="search-field">
            <span className="sr-only">{ar ? 'بحث' : 'Search'}</span>
            <IoSearchOutline aria-hidden="true" className="field-icon" />
            <input
              onChange={(event) => setQuery(event.target.value)}
              placeholder={ar ? 'بحث في النتائج…' : 'Search results…'}
              type="search"
              value={query}
            />
          </label>
          <label className="filter-field">
            <IoFilterOutline aria-hidden="true" className="field-icon" />
            <select
              aria-label={ar ? 'تصفية الحالة' : 'Filter status'}
              onChange={(event) => setStatus(event.target.value)}
              value={status}
            >
              <option value="all">{ar ? 'كل الحالات' : 'All statuses'}</option>
              {statuses.map((item) => (
                <option key={item} value={item}>{enumLabel(item, ar)}</option>
              ))}
            </select>
          </label>
          <span className="result-count" aria-live="polite">
            {ar ? `${filtered.length} نتيجة` : `${filtered.length} results`}
          </span>
        </div>
        {loading ? (
          <TableSkeleton columns={columns.length} />
        ) : error && !modal ? (
          <div className="empty-state" role="alert">
            <IoCloudOfflineOutline aria-hidden="true" className="empty-icon" />
            <strong>{error}</strong>
            <p className="muted">
              {ar
                ? error.includes('Cannot ')
                  ? 'إصدار واجهة API على الخادم لا يدعم هذا الإجراء بعد. حدّث حاوية الخلفية.'
                  : 'تحقق من الاتصال وحاول مجددًا.'
                : error.includes('Cannot ')
                  ? 'The deployed API version does not support this action yet. Update the backend container.'
                  : 'Check the connection and try again.'}
            </p>
            <AsyncButton
              className="secondary-action"
              onAction={load}
              pendingLabel={ar ? 'جارٍ المحاولة…' : 'Retrying…'}
            >
              <IoRefresh aria-hidden="true" />
              {ar ? 'إعادة المحاولة' : 'Retry'}
            </AsyncButton>
          </div>
        ) : filtered.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                  {hasStatusAction(section) && (
                    <th>{ar ? 'الإجراءات' : 'Actions'}</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    {row.cells.map((cell, index) => (
                      <td key={index}>
                        {index === row.cells.length - 1 ? (
                          <span className="badge">{cell}</span>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                    {hasStatusAction(section) && (
                      <td>
                        <div className="row-actions">
                          {section === 'bookings' && (
                            <button
                              className="row-action secondary-action"
                              onClick={() => setPreview(row)}
                              type="button"
                            >
                              <IoEyeOutline aria-hidden="true" />
                              {ar ? 'معاينة' : 'Preview'}
                            </button>
                          )}
                          {section === 'bookings' && row.status === 'PENDING_APPROVAL' && <><AsyncButton className="row-action" onAction={()=>decideBooking(row,'ACCEPT')} pendingLabel="…"><IoPowerOutline aria-hidden="true" />{ar?'قبول':'Accept'}</AsyncButton><AsyncButton className="row-action danger-action" onAction={()=>decideBooking(row,'REJECT')} pendingLabel="…"><IoClose aria-hidden="true" />{ar?'رفض':'Decline'}</AsyncButton></>}
                          {section === 'organizers' && role === 'admin' && <AsyncButton className="row-action" onAction={()=>toggleVerification(row)} pendingLabel="…"><IoPowerOutline aria-hidden="true" />{row.item?.isVerified?(ar?'إلغاء التوثيق':'Unverify'):(ar?'توثيق':'Verify')}</AsyncButton>}
                          {editFields[section] && (
                            <button
                              className="row-action secondary-action"
                              onClick={() => {
                                if (section === 'trips') {
                                  window.location.assign(`/${ar ? 'ar' : 'en'}/${role}/trips/${row.id}/edit`);
                                  return;
                                }
                                setError(null);
                                setEditing(row);
                                setDepartureWilaya(
                                  String(row.item?.departureWilaya ?? ''),
                                );
                                setDestinationWilaya(
                                  String(row.item?.destinationWilaya ?? ''),
                                );
                                setModal(true);
                              }}
                              type="button"
                            >
                              <IoCreateOutline aria-hidden="true" />
                              {ar ? 'تعديل' : 'Edit'}
                            </button>
                          )}
                          {!(section === 'bookings' && row.status === 'PENDING_APPROVAL') && <AsyncButton
                            className="row-action"
                            onAction={() => performStatus(row)}
                            pendingLabel="…"
                          >
                            <IoPowerOutline aria-hidden="true" />
                            {actionLabel(section, row.status, ar)}
                          </AsyncButton>}
                          {section === 'bookings' && (
                            <AsyncButton
                              className="row-action danger-action"
                              onAction={() => removeBooking(row)}
                              pendingLabel="…"
                            >
                              <IoTrashOutline aria-hidden="true" />
                              {ar ? 'حذف' : 'Delete'}
                            </AsyncButton>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <strong>{ar ? 'لا توجد نتائج' : 'No results found'}</strong>
            <p className="muted">
              {rows.length
                ? ar
                  ? 'جرّب تغيير البحث أو عامل التصفية.'
                  : 'Try changing your search or filter.'
                : ar
                  ? 'لا توجد بيانات في هذا القسم بعد.'
                  : 'There is no data in this section yet.'}
            </p>
            {rows.length > 0 && (
              <button
                className="secondary-action"
                onClick={() => {
                  setQuery('');
                  setStatus('all');
                }}
                type="button"
              >
                {ar ? 'مسح التصفية' : 'Clear filters'}
              </button>
            )}
          </div>
        )}
      </section>
      {modal && formFields && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => !saving && setModal(false)}
        >
          <section
            aria-labelledby="editor-title"
            aria-modal="true"
            className="modal card"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
          >
            <header className="modal-header">
              <div className="modal-heading">
                <span className="modal-kicker">
                  {editing
                    ? ar
                      ? 'تحديث السجل'
                      : 'Update record'
                    : ar
                      ? 'سجل جديد'
                      : 'New record'}
                </span>
                <h2 id="editor-title">
                  {editing ? (ar ? 'تعديل' : 'Edit') : action}
                </h2>
                <p className="muted">
                  {ar
                    ? 'أدخل المعلومات المطلوبة ثم احفظ التغييرات.'
                    : 'Complete the required information, then save your changes.'}
                </p>
              </div>
              <button
                aria-label={ar ? 'إغلاق' : 'Close'}
                className="modal-close"
                disabled={saving}
                onClick={() => {
                  setModal(false);
                  setEditing(null);
                }}
                type="button"
              >
                <IoClose aria-hidden="true" />
              </button>
            </header>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <form className="modal-form" onSubmit={create}>
              {formFields.map((field) => (
                <label key={field.name}>
                  {translated(field.label, ar)}
                  {field.name === 'departureWilaya' ? (
                    <select
                      disabled={saving}
                      name={field.name}
                      onChange={(event) =>
                        setDepartureWilaya(event.target.value)
                      }
                      required
                      value={departureWilaya}
                    >
                      <option value="">
                        {ar ? 'اختر الولاية' : 'Select wilaya'}
                      </option>
                      {catalog.wilayas.map((wilaya) => (
                        <option key={wilaya.code} value={wilaya.nameEn}>
                          {ar ? wilaya.nameAr : wilaya.nameEn}
                        </option>
                      ))}
                    </select>
                  ) : field.name === 'departureCity' ? (
                    <>
                      <input
                        defaultValue={
                          editing
                            ? editValue(editing.item, field.name)
                            : String(agencyLocation?.agencyCity ?? '')
                        }
                        disabled={saving}
                        list="departure-cities"
                        name={field.name}
                        required
                      />
                      <datalist id="departure-cities">
                        {selectedDepartureWilaya?.cities.map((city) => (
                          <option
                            key={city.nameEn}
                            value={ar ? city.nameAr : city.nameEn}
                          />
                        ))}
                      </datalist>
                    </>
                  ) : field.name === 'destinationWilaya' ? (
                    <select
                      disabled={saving}
                      name={field.name}
                      onChange={(event) => setDestinationWilaya(event.target.value)}
                      required
                      value={destinationWilaya}
                    >
                      <option value="">{ar ? 'اختر ولاية الوجهة' : 'Select destination wilaya'}</option>
                      {catalog.wilayas.map((wilaya) => (
                        <option key={wilaya.code} value={wilaya.nameEn}>{ar ? wilaya.nameAr : wilaya.nameEn}</option>
                      ))}
                    </select>
                  ) : field.name === 'destinationCity' ? (
                    <>
                      <input
                        defaultValue={editing ? editValue(editing.item, field.name) : ''}
                        disabled={saving}
                        list="destination-cities"
                        name={field.name}
                        required
                      />
                      <datalist id="destination-cities">
                        {selectedDestinationWilaya?.cities.map((city) => (
                          <option key={city.nameEn} value={city.nameEn}>{ar ? city.nameAr : city.nameEn}</option>
                        ))}
                      </datalist>
                    </>
                  ) : field.name === 'organizerId' ? (
                    <Select
                      name={field.name}
                      options={catalog.organizers}
                      placeholder={ar ? 'اختر منظمًا' : 'Select an organizer'}
                      ar={ar}
                      disabled={saving}
                    />
                  ) : field.name === 'tripId' ? (
                    <Select
                      name={field.name}
                      options={catalog.trips}
                      placeholder={ar ? 'اختر رحلة' : 'Select a trip'}
                      ar={ar}
                      disabled={saving}
                    />
                  ) : field.name === 'paymentMethod' ? (
                    <select disabled={saving} name={field.name} required>
                      <option value="">
                        {ar ? 'اختر طريقة الدفع' : 'Select payment method'}
                      </option>
                      <option value="CASH">{ar ? 'نقدًا' : 'Cash'}</option>
                      <option value="BANK_TRANSFER">
                        {ar ? 'تحويل بنكي' : 'Bank transfer'}
                      </option>
                      <option value="PAYMENT_PROOF">
                        {ar ? 'إثبات دفع' : 'Payment proof'}
                      </option>
                    </select>
                  ) : field.name === 'status' ? (
                    <select
                      defaultValue={String(
                        editing?.item?.status ?? 'PENDING_PAYMENT',
                      )}
                      disabled={saving}
                      name="status"
                    >
                      {['PENDING_APPROVAL','APPROVED','REJECTED','PENDING_PAYMENT','PAYMENT_REVIEW','CONFIRMED','CANCELLED_BY_ORGANIZER','COMPLETED'].map((value) => <option key={value} value={value}>{enumLabel(value, ar)}</option>)}
                    </select>
                  ) : field.name.startsWith('description') || field.name === 'departureInstructions' ? (
                    <textarea
                      defaultValue={editing ? editValue(editing.item, field.name) : ''}
                      disabled={saving}
                      name={field.name}
                      required={field.required !== false}
                      rows={3}
                    />
                  ) : (
                    <input
                      defaultValue={
                        editing
                          ? editValue(editing.item, field.name)
                          : field.name === 'departureAddress'
                            ? String(agencyLocation?.agencyAddress ?? '')
                            : field.name === 'durationDays'
                              ? '1'
                              : field.name === 'durationNights'
                                ? '0'
                                : undefined
                      }
                      disabled={saving}
                      min={
                        ['seatCount', 'durationDays'].includes(field.name)
                          ? 1
                          : field.name === 'durationNights'
                            ? 0
                            : undefined
                      }
                      name={field.name}
                      onChange={
                        field.name === 'seatCount'
                          ? (event) =>
                              setBookingSeats(
                                Math.max(1, Number(event.target.value) || 1),
                              )
                          : undefined
                      }
                      required={field.required !== false}
                      type={field.type ?? 'text'}
                    />
                  )}
                </label>
              ))}
              {section === 'trips' && (
                <>
                <LocationMapPicker
                  ar={ar}
                  latitudeName="departureLatitude"
                  longitudeName="departureLongitude"
                  defaultLatitude={
                    Number(
                      editing?.item?.departureLatitude ??
                        agencyLocation?.agencyLatitude,
                    ) || undefined
                  }
                  defaultLongitude={
                    Number(
                      editing?.item?.departureLongitude ??
                        agencyLocation?.agencyLongitude,
                    ) || undefined
                  }
                />
                <fieldset className="travelers-fields">
                  <legend>{ar ? 'صور الرحلة' : 'Trip images'}</legend>
                  <label>
                    {ar ? 'أضف حتى 8 صور' : 'Add up to 8 images'}
                    <input accept="image/jpeg,image/png,image/webp" disabled={saving} multiple name="tripImages" type="file" />
                    <span className="muted">{ar ? 'JPEG أو PNG أو WebP، بحد أقصى 8 ميغابايت للصورة.' : 'JPEG, PNG, or WebP. Maximum 8 MB per image.'}</span>
                  </label>
                  {editing && Array.isArray(editing.item?.images) && editing.item.images.length > 0 && <div className="preview-list">{(editing.item.images as Item[]).map((image, index)=><div key={String(image.id)}><strong>{image.isCover ? (ar ? 'صورة الغلاف' : 'Cover image') : `${ar ? 'صورة' : 'Image'} ${index + 1}`}</strong><a href={String(image.url)} rel="noreferrer" target="_blank">{ar ? 'معاينة' : 'Preview'}</a></div>)}</div>}
                </fieldset>
                </>
              )}
              {section === 'bookings' && !editing && (
                <fieldset className="travelers-fields">
                  <legend>
                    {ar ? 'بيانات المسافرين' : 'Traveler information'}
                  </legend>
                  {Array.from({ length: bookingSeats }, (_, index) => (
                    <div className="traveler-row" key={index}>
                      <strong>
                        {ar ? `المسافر ${index + 1}` : `Traveler ${index + 1}`}
                        {index === 0 ? (ar ? ' · الرئيسي' : ' · Primary') : ''}
                      </strong>
                      <label>
                        {ar ? 'الاسم' : 'First name'}
                        <input
                          disabled={saving}
                          name={`travelerFirstName${index}`}
                          required
                        />
                      </label>
                      <label>
                        {ar ? 'اللقب' : 'Last name'}
                        <input
                          disabled={saving}
                          name={`travelerLastName${index}`}
                          required
                        />
                      </label>
                    </div>
                  ))}
                </fieldset>
              )}
              <button
                className={`modal-submit${saving ? ' is-pending' : ''}`}
                disabled={saving}
                type="submit"
              >
                {saving && <span aria-hidden="true" className="spinner" />}
                <span>
                  {saving
                    ? ar
                      ? 'جارٍ الحفظ…'
                      : 'Saving…'
                    : ar
                      ? 'حفظ'
                      : 'Save'}
                </span>
              </button>
            </form>
          </section>
        </div>
      )}
      {preview && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setPreview(null)}
        >
          <section
            aria-labelledby="preview-title"
            aria-modal="true"
            className="modal card booking-preview"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
          >
            <header className="modal-header">
              <div className="modal-heading">
                <span className="modal-kicker">
                  {ar ? 'مرجع الحجز' : 'Booking reference'}
                </span>
                <h2 id="preview-title">
                  {String(preview.item?.bookingReference ?? preview.id)}
                </h2>
              </div>
              <button
                aria-label={ar ? 'إغلاق' : 'Close'}
                className="modal-close"
                onClick={() => setPreview(null)}
                type="button"
              >
                <IoClose aria-hidden="true" />
              </button>
            </header>
            <PreviewDetails ar={ar} item={preview.item ?? {}} apiUrl={apiUrl} onChanged={() => { setPreview(null); setRevision((value) => value + 1); }} />
          </section>
        </div>
      )}
    </>
  );
}

function PreviewDetails({ item, ar, apiUrl, onChanged }: { item: Item; ar: boolean; apiUrl: string; onChanged: () => void }) {
  const [travelerEditor, setTravelerEditor] = useState<Item | null>(null);
  const [travelerSaving, setTravelerSaving] = useState(false);
  const [travelerError, setTravelerError] = useState<string>();
  const customer = item.customer as Item | undefined;
  const trip = item.trip as Item | undefined;
  const translations = (trip?.translations as Item[] | undefined) ?? [];
  const travelers = (item.travelers as Item[] | undefined) ?? [];
  const payments = (item.payments as Item[] | undefined) ?? [];
  const saveTraveler = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (travelerSaving || !travelerEditor) return;
    setTravelerSaving(true);
    setTravelerError(undefined);
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(`${apiUrl}/dashboard/bookings/${item.id}/travelers${travelerEditor.id ? `/${travelerEditor.id}` : ''}`, {
        method: travelerEditor.id ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      });
      setTravelerEditor(null);
      onChanged();
    } catch (cause) {
      setTravelerError(message(cause, ar));
      setTravelerSaving(false);
    }
  };
  const removeTraveler = async (traveler: Item) => { if (!window.confirm(ar ? 'حذف هذا المسافر؟' : 'Remove this traveler?')) return; await api(`${apiUrl}/dashboard/bookings/${item.id}/travelers/${traveler.id}`, { method: 'DELETE' }); onChanged(); };
  const detail = (label: string, value: unknown) => (
    <div>
      <span className="muted">{label}</span>
      <strong>{String(value ?? '—')}</strong>
    </div>
  );
  return (
    <div className="preview-content">
      <div className="preview-grid">
        {detail(
          ar ? 'العميل' : 'Customer',
          `${customer?.firstName ?? ''} ${customer?.lastName ?? ''}`,
        )}
        {detail(ar ? 'البريد' : 'Email', customer?.email)}
        {detail(
          ar ? 'الرحلة' : 'Trip',
          translations.find((value) => value.locale === (ar ? 'AR' : 'EN'))
            ?.title,
        )}
        {detail(ar ? 'المقاعد' : 'Seats', item.seatCount)}
        {detail(ar ? 'الحالة' : 'Status', enumLabel(item.status, ar))}
        {detail(ar ? 'الدفع' : 'Payment', enumLabel(item.paymentStatus, ar))}
        {detail(
          ar ? 'الإجمالي' : 'Total',
          `${item.totalAmount ?? 0} ${item.currency ?? ''}`,
        )}
        {detail(
          ar ? 'تاريخ الإنشاء' : 'Created',
          new Date(String(item.createdAt)).toLocaleString(
            ar ? 'ar-DZ' : 'en-DZ',
          ),
        )}
      </div>
      <section>
        <div className="settings-heading"><h3>{ar ? 'المسافرون' : 'Travelers'}</h3><button className="secondary-action" type="button" onClick={()=>{setTravelerError(undefined);setTravelerEditor({});}}><IoAdd />{ar?'إضافة':'Add traveler'}</button></div>
        <div className="preview-list">
          {travelers.map((traveler, index) => (
            <div key={String(traveler.id ?? index)}>
              <strong>{`${traveler.firstName ?? (ar?'بدون اسم':'Unnamed')} ${traveler.lastName ?? ''}`}</strong>
              <span className="muted">
                {traveler.isPrimary
                  ? ar
                    ? 'المسافر الرئيسي'
                    : 'Primary traveler'
                  : ar
                    ? `المسافر ${index + 1}`
                    : `Traveler ${index + 1}`} · {enumLabel(traveler.passengerType ?? 'ADULT', ar)}
              </span>
              <div className="row-actions"><button className="row-action secondary-action" type="button" onClick={()=>{setTravelerError(undefined);setTravelerEditor(traveler);}}><IoCreateOutline />{ar?'تعديل':'Edit'}</button><button className="row-action danger-action" type="button" onClick={()=>void removeTraveler(traveler)}><IoTrashOutline />{ar?'حذف':'Remove'}</button></div>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3>{ar ? 'المدفوعات' : 'Payments'}</h3>
        <div className="preview-list">
          {payments.map((payment, index) => (
            <div key={String(payment.id ?? index)}>
              <strong>{`${payment.amount ?? 0} ${payment.currency ?? ''}`}</strong>
              <span className="muted">{`${enumLabel(payment.method, ar)} · ${enumLabel(payment.status, ar)}`}</span>
            </div>
          ))}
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

function fields(names: string[]): Field[] {
  return names.map((name) => ({
    name,
    label: humanize(name),
    required: ![
      'city',
      'stateOrProvince',
      'icon',
      'organizerId',
      'bookingId',
    ].includes(name),
  }));
}
async function api<T = unknown>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const token = sessionStorage.getItem('tripi.accessToken');
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
  });
  const envelope = (await response.json()) as Envelope<T>;
  if (!response.ok || !envelope.success)
    throw new Error(
      envelope.success
        ? 'Request failed'
        : Array.isArray(envelope.error.message)
          ? envelope.error.message.join(' ')
          : envelope.error.message,
    );
  return envelope.data;
}
async function uploadTripImage(apiUrl: string, tripId: string, image: File) {
  const token = sessionStorage.getItem('tripi.accessToken');
  const body = new FormData();
  body.append('image', image);
  const response = await fetch(`${apiUrl}/dashboard/trips/${tripId}/images`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
  const envelope = (await response.json()) as Envelope<unknown>;
  if (!response.ok || !envelope.success) throw new Error(envelope.success ? 'Image upload failed.' : Array.isArray(envelope.error.message) ? envelope.error.message.join(' ') : envelope.error.message);
}
function formatRow(section: string, item: Item, ar: boolean): Row {
  const id = String(item.id ?? crypto.randomUUID());
  const text = (value: unknown) => String(value ?? '—');
  const translations =
    (item.translations as Array<Record<string, unknown>> | undefined) ?? [];
  const title = (locale: string) =>
    text(
      translations.find((t) => t.locale === locale)?.title ??
        translations.find((t) => t.locale === locale)?.name ??
        translations[0]?.title ??
        translations[0]?.name,
    );
  const customer = item.customer as Record<string, unknown> | undefined;
  const organizer = item.organizer as Record<string, unknown> | undefined;
  const booking = item.booking as Record<string, unknown> | undefined;
  const user = item.user as Record<string, unknown> | undefined;
  const trip = item.trip as Record<string, unknown> | undefined;
  const tripTranslations =
    (trip?.translations as Array<Record<string, unknown>> | undefined) ?? [];
  const status = text(item.status);
  switch (section) {
    case 'organizers':
      return {
        id,
        cells: [
          text(item.name),
          text(item.city),
          status,
          text(item.commissionRate) + '%',
        ],
        status,
      };
    case 'trips':
      return {
        id,
        cells: [
          title(ar ? 'AR' : 'EN'),
          text(
            organizer?.name ??
              new Date(String(item.startAt)).toLocaleDateString(),
          ),
          item.totalSeats
            ? `${text(item.reservedSeats)} / ${text(item.totalSeats)}`
            : new Date(String(item.startAt)).toLocaleDateString(),
          status,
        ],
        status,
      };
    case 'bookings':
      return {
        id,
        cells: [
          text(item.bookingReference),
          `${text(customer?.firstName)} ${text(customer?.lastName)}`,
          text(item.seatCount),
          status,
        ],
        status,
      };
    case 'payments':
      return {
        id,
        cells: [
          text((booking as Record<string, unknown>)?.bookingReference),
          enumLabel(item.method, ar),
          `${text(item.amount)} ${text(item.currency)}`,
          status,
        ],
        status,
      };
    case 'categories':
      return {
        id,
        cells: [
          title('AR'),
          title('EN'),
          text((item._count as Record<string, unknown>)?.trips),
          enumLabel(item.isActive ? 'Active' : 'Inactive', ar),
        ],
        status: item.isActive ? 'Active' : 'Inactive',
      };
    case 'destinations':
      return {
        id,
        cells: [
          `${title('AR')} / ${title('EN')}`,
          text(item.stateOrProvince),
          text((item._count as Record<string, unknown>)?.trips),
          enumLabel(item.isActive ? 'Active' : 'Inactive', ar),
        ],
        status: item.isActive ? 'Active' : 'Inactive',
      };
    case 'complaints':
      return {
        id,
        cells: [
          id.slice(0, 8),
          text(item.subject),
          text(item.organizerId),
          status,
        ],
        status,
      };
    case 'commissions':
      return {
        id,
        cells: [
          text(item.name),
          text(item.commissionRate) + '%',
          new Date(String(item.updatedAt)).toLocaleDateString(),
          status,
        ],
        status,
      };
    case 'audit-logs':
      return {
        id,
        cells: [
          text(item.actorUserId),
          text(item.action),
          `${text(item.resourceType)} ${text(item.resourceId)}`,
          new Date(String(item.createdAt)).toLocaleString(),
        ],
      };
    case 'travelers':
      return {
        id,
        cells: [
          `${text(item.firstName)} ${text(item.lastName)}`,
          text(
            tripTranslations.find((t) => t.locale === (ar ? 'AR' : 'EN'))
              ?.title,
          ),
          text(item.phone),
          text(booking?.bookingReference),
        ],
      };
    case 'team':
      return {
        id,
        cells: [
          `${text(user?.firstName)} ${text(user?.lastName)}`,
          text(user?.email),
          enumLabel(user?.role, ar),
          enumLabel(user?.status, ar),
        ],
        status: text(user?.status),
      };
    case 'analytics':
      return {
        id,
        cells: [
          title(ar ? 'AR' : 'EN'),
          text((item._count as Record<string, unknown>)?.bookings),
          item.totalSeats
            ? `${Math.round((Number(item.reservedSeats) / Number(item.totalSeats)) * 100)}%`
            : '0%',
          `${Number(item.pricePerPerson) * Number(item.reservedSeats)} ${text(item.currency)}`,
        ],
      };
    default:
      return { id, cells: Object.values(item).slice(0, 4).map(text), status };
  }
}
function resource(section: string) {
  return section;
}
function hasStatusAction(section: string) {
  return [
    'organizers',
    'trips',
    'bookings',
    'payments',
    'categories',
    'destinations',
    'complaints',
    'commissions',
    'team',
  ].includes(section);
}
function nextStatus(section: string, status?: string) {
  if (section === 'organizers')
    return status === 'APPROVED' ? 'SUSPENDED' : 'APPROVED';
  if (section === 'trips')
    return status === 'DRAFT' ? 'PUBLISHED' : 'CANCELLED';
  if (section === 'bookings')
    return status === 'CONFIRMED' ? 'CANCELLED_BY_ORGANIZER' : 'CONFIRMED';
  if (section === 'payments') return status === 'PAID' ? 'REFUNDED' : 'PAID';
  if (section === 'categories' || section === 'destinations')
    return status === 'Active' ? 'INACTIVE' : 'ACTIVE';
  if (section === 'team') return status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
  if (section === 'complaints')
    return status === 'RESOLVED' ? 'IN_REVIEW' : 'RESOLVED';
}
function actionLabel(section: string, status: string | undefined, ar: boolean) {
  if (section === 'commissions') return ar ? 'تعديل' : 'Edit';
  const next = nextStatus(section, status);
  const labels: Record<string, [string, string]> = {
    APPROVED: ['اعتماد', 'Approve'],
    SUSPENDED: ['تعليق', 'Suspend'],
    PUBLISHED: ['نشر', 'Publish'],
    CANCELLED: ['إلغاء', 'Cancel'],
    CONFIRMED: ['تأكيد', 'Confirm'],
    CANCELLED_BY_ORGANIZER: ['إلغاء', 'Cancel'],
    PAID: ['قبول', 'Approve'],
    REFUNDED: ['استرداد', 'Refund'],
    ACTIVE: ['تفعيل', 'Activate'],
    INACTIVE: ['تعطيل', 'Deactivate'],
    DISABLED: ['تعطيل', 'Disable'],
    RESOLVED: ['حل', 'Resolve'],
    IN_REVIEW: ['إعادة الفتح', 'Reopen'],
  };
  return labels[next ?? '']?.[ar ? 0 : 1] ?? (ar ? 'تحديث' : 'Update');
}
function humanize(value: string) {
  return value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (letter) => letter.toUpperCase());
}
function translated(value: string, ar: boolean) {
  if (!ar) return value;
  const labels: Record<string, string> = {
    Name: 'الاسم',
    Slug: 'الرابط المختصر',
    Email: 'البريد الإلكتروني',
    City: 'المدينة',
    'Name Ar': 'الاسم بالعربية',
    'Name En': 'الاسم بالإنجليزية',
    'State Or Province': 'الولاية',
    Subject: 'الموضوع',
    Description: 'الوصف',
    'Organizer Id': 'معرف المنظم',
    'Booking Id': 'معرف الحجز',
    'Title Ar': 'العنوان بالعربية',
    'Title En': 'العنوان بالإنجليزية',
    'Description Ar': 'الوصف بالعربية',
    'Description En': 'الوصف بالإنجليزية',
    'Category Id': 'معرف التصنيف',
    'Destination Id': 'معرف الوجهة',
    'Departure City': 'مدينة الانطلاق',
    'Departure Wilaya': 'ولاية الانطلاق',
    'Departure Address': 'عنوان نقطة الالتقاء',
    'Departure Instructions': 'تعليمات نقطة الالتقاء',
    'Departure date': 'تاريخ الانطلاق',
    'Departure time': 'وقت الانطلاق',
    'Duration days': 'عدد الأيام',
    'Duration nights': 'عدد الليالي',
    'Start date': 'تاريخ البداية',
    'End date': 'تاريخ النهاية',
    'Booking deadline': 'آخر أجل للحجز',
    'Price per person': 'السعر للفرد',
    'Adult price (12+)': 'سعر البالغ (12+)',
    'Child price (2–11)': 'سعر الطفل (2–11)',
    'Infant price (under 2)': 'سعر الرضيع (أقل من سنتين)',
    'Booking status': 'حالة الحجز',
    'Total seats': 'عدد المقاعد',
    'First Name': 'الاسم',
    'Last Name': 'اللقب',
    'Temporary password': 'كلمة المرور المؤقتة',
    Trips: 'الرحلات',
    Bookings: 'الحجوزات',
    Payments: 'المدفوعات',
    Revenue: 'الإيرادات',
    Occupancy: 'الإشغال',
  };
  return labels[value] ?? value;
}
function message(cause: unknown, ar: boolean) {
  return cause instanceof Error
    ? cause.message
    : ar
      ? 'حدث خطأ غير متوقع.'
      : 'An unexpected error occurred.';
}
function money(value: unknown) {
  return typeof value === 'object' && value !== null
    ? String(value)
    : String(value ?? 0);
}
function catalogName(option: CatalogOption, ar: boolean) {
  const translation = option.translations?.find(
    (item) => item.locale === (ar ? 'AR' : 'EN'),
  );
  return (
    translation?.name ??
    translation?.title ??
    option.name ??
    option.city ??
    option.id
  );
}
function Select({
  name,
  options,
  placeholder,
  ar,
  disabled,
  valueKey = 'id',
  defaultValue,
}: {
  name: string;
  options: CatalogOption[];
  placeholder: string;
  ar: boolean;
  disabled: boolean;
  valueKey?: 'id' | 'city';
  defaultValue?: string;
}) {
  return (
    <select
      defaultValue={defaultValue}
      disabled={disabled}
      name={name}
      required
    >
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option
          key={option.id}
          value={
            valueKey === 'city'
              ? (option.city ?? catalogName(option, false))
              : option.id
          }
        >
          {catalogName(option, ar)}
        </option>
      ))}
    </select>
  );
}
function editValue(item: Item | undefined, name: string) {
  if (!item) return '';
  const translations =
    (item.translations as Array<Record<string, unknown>> | undefined) ?? [];
  const map: Record<string, unknown> = {
    titleAr: translations.find((value) => value.locale === 'AR')?.title,
    titleEn: translations.find((value) => value.locale === 'EN')?.title,
    nameAr: translations.find((value) => value.locale === 'AR')?.name,
    nameEn: translations.find((value) => value.locale === 'EN')?.name,
    descriptionAr: translations.find((value) => value.locale === 'AR')
      ?.description,
    descriptionEn: translations.find((value) => value.locale === 'EN')
      ?.description,
  };
  const value = map[name] ?? item[name] ?? '';
  if (name === 'departureDate' && item.startAt)
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: String(item.timezone ?? 'Africa/Algiers'),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(String(item.startAt)));
  if (name === 'departureTime' && item.startAt)
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: String(item.timezone ?? 'Africa/Algiers'),
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(String(item.startAt)));
  if (['startAt', 'endAt', 'bookingDeadline'].includes(name) && value)
    return new Date(String(value)).toISOString().slice(0, 16);
  return String(value);
}
function TableSkeleton({ columns }: { columns: number }) {
  return (
    <div className="table-skeleton" aria-busy="true">
      {Array.from({ length: 4 }, (_, row) => (
        <div className="skeleton-row" key={row}>
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} />
          ))}
        </div>
      ))}
    </div>
  );
}

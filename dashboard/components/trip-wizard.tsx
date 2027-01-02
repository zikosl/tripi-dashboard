'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  IoArrowBack,
  IoArrowForward,
  IoCheckmark,
  IoImagesOutline,
  IoInformationCircleOutline,
  IoLocationOutline,
  IoPricetagOutline,
} from 'react-icons/io5';
import { LocationMapPicker } from './location-map-picker';
import { SelectField, TextAreaField, TextField } from './ui/form-controls';
import { DatePickerField, TimePickerField } from './ui/schedule-controls';
import { EmptyState, LoadingState, PageHeader } from './ui/dashboard-ui';

type Item = Record<string, unknown>;
type Wilaya = {
  code: string;
  nameEn: string;
  nameAr: string;
  cities: { code?: string; nameEn: string; nameAr: string }[];
};
type Organizer = { id: string; name?: string };

const steps = [
  [IoInformationCircleOutline, 'المعلومات', 'Information'],
  [IoLocationOutline, 'المسار', 'Route'],
  [IoPricetagOutline, 'الموعد والسعر', 'Schedule & pricing'],
  [IoImagesOutline, 'الصور والمراجعة', 'Photos & review'],
] as const;

export function TripWizard({
  locale,
  role,
  tripId,
}: {
  locale: string;
  role: 'admin' | 'organizer';
  tripId?: string;
}) {
  const ar = locale === 'ar';
  const editing = Boolean(tripId);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [trip, setTrip] = useState<Item>();
  const [wilayas, setWilayas] = useState<Wilaya[]>([]);
  const [organizers, setOrganizers] = useState<Organizer[]>([]);
  const [agency, setAgency] = useState<Item>();
  const [departureWilaya, setDepartureWilaya] = useState('');
  const [destinationWilaya, setDestinationWilaya] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

  useEffect(() => {
    Promise.all([
      request<{ wilayas: Wilaya[] }>(`${apiUrl}/public/locations`, locale),
      role === 'admin'
        ? request<{ items: Organizer[] }>(`${apiUrl}/dashboard/admin/organizers`, locale).then((value) => value.items)
        : Promise.resolve([]),
      role === 'organizer'
        ? request<{ items: Item[] }>(`${apiUrl}/dashboard/organizer/settings`, locale).then((value) => value.items[0])
        : Promise.resolve(undefined),
      tripId
        ? request<{ items: Item[] }>(`${apiUrl}/dashboard/${role}/trips`, locale).then((value) => value.items.find((item) => item.id === tripId))
        : Promise.resolve(undefined),
    ])
      .then(([locations, organizerItems, agencyValue, tripValue]) => {
        if (tripId && !tripValue) throw new Error(ar ? 'تعذر العثور على الرحلة.' : 'Trip could not be found.');
        setWilayas(locations.wilayas);
        setOrganizers(organizerItems);
        setAgency(agencyValue);
        setTrip(tripValue);
        setDepartureWilaya(String(tripValue?.departureWilaya ?? agencyValue?.agencyWilaya ?? ''));
        setDestinationWilaya(String(tripValue?.destinationWilaya ?? ''));
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)))
      .finally(() => setLoading(false));
  }, [apiUrl, ar, locale, role, tripId]);

  const departureCities = useMemo(
    () => wilayas.find((item) => item.nameEn === departureWilaya)?.cities ?? [],
    [departureWilaya, wilayas],
  );
  const destinationCities = useMemo(
    () => wilayas.find((item) => item.nameEn === destinationWilaya)?.cities ?? [],
    [destinationWilaya, wilayas],
  );

  function next() {
    const fieldset = formRef.current?.querySelector<HTMLFieldSetElement>(`fieldset[data-step="${step}"]`);
    const invalid = Array.from(fieldset?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select') ?? []).find((field) => !field.checkValidity());
    if (invalid) return invalid.reportValidity();
    if (step === 3 && formRef.current) {
      const schedule = new FormData(formRef.current);
      if (!schedule.get('departureDate') || !schedule.get('departureTime')) {
        setError(ar ? 'اختر تاريخ ووقت الانطلاق للمتابعة.' : 'Choose a departure date and time to continue.');
        return;
      }
    }
    setError(undefined);
    setStep((value) => Math.min(4, value + 1));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(undefined);
    const data = new FormData(event.currentTarget);
    const selectedImages = data.getAll('tripImages').filter((value): value is File => value instanceof File && value.size > 0);
    data.delete('tripImages');
    const body: Record<string, unknown> = Object.fromEntries(data);
    body.isFamilyOnly = data.get('isFamilyOnly') === 'on';
    const includedRaw = String(body.includedItemsText ?? '').trim();
    const excludedRaw = String(body.excludedItemsText ?? '').trim();
    delete body.includedItemsText;
    delete body.excludedItemsText;
    if (includedRaw) {
      body.includedItems = includedRaw.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (excludedRaw) {
      body.excludedItems = excludedRaw.split(',').map((s) => s.trim()).filter(Boolean);
    }
    for (const name of ['durationDays', 'durationNights', 'pricePerPerson', 'childPrice', 'infantPrice', 'totalSeats', 'departureLatitude', 'departureLongitude']) {
      if (body[name] === '') delete body[name];
      else if (name in body) body[name] = Number(body[name]);
    }
    if (editing) {
      delete body.slug;
      delete body.organizerId;
    }
    try {
      const saved = await request<Item>(
        editing ? `${apiUrl}/dashboard/trips/${tripId}` : `${apiUrl}/dashboard/${role}/trips`,
        locale,
        { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body) },
      );
      for (const image of selectedImages) await uploadImage(apiUrl, String(saved.id), image, locale);
      router.push(`/${locale}/${role}/trips`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ar ? 'تعذر حفظ الرحلة.' : 'Could not save the trip.');
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label={ar ? 'جارٍ تحميل الرحلة…' : 'Loading trip…'} />;
  if (role === 'organizer' && agency && agency.status && agency.status !== 'APPROVED') {
    return (
      <EmptyState
        title={
          ar
            ? 'حساب الوكالة بانتظار التفعيل من الإدارة'
            : 'Agency validation required to create trips'
        }
        description={
          ar
            ? 'يُسمح بإنشاء ونشر الرحلات للحسابات المفعّلة فقط. أكمل معلومات وكالتك أو تواصل مع الإدارة عبر نظام التذاكر.'
            : 'Only admin-validated agency accounts can create and publish trips. Complete your agency info or contact admin via Support Tickets.'
        }
        action={
          <div className="row-actions">
            <button
              className="secondary-action"
              type="button"
              onClick={() => router.push(`/${locale}/organizer/settings`)}
            >
              {ar ? 'إعدادات الوكالة' : 'Agency settings'}
            </button>
            <button
              className="primary-action"
              type="button"
              onClick={() => router.push(`/${locale}/organizer/support`)}
            >
              {ar ? 'التواصل مع الإدارة' : 'Contact admin'}
            </button>
          </div>
        }
      />
    );
  }

  return (
    <>
      <PageHeader eyebrow={editing ? (ar ? 'تعديل الرحلة' : 'Edit trip') : (ar ? 'رحلة جديدة' : 'New trip')} title={editing ? (ar ? 'تحديث تفاصيل الرحلة' : 'Update trip details') : (ar ? 'إنشاء رحلة' : 'Create a trip')} description={ar ? 'أكمل الخطوات القصيرة واحفظ الرحلة عندما تصبح جاهزة.' : 'Complete the short steps and save when the trip is ready.'}/>
      <div className="wizard-layout">
        <aside className="card wizard-steps" aria-label={ar ? 'خطوات الرحلة' : 'Trip steps'}>
          {steps.map(([Icon, arabic, english], index) => <button className={`${step === index + 1 ? 'active' : ''}${step > index + 1 ? ' complete' : ''}`} key={english} onClick={() => step > index + 1 && setStep(index + 1)} type="button"><span>{step > index + 1 ? <IoCheckmark /> : <Icon />}</span><div><small>{ar ? `الخطوة ${index + 1}` : `Step ${index + 1}`}</small><strong>{ar ? arabic : english}</strong></div></button>)}
        </aside>
        <form className="card wizard-form" onSubmit={submit} ref={formRef}>
          <div className="wizard-progress"><span style={{ width: `${step * 25}%` }} /></div>
          {error && <p className="form-error" role="alert">{error}</p>}

          <fieldset data-step="1" hidden={step !== 1}>
            <legend>{ar ? 'معلومات الرحلة' : 'Trip information'}</legend>
            <p className="muted">{ar ? 'اكتب عنوانًا واضحًا ووصفًا مختصرًا ومفيدًا.' : 'Use a clear title and a concise, useful description.'}</p>
            <div className="wizard-grid">
              <TextField label={ar ? 'العنوان بالعربية' : 'Arabic title'} name="titleAr" defaultValue={value(trip, 'titleAr')} />
              <TextField label={ar ? 'العنوان بالإنجليزية' : 'English title'} name="titleEn" defaultValue={value(trip, 'titleEn')} />
              <TextAreaField fullWidth label={ar ? 'الوصف بالعربية' : 'Arabic description'} defaultValue={value(trip, 'descriptionAr')} dir="rtl" name="descriptionAr" placeholder={ar ? 'ما الذي يميز هذه الرحلة؟' : 'What makes this trip special?'} required rows={4} />
              <TextAreaField fullWidth label={ar ? 'الوصف بالإنجليزية' : 'English description'} defaultValue={value(trip, 'descriptionEn')} dir="ltr" name="descriptionEn" placeholder="What can travelers expect?" required rows={4} />
              <TextField label={ar ? 'ماذا تشمل الرحلة (مفصولة بفاصلة)' : 'Included items (comma-separated)'} name="includedItemsText" required={false} placeholder={ar ? 'نقل، فندق، فطور، مرشد سياحي' : 'Transport, Hotel, Breakfast, Local guide'} defaultValue={listValue(trip, 'includedItems')} />
              <TextField label={ar ? 'غير مشمول (اختياري، مفصول بفاصلة)' : 'Not included (optional, comma-separated)'} name="excludedItemsText" required={false} placeholder={ar ? 'غداء، مصاريف شخصية' : 'Lunch, Personal expenses'} defaultValue={listValue(trip, 'excludedItems')} />
              {!editing && <TextField label={ar ? 'الرابط المختصر' : 'URL slug'} name="slug" dir="ltr" pattern="[a-z0-9-]+" placeholder="djanet-desert-weekend" />}
              {!editing && role === 'admin' && <SelectField hint={ar ? 'اختر تريبي لتنظيم الفعالية مباشرة، أو أسندها إلى وكالة.' : 'Let Tripi organize the event directly, or assign it to an agency.'} label={ar ? 'الجهة المنظمة' : 'Event organizer'} name="organizerId"><option value="">{ar ? 'Tripi · تنظيم مباشر من المنصة' : 'Tripi · Platform organized'}</option>{organizers.filter((item) => item.name !== 'Tripi').map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField>}
            </div>
          </fieldset>

          <fieldset data-step="2" hidden={step !== 2}>
            <legend>{ar ? 'المسار ونقطة الالتقاء' : 'Route and meeting point'}</legend>
            <p className="muted">{ar ? 'اختر ولاية ومدينة الانطلاق والوصول.' : 'Choose the departure and arrival Wilaya and commune.'}</p>
            <div className="wizard-grid">
              <LocationFields ar={ar} cities={departureCities} cityDefault={String(trip?.departureCity ?? agency?.agencyCity ?? '')} cityName="departureCity" label={ar ? 'الانطلاق' : 'Departure'} onWilaya={setDepartureWilaya} wilaya={departureWilaya} wilayaName="departureWilaya" wilayas={wilayas} />
              <LocationFields ar={ar} cities={destinationCities} cityDefault={String(trip?.destinationCity ?? '')} cityName="destinationCity" label={ar ? 'الوصول' : 'Arrival'} onWilaya={setDestinationWilaya} wilaya={destinationWilaya} wilayaName="destinationWilaya" wilayas={wilayas} />
              <TextField label={ar ? 'عنوان نقطة الالتقاء' : 'Meeting address'} name="departureAddress" defaultValue={String(trip?.departureAddress ?? agency?.agencyAddress ?? '')} />
              <TextAreaField label={ar ? 'تعليمات الالتقاء' : 'Meeting instructions'} defaultValue={String(trip?.departureInstructions ?? '')} name="departureInstructions" required={false} rows={3} />
            </div>
            <LocationMapPicker ar={ar} latitudeName="departureLatitude" longitudeName="departureLongitude" defaultLatitude={numberValue(trip?.departureLatitude ?? agency?.agencyLatitude)} defaultLongitude={numberValue(trip?.departureLongitude ?? agency?.agencyLongitude)} />
          </fieldset>

          <fieldset data-step="3" hidden={step !== 3}>
            <legend>{ar ? 'الموعد والسعة والأسعار' : 'Schedule, capacity, and pricing'}</legend>
            <p className="muted">{ar ? 'افصل التاريخ عن الوقت وحدد مدة الرحلة.' : 'Keep date and time separate and define the trip duration.'}</p>
            <div className="wizard-grid">
              <DatePickerField ar={ar} label={ar ? 'تاريخ الانطلاق' : 'Departure date'} name="departureDate" defaultValue={dateValue(trip?.startAt)} min={!editing ? dateValue(new Date()) : undefined} />
              <TimePickerField ar={ar} label={ar ? 'وقت الانطلاق' : 'Departure time'} name="departureTime" defaultValue={timeValue(trip?.startAt)} />
              <TextField label={ar ? 'عدد الأيام' : 'Duration days'} name="durationDays" type="number" min="1" defaultValue={String(trip?.durationDays ?? 1)} />
              <TextField label={ar ? 'عدد الليالي' : 'Duration nights'} name="durationNights" type="number" min="0" defaultValue={String(trip?.durationNights ?? 0)} />
              <TextField label={ar ? 'آخر أجل للحجز' : 'Booking deadline'} name="bookingDeadline" type="datetime-local" defaultValue={dateTimeValue(trip?.bookingDeadline)} />
              <TextField label={ar ? 'عدد المقاعد' : 'Total seats'} name="totalSeats" type="number" min="1" defaultValue={String(trip?.totalSeats ?? '')} />
              <TextField label={ar ? 'سعر البالغ' : 'Adult price'} name="pricePerPerson" type="number" min="0" defaultValue={String(trip?.pricePerPerson ?? '')} />
              <TextField label={ar ? 'سعر الطفل (اختياري)' : 'Child price (optional)'} name="childPrice" type="number" min="0" required={false} defaultValue={passengerPrice(trip, 'CHILD')} />
              <TextField label={ar ? 'سعر الرضيع (اختياري)' : 'Infant price (optional)'} name="infantPrice" type="number" min="0" required={false} defaultValue={passengerPrice(trip, 'INFANT')} />
              <label className="toggle-row" style={{ gridColumn: '1 / -1' }}>
                <input type="checkbox" name="isFamilyOnly" defaultChecked={Boolean(trip?.isFamilyOnly)} />
                <div>
                  <strong>{ar ? 'رحلة عائلية فقط (Family Only)' : 'Family-only trip'}</strong>
                  <small>{ar ? 'تظهر بشارة "عائلية" ويمكن للعملاء تصفيتها في التطبيق.' : 'Displays a Family-Only badge and appears in the client Family filter.'}</small>
                </div>
              </label>
            </div>
          </fieldset>

          <fieldset data-step="4" hidden={step !== 4}>
            <legend>{ar ? 'صور الرحلة والمراجعة' : 'Trip photos and review'}</legend>
            <p className="muted">{ar ? 'الصورة الأولى تصبح صورة الغلاف. يمكنك إضافة 8 صور.' : 'The first image becomes the cover. Add up to 8 images.'}</p>
            <label className="wizard-upload"><IoImagesOutline /><strong>{ar ? 'اختر صور الرحلة' : 'Choose trip images'}</strong><span>{ar ? 'JPEG أو PNG أو WebP، 8 ميغابايت للصورة.' : 'JPEG, PNG, or WebP; 8 MB per image.'}</span><input accept="image/jpeg,image/png,image/webp" multiple name="tripImages" type="file" onChange={(event) => setImages(Array.from(event.target.files ?? []).slice(0, 8))} /></label>
            {images.length > 0 && <div className="wizard-image-list">{images.map((image, index) => <div key={`${image.name}-${index}`}><span>{index === 0 ? (ar ? 'الغلاف' : 'Cover') : index + 1}</span><strong>{image.name}</strong><small>{(image.size / 1024 / 1024).toFixed(1)} MB</small></div>)}</div>}
            {editing && Array.isArray(trip?.images) && trip.images.length > 0 && <div className="wizard-existing-images">{(trip.images as Item[]).map((image) => <a href={String(image.url)} key={String(image.id)} rel="noreferrer" target="_blank">{image.isCover ? (ar ? 'صورة الغلاف الحالية' : 'Current cover') : (ar ? 'معاينة صورة' : 'Preview image')}</a>)}</div>}
            <div className="wizard-review"><h3>{ar ? 'قبل الحفظ' : 'Before saving'}</h3><ul><li>{ar ? 'تحقق من المسار ونقطة الالتقاء.' : 'Verify the route and meeting point.'}</li><li>{ar ? 'راجع الموعد والأسعار والسعة.' : 'Review schedule, prices, and capacity.'}</li><li>{ar ? 'يمكن نشر الرحلة من قائمة الرحلات.' : 'You can publish from the trips list.'}</li></ul></div>
          </fieldset>

          <footer className="wizard-actions"><button className="secondary-action" disabled={saving} onClick={() => step === 1 ? router.push(`/${locale}/${role}/trips`) : setStep((value) => value - 1)} type="button">{ar ? <IoArrowForward /> : <IoArrowBack />}{step === 1 ? (ar ? 'إلغاء' : 'Cancel') : (ar ? 'السابق' : 'Back')}</button>{step < 4 ? <button className="primary-action" onClick={next} type="button">{ar ? 'التالي' : 'Continue'}{ar ? <IoArrowBack /> : <IoArrowForward />}</button> : <button className="primary-action" disabled={saving} type="submit">{saving && <span className="spinner" />}{saving ? (ar ? 'جارٍ الحفظ…' : 'Saving…') : editing ? (ar ? 'حفظ التعديلات' : 'Save changes') : (ar ? 'إنشاء الرحلة' : 'Create trip')}</button>}</footer>
        </form>
      </div>
    </>
  );
}

function LocationFields({ ar, label, wilayaName, cityName, wilaya, onWilaya, wilayas, cities, cityDefault }: { ar: boolean; label: string; wilayaName: string; cityName: string; wilaya: string; onWilaya: (value: string) => void; wilayas: Wilaya[]; cities: Wilaya['cities']; cityDefault: string }) {
  return <><SelectField label={`${label} · ${ar ? 'الولاية' : 'Wilaya'}`} name={wilayaName} onChange={(event) => onWilaya(event.target.value)} required value={wilaya}><option value="">{ar ? 'اختر الولاية' : 'Choose Wilaya'}</option>{wilayas.map((item) => <option key={item.code} value={item.nameEn}>{ar ? item.nameAr : item.nameEn}</option>)}</SelectField><SelectField label={`${label} · ${ar ? 'المدينة / البلدية' : 'City / commune'}`} defaultValue={cityDefault} key={`${wilaya}-${cityDefault}`} name={cityName} required><option value="">{ar ? 'اختر المدينة' : 'Choose city'}</option>{cities.map((city) => <option key={city.code ?? city.nameEn} value={city.nameEn}>{ar ? city.nameAr : city.nameEn}</option>)}</SelectField></>;
}

async function request<T>(url: string, locale: string, init?: RequestInit): Promise<T> {
  const token = sessionStorage.getItem('tripi.accessToken');
  const response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Accept-Language': locale, ...init?.headers } });
  const payload = await response.json().catch(() => ({})) as { data?: T; error?: { message?: string | string[] }; message?: string };
  if (!response.ok) throw new Error(Array.isArray(payload.error?.message) ? payload.error.message.join(' ') : payload.error?.message ?? payload.message ?? 'Request failed.');
  return payload.data ?? payload as T;
}

async function uploadImage(apiUrl: string, tripId: string, image: File, locale: string) {
  if (image.size > 8 * 1024 * 1024) throw new Error('Image is larger than 8 MB.');
  const body = new FormData();
  body.append('image', image);
  const token = sessionStorage.getItem('tripi.accessToken');
  const response = await fetch(`${apiUrl}/dashboard/trips/${tripId}/images`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Accept-Language': locale }, body });
  if (!response.ok) throw new Error('Trip image upload failed.');
}

function value(trip: Item | undefined, field: string) {
  const translations = (trip?.translations as Item[] | undefined) ?? [];
  const locale = field.endsWith('Ar') ? 'AR' : 'EN';
  const translation = translations.find((item) => item.locale === locale);
  return String(translation?.[field.startsWith('title') ? 'title' : 'description'] ?? '');
}
function listValue(trip: Item | undefined, field: 'includedItems' | 'excludedItems') {
  const translations = (trip?.translations as Item[] | undefined) ?? [];
  const raw = translations[0]?.[field];
  return Array.isArray(raw) ? raw.map(String).join(', ') : '';
}
function numberValue(value: unknown) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : undefined; }
function dateValue(value: unknown) { return value ? new Date(String(value)).toISOString().slice(0, 10) : ''; }
function timeValue(value: unknown) { return value ? new Date(String(value)).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }) : ''; }
function dateTimeValue(value: unknown) { return value ? new Date(String(value)).toISOString().slice(0, 16) : ''; }
function passengerPrice(trip: Item | undefined, type: string) { const prices = (trip?.passengerPrices as Item[] | undefined) ?? []; return String(prices.find((item) => item.passengerType === type)?.price ?? ''); }

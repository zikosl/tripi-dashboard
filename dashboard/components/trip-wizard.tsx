'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { IoArrowBack, IoArrowForward, IoCheckmark, IoImagesOutline, IoInformationCircleOutline, IoLocationOutline, IoPricetagOutline } from 'react-icons/io5';
import { LocationMapPicker } from './location-map-picker';

type Item = Record<string, unknown>;
type Option = { id: string; name?: string; city?: string; translations?: Array<{ locale: string; name?: string }> };
type Wilaya = { code: string; nameEn: string; nameAr: string; cities: Array<{ nameEn: string; nameAr: string }> };
type Envelope<T> = { success: true; data: T } | { success: false; error: { message: string | string[] } };

export function TripWizard({ locale, role }: { locale: string; role: 'admin'|'organizer' }) {
  const ar = locale === 'ar';
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [catalog, setCatalog] = useState<{ categories: Option[]; destinations: Option[]; organizers: Option[]; wilayas: Wilaya[] }>({ categories: [], destinations: [], organizers: [], wilayas: [] });
  const [agency, setAgency] = useState<Item>();
  const [wilaya, setWilaya] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const selectedWilaya = catalog.wilayas.find((item) => item.nameEn === wilaya);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
  const steps = [
    [ar ? 'المعلومات' : 'Basics', IoInformationCircleOutline],
    [ar ? 'المسار والموعد' : 'Route & schedule', IoLocationOutline],
    [ar ? 'الأسعار والسعة' : 'Pricing & capacity', IoPricetagOutline],
    [ar ? 'الصور والمراجعة' : 'Images & review', IoImagesOutline],
  ] as const;

  useEffect(() => {
    Promise.all([
      request<Option[]>(`${apiUrl}/public/categories`),
      request<Option[]>(`${apiUrl}/public/destinations`),
      request<{ wilayas: Wilaya[] }>(`${apiUrl}/public/locations`),
      role === 'admin' ? request<{ items: Option[] }>(`${apiUrl}/dashboard/admin/organizers`).then((value) => value.items) : Promise.resolve([]),
      role === 'organizer' ? request<{ items: Item[] }>(`${apiUrl}/dashboard/organizer/settings`).then((value) => value.items[0]) : Promise.resolve(undefined),
    ]).then(([categories, destinations, locations, organizers, agencyValue]) => {
      setCatalog({ categories, destinations, wilayas: locations.wilayas, organizers });
      setAgency(agencyValue);
      setWilaya(String(agencyValue?.agencyWilaya ?? ''));
    }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load form data.'));
  }, [apiUrl, role]);

  function next() {
    const fieldset = formRef.current?.querySelector<HTMLFieldSetElement>(`fieldset[data-step="${step}"]`);
    const fields = Array.from(fieldset?.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea') ?? []);
    const invalid = fields.find((field) => !field.checkValidity());
    if (invalid) { invalid.reportValidity(); invalid.focus(); return; }
    setError(undefined);
    setStep((value) => Math.min(value + 1, steps.length - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError(undefined);
    try {
      const data = new FormData(event.currentTarget);
      data.delete('tripImages');
      const body: Record<string, unknown> = Object.fromEntries(data);
      for (const key of ['durationDays','durationNights','pricePerPerson','childPrice','infantPrice','totalSeats','departureLatitude','departureLongitude'])
        if (body[key] !== '' && body[key] !== undefined) body[key] = Number(body[key]); else delete body[key];
      const trip = await request<{ id: string }>(`${apiUrl}/dashboard/${role}/trips`, { method: 'POST', body: JSON.stringify(body) });
      try {
        for (const image of images) await upload(`${apiUrl}/dashboard/trips/${trip.id}/images`, image);
      } catch {
        window.alert(ar ? 'تم إنشاء الرحلة، لكن تعذر رفع بعض الصور. يمكنك إضافتها من تعديل الرحلة.' : 'The trip was created, but some images could not be uploaded. You can add them while editing the trip.');
      }
      router.replace(`/${locale}/${role}/trips`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (ar ? 'تعذر إنشاء الرحلة.' : 'Could not create the trip.'));
    } finally { setSaving(false); }
  }

  return <>
    <header className="page-header wizard-page-header"><div><span className="section-kicker">{role === 'admin' ? 'Tripi Admin' : 'Tripi Organizer'}</span><h1>{ar ? 'إنشاء رحلة جديدة' : 'Create a new trip'}</h1><p className="muted">{ar ? 'أكمل الخطوات لإضافة رحلة واضحة وجاهزة للحجز.' : 'Complete each step to publish a clear, bookable trip.'}</p></div><button className="secondary-action" type="button" onClick={() => router.back()}>{ar ? 'إلغاء' : 'Cancel'}</button></header>
    <div className="wizard-layout">
      <aside className="card wizard-steps" aria-label={ar ? 'خطوات إنشاء الرحلة' : 'Trip creation steps'}>{steps.map(([label, Icon], index) => <button className={`${index === step ? 'active ' : ''}${index < step ? 'complete' : ''}`} key={label} onClick={() => index < step && setStep(index)} type="button"><span>{index < step ? <IoCheckmark/> : <Icon/>}</span><div><small>{ar ? `الخطوة ${index + 1}` : `Step ${index + 1}`}</small><strong>{label}</strong></div></button>)}</aside>
      <form className="card wizard-form" ref={formRef} onSubmit={submit}>
        <div className="wizard-progress"><span style={{ width: `${((step + 1) / steps.length) * 100}%` }}/></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <fieldset data-step="0" hidden={step !== 0}><legend>{ar ? 'ما هي الرحلة؟' : 'Tell travelers about the trip'}</legend><p className="muted">{ar ? 'استخدم عنوانًا واضحًا ووصفًا يساعد العميل على اتخاذ القرار.' : 'Use a clear title and a useful description in both languages.'}</p><div className="wizard-grid">
          <label>{ar ? 'العنوان بالعربية' : 'Arabic title'}<input name="titleAr" required minLength={3}/></label><label>{ar ? 'العنوان بالإنجليزية' : 'English title'}<input name="titleEn" required minLength={3}/></label>
          <label className="full-field">{ar ? 'الوصف بالعربية' : 'Arabic description'}<textarea name="descriptionAr" required rows={5}/></label><label className="full-field">{ar ? 'الوصف بالإنجليزية' : 'English description'}<textarea name="descriptionEn" required rows={5}/></label>
          <label>{ar ? 'الرابط المختصر' : 'URL slug'}<input name="slug" required pattern="[a-z0-9-]+" placeholder="djanet-desert-weekend" dir="ltr"/></label><label>{ar ? 'التصنيف' : 'Category'}<select name="categoryId" required><option value="">{ar ? 'اختر التصنيف' : 'Choose category'}</option>{catalog.categories.map((item) => <option value={item.id} key={item.id}>{optionName(item, ar)}</option>)}</select></label>
          <label>{ar ? 'الوجهة' : 'Destination'}<select name="destinationId" required><option value="">{ar ? 'اختر الوجهة' : 'Choose destination'}</option>{catalog.destinations.map((item) => <option value={item.id} key={item.id}>{optionName(item, ar)}</option>)}</select></label>{role === 'admin' && <label>{ar ? 'المنظم' : 'Organizer'}<select name="organizerId" required><option value="">{ar ? 'اختر المنظم' : 'Choose organizer'}</option>{catalog.organizers.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
        </div></fieldset>
        <fieldset data-step="1" hidden={step !== 1}><legend>{ar ? 'من أين ومتى تنطلق الرحلة؟' : 'Where and when does it leave?'}</legend><p className="muted">{ar ? 'حدد نقطة الالتقاء والموعد والمدة بدقة.' : 'Set a precise meeting point, schedule, and duration.'}</p><div className="wizard-grid">
          <label>{ar ? 'ولاية الانطلاق' : 'Departure Wilaya'}<select name="departureWilaya" required value={wilaya} onChange={(event) => setWilaya(event.target.value)}><option value="">{ar ? 'اختر الولاية' : 'Choose Wilaya'}</option>{catalog.wilayas.map((item) => <option key={item.code} value={item.nameEn}>{ar ? item.nameAr : item.nameEn}</option>)}</select></label><label>{ar ? 'المدينة / البلدية' : 'City / commune'}<input defaultValue={String(agency?.agencyCity ?? '')} list="wizard-cities" name="departureCity" required/><datalist id="wizard-cities">{selectedWilaya?.cities.map((city) => <option key={city.nameEn} value={city.nameEn}>{ar ? city.nameAr : city.nameEn}</option>)}</datalist></label>
          <label className="full-field">{ar ? 'عنوان نقطة الالتقاء' : 'Meeting-point address'}<input defaultValue={String(agency?.agencyAddress ?? '')} name="departureAddress" required/></label><label className="full-field">{ar ? 'تعليمات الوصول (اختياري)' : 'Meeting instructions (optional)'}<textarea name="departureInstructions" rows={3}/></label>
          <label>{ar ? 'تاريخ الانطلاق' : 'Departure date'}<input type="date" name="departureDate" required/></label><label>{ar ? 'وقت الانطلاق' : 'Departure time'}<input type="time" name="departureTime" required/></label><label>{ar ? 'عدد الأيام' : 'Duration in days'}<input type="number" min="1" max="365" name="durationDays" defaultValue="1" required/></label><label>{ar ? 'عدد الليالي' : 'Number of nights'}<input type="number" min="0" max="364" name="durationNights" defaultValue="0" required/></label><label>{ar ? 'آخر موعد للحجز' : 'Booking deadline'}<input type="datetime-local" name="bookingDeadline" required/></label>
        </div><LocationMapPicker ar={ar} latitudeName="departureLatitude" longitudeName="departureLongitude" defaultLatitude={Number(agency?.agencyLatitude) || undefined} defaultLongitude={Number(agency?.agencyLongitude) || undefined}/></fieldset>
        <fieldset data-step="2" hidden={step !== 2}><legend>{ar ? 'الأسعار وعدد المقاعد' : 'Pricing and capacity'}</legend><p className="muted">{ar ? 'سعر البالغ مطلوب، ويمكنك إضافة أسعار الأطفال والرضع.' : 'Adult pricing is required; child and infant pricing is optional.'}</p><div className="wizard-grid"><label>{ar ? 'سعر البالغ (12+)' : 'Adult price (12+)'}<input type="number" min="0" name="pricePerPerson" required/></label><label>{ar ? 'سعر الطفل (2–11)' : 'Child price (2–11)'}<input type="number" min="0" name="childPrice"/></label><label>{ar ? 'سعر الرضيع (أقل من سنتين)' : 'Infant price (under 2)'}<input type="number" min="0" name="infantPrice"/></label><label>{ar ? 'إجمالي المقاعد' : 'Total seats'}<input type="number" min="1" name="totalSeats" required/></label></div></fieldset>
        <fieldset data-step="3" hidden={step !== 3}><legend>{ar ? 'أضف صورًا جذابة' : 'Add strong trip photos'}</legend><p className="muted">{ar ? 'الصورة الأولى تصبح صورة الغلاف. يمكنك إضافة 8 صور كحد أقصى.' : 'The first image becomes the cover. You can upload up to 8 images.'}</p><label className="wizard-upload"><IoImagesOutline/><strong>{ar ? 'اختر صور الرحلة' : 'Choose trip images'}</strong><span>{ar ? 'JPEG أو PNG أو WebP، 8 ميغابايت للصورة.' : 'JPEG, PNG, or WebP; 8 MB per image.'}</span><input accept="image/jpeg,image/png,image/webp" multiple name="tripImages" type="file" onChange={(event) => { const selected = Array.from(event.target.files ?? []); const invalid = selected.find((image) => image.size > 8 * 1024 * 1024); if (invalid) { setError(ar ? `الصورة ${invalid.name} أكبر من 8 ميغابايت.` : `${invalid.name} is larger than 8 MB.`); event.target.value = ''; setImages([]); return; } setError(undefined); setImages(selected.slice(0, 8)); }}/></label>{images.length > 0 && <div className="wizard-image-list">{images.map((image, index) => <div key={`${image.name}-${index}`}><span>{index === 0 ? (ar ? 'الغلاف' : 'Cover') : index + 1}</span><strong>{image.name}</strong><small>{(image.size / 1024 / 1024).toFixed(1)} MB</small></div>)}</div>}<div className="wizard-review"><h3>{ar ? 'قبل الحفظ' : 'Before saving'}</h3><ul><li>{ar ? 'تأكد من صحة الموعد ونقطة الالتقاء.' : 'Verify the schedule and meeting point.'}</li><li>{ar ? 'تأكد من الأسعار والسعة.' : 'Check pricing and capacity.'}</li><li>{ar ? 'يمكنك تعديل الرحلة ونشرها لاحقًا.' : 'You can edit and publish the trip afterward.'}</li></ul></div></fieldset>
        <footer className="wizard-actions"><button className="secondary-action" disabled={step === 0 || saving} onClick={() => setStep((value) => value - 1)} type="button">{ar ? <IoArrowForward/> : <IoArrowBack/>}{ar ? 'السابق' : 'Back'}</button>{step < steps.length - 1 ? <button className="primary-action" onClick={next} type="button">{ar ? 'التالي' : 'Continue'}{ar ? <IoArrowBack/> : <IoArrowForward/>}</button> : <button className="primary-action" disabled={saving} type="submit">{saving ? (ar ? 'جارٍ إنشاء الرحلة…' : 'Creating trip…') : (ar ? 'إنشاء الرحلة' : 'Create trip')}<IoCheckmark/></button>}</footer>
      </form>
    </div>
  </>;
}

function optionName(item: Option, ar: boolean) { return item.translations?.find((value) => value.locale === (ar ? 'AR' : 'EN'))?.name ?? item.name ?? item.city ?? '—'; }
async function request<T>(url: string, options: RequestInit = {}): Promise<T> { const token = sessionStorage.getItem('tripi.accessToken'); const response = await fetch(url, { ...options, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers } }); const body = await response.json() as Envelope<T>; if (!response.ok || !body.success) throw new Error(body.success ? 'Request failed.' : Array.isArray(body.error.message) ? body.error.message.join(' ') : body.error.message); return body.data; }
async function upload(url: string, image: File) { const token = sessionStorage.getItem('tripi.accessToken'); const data = new FormData(); data.append('image', image); const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: data }); const result = await response.json() as Envelope<unknown>; if (!response.ok || !result.success) throw new Error(result.success ? 'Image upload failed.' : Array.isArray(result.error.message) ? result.error.message.join(' ') : result.error.message); }

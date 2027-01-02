'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  IoArrowBack,
  IoArrowForward,
  IoCalendarOutline,
  IoCheckmark,
  IoChevronDown,
  IoChevronUp,
  IoImagesOutline,
  IoLocationOutline,
  IoPricetagOutline,
  IoShieldCheckmark,
  IoSparklesOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import { LocationMapPicker } from './location-map-picker';
import { SelectField, TextAreaField, TextField } from './ui/form-controls';
import { DatePickerField, TimePickerField } from './ui/schedule-controls';
import { TagInputField } from './ui/tag-input';
import { EmptyState, LoadingState, PageHeader } from './ui/dashboard-ui';
import { useToast } from './ui/toast';

type Item = Record<string, unknown>;
type Wilaya = {
  code: string;
  nameEn: string;
  nameAr: string;
  cities: { code?: string; nameEn: string; nameAr: string }[];
};
type Organizer = { id: string; name?: string };

const steps = [
  [IoSparklesOutline, 'الأساسيات', 'Essentials'],
  [IoPricetagOutline, 'الموعد والسعر', 'When & price'],
  [IoImagesOutline, 'المعاينة والنشر', 'Preview & publish'],
] as const;

const INCLUDED_PRESETS_AR = ['نقل', 'فندق', 'فطور', 'عشاء', 'مرشد سياحي', 'تأمين'];
const INCLUDED_PRESETS_EN = [
  'Transport',
  'Hotel',
  'Breakfast',
  'Dinner',
  'Local guide',
  'Insurance',
];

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
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const enteredStep3At = useRef<number>(0);

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const [trip, setTrip] = useState<Item>();
  const [wilayas, setWilayas] = useState<Wilaya[]>([]);
  const [organizers, setOrganizers] = useState<Organizer[]>([]);
  const [agency, setAgency] = useState<Item>();

  // Controlled core state (so Live Preview & smart defaults are instant)
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descAr, setDescAr] = useState('');
  const [descEn, setDescEn] = useState('');
  const [showAltLang, setShowAltLang] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  const [departureWilaya, setDepartureWilaya] = useState('');
  const [departureCity, setDepartureCity] = useState('');
  const [destinationWilaya, setDestinationWilaya] = useState('');
  const [destinationCity, setDestinationCity] = useState('');

  const [durationDays, setDurationDays] = useState(1);
  const [durationNights, setDurationNights] = useState(0);
  const [totalSeats, setTotalSeats] = useState('20');
  const [pricePerPerson, setPricePerPerson] = useState('');
  const [isFamilyOnly, setIsFamilyOnly] = useState(false);

  const [includedItems, setIncludedItems] = useState<string[]>([]);
  const [excludedItems, setExcludedItems] = useState<string[]>([]);
  const [images, setImages] = useState<File[]>([]);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string>();

  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

  useEffect(() => {
    Promise.all([
      request<{ wilayas: Wilaya[] }>(`${apiUrl}/public/locations`, locale),
      role === 'admin'
        ? request<{ items: Organizer[] }>(
            `${apiUrl}/dashboard/admin/organizers`,
            locale,
          ).then((v) => v.items)
        : Promise.resolve([]),
      role === 'organizer'
        ? request<{ items: Item[] }>(
            `${apiUrl}/dashboard/organizer/settings`,
            locale,
          ).then((v) => v.items[0])
        : Promise.resolve(undefined),
      tripId
        ? request<{ items: Item[] }>(
            `${apiUrl}/dashboard/${role}/trips`,
            locale,
          ).then((v) => v.items.find((item) => item.id === tripId))
        : Promise.resolve(undefined),
    ])
      .then(([locations, organizerItems, agencyValue, tripValue]) => {
        if (tripId && !tripValue) {
          throw new Error(
            ar ? 'تعذر العثور على الرحلة.' : 'Trip could not be found.',
          );
        }
        setWilayas(locations.wilayas);
        setOrganizers(organizerItems);
        setAgency(agencyValue);
        setTrip(tripValue);

        if (tripValue) {
          setTitleAr(value(tripValue, 'titleAr'));
          setTitleEn(value(tripValue, 'titleEn'));
          setDescAr(value(tripValue, 'descriptionAr'));
          setDescEn(value(tripValue, 'descriptionEn'));
          setDepartureWilaya(String(tripValue.departureWilaya ?? ''));
          setDepartureCity(String(tripValue.departureCity ?? ''));
          setDestinationWilaya(String(tripValue.destinationWilaya ?? ''));
          setDestinationCity(String(tripValue.destinationCity ?? ''));
          setDurationDays(Number(tripValue.durationDays ?? 1));
          setDurationNights(Number(tripValue.durationNights ?? 0));
          setTotalSeats(String(tripValue.totalSeats ?? 20));
          setPricePerPerson(String(tripValue.pricePerPerson ?? ''));
          setIsFamilyOnly(Boolean(tripValue.isFamilyOnly));
          setIncludedItems(listArray(tripValue, 'includedItems'));
          setExcludedItems(listArray(tripValue, 'excludedItems'));
          const existingCover = (tripValue.images as Item[] | undefined)?.[0]?.url;
          if (existingCover) setCoverPreviewUrl(String(existingCover));
        } else if (agencyValue) {
          setDepartureWilaya(String(agencyValue.agencyWilaya ?? ''));
          setDepartureCity(String(agencyValue.agencyCity ?? ''));
        }
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : String(cause)),
      )
      .finally(() => setLoading(false));
  }, [apiUrl, ar, locale, role, tripId]);

  useEffect(() => {
    if (!images.length) return;
    const url = URL.createObjectURL(images[0]!);
    setCoverPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [images]);

  const departureCities = useMemo(
    () => wilayas.find((w) => w.nameEn === departureWilaya)?.cities ?? [],
    [departureWilaya, wilayas],
  );
  const destinationCities = useMemo(
    () => wilayas.find((w) => w.nameEn === destinationWilaya)?.cities ?? [],
    [destinationWilaya, wilayas],
  );

  function addPreset(label: string) {
    setIncludedItems((prev) =>
      prev.some((x) => x.toLowerCase() === label.toLowerCase())
        ? prev
        : [...prev, label],
    );
  }

  function pickDuration(days: number) {
    setDurationDays(days);
    setDurationNights(Math.max(0, days - 1));
  }

  function validateStep(target: number): string | null {
    if (target === 1) {
      const primaryTitle = (ar ? titleAr : titleEn).trim() || (ar ? titleEn : titleAr).trim();
      const primaryDesc = (ar ? descAr : descEn).trim() || (ar ? descEn : descAr).trim();
      if (primaryTitle.length < 2) {
        return ar ? 'أدخل عنوانًا واضحًا للرحلة.' : 'Enter a clear trip title.';
      }
      if (primaryDesc.length < 5) {
        return ar ? 'أضف وصفًا مختصرًا للرحلة.' : 'Add a short trip description.';
      }
      if (!departureWilaya || !departureCity || !destinationWilaya || !destinationCity) {
        return ar
          ? 'اختر ولاية ومدينة الانطلاق والوصول.'
          : 'Select both departure and destination locations.';
      }
    }
    if (target === 2) {
      const data = formRef.current ? new FormData(formRef.current) : null;
      const depDate = String(data?.get('departureDate') ?? '').trim();
      if (!depDate) {
        return ar ? 'اختر تاريخ الانطلاق.' : 'Select a departure date.';
      }
      if (!Number(totalSeats) || Number(totalSeats) < 1) {
        return ar ? 'أدخل عدد المقاعد المتاحة.' : 'Enter total seats available.';
      }
      if (pricePerPerson === '' || Number(pricePerPerson) < 0) {
        return ar ? 'أدخل سعر البالغ بالدينار.' : 'Enter the adult price in DZD.';
      }
    }
    return null;
  }

  function next() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(undefined);
    setStep((v) => {
      const nextStep = Math.min(3, v + 1);
      if (nextStep === 3) enteredStep3At.current = Date.now();
      return nextStep;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || step !== 3 || Date.now() - enteredStep3At.current < 350) return;

    const err1 = validateStep(1);
    const err2 = validateStep(2);
    if (err1 || err2) {
      setError(err1 ?? err2 ?? undefined);
      setStep(err1 ? 1 : 2);
      return;
    }

    setSaving(true);
    setError(undefined);

    const data = new FormData(event.currentTarget);
    const selectedImages = images.length ? images : [];

    // Bilingual smart fallback so agency only types ONE language
    const finalTitleAr = titleAr.trim() || titleEn.trim();
    const finalTitleEn = titleEn.trim() || titleAr.trim();
    const finalDescAr = descAr.trim() || descEn.trim();
    const finalDescEn = descEn.trim() || descAr.trim();

    const depDate = String(data.get('departureDate') ?? '').trim();
    const depTime = String(data.get('departureTime') ?? '08:00').trim() || '08:00';

    // Smart booking deadline default: 24h before departure if user didn't pick one
    const customDeadlineDate = String(data.get('bookingDeadlineDate') ?? '').trim();
    const customDeadlineTime =
      String(data.get('bookingDeadlineTime') ?? '23:59').trim() || '23:59';
    let bookingDeadline = '';
    if (customDeadlineDate) {
      bookingDeadline = `${customDeadlineDate}T${customDeadlineTime}`;
    } else if (depDate) {
      const d = new Date(`${depDate}T${depTime}`);
      if (Number.isFinite(d.getTime())) {
        d.setHours(d.getHours() - 24);
        const nowPlus = new Date(Date.now() + 60 * 60 * 1000);
        const chosen = d > nowPlus ? d : nowPlus;
        bookingDeadline = chosen.toISOString().slice(0, 16);
      }
    }

    const body: Record<string, unknown> = {
      titleAr: finalTitleAr,
      titleEn: finalTitleEn,
      descriptionAr: finalDescAr,
      descriptionEn: finalDescEn,
      departureWilaya,
      departureCity,
      destinationWilaya,
      destinationCity,
      departureAddress:
        String(data.get('departureAddress') ?? '').trim() ||
        String(agency?.agencyAddress ?? departureCity),
      departureInstructions:
        String(data.get('departureInstructions') ?? '').trim() || undefined,
      departureDate: depDate,
      departureTime: depTime,
      durationDays: Number(durationDays) || 1,
      durationNights: Number(durationNights) || 0,
      bookingDeadline,
      totalSeats: Number(totalSeats),
      pricePerPerson: Number(pricePerPerson),
      isFamilyOnly,
      includedItems,
      excludedItems,
    };

    const childPriceRaw = String(data.get('childPrice') ?? '').trim();
    const infantPriceRaw = String(data.get('infantPrice') ?? '').trim();
    if (childPriceRaw !== '') body.childPrice = Number(childPriceRaw);
    if (infantPriceRaw !== '') body.infantPrice = Number(infantPriceRaw);

    const latRaw = String(data.get('departureLatitude') ?? '').trim();
    const lngRaw = String(data.get('departureLongitude') ?? '').trim();
    const fallbackLat = numberValue(trip?.departureLatitude ?? agency?.agencyLatitude) ?? 36.7538;
    const fallbackLng = numberValue(trip?.departureLongitude ?? agency?.agencyLongitude) ?? 3.0588;
    body.departureLatitude =
      latRaw && Number.isFinite(Number(latRaw)) ? Number(latRaw) : fallbackLat;
    body.departureLongitude =
      lngRaw && Number.isFinite(Number(lngRaw)) ? Number(lngRaw) : fallbackLng;

    if (!editing) {
      body.slug = autoSlug(finalTitleEn || finalTitleAr);
      if (role === 'admin') {
        const orgId = String(data.get('organizerId') ?? '').trim();
        if (orgId) body.organizerId = orgId;
      }
    }

    try {
      const saved = await request<Item>(
        editing
          ? `${apiUrl}/dashboard/trips/${tripId}`
          : `${apiUrl}/dashboard/${role}/trips`,
        locale,
        { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body) },
      );
      for (const image of selectedImages) {
        await uploadImage(apiUrl, String(saved.id), image, locale);
      }
      toast.success(
        editing
          ? ar
            ? 'تم حفظ تعديلات الرحلة بنجاح.'
            : 'Trip changes saved.'
          : ar
            ? 'تم إنشاء الرحلة بنجاح.'
            : 'Trip created successfully.',
      );
      router.push(`/${locale}/${role}/trips`);
      router.refresh();
    } catch (cause) {
      const msg =
        cause instanceof Error
          ? cause.message
          : ar
            ? 'تعذر حفظ الرحلة.'
            : 'Could not save the trip.';
      setError(msg);
      toast.error(msg);
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <LoadingState label={ar ? 'جارٍ تحميل الرحلة…' : 'Loading trip…'} />
    );
  }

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

  const presets = ar ? INCLUDED_PRESETS_AR : INCLUDED_PRESETS_EN;
  const displayTitle =
    (ar ? titleAr : titleEn) ||
    (ar ? titleEn : titleAr) ||
    (ar ? 'عنوان الرحلة' : 'Trip title');
  const displayFrom =
    wilayas
      .find((w) => w.nameEn === departureWilaya)
      ?.cities.find((c) => c.nameEn === departureCity)?.[ar ? 'nameAr' : 'nameEn'] ||
    departureCity ||
    '—';
  const displayTo =
    wilayas
      .find((w) => w.nameEn === destinationWilaya)
      ?.cities.find((c) => c.nameEn === destinationCity)?.[ar ? 'nameAr' : 'nameEn'] ||
    destinationCity ||
    '—';

  return (
    <>
      <PageHeader
        eyebrow={
          editing
            ? ar
              ? 'تعديل الرحلة'
              : 'Edit trip'
            : ar
              ? 'إنشاء سريع'
              : 'Quick create'
        }
        title={
          editing
            ? ar
              ? 'تحديث تفاصيل الرحلة'
              : 'Update trip details'
            : ar
              ? 'رحلة جديدة في دقيقتين'
              : 'Create a trip in 2 minutes'
        }
        description={
          ar
            ? '3 خطوات بسيطة فقط — تُضبط الإعدادات الإضافية تلقائيًا.'
            : 'Just 3 quick steps — smart defaults handle the rest.'
        }
      />

      <div className="wizard-layout">
        <aside
          className="card wizard-steps"
          aria-label={ar ? 'خطوات الرحلة' : 'Trip steps'}
        >
          {steps.map(([Icon, arabic, english], index) => (
            <button
              className={`${step === index + 1 ? 'active' : ''}${
                step > index + 1 ? ' complete' : ''
              }`}
              key={english}
              onClick={() => step > index + 1 && setStep(index + 1)}
              type="button"
            >
              <span>{step > index + 1 ? <IoCheckmark /> : <Icon />}</span>
              <div>
                <small>{ar ? `الخطوة ${index + 1}` : `Step ${index + 1}`}</small>
                <strong>{ar ? arabic : english}</strong>
              </div>
            </button>
          ))}
        </aside>

        <form className="card wizard-form" onSubmit={submit} ref={formRef}>
          <div className="wizard-progress">
            <span style={{ width: `${(step / 3) * 100}%` }} />
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          {/* STEP 1 — ESSENTIALS */}
          <fieldset data-step="1" hidden={step !== 1}>
            <legend>{ar ? 'الأساسيات والصور' : 'Essentials & photo'}</legend>
            <p className="muted">
              {ar
                ? 'صورة جذابة، عنوان واضح، والمسار من أين إلى أين.'
                : 'A great cover photo, clear title, and where the trip goes.'}
            </p>

            {/* Cover Photo Upload at top */}
            <label className="wizard-upload compact-upload">
              {coverPreviewUrl ? (
                <img
                  alt=""
                  className="cover-thumb"
                  src={coverPreviewUrl}
                />
              ) : (
                <IoImagesOutline />
              )}
              <div>
                <strong>
                  {images.length > 0
                    ? ar
                      ? `تم اختيار ${images.length} صور`
                      : `${images.length} photo(s) selected`
                    : ar
                      ? 'أضف صور الرحلة (الصورة الأولى هي الغلاف)'
                      : 'Add trip photos (first photo is the cover)'}
                </strong>
                <span>
                  {ar
                    ? 'JPEG / PNG / WebP · حتى 8 صور'
                    : 'JPEG / PNG / WebP · up to 8 images'}
                </span>
              </div>
              <input
                accept="image/jpeg,image/png,image/webp"
                multiple
                name="tripImages"
                type="file"
                onChange={(event) =>
                  setImages(Array.from(event.target.files ?? []).slice(0, 8))
                }
              />
            </label>

            <div className="wizard-grid">
              {ar ? (
                <TextField
                  label="عنوان الرحلة"
                  name="titleAr"
                  placeholder="مثال: ويكاند تاغيت الذهبي"
                  value={titleAr}
                  onChange={(e) => setTitleAr(e.target.value)}
                />
              ) : (
                <TextField
                  label="Trip title"
                  name="titleEn"
                  placeholder="e.g. Golden Taghit Weekend"
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                />
              )}

              <LocationFields
                ar={ar}
                cities={departureCities}
                cityName="departureCity"
                cityValue={departureCity}
                label={ar ? 'الانطلاق' : 'From'}
                onCity={setDepartureCity}
                onWilaya={(w) => {
                  setDepartureWilaya(w);
                  setDepartureCity('');
                }}
                wilaya={departureWilaya}
                wilayaName="departureWilaya"
                wilayas={wilayas}
              />

              <LocationFields
                ar={ar}
                cities={destinationCities}
                cityName="destinationCity"
                cityValue={destinationCity}
                label={ar ? 'الوصول' : 'To'}
                onCity={setDestinationCity}
                onWilaya={(w) => {
                  setDestinationWilaya(w);
                  setDestinationCity('');
                }}
                wilaya={destinationWilaya}
                wilayaName="destinationWilaya"
                wilayas={wilayas}
              />

              {ar ? (
                <TextAreaField
                  fullWidth
                  dir="rtl"
                  label="وصف مختصر"
                  name="descriptionAr"
                  placeholder="ماذا سيعيش المسافرون في هذه الرحلة؟"
                  required={false}
                  rows={3}
                  value={descAr}
                  onChange={(e) => setDescAr(e.target.value)}
                />
              ) : (
                <TextAreaField
                  fullWidth
                  dir="ltr"
                  label="Short description"
                  name="descriptionEn"
                  placeholder="What will travelers experience on this trip?"
                  required={false}
                  rows={3}
                  value={descEn}
                  onChange={(e) => setDescEn(e.target.value)}
                />
              )}

              <div className="full-field" style={{ display: 'grid', gap: 8 }}>
                <TagInputField
                  ar={ar}
                  items={includedItems}
                  label={ar ? 'ماذا تشمل الرحلة؟' : 'What is included?'}
                  onChange={setIncludedItems}
                  placeholder={
                    ar ? 'اكتب عنصرًا واضغط Enter…' : 'Type an item & press Enter…'
                  }
                />
                <div className="preset-chips">
                  {presets.map((preset) => {
                    const active = includedItems.includes(preset);
                    return (
                      <button
                        className={`preset-chip${active ? ' active' : ''}`}
                        key={preset}
                        onClick={() => addPreset(preset)}
                        type="button"
                      >
                        {active ? '✓ ' : '+ '}
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional secondary language toggle */}
              <div className="full-field">
                <button
                  className="drawer-toggle"
                  onClick={() => setShowAltLang((v) => !v)}
                  type="button"
                >
                  <span>
                    {ar
                      ? 'إضافة ترجمة إنجليزية (اختياري)'
                      : 'Add Arabic translation (optional)'}
                  </span>
                  {showAltLang ? <IoChevronUp /> : <IoChevronDown />}
                </button>
                {showAltLang && (
                  <div className="wizard-grid" style={{ marginTop: 12 }}>
                    {ar ? (
                      <>
                        <TextField
                          dir="ltr"
                          label="English title"
                          name="titleEn"
                          required={false}
                          value={titleEn}
                          onChange={(e) => setTitleEn(e.target.value)}
                        />
                        <TextAreaField
                          fullWidth
                          dir="ltr"
                          label="English description"
                          name="descriptionEn"
                          required={false}
                          rows={3}
                          value={descEn}
                          onChange={(e) => setDescEn(e.target.value)}
                        />
                      </>
                    ) : (
                      <>
                        <TextField
                          dir="rtl"
                          label="العنوان بالعربية"
                          name="titleAr"
                          required={false}
                          value={titleAr}
                          onChange={(e) => setTitleAr(e.target.value)}
                        />
                        <TextAreaField
                          fullWidth
                          dir="rtl"
                          label="الوصف بالعربية"
                          name="descriptionAr"
                          required={false}
                          rows={3}
                          value={descAr}
                          onChange={(e) => setDescAr(e.target.value)}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </fieldset>

          {/* STEP 2 — WHEN & PRICE */}
          <fieldset data-step="2" hidden={step !== 2}>
            <legend>{ar ? 'الموعد والسعر' : 'When & price'}</legend>
            <p className="muted">
              {ar
                ? 'حدد تاريخ الانطلاق، المدة، عدد المقاعد، وسعر البالغ.'
                : 'Set departure date, duration, seats, and adult price.'}
            </p>

            <div className="wizard-grid">
              <DatePickerField
                ar={ar}
                defaultValue={dateValue(trip?.startAt)}
                label={ar ? 'تاريخ الانطلاق' : 'Departure date'}
                min={!editing ? dateValue(new Date()) : undefined}
                name="departureDate"
              />
              <TimePickerField
                ar={ar}
                defaultValue={timeValue(trip?.startAt) || '08:00'}
                label={ar ? 'وقت الانطلاق' : 'Departure time'}
                name="departureTime"
              />

              <div className="full-field" style={{ display: 'grid', gap: 8 }}>
                <span className="ds-label">
                  {ar ? 'مدة الرحلة' : 'Trip duration'}
                </span>
                <div className="duration-pills">
                  {[
                    [1, ar ? 'يوم واحد' : '1 day'],
                    [2, ar ? 'يومين / ليلة' : '2d / 1n'],
                    [3, ar ? '3 أيام / ليلتين' : '3d / 2n'],
                    [4, ar ? '4 أيام / 3 ليالي' : '4d / 3n'],
                    [5, ar ? '5 أيام / 4 ليالي' : '5d / 4n'],
                  ].map(([days, label]) => (
                    <button
                      className={`preset-chip${
                        durationDays === days ? ' active' : ''
                      }`}
                      key={String(days)}
                      onClick={() => pickDuration(Number(days))}
                      type="button"
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="modal-row-2">
                  <TextField
                    label={ar ? 'عدد الأيام' : 'Days'}
                    min="1"
                    name="durationDays"
                    type="number"
                    value={String(durationDays)}
                    onChange={(e) => {
                      const d = Math.max(1, Number(e.target.value) || 1);
                      setDurationDays(d);
                      setDurationNights(Math.max(0, d - 1));
                    }}
                  />
                  <TextField
                    label={ar ? 'عدد الليالي' : 'Nights'}
                    min="0"
                    name="durationNights"
                    type="number"
                    value={String(durationNights)}
                    onChange={(e) =>
                      setDurationNights(Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                </div>
              </div>

              <TextField
                label={ar ? 'عدد المقاعد' : 'Total seats'}
                min="1"
                name="totalSeats"
                type="number"
                value={totalSeats}
                onChange={(e) => setTotalSeats(e.target.value)}
              />
              <TextField
                label={ar ? 'سعر البالغ (DZD)' : 'Adult price (DZD)'}
                min="0"
                name="pricePerPerson"
                placeholder="12500"
                type="number"
                value={pricePerPerson}
                onChange={(e) => setPricePerPerson(e.target.value)}
              />

              <label className="toggle-row full-field">
                <input
                  checked={isFamilyOnly}
                  name="isFamilyOnly"
                  onChange={(e) => setIsFamilyOnly(e.target.checked)}
                  type="checkbox"
                />
                <div>
                  <strong>
                    {ar ? 'رحلة عائلية فقط' : 'Family-only trip'}
                  </strong>
                  <small>
                    {ar
                      ? 'تظهر بشارة "عائلية" في التطبيق ضمن فلتر العائلات.'
                      : 'Displays a Family-Only badge in the client app filter.'}
                  </small>
                </div>
              </label>

              {/* Progressive disclosure drawer for optional extras */}
              <div className="full-field">
                <button
                  className="drawer-toggle"
                  onClick={() => setShowMoreOptions((v) => !v)}
                  type="button"
                >
                  <span>
                    {ar
                      ? 'خيارات إضافية (أسعار الأطفال، آخر أجل، نقطة الالتقاء)'
                      : 'More options (child prices, deadline, meeting point)'}
                  </span>
                  {showMoreOptions ? <IoChevronUp /> : <IoChevronDown />}
                </button>
                {showMoreOptions && (
                  <div className="advanced-drawer wizard-grid">
                    <TextField
                      defaultValue={passengerPrice(trip, 'CHILD')}
                      label={ar ? 'سعر الطفل (اختياري)' : 'Child price (optional)'}
                      min="0"
                      name="childPrice"
                      required={false}
                      type="number"
                    />
                    <TextField
                      defaultValue={passengerPrice(trip, 'INFANT')}
                      label={ar ? 'سعر الرضيع (اختياري)' : 'Infant price (optional)'}
                      min="0"
                      name="infantPrice"
                      required={false}
                      type="number"
                    />
                    <DatePickerField
                      ar={ar}
                      defaultValue={dateValue(trip?.bookingDeadline)}
                      label={
                        ar
                          ? 'آخر أجل للحجز (افتراضي: قبل 24س)'
                          : 'Booking deadline (default: 24h before)'
                      }
                      min={!editing ? dateValue(new Date()) : undefined}
                      name="bookingDeadlineDate"
                    />
                    <TimePickerField
                      ar={ar}
                      defaultValue={timeValue(trip?.bookingDeadline) || '23:59'}
                      label={ar ? 'وقت الإغلاق' : 'Deadline time'}
                      name="bookingDeadlineTime"
                    />
                    <div className="full-field">
                      <TagInputField
                        ar={ar}
                        items={excludedItems}
                        label={ar ? 'غير مشمول (اختياري)' : 'Not included (optional)'}
                        onChange={setExcludedItems}
                        placeholder={
                          ar ? 'مثال: غداء، مصاريف شخصية…' : 'e.g. Lunch, Personal expenses…'
                        }
                      />
                    </div>
                    <TextField
                      defaultValue={String(
                        trip?.departureAddress ?? agency?.agencyAddress ?? '',
                      )}
                      label={ar ? 'عنوان نقطة الالتقاء' : 'Meeting address'}
                      name="departureAddress"
                      required={false}
                    />
                    <TextAreaField
                      defaultValue={String(trip?.departureInstructions ?? '')}
                      label={ar ? 'تعليمات الالتقاء' : 'Meeting instructions'}
                      name="departureInstructions"
                      required={false}
                      rows={2}
                    />
                    <div className="full-field">
                      <LocationMapPicker
                        ar={ar}
                        defaultLatitude={numberValue(
                          trip?.departureLatitude ?? agency?.agencyLatitude,
                        )}
                        defaultLongitude={numberValue(
                          trip?.departureLongitude ?? agency?.agencyLongitude,
                        )}
                        latitudeName="departureLatitude"
                        longitudeName="departureLongitude"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </fieldset>

          {/* STEP 3 — LIVE PREVIEW & PUBLISH */}
          <fieldset data-step="3" hidden={step !== 3}>
            <legend>{ar ? 'معاينة كما يراها المسافر' : 'Live traveler preview'}</legend>
            <p className="muted">
              {ar
                ? 'هكذا ستظهر رحلتك في تطبيق Tripi. راجع التفاصيل ثم انشرها.'
                : 'This is how your trip card looks inside the Tripi app.'}
            </p>

            <div className="trip-preview-card">
              <div className="trip-preview-media">
                {coverPreviewUrl ? (
                  <img alt={displayTitle} src={coverPreviewUrl} />
                ) : (
                  <div className="trip-preview-placeholder">Tripi</div>
                )}
                <div className="trip-preview-badges">
                  <span className="badge status-badge status-approved">
                    <IoShieldCheckmark size={13} />
                    {ar ? 'وكالة موثّقة' : 'Verified'}
                  </span>
                  {isFamilyOnly && (
                    <span className="badge family-badge">
                      {ar ? 'عائلية' : 'Family'}
                    </span>
                  )}
                </div>
              </div>
              <div className="trip-preview-body">
                <strong>{displayTitle}</strong>
                <div className="trip-preview-meta">
                  <span>
                    <IoLocationOutline size={14} /> {displayFrom} → {displayTo}
                  </span>
                  <span>
                    <IoTimeOutline size={14} /> {durationDays}{' '}
                    {ar ? 'أيام' : 'days'} / {durationNights}{' '}
                    {ar ? 'ليالي' : 'nights'}
                  </span>
                  <span>
                    <IoCalendarOutline size={14} /> {totalSeats}{' '}
                    {ar ? 'مقعد' : 'seats'}
                  </span>
                </div>
                {includedItems.length > 0 && (
                  <div className="preset-chips" style={{ marginTop: 4 }}>
                    {includedItems.slice(0, 5).map((item) => (
                      <span className="tag-chip" key={item}>
                        {item}
                      </span>
                    ))}
                  </div>
                )}
                <div className="trip-preview-footer">
                  <span className="muted">{ar ? 'ابتداءً من' : 'From'}</span>
                  <strong className="ltr-data">
                    {Number(pricePerPerson || 0).toLocaleString()} DZD
                  </strong>
                </div>
              </div>
            </div>

            {!editing && role === 'admin' && (
              <div style={{ marginTop: 14 }}>
                <SelectField
                  hint={
                    ar
                      ? 'اتركه على Tripi للتنظيم المباشر أو اختر وكالة.'
                      : 'Keep on Tripi for direct platform trips or assign an agency.'
                  }
                  label={ar ? 'الجهة المنظمة' : 'Event organizer'}
                  name="organizerId"
                >
                  <option value="">
                    {ar
                      ? 'Tripi · تنظيم مباشر من المنصة'
                      : 'Tripi · Platform organized'}
                  </option>
                  {organizers
                    .filter((item) => item.name !== 'Tripi')
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                </SelectField>
              </div>
            )}
          </fieldset>

          <footer className="wizard-actions">
            <button
              className="secondary-action"
              disabled={saving}
              onClick={() =>
                step === 1
                  ? router.push(`/${locale}/${role}/trips`)
                  : setStep((v) => v - 1)
              }
              type="button"
            >
              {ar ? <IoArrowForward /> : <IoArrowBack />}
              {step === 1 ? (ar ? 'إلغاء' : 'Cancel') : ar ? 'السابق' : 'Back'}
            </button>
            {step < 3 ? (
              <button
                className="primary-action"
                key="wizard-continue"
                onClick={next}
                type="button"
              >
                {ar ? 'التالي' : 'Continue'}
                {ar ? <IoArrowBack /> : <IoArrowForward />}
              </button>
            ) : (
              <button
                className="primary-action"
                disabled={saving}
                key="wizard-publish"
                type="submit"
              >
                {saving && <span className="spinner" />}
                {saving
                  ? ar
                    ? 'جارٍ الحفظ…'
                    : 'Saving…'
                  : editing
                    ? ar
                      ? 'حفظ التعديلات'
                      : 'Save changes'
                    : ar
                      ? 'نشر الرحلة'
                      : 'Publish trip'}
              </button>
            )}
          </footer>
        </form>
      </div>
    </>
  );
}

function LocationFields({
  ar,
  label,
  wilayaName,
  cityName,
  wilaya,
  cityValue,
  onWilaya,
  onCity,
  wilayas,
  cities,
}: {
  ar: boolean;
  label: string;
  wilayaName: string;
  cityName: string;
  wilaya: string;
  cityValue: string;
  onWilaya: (value: string) => void;
  onCity: (value: string) => void;
  wilayas: Wilaya[];
  cities: Wilaya['cities'];
}) {
  return (
    <>
      <SelectField
        label={`${label} · ${ar ? 'الولاية' : 'Wilaya'}`}
        name={wilayaName}
        onChange={(event) => onWilaya(event.target.value)}
        required
        value={wilaya}
      >
        <option value="">{ar ? 'اختر الولاية' : 'Choose Wilaya'}</option>
        {wilayas.map((item) => (
          <option key={item.code} value={item.nameEn}>
            {item.code} · {ar ? item.nameAr : item.nameEn}
          </option>
        ))}
      </SelectField>
      <SelectField
        disabled={!wilaya}
        label={`${label} · ${ar ? 'المدينة / البلدية' : 'City / commune'}`}
        name={cityName}
        onChange={(event) => onCity(event.target.value)}
        required
        value={cityValue}
      >
        <option value="">{ar ? 'اختر المدينة' : 'Choose city'}</option>
        {cities.map((city) => (
          <option key={city.code ?? city.nameEn} value={city.nameEn}>
            {ar ? city.nameAr : city.nameEn}
          </option>
        ))}
      </SelectField>
    </>
  );
}

function autoSlug(input: string) {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'trip'}-${suffix}`;
}

async function request<T>(
  url: string,
  locale: string,
  init?: RequestInit,
): Promise<T> {
  const token = sessionStorage.getItem('tripi.accessToken');
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'Accept-Language': locale,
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

async function uploadImage(
  apiUrl: string,
  tripId: string,
  image: File,
  locale: string,
) {
  if (image.size > 8 * 1024 * 1024) throw new Error('Image is larger than 8 MB.');
  const body = new FormData();
  body.append('image', image);
  const token = sessionStorage.getItem('tripi.accessToken');
  const response = await fetch(`${apiUrl}/dashboard/trips/${tripId}/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Accept-Language': locale },
    body,
  });
  if (!response.ok) throw new Error('Trip image upload failed.');
}

function value(trip: Item | undefined, field: string) {
  const translations = (trip?.translations as Item[] | undefined) ?? [];
  const locale = field.endsWith('Ar') ? 'AR' : 'EN';
  const translation = translations.find((item) => item.locale === locale);
  return String(
    translation?.[field.startsWith('title') ? 'title' : 'description'] ?? '',
  );
}

function listArray(
  trip: Item | undefined,
  field: 'includedItems' | 'excludedItems',
): string[] {
  const translations = (trip?.translations as Item[] | undefined) ?? [];
  const raw = translations[0]?.[field];
  return Array.isArray(raw)
    ? raw.map((item) => String(item).trim()).filter(Boolean)
    : [];
}

function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function dateValue(value: unknown) {
  return value ? new Date(String(value)).toISOString().slice(0, 10) : '';
}

function timeValue(value: unknown) {
  return value
    ? new Date(String(value)).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Africa/Algiers',
      })
    : '';
}

function passengerPrice(trip: Item | undefined, type: string) {
  const prices = (trip?.passengerPrices as Item[] | undefined) ?? [];
  return String(prices.find((item) => item.passengerType === type)?.price ?? '');
}

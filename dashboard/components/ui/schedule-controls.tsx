'use client';

import { useMemo, useRef, useState } from 'react';
import { IoCalendarClearOutline, IoTimeOutline } from 'react-icons/io5';
import { SelectField } from './form-controls';

export function DatePickerField({
  ar,
  label,
  name,
  defaultValue = '',
  min,
}: {
  ar: boolean;
  label: string;
  name: string;
  defaultValue?: string;
  min?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const quickDates = useMemo(() => dateShortcuts(ar), [ar]);
  const readable = value
    ? new Intl.DateTimeFormat(ar ? 'ar-DZ' : 'en-DZ', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(localDate(value))
    : ar
      ? 'لم يتم اختيار تاريخ'
      : 'No date selected';

  function openPicker() {
    const control = input.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    try { control?.showPicker?.(); } catch { control?.focus(); }
  }

  return (
    <div className="schedule-field ds-field">
      <span className="ds-label">{label}</span>
      <div className="date-control-shell">
        <IoCalendarClearOutline aria-hidden="true" />
        <input
          className="ds-control date-control"
          min={min}
          name={name}
          onChange={(event) => setValue(event.target.value)}
          ref={input}
          required
          type="date"
          value={value}
        />
        <button aria-label={ar ? 'فتح التقويم' : 'Open calendar'} onClick={openPicker} type="button">{ar ? 'اختيار' : 'Choose'}</button>
      </div>
      <span className={`schedule-readable${value ? ' has-value' : ''}`}>{readable}</span>
      <div className="date-shortcuts" aria-label={ar ? 'اختيارات سريعة' : 'Quick dates'}>
        {quickDates.map((item) => <button className={value === item.value ? 'active' : ''} key={item.value} onClick={() => setValue(item.value)} type="button">{item.label}</button>)}
      </div>
    </div>
  );
}

export function TimePickerField({
  ar,
  label,
  name,
  defaultValue = '',
}: {
  ar: boolean;
  label: string;
  name: string;
  defaultValue?: string;
}) {
  const options = useMemo(() => timeOptions(defaultValue, ar), [ar, defaultValue]);
  return (
    <div className="time-field-shell">
      <IoTimeOutline aria-hidden="true" className="time-field-icon" />
      <SelectField defaultValue={defaultValue} label={label} name={name} required>
        <option value="">{ar ? 'اختر وقت الانطلاق' : 'Choose departure time'}</option>
        {options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </SelectField>
      <span className="schedule-hint">{ar ? 'التوقيت المحلي للجزائر' : 'Algeria local time'}</span>
    </div>
  );
}

function dateShortcuts(ar: boolean) {
  const today = startOfToday();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const weekend = new Date(today);
  const daysUntilFriday = (5 - today.getDay() + 7) % 7 || 7;
  weekend.setDate(today.getDate() + daysUntilFriday);
  return [
    { value: isoDate(today), label: ar ? 'اليوم' : 'Today' },
    { value: isoDate(tomorrow), label: ar ? 'غدًا' : 'Tomorrow' },
    { value: isoDate(weekend), label: ar ? 'الجمعة القادمة' : 'Next Friday' },
  ];
}

function timeOptions(current: string, ar: boolean) {
  const values = Array.from({ length: 96 }, (_, index) => {
    const hour = Math.floor(index / 4);
    const minute = (index % 4) * 15;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  });
  if (current && !values.includes(current)) values.push(current);
  return values.sort().map((value) => {
    const [hour = 0, minute = 0] = value.split(':').map(Number);
    const date = new Date(2020, 0, 1, hour, minute);
    return {
      value,
      label: new Intl.DateTimeFormat(ar ? 'ar-DZ' : 'en-DZ', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(date),
    };
  });
}

function startOfToday() { const date = new Date(); return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
function isoDate(date: Date) { const year = date.getFullYear(); const month = String(date.getMonth() + 1).padStart(2, '0'); const day = String(date.getDate()).padStart(2, '0'); return `${year}-${month}-${day}`; }
function localDate(value: string) { const [year, month, day] = value.split('-').map(Number); return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1); }

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IoCalendarClearOutline,
  IoCheckmark,
  IoChevronBack,
  IoChevronForward,
  IoTimeOutline,
} from 'react-icons/io5';

export function DatePickerField({ ar, label, name, defaultValue = '', min }: { ar: boolean; label: string; name: string; defaultValue?: string; min?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const initial = value ? localDate(value) : new Date();
  const [month, setMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const days = useMemo(() => calendarDays(month), [month]);
  const minDate = min ? localDate(min) : undefined;

  useDismiss(root, open, () => setOpen(false));
  const readable = value ? new Intl.DateTimeFormat(ar ? 'ar-DZ' : 'en-DZ', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(localDate(value)) : ar ? 'اختر التاريخ' : 'Choose a date';
  const weekdays = ar ? ['اثن','ثلا','أرب','خمي','جمع','سبت','أحد'] : ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

  function choose(date: Date) {
    setValue(isoDate(date));
    setOpen(false);
  }

  return <div className="schedule-picker ds-field" ref={root}>
    <span className="ds-label">{label}</span>
    <input name={name} required type="hidden" value={value} />
    <button aria-expanded={open} className={`schedule-trigger${value ? ' has-value' : ''}`} onClick={() => setOpen((current) => !current)} type="button"><IoCalendarClearOutline /><span>{readable}</span><small>{ar ? 'التاريخ' : 'Date'}</small></button>
    {open && <div className="schedule-popover calendar-popover" role="dialog" aria-label={ar ? 'اختيار التاريخ' : 'Choose date'}>
      <header><button aria-label={ar ? 'الشهر التالي' : 'Previous month'} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} type="button">{ar ? <IoChevronForward /> : <IoChevronBack />}</button><strong>{new Intl.DateTimeFormat(ar ? 'ar-DZ' : 'en-DZ', { month: 'long', year: 'numeric' }).format(month)}</strong><button aria-label={ar ? 'الشهر السابق' : 'Next month'} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} type="button">{ar ? <IoChevronBack /> : <IoChevronForward />}</button></header>
      <div className="calendar-grid weekday-row">{weekdays.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="calendar-grid">{days.map((date, index) => date ? <button aria-label={new Intl.DateTimeFormat(ar ? 'ar-DZ' : 'en-DZ', { dateStyle: 'full' }).format(date)} className={`${value === isoDate(date) ? 'selected ' : ''}${sameDate(date, new Date()) ? 'today' : ''}`} disabled={Boolean(minDate && date < minDate)} key={isoDate(date)} onClick={() => choose(date)} type="button">{date.getDate()}{value === isoDate(date) && <IoCheckmark />}</button> : <span key={`empty-${index}`} />)}</div>
      <footer><button onClick={() => { const today = new Date(); setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); choose(today); }} type="button">{ar ? 'اليوم' : 'Today'}</button>{value && <button onClick={() => setValue('')} type="button">{ar ? 'مسح' : 'Clear'}</button>}</footer>
    </div>}
  </div>;
}

export function TimePickerField({ ar, label, name, defaultValue = '' }: { ar: boolean; label: string; name: string; defaultValue?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const options = useMemo(() => timeOptions(defaultValue, ar), [ar, defaultValue]);
  useDismiss(root, open, () => setOpen(false));
  const readable = options.find((item) => item.value === value)?.label ?? (ar ? 'اختر الوقت' : 'Choose a time');
  const presets = ['07:00', '08:00', '12:00', '18:00'];
  return <div className="schedule-picker ds-field" ref={root}>
    <span className="ds-label">{label}</span>
    <input name={name} required type="hidden" value={value} />
    <button aria-expanded={open} className={`schedule-trigger${value ? ' has-value' : ''}`} onClick={() => setOpen((current) => !current)} type="button"><IoTimeOutline /><span>{readable}</span><small>{ar ? 'توقيت الجزائر' : 'Algiers time'}</small></button>
    {open && <div className="schedule-popover time-popover" role="dialog" aria-label={ar ? 'اختيار الوقت' : 'Choose time'}>
      <header><div><strong>{ar ? 'وقت الانطلاق' : 'Departure time'}</strong><small>{ar ? 'التوقيت المحلي · الجزائر' : 'Local timezone · Algiers'}</small></div></header>
      <div className="time-presets">{presets.map((preset) => <button className={value === preset ? 'selected' : ''} key={preset} onClick={() => { setValue(preset); setOpen(false); }} type="button">{options.find((item) => item.value === preset)?.label}</button>)}</div>
      <div className="time-options" role="listbox">{options.map((item) => <button aria-selected={value === item.value} className={value === item.value ? 'selected' : ''} key={item.value} onClick={() => { setValue(item.value); setOpen(false); }} role="option" type="button"><span>{item.label}</span><small>{item.value}</small>{value === item.value && <IoCheckmark />}</button>)}</div>
    </div>}
  </div>;
}

function useDismiss(root: React.RefObject<HTMLDivElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const pointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(); };
    const keyboard = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('pointerdown', pointer);
    document.addEventListener('keydown', keyboard);
    return () => { document.removeEventListener('pointerdown', pointer); document.removeEventListener('keydown', keyboard); };
  }, [close, open, root]);
}

function calendarDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const leading = (first.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return [...Array.from({ length: leading }, () => null), ...Array.from({ length: count }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1))];
}
function timeOptions(current: string, ar: boolean) {
  const values = Array.from({ length: 96 }, (_, index) => `${String(Math.floor(index / 4)).padStart(2, '0')}:${String((index % 4) * 15).padStart(2, '0')}`);
  if (current && !values.includes(current)) values.push(current);
  return values.sort().map((value) => { const [hour = 0, minute = 0] = value.split(':').map(Number); return { value, label: new Intl.DateTimeFormat(ar ? 'ar-DZ' : 'en-DZ', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(2020, 0, 1, hour, minute)) }; });
}
function isoDate(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function localDate(value: string) { const [year, month, day] = value.split('-').map(Number); return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1); }
function sameDate(a: Date, b: Date) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

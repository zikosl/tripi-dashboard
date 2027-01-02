'use client';

import { KeyboardEvent, useState } from 'react';
import { IoAdd, IoClose } from 'react-icons/io5';

type TagInputFieldProps = {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
  hint?: string;
  ar?: boolean;
};

export function TagInputField({
  label,
  items,
  onChange,
  placeholder,
  hint,
  ar = false,
}: TagInputFieldProps) {
  const [draft, setDraft] = useState('');

  function addRaw(raw: string) {
    const parts = raw
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const next = [...items];
    for (const part of parts) {
      const exists = next.some(
        (existing) => existing.toLowerCase() === part.toLowerCase(),
      );
      if (!exists) next.push(part);
    }
    if (next.length !== items.length) onChange(next);
    setDraft('');
  }

  function removeAt(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',' || event.key === '،') {
      event.preventDefault();
      addRaw(draft);
    } else if (event.key === 'Backspace' && !draft && items.length > 0) {
      event.preventDefault();
      removeAt(items.length - 1);
    }
  }

  return (
    <div className="field-stack tag-field">
      <span className="field-label">{label}</span>
      <div className="tag-input-box">
        {items.map((item, index) => (
          <span className="tag-chip" key={`${item}-${index}`}>
            <span>{item}</span>
            <button
              aria-label={ar ? `حذف ${item}` : `Remove ${item}`}
              className="tag-chip-remove unstyled"
              onClick={() => removeAt(index)}
              type="button"
            >
              <IoClose size={13} aria-hidden="true" />
            </button>
          </span>
        ))}
        <div className="tag-input-entry">
          <input
            className="tag-input-control unstyled"
            onBlur={() => {
              if (draft.trim()) addRaw(draft);
            }}
            onChange={(event) => {
              const val = event.target.value;
              if (val.includes(',') || val.includes('،')) {
                addRaw(val);
              } else {
                setDraft(val);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              items.length === 0
                ? placeholder
                : ar
                  ? 'أضف عنصرًا واضغط Enter…'
                  : 'Add item & press Enter…'
            }
            type="text"
            value={draft}
          />
          {draft.trim().length > 0 && (
            <button
              aria-label={ar ? 'إضافة' : 'Add tag'}
              className="tag-add-btn unstyled"
              onClick={() => addRaw(draft)}
              type="button"
            >
              <IoAdd size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}

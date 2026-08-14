'use client';

import { forwardRef, useId } from 'react';
import { IoChevronDown } from 'react-icons/io5';

type FieldFrameProps = {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  fullWidth?: boolean;
  children: (id: string, describedBy?: string) => React.ReactNode;
};

export function FieldFrame({ label, hint, error, fullWidth, children }: FieldFrameProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <label className={`ds-field${fullWidth ? ' ds-field-full' : ''}`} htmlFor={id}>
      <span className="ds-label">{label}</span>
      {children(id, describedBy)}
      {hint && <span className="ds-hint" id={hintId}>{hint}</span>}
      {error && <span className="ds-field-error" id={errorId}>{error}</span>}
    </label>
  );
}

export type TextFieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  fullWidth?: boolean;
};

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, fullWidth, className, ...props }, ref,
) {
  return <FieldFrame error={error} fullWidth={fullWidth} hint={hint} label={label}>{(id, describedBy) => <input {...props} aria-describedby={describedBy} aria-invalid={Boolean(error)} className={`ds-control${className ? ` ${className}` : ''}`} id={id} ref={ref} />}</FieldFrame>;
});

export type TextAreaFieldProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> & {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  fullWidth?: boolean;
};

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(function TextAreaField(
  { label, hint, error, fullWidth, className, ...props }, ref,
) {
  return <FieldFrame error={error} fullWidth={fullWidth} hint={hint} label={label}>{(id, describedBy) => <textarea {...props} aria-describedby={describedBy} aria-invalid={Boolean(error)} className={`ds-control ds-textarea${className ? ` ${className}` : ''}`} id={id} ref={ref} />}</FieldFrame>;
});

export type SelectFieldProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'id'> & {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  fullWidth?: boolean;
};

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, hint, error, fullWidth, className, children, ...props }, ref,
) {
  return <FieldFrame error={error} fullWidth={fullWidth} hint={hint} label={label}>{(id, describedBy) => <span className="ds-select-shell"><select {...props} aria-describedby={describedBy} aria-invalid={Boolean(error)} className={`ds-control ds-select${className ? ` ${className}` : ''}`} id={id} ref={ref}>{children}</select><IoChevronDown aria-hidden="true" className="ds-select-icon" /></span>}</FieldFrame>;
});

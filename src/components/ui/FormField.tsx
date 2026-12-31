import React, { useId } from 'react';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  error?: string | null;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}) => {
  const generatedId = useId();
  const fieldId = htmlFor ?? generatedId;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;

  return (
    <div className="space-y-1.5 w-full min-w-0">
      <label
        htmlFor={fieldId}
        className="block text-[0.875rem] font-medium text-[var(--text-primary)]"
      >
        {label}
        {required && (
          <span className="text-red-500 ml-1" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={errorId} role="alert" className="text-[0.875rem] text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[0.75rem] text-[var(--text-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
};

export const INPUT_BASE_CLASS =
  'w-full min-h-[48px] px-3 py-2.5 rounded-[var(--ds-radius-control)] border text-[1rem] leading-[1.5] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors border-[var(--border-strong)] focus:border-[var(--accent)] disabled:opacity-55';

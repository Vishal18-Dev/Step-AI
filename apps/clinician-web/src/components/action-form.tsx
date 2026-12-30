'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

interface Props {
  submitLabel: string;
  /** For a lesser action, beside others. */
  quiet?: boolean;
  children?: ReactNode;
  /** Returns a message to show, or null when it worked. */
  action: (form: FormData) => Promise<string | null>;
}

/** The text typed into a field. */
export function textFrom(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/** A form that shows its own progress and errors. */
export function ActionForm({ submitLabel, quiet = false, children, action }: Props) {
  const t = useTranslations('common');
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function submit(form: FormData) {
    setWorking(true);
    setError(null);
    try {
      setError(await action(form));
    } catch {
      setError(t('failed'));
    } finally {
      setWorking(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit(new FormData(event.currentTarget));
      }}
    >
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button type="submit" className={quiet ? 'quiet' : undefined} disabled={working}>
        {working ? t('working') : submitLabel}
      </button>
    </form>
  );
}

interface FieldProps {
  label: string;
  name: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'date';
  autoComplete?: string;
  inputMode?: 'numeric';
  required?: boolean;
  defaultValue?: string | number;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  help?: string;
}

export function Field({
  label,
  type = 'text',
  required = true,
  autoComplete = 'off',
  help,
  ...input
}: FieldProps) {
  return (
    <label>
      {label}
      {help && <span className="help">{help}</span>}
      <input type={type} required={required} autoComplete={autoComplete} {...input} />
    </label>
  );
}

interface TextAreaFieldProps {
  label: string;
  name: string;
  rows: number;
  maxLength: number;
  required?: boolean;
  defaultValue?: string;
  help?: string;
}

export function TextAreaField({ label, required = true, help, ...input }: TextAreaFieldProps) {
  return (
    <label>
      {label}
      {help && <span className="help">{help}</span>}
      <textarea required={required} {...input} />
    </label>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

interface Props {
  submitLabel: string;
  children: ReactNode;
  /** Returns a message to show, or null when it worked. */
  action: (form: FormData) => Promise<string | null>;
}

/** The text typed into a field. */
export function textFrom(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/** A form that shows its own progress and errors. */
export function AuthForm({ submitLabel, children, action }: Props) {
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
      <button type="submit" disabled={working}>
        {working ? t('working') : submitLabel}
      </button>
    </form>
  );
}

interface FieldProps {
  label: string;
  name: string;
  type?: 'text' | 'email' | 'password';
  autoComplete: string;
  inputMode?: 'numeric';
}

export function Field({ label, type = 'text', ...input }: FieldProps) {
  return (
    <label>
      {label}
      <input type={type} required {...input} />
    </label>
  );
}

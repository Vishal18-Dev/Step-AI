import { useTranslations } from 'next-intl';
import { Field, textFrom } from './action-form';

export function NewPasswordFields() {
  const t = useTranslations('newPassword');
  const common = { type: 'password', autoComplete: 'new-password', minLength: 12, maxLength: 128 } as const;
  return (
    <>
      <Field label={t('password')} name="newPassword" help={t('help')} {...common} />
      <Field label={t('repeat')} name="repeatedPassword" {...common} />
    </>
  );
}

/** The password typed twice, or null when the two are not the same. */
export function newPasswordFrom(form: FormData): string | null {
  const password = textFrom(form, 'newPassword');
  return password === textFrom(form, 'repeatedPassword') ? password : null;
}

'use client';

import { useTranslations } from 'next-intl';
import { authClient } from '@/lib/auth-client';

export function SignOutButton() {
  const t = useTranslations('common');
  return (
    <button
      type="button"
      className="quiet"
      onClick={async () => {
        await authClient.signOut();
        // A full page load clears any patient data held in the browser's router cache.
        window.location.assign('/sign-in');
      }}
    >
      {t('signOut')}
    </button>
  );
}

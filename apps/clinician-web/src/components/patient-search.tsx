import { useTranslations } from 'next-intl';

/** Submits to the page it is on, with the text as `search` in the address. */
export function PatientSearch({ search }: { search: string }) {
  const t = useTranslations('patients');
  return (
    <form className="search" role="search">
      <label>
        {t('search')}
        <input type="search" name="search" maxLength={120} defaultValue={search} />
      </label>
      <button type="submit" className="quiet">
        {t('searchSubmit')}
      </button>
    </form>
  );
}

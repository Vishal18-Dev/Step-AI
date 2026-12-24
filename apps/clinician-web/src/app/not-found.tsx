import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CardPage } from '@/components/card-page';

export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <CardPage title={t('title')}>
      <p>{t('help')}</p>
      <Link href="/patients">{t('back')}</Link>
    </CardPage>
  );
}

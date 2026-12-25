import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician } from '@/lib/server-api';
import { NewPatientForm } from './new-patient-form';

export default async function NewPatientPage() {
  const me = await requireClinician();
  const t = await getTranslations('newPatient');
  return (
    <DashboardPage signedInAs={me.name} title={t('title')}>
      <NewPatientForm timezones={Intl.supportedValuesOf('timeZone')} />
    </DashboardPage>
  );
}

import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician } from '@/lib/server-api';
import { PatientForm } from '../patient-form';

export default async function NewPatientPage() {
  const me = await requireClinician();
  const t = await getTranslations('patientForm');
  return (
    <DashboardPage signedInAs={me.name} title={t('addTitle')}>
      <PatientForm timezones={Intl.supportedValuesOf('timeZone')} />
    </DashboardPage>
  );
}

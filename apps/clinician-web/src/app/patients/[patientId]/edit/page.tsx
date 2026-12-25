import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { PatientForm } from '../../patient-form';

export default async function EditPatientPage({ params }: PageProps<'/patients/[patientId]/edit'>) {
  const me = await requireClinician();
  const path = { patientId: (await params).patientId };
  const patient = await (
    await serverApi()
  )
    .GET('/api/v1/patients/{patientId}', { params: { path } })
    .then(required);
  const t = await getTranslations('patientForm');
  return (
    <DashboardPage signedInAs={me.name} title={t('editTitle', { name: patient.displayName })}>
      <PatientForm timezones={Intl.supportedValuesOf('timeZone')} patient={patient} />
    </DashboardPage>
  );
}

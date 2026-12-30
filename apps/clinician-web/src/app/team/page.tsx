import { redirect } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { CancelInvitation } from './cancel-invitation';
import { InviteForm } from './invite-form';
import { MemberActions } from './member-actions';

export default async function TeamPage() {
  const me = await requireClinician();
  if (!me.canApproveExercises) redirect('/patients');
  const team = required(await (await serverApi()).GET('/api/v1/team'));
  const t = await getTranslations('team');
  const format = await getFormatter();

  return (
    <DashboardPage me={me} title={t('title')}>
      <InviteForm />

      {team.invitations.length > 0 && (
        <section>
          <h2>{t('openInvitations')}</h2>
          <ul>
            {team.invitations.map(({ id, name, expiresAt }) => (
              <li key={id}>
                <strong>{name}</strong>{' '}
                <span className="help">
                  {t('until', { date: format.dateTime(new Date(expiresAt), { dateStyle: 'medium' }) })}
                </span>
                <CancelInvitation id={id} name={name} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>{t('members')}</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('member')}</th>
                <th scope="col">{t('status')}</th>
                <th scope="col">{t('patients')}</th>
                <th scope="col">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {team.members.map((member) => (
                <tr key={member.clinicianId}>
                  <td>
                    {member.name}
                    <br />
                    <span className="help">{member.email}</span>
                  </td>
                  <td>
                    {t(!member.isActive ? 'locked' : member.twoFactorEnabled ? 'active' : 'settingUp')}
                    {member.isLead && (
                      <>
                        <br />
                        {t('lead')}
                      </>
                    )}
                  </td>
                  <td>{member.patientCount}</td>
                  <td>
                    {member.isLead ? (
                      <span className="help">{t('leadHelp')}</span>
                    ) : (
                      <MemberActions member={member} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardPage>
  );
}

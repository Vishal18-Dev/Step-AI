import type { PrescribedSession, Program } from '@step-ai/contracts';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchProgram } from '@/api/patient-api';
import { useLoaded } from '@/exercise/use-loaded';
import { usePatientId } from '@/session/session';
import { Body, Button, Card, Heading, Screen, Title } from '@/ui/components';
import { dayOf, longDay, weekdayName } from '@/ui/dates';
import { Loading, LoadProblem } from '@/ui/loading';

export default function ProgramScreen() {
  const patientId = usePatientId();
  return patientId && <MyProgram patientId={patientId} />;
}

/** The current program, to read only. Only a clinician can change it. */
function MyProgram({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  const { data, savedAt, error, reload } = useLoaded(useCallback(() => fetchProgram(patientId), [patientId]));
  return (
    <Screen>
      <Title>{t('tabs.program')}</Title>
      {!data && !error && <Loading />}
      <LoadProblem error={error} savedAt={savedAt} retry={() => void reload()} />
      {data && !data.program && <Body>{t('home.noProgramBody')}</Body>}
      {data?.program && <Details program={data.program} />}
    </Screen>
  );
}

function Details({ program }: { program: Program }) {
  const { t } = useTranslation();
  return (
    <>
      <Card>
        <Heading>{program.name}</Heading>
        {program.currentWeek !== null && (
          <Body>{t('home.week', { week: program.currentWeek, weeks: program.weeks })}</Body>
        )}
        <Body>{t('program.starts', { day: longDay(program.startsOn), count: program.weeks })}</Body>
        <Body>
          {t(program.versionNumber === 1 ? 'program.published' : 'program.updated', {
            day: dayOf(program.publishedAt),
            name: program.publishedBy,
          })}
        </Body>
      </Card>
      {program.sessions.map((session) => (
        <Session key={session.id} session={session} weeks={program.weeks} />
      ))}
    </>
  );
}

function Session({ session, weeks }: { session: PrescribedSession; weeks: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { fromWeek, toWeek, weekdays } = session;
  return (
    <Card>
      <Heading>{session.name}</Heading>
      {session.kind === 'snack' && <Body>{t('program.snack', { count: session.timesPerDay })}</Body>}
      <Body>{weekdays.length === 7 ? t('program.everyDay') : weekdays.map(weekdayName).join(', ')}</Body>
      {(fromWeek !== 1 || toWeek !== weeks) && (
        <Body>
          {fromWeek === toWeek
            ? t('program.oneWeek', { week: fromWeek })
            : t('program.someWeeks', { from: fromWeek, to: toWeek })}
        </Body>
      )}
      {session.exercises.map(({ id, name }, index) => (
        <Button
          key={id}
          quiet
          label={`${index + 1}. ${name}`}
          accessibilityLabel={t('program.openExercise', { number: index + 1, name })}
          onPress={() => router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: id } })}
        />
      ))}
    </Card>
  );
}

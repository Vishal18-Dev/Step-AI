import type { Today, TodaySession } from '@step-ai/contracts';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchProgress } from '@/api/patient-api';
import { estimatedMinutes } from '@/exercise/duration';
import { useLoaded } from '@/exercise/use-loaded';
import { useToday } from '@/exercise/use-today';
import { WeekSummary } from '@/exercise/week-summary';
import { useOutbox } from '@/offline/outbox';
import { OutboxNotice } from '@/offline/outbox-notice';
import { usePatientId, useSession } from '@/session/session';
import { Body, Button, Card, Heading, Screen, Title } from '@/ui/components';
import { dayOf, longDay } from '@/ui/dates';
import { Loading, LoadProblem } from '@/ui/loading';

const RECENT_MS = 7 * 86_400_000;

export default function HomeScreen() {
  const { state } = useSession();
  const patientId = usePatientId();
  if (state.status !== 'signed-in' || !patientId) return null;
  return <Home name={state.me.name} patientId={patientId} />;
}

function Home({ name, patientId }: { name: string; patientId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { today, savedAt, error, reload } = useToday(patientId);
  const { sendNow } = useOutbox();
  const retry = () => {
    sendNow();
    void reload();
  };
  // The week is an extra here, and the Progress tab explains when it cannot be read.
  const { data: week } = useLoaded(useCallback(() => fetchProgress(patientId), [patientId]));

  return (
    <Screen>
      <Title>{t('home.greeting', { name })}</Title>
      <OutboxNotice isBrief={savedAt !== undefined} />
      {!today && !error && <Loading />}
      <LoadProblem error={error} savedAt={savedAt} retry={retry} />
      {today && <DayPlan today={today} />}
      {today?.program && week && <WeekSummary title={t('week.thisWeek')} progress={week} />}
      {today && <Button quiet label={t('discomfort.report')} onPress={() => router.push('/discomfort')} />}
    </Screen>
  );
}

function DayPlan({ today }: { today: Today }) {
  const { t } = useTranslation();
  const { program } = today;
  if (!program) {
    return (
      <Card>
        <Heading>{t('home.noProgramTitle')}</Heading>
        <Body>{t('home.noProgramBody')}</Body>
      </Card>
    );
  }
  const sessions = today.sessions.filter(({ prescribed }) => prescribed.kind === 'session');
  const snacks = today.sessions.filter(({ prescribed }) => prescribed.kind === 'snack');
  // One at a time, so a day with many snacks stays easy to read.
  const nextSnack = snacks.find(({ performed }) => !performed?.submittedAt);
  const isUpdated =
    program.versionNumber > 1 &&
    new Date(today.date).getTime() - new Date(program.publishedAt).getTime() < RECENT_MS;

  return (
    <>
      <Body>{longDay(today.date)}</Body>
      <Body>
        {program.name}
        {program.week !== null && `. ${t('home.week', { week: program.week, weeks: program.weeks })}`}
      </Body>
      {isUpdated && <Body>{t('home.updated', { day: dayOf(program.publishedAt) })}</Body>}
      {sessions.length === 0 && (
        <Card>
          <Heading>{t('home.nothingTodayTitle')}</Heading>
          <Body>{t('home.nothingTodayBody')}</Body>
        </Card>
      )}
      {sessions.map((session) => (
        <SessionCard key={session.prescribed.id} session={session} />
      ))}
      {snacks.length > 0 && (
        <>
          <Heading>{t('home.snacks')}</Heading>
          <Body>
            {t('home.snacksDone', {
              done: snacks.filter(({ performed }) => performed?.submittedAt).length,
              total: snacks.length,
            })}
          </Body>
          {nextSnack && <SessionCard session={nextSnack} />}
        </>
      )}
    </>
  );
}

function SessionCard({ session }: { session: TodaySession }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { prescribed, occurrence, performed } = session;
  const minutes = estimatedMinutes(prescribed);
  const isSnack = prescribed.kind === 'snack';
  return (
    <Card>
      <Heading>{prescribed.name}</Heading>
      <Body>{t(`status.${performed?.status ?? 'planned'}`)}</Body>
      {minutes !== null && <Body>{t('home.minutes', { count: minutes })}</Body>}
      {!performed?.submittedAt && (
        <>
          {prescribed.exercises.map(({ id, name }, index) => (
            <Body key={id}>{`${index + 1}. ${name}`}</Body>
          ))}
          <Button
            label={t(`home.${performed ? 'continue' : 'open'}${isSnack ? 'Snack' : 'Session'}`)}
            onPress={() =>
              router.push({
                pathname: '/session/[sessionId]',
                params: { sessionId: prescribed.id, occurrence },
              })
            }
          />
        </>
      )}
    </Card>
  );
}

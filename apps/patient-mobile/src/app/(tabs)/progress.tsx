import type { ProgressDay, ProgressItem } from '@step-ai/contracts';
import { useRouter } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchProgress } from '@/api/patient-api';
import { useLoaded } from '@/exercise/use-loaded';
import { WeekSummary } from '@/exercise/week-summary';
import { OutboxNotice } from '@/offline/outbox-notice';
import { usePatientId } from '@/session/session';
import { Body, Button, Card, Heading, Screen, Title } from '@/ui/components';
import { addDays, longDay, shortDay } from '@/ui/dates';
import { Loading, LoadProblem } from '@/ui/loading';

export default function ProgressScreen() {
  const patientId = usePatientId();
  return patientId && <MyProgress patientId={patientId} />;
}

function MyProgress({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  // Any day of the week shown. Undefined is this week.
  const [weekOf, setWeekOf] = useState<string>();
  const { data, savedAt, error, reload } = useLoaded(
    useCallback(() => fetchProgress(patientId, weekOf), [patientId, weekOf]),
  );
  const [first, last] = [data?.days[0]?.date, data?.days[6]?.date];

  return (
    <Screen>
      <Title>{t('tabs.progress')}</Title>
      <OutboxNotice />
      {!data && !error && <Loading />}
      <LoadProblem error={error} savedAt={savedAt} retry={() => void reload()} />
      {data && first && last && (
        <>
          <WeekSummary
            title={
              data.today >= first && data.today <= last
                ? t('week.thisWeek')
                : t('week.between', { from: shortDay(first), to: shortDay(last) })
            }
            progress={data}
          />
          <Button quiet label={t('week.earlier')} onPress={() => setWeekOf(addDays(first, -7))} />
          {last < data.today && (
            <Button quiet label={t('week.later')} onPress={() => setWeekOf(addDays(first, 7))} />
          )}
          {data.days
            .filter(({ items }) => items.length > 0)
            .map((day) => (
              <Day key={day.date} day={day} today={data.today} />
            ))}
        </>
      )}
    </Screen>
  );
}

function Day({ day, today }: { day: ProgressDay; today: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  // Today's sessions are on Home. Earlier ones without a final answer can still be recorded here.
  const canRecord = (item: ProgressItem) => day.date < today && !item.performed?.submittedAt;
  return (
    <Card>
      <Heading>{day.date === today ? t('home.today') : longDay(day.date)}</Heading>
      {day.items.map((item) => {
        const name = item.kind === 'snack' ? t('week.snackNamed', { name: item.name }) : item.name;
        return (
          <Fragment key={`${item.prescribedSessionId}:${item.occurrence}`}>
            <Body>
              {name}: {t(`status.${item.status}`)}
            </Body>
            {canRecord(item) && (
              <Button
                quiet
                label={t('week.recordLate')}
                accessibilityLabel={t('week.recordLateNamed', { name, day: longDay(day.date) })}
                onPress={() =>
                  router.push({
                    pathname: '/session/[sessionId]',
                    params: {
                      sessionId: item.prescribedSessionId,
                      occurrence: item.occurrence,
                      day: day.date,
                    },
                  })
                }
              />
            )}
          </Fragment>
        );
      })}
    </Card>
  );
}

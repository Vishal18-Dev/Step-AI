import type { OutcomeRecord } from '@step-ai/contracts';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { calendarDay, dayIn } from '@/lib/calendar-day';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { OutcomeForm } from './outcome-form';
import { StrengthSwitch } from './strength-switch';
import { type StrengthPoint, WeekCharts } from './week-charts';

const MEASURES = ['chairStands', 'walkMetres', 'hba1c', 'healthRating'] as const;
const STAGES = ['start', 'middle', 'end'] as const;
/** Smaller changes in chair stands can come from the day or the chair. See docs/prototype-features.md. */
const CHAIR_STANDS_THAT_COUNT = 3;
const DAY_MS = 86_400_000;

export default async function ProgressPage({ params }: PageProps<'/patients/[patientId]/progress'>) {
  const me = await requireClinician();
  const path = { patientId: (await params).patientId };
  const api = await serverApi();
  const [patient, { program }, adherence, outcomes] = await Promise.all([
    api.GET('/api/v1/patients/{patientId}', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/program', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/adherence', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/outcomes', { params: { path } }).then(required),
  ]);
  const t = await getTranslations('outcomes');
  const format = await getFormatter();

  const byStage = new Map(outcomes.records.map((record) => [record.stage, record]));
  const shown = (measure: (typeof MEASURES)[number], value: number) =>
    measure === 'walkMetres'
      ? t('metres', { value })
      : measure === 'hba1c'
        ? t('percent', { value: value.toFixed(1) })
        : String(value);
  const change = (measure: (typeof MEASURES)[number]) => {
    const first = byStage.get('start')?.[measure];
    const last = (byStage.get('end') ?? byStage.get('middle'))?.[measure];
    if (first == null || last == null) return null;
    const difference = Number((last - first).toFixed(1));
    if (difference === 0) return t('noChange');
    const signed = format.number(difference, { signDisplay: 'always', maximumFractionDigits: 1 });
    return measure === 'walkMetres' ? t('metres', { value: signed }) : signed;
  };
  const isSmall = ({ start, last }: { start?: OutcomeRecord; last?: OutcomeRecord }) =>
    start?.chairStands != null &&
    last?.chairStands != null &&
    start.chairStands !== last.chairStands &&
    Math.abs(last.chairStands - start.chairStands) < CHAIR_STANDS_THAT_COUNT;

  // Week 1 is the first week with something planned. The weeks come newest first.
  const weeks = adherence.weeks.toReversed();
  const firstDay = weeks[0]?.startsOn;
  const weekOf = (date: string) =>
    firstDay
      ? Math.max(
          1,
          Math.floor((calendarDay(date).getTime() - calendarDay(firstDay).getTime()) / (7 * DAY_MS)) + 1,
        )
      : 1;
  const points: StrengthPoint[] = [
    ...outcomes.records.flatMap(({ chairStands, measuredOn }) =>
      chairStands === null
        ? []
        : [{ week: weekOf(measuredOn), value: chairStands, source: 'clinic' as const }],
    ),
    ...outcomes.strengthChecks.map(({ stands, measuredAt }) => ({
      week: weekOf(dayIn(patient.timezone, measuredAt)),
      value: stands,
      source: 'phone' as const,
    })),
  ];
  // A phone check in the week of a clinic measurement would sit on top of it.
  const strength = points
    .filter(
      ({ week, source }) =>
        source === 'clinic' || !points.some((other) => other.source === 'clinic' && other.week === week),
    )
    .sort((a, b) => a.week - b.week);

  return (
    <DashboardPage me={me} title={t('title', { name: patient.displayName })}>
      <p>
        <Link href={`/patients/${patient.id}`}>{t('back', { name: patient.displayName })}</Link>
      </p>
      <section>
        <h2>{t('whatChanged')}</h2>
        <p className="help">{t('example')}</p>
        {outcomes.records.length === 0 ? (
          <p>{t('noRecords')}</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('measure')}</th>
                  {STAGES.map((stage) => (
                    <th scope="col" key={stage}>
                      {t(`stage.${stage}`)}
                    </th>
                  ))}
                  <th scope="col">{t('change')}</th>
                </tr>
              </thead>
              <tbody>
                {MEASURES.map((measure) => (
                  <tr key={measure}>
                    <th scope="row">{t(measure)}</th>
                    {STAGES.map((stage) => {
                      const value = byStage.get(stage)?.[measure];
                      return (
                        <td key={stage}>
                          {value == null ? (
                            <span className="help">{t('notRecorded')}</span>
                          ) : (
                            shown(measure, value)
                          )}
                        </td>
                      );
                    })}
                    <td>
                      {change(measure)}
                      {measure === 'chairStands' &&
                        isSmall({
                          start: byStage.get('start'),
                          last: byStage.get('end') ?? byStage.get('middle'),
                        }) && (
                          <>
                            <br />
                            <span className="help">{t('maybeNormal')}</span>
                          </>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>{t('weekByWeek')}</h2>
        {weeks.length === 0 ? (
          <p>{t('nothingYet')}</p>
        ) : (
          <WeekCharts
            strength={strength}
            sessions={weeks.map(({ session }) => ({ done: session.completed, due: session.due }))}
            weeks={Math.max(program?.weeks ?? 0, weeks.length, ...strength.map(({ week }) => week))}
          />
        )}
        <h3 className="after-form">{t('events')}</h3>
        {outcomes.events.length === 0 ? (
          <p>{t('noEvents')}</p>
        ) : (
          <ul>
            {outcomes.events.map((event, index) => (
              <li key={index}>
                {format.dateTime(calendarDay(event.on), calendarDay.format)}:{' '}
                <strong>{t(`event.${event.kind}`)}</strong>
                {event.about && <>. {event.about}</>}
              </li>
            ))}
          </ul>
        )}
        <p className="help">{t('notCause')}</p>
      </section>

      <section>
        <h2>{t('record')}</h2>
        <p className="help">{t('recordHelp')}</p>
        <OutcomeForm
          key={outcomes.records.map(({ recordedAt }) => recordedAt).join()}
          patientId={patient.id}
          today={adherence.today}
          nextStage={STAGES.find((stage) => !byStage.has(stage)) ?? 'end'}
          lastPhoneCheck={outcomes.strengthChecks.at(-1)?.stands ?? null}
        />
      </section>

      <section>
        <h2>{t('strengthTitle')}</h2>
        <StrengthSwitch patientId={patient.id} isOn={outcomes.strengthCheckIsOn} />
      </section>
    </DashboardPage>
  );
}

'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import {
  EXERCISES,
  INVENTED_PATIENTS,
  type InventedPatient,
  type Measure,
  middleOf,
} from './invented-patients';

/** Smaller groups could point to one person, and would mislead. */
const FEWEST_SHOWN = 5;
const FEWEST_FOR_PERCENT = 10;
const OFTEN = 0.7;
const WEEKS = Array.from({ length: 12 }, (_, index) => index + 1);

const FILTERS = {
  started: {
    any: () => true,
    q0: (one: InventedPatient) => one.quarter === 0,
    q1: (one: InventedPatient) => one.quarter === 1,
    q2: (one: InventedPatient) => one.quarter === 2,
  },
  age: {
    any: () => true,
    under: (one: InventedPatient) => one.age < 60,
    over: (one: InventedPatient) => one.age >= 60,
  },
  strength: {
    any: () => true,
    under: (one: InventedPatient) => one.chairAtStart < 10,
    over: (one: InventedPatient) => one.chairAtStart >= 10,
  },
};
type Choice<Name extends keyof typeof FILTERS> = keyof (typeof FILTERS)[Name];

const MEASURES: Record<Measure, { from: number; to: number; step: number }> = {
  chair: { from: -4, to: 6, step: 2 },
  walk: { from: -60, to: 80, step: 20 },
  hba1c: { from: -1.5, to: 1.5, step: 0.5 },
};
const MEASURE_NAMES: Measure[] = ['chair', 'walk', 'hba1c'];

export function GroupResults() {
  const t = useTranslations('groupResults');
  const [started, setStarted] = useState<Choice<'started'>>('any');
  const [age, setAge] = useState<Choice<'age'>>('any');
  const [strength, setStrength] = useState<Choice<'strength'>>('any');
  const group = INVENTED_PATIENTS.filter(
    (one) => FILTERS.started[started](one) && FILTERS.age[age](one) && FILTERS.strength[strength](one),
  );
  const clear = () => {
    setStarted('any');
    setAge('any');
    setStrength('any');
  };

  return (
    <>
      <p className="warning">{t('simulated', { count: INVENTED_PATIENTS.length })}</p>
      <fieldset>
        <legend>{t('filters')}</legend>
        <div className="field-grid">
          <Filter label={t('started')} value={started} onChange={setStarted}>
            {{
              any: t('startedOptions.any'),
              q0: t('startedOptions.q0'),
              q1: t('startedOptions.q1'),
              q2: t('startedOptions.q2'),
            }}
          </Filter>
          <Filter label={t('age')} value={age} onChange={setAge}>
            {{ any: t('ageOptions.any'), under: t('ageOptions.under'), over: t('ageOptions.over') }}
          </Filter>
          <Filter label={t('strength')} value={strength} onChange={setStrength}>
            {{
              any: t('strengthOptions.any'),
              under: t('strengthOptions.under'),
              over: t('strengthOptions.over'),
            }}
          </Filter>
        </div>
      </fieldset>
      {group.length < FEWEST_SHOWN ? (
        <section className="panel">
          <h2>{t('tooFew')}</h2>
          <p>{t('tooFewBody', { count: group.length })}</p>
          <button type="button" className="quiet" onClick={clear}>
            {t('clear')}
          </button>
        </section>
      ) : (
        <Results group={group} />
      )}
    </>
  );
}

interface FilterProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  children: Record<T, string>;
}
function Filter<T extends string>({ label, value, onChange, children }: FilterProps<T>) {
  const options = Object.entries(children) as [T, string][];
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(event) => {
          const chosen = options.find(([key]) => key === event.target.value);
          if (chosen) onChange(chosen[0]);
        }}
      >
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function Results({ group }: { group: InventedPatient[] }) {
  const t = useTranslations('groupResults');
  const format = useFormatter();
  const [measure, setMeasure] = useState<Measure>('chair');
  const total = group.length;
  const isFew = total < FEWEST_FOR_PERCENT;
  const finished = group.filter(({ stoppedInWeek }) => stoppedInWeek === null).length;
  const measured = group.filter(({ hasFinal }) => hasFinal).length;
  const numbers = [
    ['nStarted', total],
    ['nFinished', finished],
    ['nMeasured', measured],
    ['nNoResult', total - measured],
  ] as const;

  const still = WEEKS.map(
    (week) => group.filter(({ stoppedInWeek }) => stoppedInWeek === null || stoppedInWeek >= week).length,
  );
  const stopped = WEEKS.map((week) => group.filter(({ stoppedInWeek }) => stoppedInWeek === week).length);
  const most = Math.max(...stopped);
  const worstWeeks = most > 0 ? WEEKS.filter((week) => stopped[week - 1] === most) : [];
  const often = group.filter(({ did }) => did >= OFTEN);
  const lessOften = group.filter(({ did }) => did < OFTEN);
  const signed = (value: number) =>
    format.number(value, { signDisplay: 'exceptZero', maximumFractionDigits: 1 });
  const middle = (people: InventedPatient[]) => {
    const final = people.filter(({ hasFinal }) => hasFinal);
    return final.length < FEWEST_SHOWN
      ? t('hidden')
      : signed(middleOf(final.map(({ change }) => change[measure])));
  };
  const { from, to, step } = MEASURES[measure];
  const ticks = Array.from({ length: Math.round((to - from) / step) + 1 }, (_, index) => from + index * step);
  const x = (value: number) => ((Math.min(to, Math.max(from, value)) - from) / (to - from)) * 100;

  return (
    <>
      <dl className="facts numbers">
        {numbers.map(([name, count]) => (
          <div key={name}>
            <dt>{t(name)}</dt>
            <dd>
              {count}{' '}
              {!isFew && name !== 'nStarted' && (
                <span className="help">{t('percent', { value: Math.round((count / total) * 100) })}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {isFew && <p className="help">{t('fewNote')}</p>}

      <section className="panel">
        <h2>{t('stopTitle', { count: worstWeeks.length, weeks: format.list(worstWeeks.map(String)) })}</h2>
        <p>{t('stillTitle')}</p>
        <div aria-hidden="true">
          <div className="plot">
            {[0, total].map((value) => (
              <div key={value} className="grid" style={{ bottom: `${(value / total) * 100}%` }}>
                <span>{value}</span>
              </div>
            ))}
            {still.map((count, index) => (
              <span
                key={index}
                className="bar"
                style={{ left: `${((index + 0.5) / 12) * 100}%`, height: `${(count / total) * 100}%` }}
                data-tip={t('stillTip', { week: index + 1, count, total })}
              />
            ))}
          </div>
          <div className="scale">
            {WEEKS.map((week) => (
              <span key={week} style={{ left: `${((week - 0.5) / 12) * 100}%` }}>
                {week}
              </span>
            ))}
          </div>
        </div>
        <WeekAxis />
        <TableOf
          head={['week', 'patients']}
          rows={still.map((count, index) => [String(index + 1), String(count)])}
        />
      </section>

      <section className="panel">
        <h2>{t('changeTitle')}</h2>
        <div className="actions" role="group" aria-label={t('measure')}>
          {MEASURE_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              className={name === measure ? undefined : 'quiet'}
              aria-pressed={name === measure}
              onClick={() => setMeasure(name)}
            >
              {t(name)}
            </button>
          ))}
        </div>
        <p className="help after-panel">
          {t('dotHelp')} {measure === 'hba1c' && t('lowerBetter')}
        </p>
        <p className="legend help">
          <span>
            <i className="dot" /> {t('sameMedicine')}
          </span>
          <span>
            <i className="dot hollow" /> {t('changedMedicine')}
          </span>
        </p>
        <Lane title={t('often')} people={often} measure={measure} x={x} ticks={ticks} signed={signed} />
        <Lane
          title={t('lessOften')}
          people={lessOften}
          measure={measure}
          x={x}
          ticks={ticks}
          signed={signed}
        />
        <div className="scale" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} style={{ left: `${x(tick)}%` }}>
              {signed(tick)}
            </span>
          ))}
        </div>
        <p className="help">{t('axis', { unit: t(`unit.${measure}`) })}</p>
        <TableOf
          head={['group', 'patients', 'measured', 'middleChange']}
          rows={(
            [
              ['often', often],
              ['lessOften', lessOften],
            ] as const
          ).map(([name, people]) => [
            t(name),
            String(people.length),
            String(people.filter(({ hasFinal }) => hasFinal).length),
            middle(people),
          ])}
        />
        <p>
          <strong>{t('notCause')}</strong> {t('notCauseBody')}
        </p>
      </section>

      <section className="panel">
        <h2>{t('hardTitle')}</h2>
        <p>{t('hardHelp', { total })}</p>
        {EXERCISES.map((name, index) => ({
          name,
          hard: group.filter(({ foundHard }) => foundHard[index]).length,
          discomfort: group.filter(({ hadDiscomfort }) => hadDiscomfort[index]).length,
        }))
          .sort((a, b) => b.hard - a.hard)
          .map(({ name, hard, discomfort }) => (
            <div key={name} className="meter">
              <span>{name}</span>
              <span className="track">
                <i style={{ width: `${(hard / total) * 85}%` }} />
                <strong>{hard}</strong>
              </span>
              <span className="help">{t('withDiscomfort', { count: discomfort })}</span>
            </div>
          ))}
      </section>
    </>
  );
}

function WeekAxis() {
  const t = useTranslations('outcomes');
  return <p className="help">{t('weekAxis')}</p>;
}

interface LaneProps {
  title: string;
  people: InventedPatient[];
  measure: Measure;
  x: (value: number) => number;
  ticks: number[];
  signed: (value: number) => string;
}

/** One dot for each patient with a final result, stacked where several changed by the same amount. */
function Lane({ title, people, measure, x, ticks, signed }: LaneProps) {
  const t = useTranslations('groupResults');
  const final = people.filter(({ hasFinal }) => hasFinal);
  const values = final.map(({ change }) => change[measure]);
  const unit = t(`unit.${measure}`);
  const place = (value: number) => Math.round(x(value) / 3);
  let body: ReactNode = <p className="help">{t('groupHidden')}</p>;
  if (final.length >= FEWEST_SHOWN) {
    body = (
      <>
        <p className="help">
          {t('middle', { value: signed(middleOf(values)), unit })}
          {measure === 'chair' && (
            <>. {t('gained', { count: values.filter((value) => value >= 3).length, total: final.length })}</>
          )}
        </p>
        <div className="lane" aria-hidden="true">
          {ticks.map((tick) => (
            <div key={tick} className={tick === 0 ? 'grid zero' : 'grid'} style={{ left: `${x(tick)}%` }} />
          ))}
          <div className="middle" style={{ left: `${x(middleOf(values))}%` }} />
          {final.map((one, index) => {
            const value = one.change[measure];
            const below = values.slice(0, index).filter((other) => place(other) === place(value)).length;
            return (
              <span
                key={index}
                className={one.medicineChanged ? 'dot hollow' : 'dot'}
                style={{ left: `${x(value)}%`, bottom: `${below * 14 + 10}px` }}
                data-tip={t('dotTip', { value: signed(value), unit, percent: Math.round(one.did * 100) })}
              />
            );
          })}
        </div>
      </>
    );
  }
  return (
    <div className="after-form">
      <h3>{title}</h3>
      <p className="help">
        {t('groupCount', {
          count: people.length,
          measured: final.length,
          none: people.length - final.length,
        })}
      </p>
      {body}
    </div>
  );
}

type Column = 'week' | 'patients' | 'group' | 'measured' | 'middleChange';
function TableOf({ head, rows }: { head: Column[]; rows: string[][] }) {
  const t = useTranslations('groupResults');
  const week = useTranslations('outcomes')('weekAxis');
  return (
    <details>
      <summary>{t('table')}</summary>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {head.map((name) => (
                <th key={name} scope="col">
                  {name === 'week' ? week : t(name)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([first, ...others]) => (
              <tr key={first}>
                <th scope="row">{first}</th>
                {others.map((value, index) => (
                  <td key={index}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

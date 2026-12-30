import { useTranslations } from 'next-intl';

export interface StrengthPoint {
  week: number;
  value: number;
  source: 'clinic' | 'phone';
}
interface Props {
  strength: StrengthPoint[];
  sessions: { done: number; due: number }[];
  /** How many weeks the charts have room for. */
  weeks: number;
}

/** Two charts over the same weeks, so that they can be compared without sharing a scale. */
export function WeekCharts({ strength, sessions, weeks }: Props) {
  const t = useTranslations('outcomes');
  const numbers = Array.from({ length: weeks }, (_, index) => index + 1);
  const x = (week: number) => ((week - 0.5) / weeks) * 100;
  const top = Math.ceil(Math.max(15, ...strength.map(({ value }) => value)) / 5) * 5;
  const mostDue = Math.max(1, ...sessions.map(({ due }) => due));
  const lines = (highest: number, step: number) =>
    Array.from({ length: highest / step + 1 }, (_, index) => index * step).map((value) => (
      <div key={value} className="grid" style={{ bottom: `${(value / highest) * 100}%` }}>
        <span>{value}</span>
      </div>
    ));

  return (
    <>
      {strength.length > 0 && (
        <>
          <h3>{t('chairTitle')}</h3>
          <div className="plot" aria-hidden="true">
            {lines(top, 5)}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <polyline
                points={strength
                  .map(({ week, value }) => `${x(week)},${100 - (value / top) * 100}`)
                  .join(' ')}
                fill="none"
                stroke="#008a80"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {strength.map(({ week, value, source }, index) => (
              <span
                key={index}
                className={source === 'clinic' ? 'dot' : 'dot hollow'}
                style={{ left: `${x(week)}%`, bottom: `${(value / top) * 100}%` }}
                data-tip={t('pointTip', { week, value, source })}
              >
                {index === strength.length - 1 && <b>{value}</b>}
              </span>
            ))}
          </div>
          <p className="legend help" aria-hidden="true">
            <span>
              <i className="dot" /> {t('clinic')}
            </span>
            <span>
              <i className="dot hollow" /> {t('phone')}
            </span>
          </p>
        </>
      )}
      <h3>{t('sessionsTitle')}</h3>
      <div aria-hidden="true">
        <div className="plot low">
          {lines(mostDue, mostDue)}
          {sessions.map(({ done, due }, index) => (
            <span
              key={index}
              className="bar"
              style={{ left: `${x(index + 1)}%`, height: `${(done / mostDue) * 100}%` }}
              data-tip={t('barTip', { week: index + 1, done, due })}
            />
          ))}
        </div>
        <div className="scale">
          {numbers.map((week) => (
            <span key={week} style={{ left: `${x(week)}%` }}>
              {week}
            </span>
          ))}
        </div>
        <p className="help">{t('weekAxis')}</p>
      </div>
      <details>
        <summary>{t('table')}</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('weekAxis')}</th>
                <th scope="col">{t('sessions')}</th>
                <th scope="col">{t('chairTitle')}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((week, index) => (
                <tr key={index}>
                  <th scope="row">{t('week', { number: index + 1 })}</th>
                  <td>{t('completed', week)}</td>
                  <td>
                    {strength
                      .filter((point) => point.week === index + 1)
                      .map(({ value, source }) => `${value} (${t(source)})`)
                      .join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

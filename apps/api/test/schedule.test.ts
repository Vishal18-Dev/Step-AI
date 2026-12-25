import { describe, expect, it } from 'vitest';
import { dayInTimezone } from '../src/common/dates.js';
import { isoWeekday, isPlannedOn, programWeek } from '../src/programs/schedule.js';

const program = { startsOn: '2026-01-05', weeks: 12 };

describe('program weeks', () => {
  it.each([
    ['2026-01-04', null],
    ['2026-01-05', 1],
    ['2026-01-11', 1],
    ['2026-01-12', 2],
    ['2026-03-29', 12],
    ['2026-03-30', null],
  ])('put %s in week %s', (day, week) => {
    expect(programWeek(program, day)).toBe(week);
  });
});

it('plans a session only on its weekdays and in its weeks', () => {
  const session = { weekdays: [1, 7], fromWeek: 2, toWeek: 3 };
  expect(isoWeekday('2026-01-11')).toBe(7);
  expect(isPlannedOn(program, session, '2026-01-11')).toBe(false);
  expect(isPlannedOn(program, session, '2026-01-12')).toBe(true);
  expect(isPlannedOn(program, session, '2026-01-13')).toBe(false);
  expect(isPlannedOn(program, session, '2026-01-25')).toBe(true);
  expect(isPlannedOn(program, session, '2026-01-26')).toBe(false);
});

it("uses the patient's own calendar day", () => {
  const moment = new Date('2026-01-05T20:00:00Z');
  expect(dayInTimezone(moment, 'Asia/Kolkata')).toBe('2026-01-06');
  expect(dayInTimezone(moment, 'America/New_York')).toBe('2026-01-05');
});

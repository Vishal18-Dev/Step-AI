/**
 * Made-up patients, the same ones every time, to show what results for a group could look like. The
 * numbers are simulated and never mixed with real records: with one small clinic there is nothing to
 * show yet, and what may be shown needs approval first.
 */
export interface InventedPatient {
  quarter: 0 | 1 | 2;
  age: number;
  chairAtStart: number;
  /** The week they stopped, or null when they finished. */
  stoppedInWeek: number | null;
  /** The part of their sessions they did, from 0 to 1. */
  did: number;
  hasFinal: boolean;
  medicineChanged: boolean;
  change: Record<Measure, number>;
  foundHard: boolean[];
  hadDiscomfort: boolean[];
}
export type Measure = 'chair' | 'walk' | 'hba1c';

export const EXERCISES = ['Mini squat', 'Sit to stand', 'Heel raise', '25-minute walk', 'Arm curl'];
const HARD = [0.42, 0.3, 0.22, 0.14, 0.08];
const DISCOMFORT = [0.17, 0.07, 0.05, 0.08, 0.03];
const STOP_WEEKS = [2, 3, 3, 3, 4, 4, 6, 7, 9];
const COUNT = 48;

function invent(): InventedPatient[] {
  let state = 20261;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const spread = () => random() + random() + random() - 1.5;
  return Array.from({ length: COUNT }, (_, index) => {
    const habit = 0.45 + random() * 0.52;
    const stoppedInWeek =
      random() < 0.55 - habit * 0.42 ? (STOP_WEEKS[Math.floor(random() * STOP_WEEKS.length)] ?? 3) : null;
    const did = stoppedInWeek === null ? habit : (habit * stoppedInWeek) / 12;
    const hasFinal = stoppedInWeek === null && random() > 0.1;
    const age = Math.round(44 + random() * 32);
    return {
      quarter: Math.floor(index / 16) as 0 | 1 | 2,
      age,
      chairAtStart: Math.round(13 - (age - 44) / 9 + spread() * 2.4),
      stoppedInWeek,
      did,
      hasFinal,
      medicineChanged: random() < 0.2,
      change: {
        chair: Math.round(-1.6 + did * 4.6 + spread() * 2.4),
        walk: Math.round((-10 + did * 50 + spread() * 38) / 5) * 5,
        hba1c: Number((0.25 - did * 0.75 + spread() * 0.75).toFixed(1)),
      },
      foundHard: HARD.map((likely) => random() < likely),
      hadDiscomfort: DISCOMFORT.map((likely) => random() < likely),
    };
  });
}

export const INVENTED_PATIENTS = invent();

export function middleOf(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const half = sorted.length >> 1;
  const upper = sorted[half] ?? 0;
  return sorted.length % 2 ? upper : ((sorted[half - 1] ?? 0) + upper) / 2;
}

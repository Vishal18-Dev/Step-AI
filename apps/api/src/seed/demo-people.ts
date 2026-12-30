import type { DemoExerciseKey } from './demo-exercises.js';

/** Made-up staff. `.example` addresses can never reach a real inbox. */
export const DEMO_STAFF = {
  lead: { email: 'lead@demo.step-ai.example', name: 'Demo Clinical Lead' },
  physiotherapist: { email: 'physio@demo.step-ai.example', name: 'Demo Physiotherapist' },
} as const;

type Dose = { sets?: number; repetitions?: number; seconds?: number; rest?: number; intensity?: string };
type DemoSession = {
  name: string;
  kind?: 'snack';
  timesPerDay?: number;
  weekdays: number[];
  exercises: [DemoExerciseKey, Dose][];
};

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const TALK_TEST = 'You can talk, but not sing';

const walk = (minutes: number, weekdays: number[]): DemoSession => ({
  name: `${minutes}-minute walk`,
  weekdays,
  exercises: [['briskWalk', { seconds: minutes * 60, intensity: TALK_TEST }]],
});
const afterMeals = (timesPerDay: number): DemoSession => ({
  name: 'Walk after a meal',
  kind: 'snack',
  timesPerDay,
  weekdays: EVERY_DAY,
  exercises: [['walkAfterMeal', { seconds: 600 }]],
});
const movementBreak: DemoSession = {
  name: 'Movement break',
  kind: 'snack',
  timesPerDay: 3,
  weekdays: EVERY_DAY,
  exercises: [
    ['sitToStand', { sets: 1, repetitions: 5 }],
    ['heelRaise', { sets: 1, repetitions: 5 }],
  ],
};

export const DEMO_PROGRAMS = {
  strengthAndWalking: {
    name: 'Strength and walking',
    sessions: [
      {
        name: 'Strength at home',
        weekdays: [1, 3, 5],
        exercises: [
          ['sitToStand', { sets: 2, repetitions: 8, rest: 60 }],
          ['wallPressUp', { sets: 2, repetitions: 8, rest: 60 }],
          ['miniSquat', { sets: 2, repetitions: 8, rest: 60 }],
          ['bicepsCurl', { sets: 2, repetitions: 8, rest: 60 }],
          ['heelRaise', { sets: 2, repetitions: 10, rest: 60 }],
        ],
      },
      walk(25, [2, 4, 6, 7]),
      afterMeals(2),
    ],
  },
  balanceAndStrength: {
    name: 'Balance and leg strength',
    sessions: [
      {
        name: 'Balance and legs',
        weekdays: [2, 4, 6],
        exercises: [
          ['sitToStand', { sets: 2, repetitions: 5, rest: 60 }],
          ['heelToToeWalk', { sets: 2, repetitions: 10 }],
          ['oneLegStand', { sets: 3, seconds: 10 }],
          ['sidewaysWalk', { sets: 2, repetitions: 10 }],
        ],
      },
      walk(15, [1, 3, 5, 7]),
      movementBreak,
    ],
  },
  seated: {
    name: 'Seated start',
    sessions: [
      {
        name: 'Seated exercises',
        weekdays: EVERY_DAY,
        exercises: [
          ['seatedMarch', { sets: 2, repetitions: 10, rest: 60 }],
          ['ankleStretch', { sets: 2, repetitions: 5 }],
          ['chestStretch', { sets: 5, seconds: 10 }],
        ],
      },
      afterMeals(1),
    ],
  },
  activeWeek: {
    name: 'Active week',
    sessions: [
      {
        name: 'Full-body strength',
        weekdays: [2, 5],
        exercises: [
          ['miniSquat', { sets: 3, repetitions: 10, rest: 90 }],
          ['stepUp', { sets: 3, repetitions: 8, rest: 90 }],
          ['wallPressUp', { sets: 3, repetitions: 10, rest: 90 }],
          ['bicepsCurl', { sets: 3, repetitions: 10, rest: 90 }],
          ['sidewaysLegLift', { sets: 2, repetitions: 10, rest: 60 }],
        ],
      },
      walk(30, [1, 3, 4, 6, 7]),
      movementBreak,
    ],
  },
} satisfies Record<string, { name: string; sessions: DemoSession[] }>;

/** The chance, from 0 to 1, of each outcome for one planned session. The rest are missed. */
export type Habit = { completed: number; partly: number; skipped: number };

interface DemoPatient {
  email: string;
  name: string;
  program: keyof typeof DEMO_PROGRAMS;
  /** How many weeks ago week 1 began. */
  weeksAgo: number;
  weeks: number;
  /** Their habit in each program week. The last one also covers the weeks after it. */
  habits: [Habit, ...Habit[]];
  comments: string[];
  /** Discomfort they reported, by the number of days before the demo was created. */
  reports: { daysAgo: number; option: string; comment: string; reviewed: boolean }[];
  /** What the clinic measured, by program week. */
  outcomes: {
    stage: 'start' | 'middle';
    week: number;
    chairStands: number;
    walkMetres: number;
    hba1c: number | null;
    healthRating: number;
    medicineChanged?: boolean;
  }[];
  /** How often they stood up in 30 seconds, by program week. Empty means the check is switched off. */
  strengthChecks: { week: number; stands: number }[];
  questions: { daysAgo: number; text: string; reply?: string }[];
}

const steady: Habit = { completed: 0.86, partly: 0.07, skipped: 0.03 };
const middling: Habit = { completed: 0.6, partly: 0.17, skipped: 0.08 };
const low: Habit = { completed: 0.35, partly: 0.15, skipped: 0.15 };
const stopped: Habit = { completed: 0, partly: 0, skipped: 0.1 };

/** Invented people. Any likeness to a real person is accidental. */
export const DEMO_PATIENTS: [DemoPatient, ...DemoPatient[]] = [
  {
    email: 'meera@demo.step-ai.example',
    name: 'Meera Nair',
    program: 'strengthAndWalking',
    weeksAgo: 5,
    weeks: 12,
    habits: [middling, middling, steady],
    comments: ['Felt good today.', 'The squats are getting easier.', 'Did this with my daughter.'],
    reports: [
      {
        daysAgo: 16,
        option: 'muscle-joint',
        comment: 'My knee was a little sore afterwards.',
        reviewed: true,
      },
    ],
    outcomes: [{ stage: 'start', week: 1, chairStands: 9, walkMetres: 380, hba1c: 8.1, healthRating: 55 }],
    strengthChecks: [
      { week: 1, stands: 9 },
      { week: 3, stands: 10 },
    ],
    questions: [
      {
        daysAgo: 6,
        text: 'I am travelling for two weeks. What should I do?',
        reply:
          'Thank you for telling me. I will change your schedule before you go, and you will see it in the app.',
      },
    ],
  },
  {
    email: 'rajesh@demo.step-ai.example',
    name: 'Rajesh Kulkarni',
    program: 'activeWeek',
    weeksAgo: 7,
    weeks: 12,
    habits: [steady],
    comments: ['Walked in the park.', 'Good session.', 'Ready for a bit more.'],
    reports: [],
    outcomes: [
      { stage: 'start', week: 1, chairStands: 13, walkMetres: 470, hba1c: 7.6, healthRating: 65 },
      { stage: 'middle', week: 6, chairStands: 15, walkMetres: 500, hba1c: null, healthRating: 72 },
    ],
    strengthChecks: [
      { week: 1, stands: 13 },
      { week: 3, stands: 14 },
      { week: 5, stands: 15 },
    ],
    questions: [{ daysAgo: 1, text: 'This has become too easy. Can I do more?' }],
  },
  {
    email: 'fatima@demo.step-ai.example',
    name: 'Fatima Sheikh',
    program: 'balanceAndStrength',
    weeksAgo: 4,
    weeks: 8,
    habits: [low, middling],
    comments: ['Held on to the wall for the one-leg stand.', 'Tired after work.'],
    reports: [{ daysAgo: 2, option: 'feet', comment: 'A small blister after the walk.', reviewed: false }],
    outcomes: [{ stage: 'start', week: 1, chairStands: 8, walkMetres: 300, hba1c: 7.9, healthRating: 50 }],
    strengthChecks: [],
    questions: [
      { daysAgo: 2, text: 'My legs ache two days after the exercises. Should I rest or continue?' },
    ],
  },
  {
    email: 'joseph@demo.step-ai.example',
    name: "Joseph D'Souza",
    program: 'strengthAndWalking',
    weeksAgo: 6,
    weeks: 12,
    habits: [steady, steady, middling, low, stopped],
    comments: ['Travelling this week.', 'Hard to find the time.'],
    reports: [],
    outcomes: [
      { stage: 'start', week: 1, chairStands: 10, walkMetres: 410, hba1c: 8.4, healthRating: 50 },
      {
        stage: 'middle',
        week: 6,
        chairStands: 10,
        walkMetres: 405,
        hba1c: null,
        healthRating: 50,
        medicineChanged: true,
      },
    ],
    strengthChecks: [
      { week: 1, stands: 10 },
      { week: 4, stands: 11 },
    ],
    questions: [],
  },
  {
    email: 'lakshmi@demo.step-ai.example',
    name: 'Lakshmi Iyer',
    program: 'seated',
    weeksAgo: 2,
    weeks: 6,
    habits: [middling, steady],
    comments: ['Did these while watching the news.', 'My ankles feel looser.'],
    reports: [
      {
        daysAgo: 1,
        option: 'low-sugar',
        comment: 'Felt shaky before lunch. Better after some juice.',
        reviewed: false,
      },
    ],
    outcomes: [],
    strengthChecks: [],
    questions: [],
  },
];

/** Added by the physiotherapist but not invited yet, to show how a patient joins. */
export const DEMO_NEW_PATIENT = 'Arjun Patil';

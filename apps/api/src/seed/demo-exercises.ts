/**
 * Exercises for demonstrations. They are restated from the public pages named in `source`, have had
 * no clinical review, and are always stored as placeholders so that every screen says so.
 */
const NHS_STRENGTH = 'https://www.nhs.uk/live-well/exercise/strength-exercises';
const NHS_BALANCE = 'https://www.nhs.uk/live-well/exercise/balance-exercises/';
const NHS_SITTING = 'https://www.oxfordhealth.nhs.uk/wp-content/uploads/2020/04/NHS-sitting-exercises.pdf';
/** Summary of the American College of Sports Medicine's 2022 statement on type 2 diabetes. */
const ACSM_SUMMARY =
  'https://www.aafp.org/pubs/afp/issues/2023/0100/practice-guidelines-physical-activity-diabetes.pdf';

const CHAIR = 'Use a sturdy chair without wheels.';
const SUPPORT = 'Stay close to a wall or a sturdy chair, so that you can hold on if you need to.';

interface DemoExercise {
  name: string;
  instructions: string;
  precautions: string | null;
  source: string;
}

export const DEMO_EXERCISES = {
  sitToStand: {
    name: 'Sit to stand',
    instructions:
      'Sit near the front edge of a chair with your feet hip-width apart. Lean forward a little and look ahead. Stand up slowly using your legs, not your arms. Then sit down again slowly.',
    precautions: CHAIR,
    source: NHS_STRENGTH,
  },
  miniSquat: {
    name: 'Mini squat',
    instructions:
      'Stand with your feet hip-width apart and rest your hands on the back of a chair. Slowly bend your knees as far as is comfortable, with your back straight and your knees in line with your big toes. Stand up again slowly.',
    precautions: CHAIR,
    source: NHS_STRENGTH,
  },
  heelRaise: {
    name: 'Heel raise',
    instructions:
      'Stand and rest your hands on the back of a chair. Lift both heels off the floor as far as is comfortable. Lower them slowly.',
    precautions: CHAIR,
    source: NHS_STRENGTH,
  },
  sidewaysLegLift: {
    name: 'Sideways leg lift',
    instructions:
      'Stand and rest your hands on the back of a chair. Lift one leg out to the side as far as is comfortable, with your back and hips straight. Lower it slowly. Do all the repetitions, then change legs.',
    precautions: CHAIR,
    source: NHS_STRENGTH,
  },
  wallPressUp: {
    name: 'Wall press-up',
    instructions:
      "Stand at arm's length from a wall. Put your hands flat on it at chest height, with your fingers pointing up. Keep your back straight and slowly bend your arms, with your elbows close to your sides. Push back to where you started.",
    precautions: null,
    source: NHS_STRENGTH,
  },
  bicepsCurl: {
    name: 'Biceps curl',
    instructions:
      'Hold a light weight, such as a filled water bottle, in each hand. You can stand or sit. Keep your elbows at your sides and slowly bend your arms until the weights reach your shoulders. Lower them slowly.',
    precautions: null,
    source: NHS_STRENGTH,
  },
  stepUp: {
    name: 'Step-up',
    instructions:
      'Stand in front of a step. Step up with one foot, then bring the other foot up to join it. Step down again slowly. Do all the repetitions, then start with the other foot.',
    precautions: 'Use a step with a rail or a wall beside it, so that you can hold on.',
    source: NHS_BALANCE,
  },
  heelToToeWalk: {
    name: 'Heel-to-toe walk',
    instructions:
      'Stand upright. Put the heel of one foot directly in front of the toes of the other, then do the same with the other foot. Look ahead and keep going, one step at a time.',
    precautions: SUPPORT,
    source: NHS_BALANCE,
  },
  oneLegStand: {
    name: 'One-leg stand',
    instructions:
      'Face a wall with your fingertips touching it. Lift one foot off the floor, with your hips level and a slight bend in the leg you are standing on. Hold, then gently put your foot down. Do the same on the other side.',
    precautions: SUPPORT,
    source: NHS_BALANCE,
  },
  sidewaysWalk: {
    name: 'Sideways walk',
    instructions:
      'Stand with your feet together and your knees slightly bent. Step sideways slowly, one foot at a time, and bring your feet together again. Keep your hips level. Then go back the other way.',
    precautions: SUPPORT,
    source: NHS_BALANCE,
  },
  seatedMarch: {
    name: 'Seated march',
    instructions:
      'Sit upright and hold the sides of the chair. Lift one leg as far as is comfortable, with your knee bent. Put your foot down with control, then do the same with the other leg.',
    precautions: CHAIR,
    source: NHS_SITTING,
  },
  ankleStretch: {
    name: 'Ankle stretch',
    instructions:
      'Sit upright and hold the sides of the chair. Straighten one leg with the foot off the floor. Point your toes away from you, then back towards you. Do all the repetitions, then change legs.',
    precautions: CHAIR,
    source: NHS_SITTING,
  },
  chestStretch: {
    name: 'Chest stretch',
    instructions:
      'Sit upright, away from the back of the chair. Pull your shoulders back and down, and stretch your arms out to the sides. Gently push your chest forward and up until you feel a stretch across it. Hold, then relax.',
    precautions: CHAIR,
    source: NHS_SITTING,
  },
  briskWalk: {
    name: 'Brisk walk',
    instructions:
      'Walk at a pace that makes you breathe faster. You should still be able to talk, but not sing.',
    precautions: 'Wear shoes that fit well and support your feet.',
    source: ACSM_SUMMARY,
  },
  walkAfterMeal: {
    name: 'Walk after a meal',
    instructions: 'After eating, walk at your own pace, indoors or outdoors.',
    precautions: 'Wear shoes that fit well and support your feet.',
    source: ACSM_SUMMARY,
  },
} satisfies Record<string, DemoExercise>;

export type DemoExerciseKey = keyof typeof DEMO_EXERCISES;

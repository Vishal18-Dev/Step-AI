/**
 * Questions patients might ask, for demonstrations. The answers are restated from the public sources
 * named with them. They have had no clinical review and are always stored as placeholders.
 */
interface DemoAnswer {
  question: string;
  /** Completes "You want to know ...". */
  meaning: string;
  answer: string;
  source: string;
}

export const DEMO_ANSWERS: DemoAnswer[] = [
  {
    question: 'Which chair should I use?',
    meaning: 'which chair to use',
    answer:
      'Use a strong, steady chair without wheels. Your feet should be flat on the floor with your knees bent at a right angle.',
    source: 'NHS',
  },
  {
    question: 'How do I do the sit to stand?',
    meaning: 'how to do the sit to stand',
    answer:
      'Sit near the front edge of the chair with your feet hip-width apart. Lean forward a little and look ahead. Stand up slowly using your legs, then sit down slowly.',
    source: 'NHS',
  },
  {
    question: 'How far down do I go in the mini squat?',
    meaning: 'how low to go in the mini squat',
    answer: 'Only as far as is comfortable. Hold the back of a chair and keep your back straight.',
    source: 'NHS',
  },
  {
    question: 'I have no weights at home. What can I use?',
    meaning: 'what to use if you have no weights',
    answer: 'Use two filled water bottles or two unopened food cans of the same size.',
    source: 'NHS, British Heart Foundation',
  },
  {
    question: 'When do I breathe in and out?',
    meaning: 'how to breathe during the exercise',
    answer: 'Breathe out during the hard part of the movement. Do not hold your breath.',
    source: 'British Heart Foundation',
  },
  {
    question: 'Should I do it fast or slow?',
    meaning: 'whether to go fast or slow',
    answer: 'Do the strength exercises slowly and with control.',
    source: 'NHS',
  },
  {
    question: 'What clothes should I wear?',
    meaning: 'what clothes to wear',
    answer: 'Wear loose, comfortable clothes that let you move easily.',
    source: 'NHS',
  },
  {
    question: 'Can I drink water in between?',
    meaning: 'whether you can drink water during exercise',
    answer:
      "Yes. Drink water before, during and after exercise. If your doctor has limited how much you drink, follow your doctor's advice.",
    source: 'MedlinePlus',
  },
  {
    question: 'How fast should I walk?',
    meaning: 'how fast to walk',
    answer: 'For a brisk walk, you should be able to talk but not sing.',
    source: 'CDC',
  },
  {
    question: 'Morning or evening, which is better?',
    meaning: 'the best time of day to exercise',
    answer:
      'Choose a time you can keep, and try to exercise at the same time each day. If you take insulin or other diabetes medicine, ask your doctor which time suits you.',
    source: 'MedlinePlus, Mayo Clinic',
  },
  {
    question: 'Is it good to walk after food?',
    meaning: 'whether to walk after eating',
    answer: 'Yes. An easy walk after a meal can help control blood sugar. Follow the walk in your program.',
    source: 'ACSM summary, Diabetes UK',
  },
  {
    question: 'I sit in the shop all day. What can I do?',
    meaning: 'what to do if you sit all day',
    answer: 'Try to get up and move for about three minutes after every 30 minutes of sitting.',
    source: 'ACSM summary',
  },
  {
    question: 'I do housework all day. Is that not enough?',
    meaning: 'whether housework is enough exercise',
    answer:
      'Housework keeps you moving, but it may not work all your main muscles. Your program includes exercises for that, so please do those too.',
    source: 'ACSM summary',
  },
  {
    question: 'I walk every day. Why do I need these exercises?',
    meaning: 'why you need strength exercises if you walk',
    answer:
      'Walking and strength exercises both help. Guidance recommends strength exercises for the main muscles on at least two days a week, as well as walking.',
    source: 'ACSM summary',
  },
  {
    question: 'I do yoga. Can I skip the walk?',
    meaning: 'whether yoga can replace your walk',
    answer:
      'Yoga is a good habit, but it should not replace activity such as brisk walking. Speak to your physiotherapist before you swap anything.',
    source: 'Indian diabetes guideline (RSSDI)',
  },
  {
    question: 'It is raining. How do I walk?',
    meaning: 'how to walk when it rains',
    answer: 'You can walk indoors if you have a clear, dry space.',
    source: 'Demo program',
  },
  {
    question: 'Can I do the strength exercises every day?',
    meaning: 'whether to do strength exercises every day',
    answer:
      'Keep to the days in your program. Muscles need at least one full day to recover between strength sessions.',
    source: 'British Heart Foundation',
  },
  {
    question: 'I missed yesterday. Should I do double today?',
    meaning: 'whether to do double after a missed day',
    answer:
      "No need to double up. Do today's session as planned. If you did exercise yesterday but forgot to record it, you can still add it.",
    source: 'Demo program',
  },
  {
    question: 'I could only do half. What do I press?',
    meaning: 'how to record a half-finished session',
    answer: 'Record it as partly completed. Your physiotherapist can see it, and it helps them plan.',
    source: 'Demo program',
  },
  {
    question: 'Does the phone know if I did it correctly?',
    meaning: 'whether the phone checks your movement',
    answer:
      'No. Step AI only records what you tell it. If you are unsure about a movement, ask your physiotherapist.',
    source: 'Demo program',
  },
  {
    question: 'Who can see what I record?',
    meaning: 'who can see what you record',
    answer:
      'The clinicians who look after you in Step AI, and the people who run it for the clinic when they need to.',
    source: 'Demo program',
  },
  {
    question: 'My sugar is normal now. Can I stop my tablets?',
    meaning: 'whether you can stop your tablets',
    answer:
      'Do not stop or change your medicine by yourself, even if your sugar is normal. Speak to your doctor first.',
    source: 'Mayo Clinic',
  },
  {
    question: 'Do I have to check my sugar before exercise?',
    meaning: 'whether to check your sugar before exercise',
    answer:
      'It depends on your medicine. People who take insulin, or tablets that can cause low sugar, usually need to check. Ask your doctor if this applies to you.',
    source: 'Mayo Clinic',
  },
  {
    question: 'What should I carry in case my sugar drops?',
    meaning: 'what to carry in case your sugar drops',
    answer:
      'Carry something with fast sugar, such as fruit juice, sweets or glucose tablets. Carry your phone too.',
    source: 'MedlinePlus',
  },
  {
    question: 'Will exercise bring my sugar down?',
    meaning: 'whether exercise lowers your sugar',
    answer:
      'Gentle activity such as walking usually lowers it. Strength exercises can raise it for a while. Sugar can also drop several hours later, mainly if you take insulin or tablets that can cause low sugar.',
    source: 'Diabetes UK, Mayo Clinic',
  },
  {
    question: 'Can I exercise barefoot?',
    meaning: 'whether you can exercise barefoot',
    answer:
      'It is safer to wear comfortable shoes that fit well, with socks. Diabetes can make it hard to feel a sore or blister.',
    source: 'MedlinePlus',
  },
  {
    question: 'How do I check my feet?',
    meaning: 'how to check your feet',
    answer:
      'Look at both feet before and after exercise. Check for sores, blisters, redness or swelling, and tell your doctor or physiotherapist about any change.',
    source: 'MedlinePlus',
  },
  {
    question: 'I am scared my sugar will drop when I am alone.',
    meaning: 'what to do if you worry about low sugar when alone',
    answer: 'Start with someone nearby, and always keep something with fast sugar beside you.',
    source: 'Moving Medicine',
  },
];

/** Questions that only a physiotherapist should answer, and why. */
export const DEMO_FOR_PHYSIO: { question: string; meaning: string; needsPhysio: string }[] = [
  {
    question: 'This has become too easy. Can I do more?',
    meaning: 'whether you can do more than your program says',
    needsPhysio: 'It would change the prescribed amount',
  },
  {
    question: "I can't finish all 8. Can I do fewer?",
    meaning: 'whether you can do fewer than your program says',
    needsPhysio: 'It would change the prescribed amount',
  },
  {
    question: "I can't stand up without pushing with my hands. Is that okay?",
    meaning: 'whether you can push up with your hands',
    needsPhysio: "It depends on the patient's strength and balance",
  },
  {
    question: 'Can I do all of this sitting down?',
    meaning: 'whether you can do your exercises sitting down',
    needsPhysio: 'It would change the exercises',
  },
  {
    question: 'I had a knee operation. Which ones should I avoid?',
    meaning: 'which exercises to avoid after a knee operation',
    needsPhysio: 'It depends on medical history',
  },
  {
    question: 'My legs ache two days after the exercises. Should I rest or continue?',
    meaning: 'whether to rest when your legs ache',
    needsPhysio: 'Aching can be normal, but it can also be an injury',
  },
  {
    question: 'I am travelling for two weeks. What should I do?',
    meaning: 'what to do while you travel',
    needsPhysio: 'It would change the schedule',
  },
  {
    question: 'I am fasting. Should I still exercise?',
    meaning: 'whether to exercise while fasting',
    needsPhysio: 'It depends on medicines and the risk of low sugar',
  },
  {
    question: 'Should I eat something before I start?',
    meaning: 'whether to eat before exercise',
    needsPhysio: 'It depends on medicines and sugar level',
  },
  {
    question: 'I had fever last week. Can I start again?',
    meaning: 'whether to start again after a fever',
    needsPhysio: 'It depends on how well the patient has recovered',
  },
];

/** Waiting for the clinical lead, to show how a reply becomes a ready answer. */
export const DEMO_SUGGESTION = {
  question: 'Can someone at home count for me?',
  meaning: 'whether someone at home can count for you',
  answer: 'Yes. Ask them to count aloud, and record the session yourself when you finish.',
};

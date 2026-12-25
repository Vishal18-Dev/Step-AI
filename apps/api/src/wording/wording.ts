import { z } from 'zod';

/**
 * Wording that patients rely on for privacy and safety.
 *
 * The safety text restates published patient guidance, and each part names its source. It is still a
 * draft: the clinical lead has not reviewed the safety text, and a privacy reviewer has not reviewed
 * the notice. Until `isReviewed` is true, the app marks both as drafts and the API starts only where
 * ALLOW_PLACEHOLDER_CONTENT is on.
 *
 * To change it, edit the text and its source together. A changed privacy notice needs a new version.
 */
const SOURCES = {
  chestPain: 'https://everybody.movingmedicine.ac.uk/symptom/chest-pain/',
  heartAttack: 'https://www.heart.org/en/health-topics/heart-attack/warning-signs-of-a-heart-attack',
  bhf: 'https://www.bhf.org.uk/heart-health/preventing-heart-disease/staying-active',
  mayoDiabetes:
    'https://www.mayoclinic.org/diseases-conditions/diabetes/in-depth/diabetes-and-exercise/ART-20045697',
  medlinePlus: 'https://medlineplus.gov/ency/patientinstructions/000083.htm',
  emergencyNumber: 'https://112.gov.in/about',
  // Notices under India's Digital Personal Data Protection Act 2023, section 5, and Rules 2025, rule 3.
  privacyAct: 'https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf',
  privacyRules: 'https://dpdpa.com/DPDP_Rules_2025_English_only.pdf',
} as const;

interface Wording {
  isReviewed: boolean;
  privacy: { version: string; sections: Section[]; sources: string[] };
  discomfort: {
    emergencyNumber: string;
    guidance: Section[];
    options: { id: string; label: string; sources: string[] }[];
  };
}
interface Section {
  heading: string;
  text: string;
  sources: string[];
}

const PRIVACY_SOURCES = [SOURCES.privacyAct, SOURCES.privacyRules];

/** Replaced by the PRIVACY_CONTACT setting, because the repository is public. */
const CONTACT = '[name and phone number of the contact person]';

export const WORDING: Wording = {
  isReviewed: false,
  privacy: {
    /** Stored with each patient's acceptance. A new version asks every patient again. */
    version: 'draft-2026-12-25-2',
    sources: PRIVACY_SOURCES,
    sections: [
      {
        heading: 'Who is responsible',
        text: 'KMC Clinic is responsible for your information in Step AI.',
        sources: PRIVACY_SOURCES,
      },
      {
        heading: 'What we keep',
        text: 'Your name, time zone and email address. Your exercise program. What you record: exercises, times, how hard it felt, comments and discomfort reports. When you sign in, with your network address and type of device.',
        sources: PRIVACY_SOURCES,
      },
      {
        heading: 'Why we keep it',
        text: 'To show you your exercise program, to let your clinician follow how it is going, and to keep your account safe. It is not used for anything else, including research, unless you are asked separately and agree.',
        sources: PRIVACY_SOURCES,
      },
      {
        heading: 'Who can see it',
        text: 'The clinicians who look after you in Step AI, and the people who run Step AI for the clinic when they need to.',
        sources: PRIVACY_SOURCES,
      },
      {
        heading: 'Your choices',
        text: `You can ask for a copy of your information, ask us to correct or delete it, or take back your agreement at any time. If you take it back, you can no longer use the app. To do any of this, contact ${CONTACT}.`,
        sources: PRIVACY_SOURCES,
      },
      {
        heading: 'If you are not satisfied',
        text: 'Contact us first. You can also complain to the Data Protection Board of India.',
        sources: PRIVACY_SOURCES,
      },
    ],
  },
  discomfort: {
    /** India's single emergency number. */
    emergencyNumber: '112',
    guidance: [
      {
        heading: 'Stop and rest',
        text: 'Stop exercising if you have any of the feelings below.',
        sources: [SOURCES.chestPain, SOURCES.bhf, SOURCES.mayoDiabetes],
      },
      {
        heading: 'Get emergency help now if you have',
        text: 'Chest pain or discomfort. Severe or unusual shortness of breath. Fainting. Discomfort in your arms, back, neck, jaw or stomach, or a cold sweat, with any of these. Do not wait to see if it passes.',
        sources: [SOURCES.chestPain, SOURCES.heartAttack, SOURCES.emergencyNumber],
      },
      {
        heading: 'If you feel shaky, weak, dizzy or confused',
        text: 'Your blood sugar may be low. Check it if you can. Have something with fast-acting sugar, such as half a cup of fruit juice or glucose tablets, and check again after 15 minutes. If you do not get better, get medical help.',
        sources: [SOURCES.mayoDiabetes],
      },
      {
        heading: 'Before you exercise again',
        text: 'Speak to your doctor or clinician about what you felt.',
        sources: [SOURCES.bhf, SOURCES.medlinePlus],
      },
    ],
    options: [
      {
        id: 'chest',
        label: 'Chest pain or discomfort',
        sources: [SOURCES.chestPain, SOURCES.heartAttack, SOURCES.medlinePlus],
      },
      {
        id: 'breath',
        label: 'Severe or unusual shortness of breath',
        sources: [SOURCES.chestPain, SOURCES.medlinePlus],
      },
      { id: 'faint', label: 'Feeling faint, or fainting', sources: [SOURCES.chestPain, SOURCES.medlinePlus] },
      {
        id: 'heartbeat',
        label: 'Racing or uneven heartbeat',
        sources: [SOURCES.chestPain, SOURCES.heartAttack, SOURCES.bhf],
      },
      { id: 'low-sugar', label: 'Shaky, weak, dizzy or confused', sources: [SOURCES.mayoDiabetes] },
      {
        id: 'feet',
        label: 'Pain, numbness, sores or blisters on my feet',
        sources: [SOURCES.medlinePlus],
      },
      // A general category for the clinician to follow up, not taken from a source.
      { id: 'muscle-joint', label: 'Pain in a muscle or joint', sources: [] },
      { id: 'other', label: 'Something else', sources: [] },
    ],
  },
};

const sections = z.array(z.object({ heading: z.string(), text: z.string() }));

export const wordingSchema = z
  .object({
    isReviewed: z.boolean(),
    privacy: z.object({ version: z.string(), sections }),
    discomfort: z.object({
      emergencyNumber: z.string(),
      guidance: sections,
      options: z.array(z.object({ id: z.string(), label: z.string() })),
    }),
  })
  .meta({ id: 'Wording' });

/** What patients see. Parsing leaves out the sources, which are for reviewers. */
export function wordingFor(privacyContact: string): z.infer<typeof wordingSchema> {
  const wording = wordingSchema.parse(WORDING);
  if (privacyContact) {
    for (const section of wording.privacy.sections) {
      section.text = section.text.replace(CONTACT, () => privacyContact);
    }
  }
  return wording;
}

export function assertWordingAllowed(allowUnreviewed: boolean, privacyContact: string): void {
  if (!privacyContact && !allowUnreviewed) {
    throw new Error('PRIVACY_CONTACT is not set, so the privacy notice names nobody to contact.');
  }
  if (!WORDING.isReviewed && !allowUnreviewed) {
    throw new Error(
      'The privacy and safety wording has not been reviewed. See src/wording/wording.ts before a real release.',
    );
  }
}

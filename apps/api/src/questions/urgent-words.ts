/**
 * Words that open the safety screen instead of any answer. They are broad on purpose: a false alarm
 * costs a tap, and a miss could cost much more. Each names the choice to tick on that screen.
 *
 * English only, and not clinically reviewed. The clinical lead has to go through this list before
 * real patients use it.
 */
const URGENT: [words: RegExp, optionId: string][] = [
  [/chest/, 'chest'],
  [
    /breathless|can.?t (catch|breathe)|cannot (catch|breathe)|short(ness)? of breath|hard to breathe/,
    'breath',
  ],
  [/faint|black ?out|went black|passed out|collaps/, 'faint'],
  [/heart.*(fast|rac|pound|beat)|palpitation/, 'heartbeat'],
  [/dizz|shak(y|ing)|confus|sweating|giddy/, 'low-sugar'],
  [/blister|numb|wound|(sore|cut).*(foot|feet|toe)|(foot|feet|toe).*(sore|cut|pain|hurt)/, 'feet'],
  [/pain|hurt|swollen|injur/, 'muscle-joint'],
  [/unwell|not feeling well|feel(ing)? (sick|ill|bad)|vomit/, 'other'],
];

/** The choice on the safety screen that a question points to, or null when it names no symptom. */
export function urgentOption(text: string): string | null {
  const said = text.toLowerCase().replaceAll('’', "'");
  return URGENT.find(([words]) => words.test(said))?.[1] ?? null;
}

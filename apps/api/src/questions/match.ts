/** Says nothing about what a question is about. */
const COMMON = new Set(
  'i a an the is it to do does of in my me and or can should what how when if for be am this that with have on at you your not no which will'.split(
    ' ',
  ),
);

const wordsOf = (text: string) => [
  ...new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((word) => word && !COMMON.has(word))
      .map((word) => word.replace(/(ing|es|s|ed)$/, '')),
  ),
];

interface Topic {
  question: string;
  meaning: string;
  answer: string | null;
}

/** At least half of what the patient said has to be about the topic. */
const ENOUGH = 0.5;

/**
 * The known question closest to what a patient said, or null. It compares words, so it is a stand-in
 * for the language model that a real release would need. The patient confirms the match either way.
 */
export function closestTopic<T extends Topic>(text: string, topics: T[]): T | null {
  const said = wordsOf(text);
  if (said.length === 0) return null;
  const [best] = topics
    .map((topic) => {
      const asked = new Set(wordsOf(`${topic.question} ${topic.meaning}`));
      const answered = new Set(wordsOf(topic.answer ?? ''));
      const hits = said.filter((word) => asked.has(word)).length;
      const nearHits = said.filter((word) => !asked.has(word) && answered.has(word)).length;
      return {
        topic,
        score: (hits + 0.6 * nearHits) / said.length,
        // Between equals: how much of the known question was said, then one the clinical lead answered.
        covered: hits / asked.size + (topic.answer === null ? 0 : 0.001),
      };
    })
    .sort((a, b) => b.score - a.score || b.covered - a.covered);
  return best && best.score >= ENOUGH ? best.topic : null;
}

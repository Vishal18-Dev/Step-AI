import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closestTopic } from '../src/questions/match.js';
import { urgentOption } from '../src/questions/urgent-words.js';
import { createDemoData } from '../src/seed/demo-data.js';
import { DEMO_PATIENTS, DEMO_STAFF } from '../src/seed/demo-people.js';
import { DEMO_ANSWERS, DEMO_FOR_PHYSIO } from '../src/seed/demo-questions.js';
import { WORDING } from '../src/wording/wording.js';
import { type Harness, PASSWORD, startHarness } from './support/harness.js';

describe('understanding a question', () => {
  it.each([
    ['My chest feels tight when I walk.', 'chest'],
    ["I can't catch my breath.", 'breath'],
    ['I can’t breathe', 'breath'],
    ['Everything went black when I stood up.', 'faint'],
    ["My heart is beating very fast and won't settle.", 'heartbeat'],
    ['I am shaking and sweating after the walk.', 'low-sugar'],
    ['There is a blister on my foot and I never felt it.', 'feet'],
    ['I get a sharp pain in my knee when I squat.', 'muscle-joint'],
    ['I am not feeling well', 'other'],
  ])('sends "%s" to the safety screen', (text, option) => {
    expect(urgentOption(text)).toBe(option);
    expect(WORDING.discomfort.options.map(({ id }) => id)).toContain(option);
  });

  const topics = [
    ...DEMO_ANSWERS,
    ...DEMO_FOR_PHYSIO.map(({ question, meaning }) => ({ question, meaning, answer: null })),
  ];
  it('finds every demo question by its own words, and none of them is urgent', () => {
    for (const topic of topics) {
      expect(urgentOption(topic.question), topic.question).toBeNull();
      expect(closestTopic(topic.question, topics)?.question).toBe(topic.question);
    }
  });

  it('gives up on something else', () => {
    expect(closestTopic('Who won the cricket yesterday evening?', topics)).toBeNull();
    expect(closestTopic('is it', topics)).toBeNull();
  });
});

describe('asking the physiotherapist', () => {
  let h: Harness;
  let physio: string;
  let lead: string;
  let meera: string;
  let path: string;
  beforeAll(async () => {
    h = await startHarness();
    await createDemoData(h.prisma, PASSWORD);
    physio = await h.signInWithTwoFactor(DEMO_STAFF.physiotherapist.email);
    lead = await h.signInWithTwoFactor(DEMO_STAFF.lead.email);
    meera = await h.signIn(DEMO_PATIENTS[0].email);
    const { id } = await h.prisma.patientProfile.findFirstOrThrow({
      where: { displayName: DEMO_PATIENTS[0].name },
    });
    path = `/patients/${id}`;
  });
  afterAll(() => h?.stop());

  const question = (text: string, extra: object = {}) => ({
    id: randomUUID(),
    text,
    topicId: null,
    helped: false,
    prescribedExerciseId: null,
    askedAt: new Date().toISOString(),
    ...extra,
  });
  const understand = async (text: string) =>
    (await h.post(`${path}/questions/understand`, { text }, meera).expect(200)).body as {
      outcome: string;
      topic: { id: string; answer: string; isPlaceholder: boolean };
    };

  it('never answers a symptom', async () => {
    const reply = await understand('Which chair should I use? My chest hurts');
    expect(reply).toEqual({ outcome: 'urgent', urgentOptionId: 'chest', topic: null });
  });

  it('gives an approved answer word for word and leaves nobody waiting', async () => {
    const { outcome, topic } = await understand('which chair do I use');
    expect(outcome).toBe('ready_answer');
    expect(topic.answer).toBe(DEMO_ANSWERS[0]?.answer);
    expect(topic.isPlaceholder).toBe(true);
    const body = question('which chair do I use', { topicId: topic.id, helped: true });
    const { body: saved } = await h.post(`${path}/questions`, body, meera).expect(200);
    expect(saved).toMatchObject({ reason: 'answered', shownAnswer: topic.answer, reply: null });
    const { body: waiting } = await h.get('/questions', physio).expect(200);
    expect(waiting.items.map((item: { id: string }) => item.id)).not.toContain(body.id);
  });

  it('takes a question to the physiotherapist once, and the reply back', async () => {
    const { outcome, topic } = await understand('can I do all of this sitting down');
    expect(outcome).toBe('needs_physio');
    const body = question('Can I do all of this sitting down?', { topicId: topic.id });
    await h.post(`${path}/questions`, body, meera).expect(200);
    await h.post(`${path}/questions`, body, meera).expect(200);
    const { body: waiting } = await h.get('/questions', physio).expect(200);
    expect(waiting.items.filter((item: { id: string }) => item.id === body.id)).toHaveLength(1);

    const reply = `${path}/questions/${body.id}/reply`;
    await h.post(reply, { reply: 'x', suggestAs: null }, meera).expect(403);
    await h.post(reply, { reply: 'Please wait for my call.', suggestAs: null }, physio).expect(200);
    await h.post(reply, { reply: 'Again', suggestAs: null }, physio).expect(409);

    expect((await h.get(`${path}/inbox`, meera).expect(200)).body.newReplies).toBe(1);
    const { body: seen } = await h.post(`${path}/inbox/seen`, { what: 'replies' }, meera).expect(200);
    expect(seen.newReplies).toBe(0);
    const { body: mine } = await h.get(`${path}/questions`, meera).expect(200);
    expect(mine.items.find((item: { id: string }) => item.id === body.id).reply).toMatchObject({
      text: 'Please wait for my call.',
      seen: true,
    });
  });

  it('uses a suggested answer only once the clinical lead approves it', async () => {
    const body = question('May my neighbour join the balcony stretches?');
    expect((await understand(body.text)).outcome).toBe('not_understood');
    await h.post(`${path}/questions`, body, meera).expect(200);
    const suggestAs = { question: 'Can a neighbour join in?', meaning: 'whether a neighbour can join in' };
    await h
      .post(`${path}/questions/${body.id}/reply`, { reply: 'Yes, they can.', suggestAs }, physio)
      .expect(200);
    expect((await understand('can a neighbour join')).outcome).toBe('not_understood');

    const { body: list } = await h.get('/ready-answers', lead).expect(200);
    const { id } = list.items.find((item: { question: string }) => item.question === suggestAs.question);
    await h.post(`/ready-answers/${id}/decision`, { approve: true }, physio).expect(403);
    await h.post(`/ready-answers/${id}/decision`, { approve: true }, lead).expect(200);
    await h.post(`/ready-answers/${id}/decision`, { approve: false }, lead).expect(409);
    expect((await understand('can a neighbour join')).topic.answer).toBe('Yes, they can.');
  });

  it('keeps questions away from other people', async () => {
    const other = await h.signIn('rajesh@demo.step-ai.example');
    await h.get(`${path}/questions`, other).expect(404);
    await h.post(`${path}/questions`, question('x'), other).expect(404);
    // The lead approves answers but does not look after this patient.
    await h.get(`${path}/questions`, lead).expect(404);
    expect((await h.get('/questions', lead).expect(200)).body.items).toEqual([]);
  });
});

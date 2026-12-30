import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import * as Speech from 'expo-speech';
import { base, exercise, KEY, openApp, prescribed, serve, serveSession, signedInReplies } from './support';
import type * as Support from './support';

jest.mock('expo-secure-store', () => jest.requireActual<typeof Support>('./support').fakeSecureStore());
jest.mock('expo-video', () => ({ useVideoPlayer: jest.fn(), VideoView: () => null }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => globalThis.crypto.randomUUID(),
}));

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }, { timeout: 4000 }));
const ok = (body: object) => ({ status: 200, body });
const today = ok({ date: '2026-01-05', program: null, sessions: [] });
const topic = {
  id: 't1',
  question: 'Test question?',
  meaning: 'about a test',
  answer: 'Test answer',
  source: 'Test source',
  isPlaceholder: true,
};
const understood = (outcome: string, extra: object = {}) =>
  ok({ outcome, topic: null, urgentOptionId: null, ...extra });

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:4000';
  await SecureStore.setItemAsync(KEY, 'token-1');
  jest.mocked(Speech.speak).mockClear();
});

describe('asking the physiotherapist', () => {
  async function ask(reply: ReturnType<typeof ok>, send: () => ReturnType<typeof ok> | 'offline') {
    const calls = serve({
      ...signedInReplies,
      [`${base}/today`]: today,
      [`${base}/questions/understand`]: reply,
      [`${base}/questions`]: send,
    });
    await openApp();
    await press('Ask my physio');
    await fireEvent.changeText(await screen.findByLabelText(/^Type your question/), ' my question ');
    await press('Ask this');
    return () => calls.filter(({ path }) => path.endsWith('/questions'));
  }

  it('checks what it understood, then gives the approved answer word for word', async () => {
    await ask(understood('ready_answer', { topic }), () => ok({}));
    expect(await screen.findByText('You want to know about a test.', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText('Test answer')).toBeNull();
    await press('Yes');
    expect(await screen.findByText('Test answer')).toBeTruthy();
    expect(screen.getByText(/not clinically reviewed/)).toBeTruthy();
    expect(Speech.speak).toHaveBeenLastCalledWith('Test answer', expect.anything());
    await press('No, ask my physio');
    expect(await screen.findByText('Sent to your physiotherapist')).toBeTruthy();
  });

  it('opens the safety screen for a symptom and gives no answer', async () => {
    const sent = await ask(understood('urgent', { urgentOptionId: 'o1' }), () => ok({}));
    expect(await screen.findByText('Placeholder safety message', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Placeholder option' })).toBeChecked();
    expect(screen.getByLabelText('In your own words')).toHaveDisplayValue('my question');
    expect(Speech.speak).not.toHaveBeenCalled();
    expect(sent()).toEqual([]);
  });

  it('keeps the question when it could not be sent, and sends the same one again', async () => {
    let offline = true;
    const sent = await ask(understood('not_understood'), () => (offline ? 'offline' : ok({})));
    await press('Send to my physio');
    expect(await screen.findByText(/your question was not sent/)).toBeTruthy();
    offline = false;
    await press('Send to my physio');
    expect(await screen.findByText('Sent to your physiotherapist')).toBeTruthy();
    const [first, second] = sent().map(({ body }) => body);
    expect(first).toMatchObject({ text: 'my question', topicId: null, helped: false });
    expect(second).toEqual(first);
  });
});

it('shows a message and new replies on Home, and marks them as seen', async () => {
  let checkIn: object | null = { from: 'Test Clinician A', at: '2026-01-05T05:00:00Z' };
  let newReplies = 1;
  serve({
    ...signedInReplies,
    [`${base}/today`]: today,
    [`${base}/inbox`]: () => ok({ checkIn, newReplies }),
    [`${base}/inbox/seen`]: ({ what }) => {
      if (what === 'check_in') checkIn = null;
      else newReplies = 0;
      return ok({ checkIn, newReplies });
    },
    [`${base}/questions`]: ok({
      items: [
        {
          id: 'q1',
          text: 'Test question?',
          reason: 'not_understood',
          shownAnswer: null,
          askedAt: '2026-01-04T05:00:00Z',
          reply: { text: 'Test reply', by: 'Test Clinician A', at: '2026-01-05T05:00:00Z', seen: false },
        },
      ],
    }),
  });
  await openApp();
  expect(await screen.findByText('Test Clinician A asks: How can we help?')).toBeTruthy();
  await press('I am fine, thank you');
  await waitFor(() => expect(screen.queryByText(/How can we help/)).toBeNull());

  expect(screen.getByText('You have 1 new reply')).toBeTruthy();
  await press('Read it');
  expect(await screen.findByText('Test Clinician A: Test reply')).toBeTruthy();
  await press('Back');
  await waitFor(() => expect(screen.queryByText(/new reply/)).toBeNull());
});

describe('the voice partner', () => {
  it('counts every set aloud, and records only what the patient says', async () => {
    const { calls } = serveSession({
      ...prescribed,
      exercises: [exercise('e1', 'Sit to stand', { sets: 2, repetitions: 2, restSeconds: 3 })],
    });
    const records = () => calls.filter(({ path }) => path.endsWith('/records'));
    await openApp();
    await press('Open session');
    await press('Start session');
    await press('Exercise with the voice partner');
    const wait = async (seconds: number) => {
      for (let second = 0; second < seconds; second++) {
        await act(async () => void jest.advanceTimersByTime(1000));
      }
    };
    await fireEvent.press(screen.getByRole('button', { name: 'I am ready' }));
    expect(screen.getByText('Set 1 of 2')).toBeTruthy();
    await wait(4);
    expect(Speech.speak).toHaveBeenLastCalledWith('1', expect.anything());

    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    await wait(20);
    expect(screen.getByText('Paused')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Carry on' }));
    await wait(12);
    expect(screen.getByText('Set 2 of 2')).toBeTruthy();
    await wait(20);
    expect(screen.getByText('What did you do?')).toBeTruthy();
    expect(records()).toEqual([]);

    await press('Did part of it');
    expect(await screen.findByText('Check your answers')).toBeTruthy();
    expect(records().map(({ body }) => body.result)).toEqual(['partly_done']);
  });
});

it('sends a strength check with the number the patient corrected', async () => {
  const items = [{ id: 's1', stands: 9, counted: 9, measuredAt: '2026-01-01T05:00:00Z' }];
  const calls = serve({
    ...signedInReplies,
    [`${base}/today`]: today,
    [`${base}/strength-checks`]: (body) => {
      if (body.id) items.push({ ...items[0], id: 's2', stands: Number(body.stands) } as (typeof items)[0]);
      return ok({ isOn: true, items });
    },
  });
  await openApp();
  await press('Do my strength check');
  expect(await screen.findByText(/this prototype films nothing/)).toBeTruthy();
  const ready = await screen.findByRole('button', { name: 'I am ready' });
  await fireEvent.press(ready);
  // A little over one tick of the pretend camera at a time.
  for (let tick = 0; tick < 30; tick++) await act(async () => void jest.advanceTimersByTime(340));
  expect(screen.getByText('I counted 11')).toBeTruthy();
  await press('One more');
  await press('Send to my physio');
  expect(await screen.findByText('3 more than last time')).toBeTruthy();
  const sent = calls.filter(({ path, body }) => path.endsWith('/strength-checks') && body.id);
  expect(sent.map(({ body }) => body)).toMatchObject([{ stands: 12, counted: 11 }]);
});

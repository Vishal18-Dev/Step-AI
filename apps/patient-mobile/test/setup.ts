import type * as MemoryStore from '@/offline/memory-store';
import { store } from '@/offline/store';

// The real store needs a phone's database. Its own test covers it.
jest.mock('@/offline/store', () => ({
  store: jest.requireActual<typeof MemoryStore>('@/offline/memory-store').memoryStore(),
}));

/** What the phone was asked to do. Permission is granted unless a test changes it. */
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
}));

/** What the phone said aloud. */
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(async () => undefined) }));

beforeEach(() => store.removeAll(''));

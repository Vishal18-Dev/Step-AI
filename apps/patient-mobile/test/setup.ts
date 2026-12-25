import type * as MemoryStore from '@/offline/memory-store';
import { store } from '@/offline/store';

// The real store needs a phone's database. Its own test covers it.
jest.mock('@/offline/store', () => ({
  store: jest.requireActual<typeof MemoryStore>('@/offline/memory-store').memoryStore(),
}));

beforeEach(() => store.removeAll(''));

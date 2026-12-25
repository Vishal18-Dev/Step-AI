import { memoryStore } from './memory-store';

/** Browsers have no secure storage, so the web preview keeps nothing when the page reloads. */
export const store = memoryStore();

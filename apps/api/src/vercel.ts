import { createApp } from './app.js';
import { loadEnv } from './config/env.js';

/** The same application as main.ts, for a host that calls a handler instead of keeping a server running. */
const app = await createApp(loadEnv());
await app.init();

export default app.getHttpAdapter().getInstance();

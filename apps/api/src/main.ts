import { createApp, startApiSentry } from './app.js';
import { type Env, loadEnv } from './common/env.js';

let env: Env;
try {
  env = loadEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

startApiSentry(env);
const app = await createApp(env);
await app.listen(env.PORT);

import { type Env, loadEnv } from './env.js';
import { startRealtime } from './realtime.js';

let env: Env;
try {
  env = loadEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const realtime = await startRealtime(env);
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => void realtime.close().then(() => process.exit(0)));
}

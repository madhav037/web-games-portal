import { type Env, loadEnv } from './common/env.js';
import { createWorker, startWorkerSentry } from './worker.js';

let env: Env;
try {
  env = loadEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

startWorkerSentry(env);
await createWorker(env);

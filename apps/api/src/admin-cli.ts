import { runAdminCommand } from './admin-command.js';
import { loadEnv } from './common/env.js';

try {
  process.exitCode = await runAdminCommand(process.argv.slice(2), loadEnv(process.env));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

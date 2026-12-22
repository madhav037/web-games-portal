import { execFileSync } from 'node:child_process';

const clear = `
import { Redis } from 'ioredis';
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
const keys = await redis.keys(process.argv[1]);
if (keys.length > 0) await redis.del(...keys);
redis.disconnect();
`;

export function clearRedisKeys(pattern: string) {
  execFileSync(
    'pnpm',
    ['--filter', '@wgp/api', 'exec', 'node', '--input-type=module', '-e', clear, pattern],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  );
}

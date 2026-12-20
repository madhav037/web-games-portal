import { execFileSync } from 'node:child_process';

export function runSql(sql: string) {
  execFileSync('pnpm', ['--filter', '@wgp/db', 'exec', 'prisma', 'db', 'execute', '--stdin'], {
    input: sql,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}

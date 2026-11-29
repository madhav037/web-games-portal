import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8'));
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
const git = (...a) =>
  execFileSync('git', a, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);

let changed;
try {
  const base = git('merge-base', 'origin/main', 'HEAD')[0] ?? 'HEAD';
  changed = [
    ...git('diff', '--name-only', base),
    ...git('ls-files', '--others', '--exclude-standard'),
  ];
} catch {
  process.exit(0);
}

const hasTypecheck = (dir) => {
  const manifest = join(root, dir, 'package.json');
  return (
    existsSync(manifest) && Boolean(JSON.parse(readFileSync(manifest, 'utf8')).scripts?.typecheck)
  );
};
const packages = [
  ...new Set(changed.map((p) => p.match(/^(apps|packages)\/[^/]+/)?.[0]).filter(Boolean)),
].filter(hasTypecheck);

const failures = packages
  .map((dir) => ({
    dir,
    result: spawnSync('pnpm', ['--filter', `./${dir}`, 'run', 'typecheck'], {
      cwd: root,
      encoding: 'utf8',
      shell: true,
    }),
  }))
  .filter(({ result }) => result.status !== 0)
  .map(({ dir, result }) => `${dir}:\n${`${result.stdout}${result.stderr}`.trim().slice(-3000)}`);

if (failures.length) {
  const report = `Type-check failed:\n\n${failures.join('\n\n')}`;
  process.stdout.write(
    JSON.stringify(
      input.stop_hook_active ? { systemMessage: report } : { decision: 'block', reason: report },
    ),
  );
}

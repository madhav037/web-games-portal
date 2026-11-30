import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hooks = dirname(fileURLToPath(import.meta.url));
const root = join(hooks, '..', '..');
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  CLAUDE_PROJECT_DIR: root,
};
const run = (name, payload) =>
  spawnSync(process.execPath, [join(hooks, name)], {
    input: JSON.stringify(payload),
    env,
    encoding: 'utf8',
  });
const verdict = (tool, toolInput, cwd = root) =>
  run('guard.mjs', { tool_name: tool, tool_input: toolInput, cwd }).stdout.includes('"deny"')
    ? 'deny'
    : 'allow';

const mainRepo = mkdtempSync(join(tmpdir(), 'guard-main-'));
execFileSync('git', ['init', '-q', '-b', 'main', mainRepo], { env });

const cases = [
  ['deny', 'Bash', { command: 'git commit --no-verify -m x' }],
  ['deny', 'Bash', { command: 'git push origin main' }],
  ['deny', 'Bash', { command: 'git push --force origin x' }],
  ['allow', 'Bash', { command: 'git push -u origin 12-catalog-import' }],
  ['deny', 'Bash', { command: 'cat .env.local' }],
  ['allow', 'Bash', { command: 'cp .env.example apps/api/.env.example' }],
  ['allow', 'Bash', { command: 'rm -rf node_modules apps/web/.next' }],
  ['deny', 'Bash', { command: 'rm -rf ../other' }],
  ['deny', 'Bash', { command: 'rm -rf /c/Users' }],
  ['deny', 'PowerShell', { command: 'pnpm prisma migrate reset' }],
  ['allow', 'Bash', { command: 'pnpm prisma migrate dev --name add-games' }],
  ['allow', 'Bash', { command: 'git status && git log --oneline -3' }],
  ['deny', 'Read', { file_path: 'E:/x/apps/api/.env' }],
  ['allow', 'Read', { file_path: 'apps/api/.env.example' }],
  ['allow', 'Edit', { file_path: 'apps/web/src/app/page.tsx' }],
  [
    'allow',
    'Bash',
    { command: "gh pr create --body-file - <<'EOF'\n--no-verify .env migrate reset\nEOF" },
  ],
  ['deny', 'Bash', { command: "cat <<'EOF' > x.txt\nhi\nEOF\ngit commit --no-verify -m x" }],
  ['deny', 'Bash', { command: 'cat <<EOF | sh\nx\nEOF && cat .env' }],
];

for (const [want, tool, toolInput] of cases) {
  test(`guard ${want}s ${tool} ${JSON.stringify(toolInput)}`, () => {
    assert.equal(verdict(tool, toolInput), want);
  });
}

test('guard denies a bare push while on main', () => {
  assert.equal(verdict('Bash', { command: 'git push' }, mainRepo), 'deny');
  rmSync(mainRepo, { recursive: true, force: true });
});

test('post-edit formats, reports lint errors and disallowed comments', () => {
  const dir = join(root, 'packages', '__hooktest');
  const file = join(dir, 'sample.ts');
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(
      file,
      [
        'const url = "http://example.com//x";',
        '// explains what this does',
        'export const a = 1;  ',
        '// shortcut: no retry, add backoff when feeds flake',
        'export const b = `${url}//tail`;',
        '/* block comment */',
        'export const c: any = 2;',
        '',
      ].join('\n'),
    );
    const { reason } = JSON.parse(run('post-edit.mjs', { tool_input: { file_path: file } }).stdout);
    assert.match(reason, /no-explicit-any/);
    assert.match(reason, /line 2: \/\/ explains/);
    assert.match(reason, /line 6: \/\* block/);
    assert.doesNotMatch(reason, /line \d+: \/\/ shortcut|example\.com|tail/);
    assert.match(readFileSync(file, 'utf8'), /^const url = 'http:\/\/example\.com\/\/x';$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('post-edit catches JSX comments', () => {
  const dir = join(root, 'packages', '__hooktest-jsx');
  const file = join(dir, 'view.tsx');
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(
      file,
      'export const View = () => (\n  <div>\n    {/* jsx note */}\n    hi\n  </div>\n);\n',
    );
    const { reason } = JSON.parse(run('post-edit.mjs', { tool_input: { file_path: file } }).stdout);
    assert.match(reason, /line 3: \/\* jsx note \*\//);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('post-edit ignores files outside the repo', () => {
  const outside = join(tmpdir(), 'outside.ts');
  writeFileSync(outside, '// a comment\n');
  assert.equal(run('post-edit.mjs', { tool_input: { file_path: outside } }).stdout, '');
  rmSync(outside);
});

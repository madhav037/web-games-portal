import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, relative, resolve } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8'));
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
const args = input.tool_input ?? {};

const git = (...a) => {
  try {
    return execFileSync('git', a, {
      cwd: input.cwd ?? root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
};

const deny = (reason) => {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
};

const isSecretEnv = (name) => /^\.env(\..+)?$/.test(name) && name !== '.env.example';
const SECRET = 'Secrets live in .env files. Use .env.example and ask the user for values.';

function checkPush(cmd) {
  const at = cmd.search(/\bgit\s+push\b/);
  if (at < 0) return;
  const push = cmd.slice(at).split(/&&|\|\||;|\|/)[0];
  if (/\s(--force|--force-with-lease|-f)(\s|=|$)|\s\+\S/.test(push))
    deny('Force-push needs the user. Ask first.');
  if (/(\s|:)main(\s|$)/.test(push))
    deny('Never push to main. Push the ticket branch and open a PR.');
  const positional = push
    .trim()
    .split(/\s+/)
    .slice(2)
    .filter((t) => !t.startsWith('-'));
  if (positional.length < 2 && git('branch', '--show-current') === 'main') {
    deny('You are on main. Create the ticket branch first, then push it.');
  }
}

const withoutHeredocs = (cmd) =>
  cmd.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2\s*(?=\n|$)/g, '');

function checkShell(raw) {
  const cmd = withoutHeredocs(raw);
  if (/--no-verify\b/.test(cmd))
    deny('Git hooks are mandatory. Fix the failing check instead of skipping it.');
  if (/\bmigrate\s+reset\b/.test(cmd))
    deny('prisma migrate reset wipes the database. Ask the user.');
  if (/\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*\s+(.*\s)?(\/|~|[A-Za-z]:|\.\.)/.test(cmd)) {
    deny('Recursive delete outside the repo needs the user. Ask first.');
  }
  for (const token of cmd.split(/[\s'"=<>|;&()]+/)) {
    if (isSecretEnv(basename(token))) deny(SECRET);
  }
  checkPush(cmd);
}

function checkFile(tool, path) {
  if (isSecretEnv(basename(path))) deny(SECRET);
  if (tool === 'Read') return;
  const rel = relative(root, resolve(root, path)).split('\\').join('/');
  if (
    /prisma\/migrations\/.+\/migration\.sql$/.test(rel) &&
    git('cat-file', '-t', `origin/main:${rel}`)
  ) {
    deny('This migration is merged. Write a new migration instead of editing it.');
  }
}

if (input.tool_name === 'Bash' || input.tool_name === 'PowerShell') checkShell(args.command ?? '');
const path = args.file_path ?? args.notebook_path;
if (path) checkFile(input.tool_name, path);

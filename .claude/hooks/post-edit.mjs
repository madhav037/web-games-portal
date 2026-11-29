import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8'));
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
const raw = input.tool_input?.file_path ?? input.tool_response?.filePath;
if (!raw) process.exit(0);
const file = resolve(root, raw);
const rel = relative(root, file).split('\\').join('/');
const skipped =
  rel.startsWith('..') ||
  isAbsolute(rel) ||
  /(^|\/)(node_modules|dist|\.next|coverage|generated)\//.test(rel) ||
  /^(\.ocr|\.claude\/skills|\.claude\/commands|docs\/(?!diagrams\/assets)|handoffs)\//.test(rel);
if (skipped || !existsSync(file) || !existsSync(join(root, 'node_modules', 'prettier')))
  process.exit(0);

const ext = extname(file);
const isCode = /^\.(ts|tsx|js|jsx|mjs|cjs)$/.test(ext);
const run = (bin, args) =>
  spawnSync(process.execPath, [join(root, 'node_modules', bin), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
const problems = [];

if (isCode) {
  const lint = run('eslint/bin/eslint.js', ['--fix', '--no-warn-ignored', file]);
  if (lint.status !== 0)
    problems.push(`ESLint errors left after --fix:\n${(lint.stdout || lint.stderr).trim()}`);
}
run('prettier/bin/prettier.cjs', ['--write', '--log-level', 'warn', '--ignore-unknown', file]);

if (isCode) {
  const ts = createRequire(join(root, 'package.json'))('typescript');
  const text = readFileSync(file, 'utf8');
  const kinds = { '.tsx': ts.ScriptKind.TSX, '.jsx': ts.ScriptKind.JSX, '.ts': ts.ScriptKind.TS };
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    kinds[ext] ?? ts.ScriptKind.JS,
  );
  const ranges = new Map();
  const visit = (node) => {
    for (const r of ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [])
      ranges.set(r.pos, r);
    for (const r of ts.getTrailingCommentRanges(text, node.getEnd()) ?? []) ranges.set(r.pos, r);
    if (ts.isJsxExpression(node) && !node.expression) {
      const inner = text.slice(node.getStart() + 1, node.getEnd() - 1);
      const pos = node.getStart() + 1 + inner.search(/\S|$/);
      ranges.set(pos, { pos, end: node.getEnd() - 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const allowed =
    /^(\/\/|\/\*)\s*(shortcut:|eslint-(disable|enable)|@ts-expect-error \S)|^\/\/\/ <reference/;
  const bad = [...ranges.values()]
    .map((r) => ({
      line: source.getLineAndCharacterOfPosition(r.pos).line + 1,
      text: text.slice(r.pos, r.end),
    }))
    .filter((c) => !allowed.test(c.text))
    .map((c) => `  line ${c.line}: ${c.text.split('\n')[0].slice(0, 80)}`);
  if (bad.length) {
    problems.push(
      `Comments are not allowed (only "shortcut:" markers and eslint-disable reasons). Remove:\n${bad.join('\n')}`,
    );
  }
}

if (problems.length) {
  process.stdout.write(
    JSON.stringify({ decision: 'block', reason: `${rel}\n${problems.join('\n\n')}` }),
  );
}

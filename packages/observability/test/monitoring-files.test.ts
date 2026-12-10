import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { metricNames, metricsRegistry } from '../src/index.js';

const monitoringDir = resolve(import.meta.dirname, '../../../infra/monitoring');
const dashboardsDir = join(monitoringDir, 'dashboards');
const alertsDir = join(monitoringDir, 'alerts');

const promqlWords = new Set([
  'sum',
  'avg',
  'min',
  'max',
  'count',
  'rate',
  'increase',
  'histogram_quantile',
  'by',
  'without',
  'and',
  'or',
  'unless',
  'offset',
  'bool',
  'clamp_min',
  'clamp_max',
  'max_over_time',
]);

function metricsIn(expr: string): string[] {
  const bare = expr
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\b(?:by|without|on|ignoring)\s*\([^)]*\)/g, '')
    .replace(/\boffset\s+\w+/g, '')
    .replace(/\b\d[\w.]*/g, '');
  return [...bare.matchAll(/[A-Za-z_:][A-Za-z0-9_:]*/g)]
    .map(([word]) => word)
    .filter((word) => !promqlWords.has(word));
}

async function knownMetric(): Promise<(name: string) => boolean> {
  const defaults = (await metricsRegistry().getMetricsAsJSON()).map(({ name }) => name);
  const exported = new Set<string>([...Object.values(metricNames), ...defaults]);
  return (name) =>
    exported.has(name) ||
    exported.has(name.replace(/_(?:bucket|sum|count)$/, '')) ||
    /^(?:node|pg|redis)_/.test(name) ||
    name === 'up';
}

function exprsIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(exprsIn);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    key === 'expr' && typeof child === 'string' ? [child] : exprsIn(child),
  );
}

interface AlertRule {
  alert?: string;
  expr?: string;
  for?: string;
  severity?: string;
}

function rulesIn(yaml: string): AlertRule[] {
  return yaml
    .split(/^\s*- alert:/m)
    .slice(1)
    .map((block) => {
      const [name = '', ...lines] = block.split('\n');
      const field = (key: string) =>
        lines
          .find((line) => line.trimStart().startsWith(`${key}:`))
          ?.split(`${key}:`)[1]
          ?.trim();
      const exprAt = lines.findIndex((line) => line.trimStart().startsWith('expr:'));
      const exprIndent = lines[exprAt]?.search(/\S/) ?? 0;
      const blockEnd = lines.findIndex(
        (line, index) => index > exprAt && line.trim() !== '' && line.search(/\S/) <= exprIndent,
      );
      const inlineExpr = field('expr');
      const expr =
        inlineExpr === '|'
          ? lines
              .slice(exprAt + 1, blockEnd === -1 ? undefined : blockEnd)
              .join(' ')
              .trim()
          : inlineExpr;
      return {
        alert: name.trim() || undefined,
        expr: exprAt === -1 ? undefined : expr || undefined,
        for: field('for'),
        severity: field('severity'),
      };
    });
}

const files = (dir: string, extension: string) =>
  readdirSync(dir)
    .filter((file) => file.endsWith(extension))
    .map((file) => ({ file, text: readFileSync(join(dir, file), 'utf8') }));

describe('monitoring files', () => {
  it('finds unknown metric names in a PromQL expression', async () => {
    const known = await knownMetric();
    const names = metricsIn(
      'sum by (route) (rate(wgp_http_requests_total{status=~"5.."}[5m])) / ignoring (x) sum(rate(wgp_http_request_total[5m])) > 0.02 and up offset 1h',
    );
    expect(names).toEqual(['wgp_http_requests_total', 'wgp_http_request_total', 'up']);
    expect(names.filter((name) => !known(name))).toEqual(['wgp_http_request_total']);
  });

  it('has the API, Jobs and Capacity dashboards as valid JSON with queries', () => {
    const dashboards = files(dashboardsDir, '.json').map(({ file, text }) => ({
      file,
      dashboard: JSON.parse(text) as { title?: string },
    }));
    expect(dashboards.map(({ dashboard }) => dashboard.title).sort()).toEqual([
      'API',
      'Capacity',
      'Jobs',
    ]);
    for (const { file, dashboard } of dashboards) {
      expect(exprsIn(dashboard), file).not.toHaveLength(0);
    }
  });

  it('gives every alert rule a name, an expression, a for and a phone or email severity', () => {
    const rules = files(alertsDir, '.yaml').flatMap(({ text }) => rulesIn(text));
    expect(rules.length).toBeGreaterThanOrEqual(10);
    for (const rule of rules) {
      expect(rule.alert, JSON.stringify(rule)).toBeTruthy();
      expect(rule.expr, rule.alert).toBeTruthy();
      expect(rule.for, rule.alert).toMatch(/^\d+[smh]$/);
      expect(['phone', 'email'], rule.alert).toContain(rule.severity);
    }
  });

  it('uses only metrics that the apps export or that Alloy exporters provide', async () => {
    const known = await knownMetric();
    const exprs = [
      ...files(dashboardsDir, '.json').flatMap(({ text }) => exprsIn(JSON.parse(text))),
      ...files(alertsDir, '.yaml').flatMap(({ text }) =>
        rulesIn(text).map((rule) => rule.expr ?? ''),
      ),
    ];
    const unknown = exprs.flatMap(metricsIn).filter((name) => !known(name));
    expect(unknown).toEqual([]);
  });
});

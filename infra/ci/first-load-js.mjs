import http from 'node:http';
import https from 'node:https';
import { pathToFileURL } from 'node:url';

export function firstLoadScripts(html) {
  const scripts = new Set();
  for (const [, attributes] of html.matchAll(/<script\b([^>]*)>/gi)) {
    if (/\snomodule\b/i.test(attributes)) continue;
    const src = /\ssrc=["']([^"']+)["']/i.exec(attributes)?.[1];
    if (src && new URL(src, 'http://page').pathname.startsWith('/_next/static/')) scripts.add(src);
  }
  return [...scripts];
}

export function pageArguments(args) {
  const reportOnlyAt = args.indexOf('--report-only');
  return args
    .filter((arg) => arg !== '--report-only')
    .map((path, index) => ({ path, gated: reportOnlyAt === -1 || index < reportOnlyAt }));
}

export function firstLoadVerdict({ total, limit, gated }) {
  if (total <= limit) return 'ok';
  return gated ? 'OVER' : 'over (report only)';
}

function get(url, headers) {
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    client
      .get(url, { headers }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          if (response.statusCode !== 200) {
            reject(new Error(`${url} answered ${response.statusCode}`));
            return;
          }
          resolve(Buffer.concat(chunks));
        });
      })
      .on('error', reject);
  });
}

async function measure(baseUrl, path) {
  const html = (await get(new URL(path, baseUrl), {})).toString('utf8');
  const scripts = await Promise.all(
    firstLoadScripts(html).map(async (src) => {
      const body = await get(new URL(src, baseUrl), { 'accept-encoding': 'gzip' });
      return { src, bytes: body.length };
    }),
  );
  return { path, total: scripts.reduce((sum, script) => sum + script.bytes, 0), scripts };
}

async function main([baseUrl, limitArgument, ...rest]) {
  const limit = Number(limitArgument);
  const pages = pageArguments(rest);
  if (!baseUrl || !Number.isInteger(limit) || pages.length === 0) {
    console.error(
      'usage: node infra/ci/first-load-js.mjs <base-url> <byte-limit> <path>... [--report-only <path>...]',
    );
    return 2;
  }
  let over = false;
  for (const { path, gated } of pages) {
    const { total, scripts } = await measure(baseUrl, path);
    const verdict = firstLoadVerdict({ total, limit, gated });
    over ||= verdict === 'OVER';
    console.log(
      `${path}: ${total} bytes gzipped first-load JavaScript (limit ${limit}) ${verdict}`,
    );
    for (const script of scripts.toSorted((a, b) => b.bytes - a.bytes).slice(0, 5)) {
      console.log(`  ${String(script.bytes).padStart(7)}  ${script.src}`);
    }
  }
  return over ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.argv.slice(2));
}

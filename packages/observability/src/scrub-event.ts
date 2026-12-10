import type { Breadcrumb, Event, Exception, StackFrame } from '@sentry/node';

const emailPattern = /[\w.%+-]+@[\w-]+(?:\.[\w-]+)+/g;
export const personalHeaders = [
  'cookie',
  'authorization',
  'x-forwarded-for',
  'x-real-ip',
  'cf-connecting-ip',
  'true-client-ip',
];
const droppedHeaders = new Set(personalHeaders);
const droppedBreadcrumbData = new Set(['http.query', 'url.query', 'http.fragment', 'url.fragment']);

function scrubText(text: string): string {
  return text.replace(emailPattern, '[email]');
}

function withoutQuery(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? url;
}

function scrubUrl(url: string): string {
  return scrubText(withoutQuery(url));
}

function scrubOptional<T>(value: T | undefined, scrub: (present: T) => T): T | undefined {
  return value === undefined ? undefined : scrub(value);
}

function scrubFrame(frame: StackFrame): StackFrame {
  return {
    ...frame,
    filename: scrubOptional(frame.filename, withoutQuery),
    abs_path: scrubOptional(frame.abs_path, withoutQuery),
  };
}

function scrubException(exception: Exception): Exception {
  return {
    ...exception,
    value: scrubOptional(exception.value, scrubText),
    stacktrace: scrubOptional(exception.stacktrace, (stacktrace) => ({
      ...stacktrace,
      frames: stacktrace.frames?.map(scrubFrame),
    })),
  };
}

function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const message = scrubOptional(breadcrumb.message, scrubText);
  if (breadcrumb.category === 'console') return { ...breadcrumb, data: undefined, message };
  const data = scrubOptional(breadcrumb.data, (fields) =>
    Object.fromEntries(
      Object.entries(fields)
        .filter(([key]) => !droppedBreadcrumbData.has(key))
        .map(([key, value]) => [
          key,
          key === 'url' && typeof value === 'string' ? scrubUrl(value) : value,
        ]),
    ),
  );
  return Object.fromEntries(
    Object.entries({ ...breadcrumb, message, data }).filter(([, value]) => value !== undefined),
  );
}

function scrubHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers)
      .filter(([name]) => !droppedHeaders.has(name.toLowerCase()))
      .map(([name, value]) => [
        name,
        name.toLowerCase() === 'referer' ? scrubUrl(value) : scrubText(value),
      ]),
  );
}

export function scrubEvent<T extends Event>(event: T): T {
  const request = scrubOptional(event.request, (present) => ({
    ...present,
    cookies: undefined,
    data: undefined,
    query_string: undefined,
    url: scrubOptional(present.url, scrubUrl),
    headers: scrubOptional(present.headers, scrubHeaders),
  }));
  const scrubbed: Event = {
    ...event,
    user: undefined,
    message: scrubOptional(event.message, scrubText),
    transaction: scrubOptional(event.transaction, scrubText),
    logentry: scrubOptional(event.logentry, (logentry) => ({
      ...logentry,
      message: scrubOptional(logentry.message, scrubText),
    })),
    request,
    exception: scrubOptional(event.exception, (exception) => ({
      ...exception,
      values: exception.values?.map(scrubException),
    })),
    breadcrumbs: event.breadcrumbs?.map(scrubBreadcrumb),
    tags: scrubOptional(event.tags, (tags) =>
      Object.fromEntries(
        Object.entries(tags).map(([key, value]) => [
          key,
          typeof value === 'string' ? scrubText(value) : value,
        ]),
      ),
    ),
  };
  return scrubbed as T;
}

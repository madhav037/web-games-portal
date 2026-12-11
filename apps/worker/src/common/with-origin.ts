export function withOrigin(href: string, origin: string): URL {
  const url = new URL(href);
  const { protocol, host } = new URL(origin);
  url.protocol = protocol;
  url.host = host;
  return url;
}

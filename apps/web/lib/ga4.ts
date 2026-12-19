type Gtag = (...args: unknown[]) => void;
type GtagWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Gtag;
  [disable: `ga-disable-${string}`]: boolean;
};

export const ga4MeasurementId = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID || undefined;

export const ga4Window = () => window as unknown as GtagWindow;

const gaCookieNames = (id: string) => ['_ga', `_ga_${id.replace(/^G-/, '')}`];

const cookieDomains = () => {
  const labels = location.hostname.split('.');
  return labels.slice(0, -1).map((_, start) => labels.slice(start).join('.'));
};

export function stopGa4(id: string): void {
  const page = ga4Window();
  page[`ga-disable-${id}`] = true;
  page.gtag?.('consent', 'update', { analytics_storage: 'denied' });
  for (const name of gaCookieNames(id)) {
    for (const domain of ['', ...cookieDomains().map((host) => `; domain=${host}`)]) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
    }
  }
}

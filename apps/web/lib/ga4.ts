type Gtag = (...args: unknown[]) => void;
type GtagWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Gtag;
  [disable: `ga-disable-${string}`]: boolean;
};

export const ga4MeasurementId = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID || undefined;

let started = false;

const withoutQuery = (url: string) => {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
};

const ga4Window = () => window as unknown as GtagWindow;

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

export function startGa4(id: string): void {
  const page = ga4Window();
  page[`ga-disable-${id}`] = false;
  if (started) {
    page.gtag?.('consent', 'update', { analytics_storage: 'granted' });
    return;
  }
  started = true;
  const dataLayer = (page.dataLayer ??= []);
  page.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params -- gtag.js reads only Arguments objects from the dataLayer
    dataLayer.push(arguments);
  };
  page.gtag('js', new Date());
  page.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  page.gtag('config', id, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  page.gtag('event', 'page_view', {
    page_location: withoutQuery(location.href),
    page_title: document.title,
    ...(document.referrer && { page_referrer: withoutQuery(document.referrer) }),
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

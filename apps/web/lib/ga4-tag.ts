import { ga4Window } from './ga4';

let started = false;
let previous: { location: string; title: string } | undefined;
const titleWaitMs = 2000;

const withoutQuery = (url: string) => {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
};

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
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

export const pageViewParams = ({
  origin,
  path,
  title,
  referrer,
}: {
  origin: string;
  path: string;
  title: string;
  referrer: string;
}) => ({
  page_location: origin + path,
  page_title: title,
  ...(referrer && { page_referrer: withoutQuery(referrer) }),
});

function afterNewTitle(oldTitle: string | undefined, run: () => void): () => void {
  const ready = () => document.title !== '' && document.title !== oldTitle;
  if (ready()) {
    run();
    return () => {};
  }
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
  };
  const finish = () => {
    stop();
    run();
  };
  const observer = new MutationObserver(() => {
    if (ready()) finish();
  });
  const timer = setTimeout(finish, titleWaitMs);
  observer.observe(document.head, { childList: true, subtree: true, characterData: true });
  return stop;
}

export function sendGa4PageView(path: string): () => void {
  const { gtag } = ga4Window();
  if (!gtag) return () => {};
  return afterNewTitle(previous?.title, () => {
    const params = pageViewParams({
      origin: location.origin,
      path,
      title: document.title,
      referrer: previous?.location ?? document.referrer,
    });
    previous = { location: params.page_location, title: params.page_title };
    gtag('event', 'page_view', params);
  });
}

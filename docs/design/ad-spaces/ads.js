(() => {
  const { document, location } = globalThis;
  const query = new URLSearchParams(location.search);
  const variant = query.get('v');
  const state = query.get('s') ?? 'loaded';
  const consent = query.get('c');
  if (!variant) return;

  const page = document.querySelector('#play-next') ? 'game' : 'home';
  const main = document.querySelector('main');

  const sizes = {
    gameBelowWide: { sm: '300x250', md: '300x250', lg: '300x250', xl: '728x90' },
    gameBelowFull: { sm: '300x250', md: '300x250', lg: '728x90', xl: '728x90' },
    phoneOnly: { sm: '300x250', md: '300x250' },
    deskBelow: { lg: '300x250', xl: '728x90' },
    side: { lg: '300x600', xl: '300x600' },
    homeSide: { xl: '300x600' },
    homeRow: { sm: '300x250', md: '300x250', lg: '728x90', xl: '728x90' },
    homeBillboard: { sm: '300x250', md: '300x250', lg: '728x90', xl: '970x250' },
  };

  const plans = {
    game: {
      a: [
        ['afterHeading', 'gameBelowWide', 'grid'],
        ['inSide', 'side', 'side'],
      ],
      b: [
        ['afterPlayNext', 'phoneOnly', 'grid'],
        ['afterHeading', 'deskBelow', 'grid'],
        ['inSide', 'side', 'side'],
      ],
      c: [
        ['beforeAbout', 'gameBelowFull', 'page'],
        ['inSide', 'side', 'side'],
      ],
    },
    home: {
      a: [
        ['after:trending', 'homeRow', 'page'],
        ['after:brain-teasers', 'homeRow', 'page'],
      ],
      b: [
        ['after:new-this-week', 'homeBillboard', 'page'],
        ['after:two-players', 'homeBillboard', 'page'],
      ],
      c: [
        ['after:trending', 'homeRow', 'page'],
        ['split', 'homeSide', 'split'],
      ],
    },
  };

  function adSpace(sizeName, place) {
    const aside = document.createElement('aside');
    aside.className = `ad ad--${variant}`;
    aside.dataset.in = place;
    aside.dataset.sizes = sizeName;
    aside.setAttribute('aria-label', 'Advertisement');
    for (const bp of ['sm', 'md', 'lg', 'xl']) {
      const size = sizes[sizeName][bp];
      if (!size) {
        aside.style.setProperty(`--d-${bp}`, 'none');
        continue;
      }
      const [w, h] = size.split('x');
      aside.style.setProperty(`--d-${bp}`, 'flex');
      aside.style.setProperty(`--w-${bp}`, `${w}px`);
      aside.style.setProperty(`--h-${bp}`, `${h}px`);
      aside.style.setProperty(`--lbl-${bp}`, `'Sample ad · ${w} × ${h}'`);
    }
    const label =
      variant === 'b'
        ? '<div class="ad-head"><span class="ad-label">Ad</span>Ads help keep every game free</div>'
        : variant === 'c'
          ? '<div class="ad-label"><span>Ad</span></div>'
          : '<div class="ad-label">Ad</div>';
    aside.innerHTML = `${label}<div class="ad-box" data-state="${state}"></div>`;
    return aside;
  }

  function topChild(element, parent) {
    let node = element;
    while (node && node.parentElement !== parent) node = node.parentElement;
    return node;
  }

  const showAds = state !== 'none';

  if (showAds && page === 'game') {
    const grid = [...main.querySelectorAll('div')].find((d) =>
      d.className.includes('lg:grid-cols-'),
    );
    const [, heading, playNextColumn] = grid.children;
    grid.classList.add('ad-side-wide');
    if (variant === 'b') grid.classList.add('ad-side-card');
    for (const [where, sizeName, place] of plans.game[variant]) {
      const ad = adSpace(sizeName, place);
      if (where === 'afterHeading') heading.after(ad);
      if (where === 'afterPlayNext') playNextColumn.after(ad);
      if (where === 'inSide') {
        playNextColumn.append(ad);
        if (variant === 'c') playNextColumn.style.alignSelf = 'stretch';
      }
      if (where === 'beforeAbout')
        main.querySelector('section[aria-labelledby="about-game"]').before(ad);
    }
    if (variant === 'b') {
      grid.classList.add('ad-flow');
      grid.append(main.querySelector('section[aria-labelledby="more-like-this"]'));
    }
  }

  if (showAds && page === 'home') {
    const container = main.querySelector('#new-this-week').closest('.page-container');
    const block = (id) => topChild(container.querySelector(`#${id}`), container);
    for (const [where, sizeName, place] of plans.home[variant]) {
      const ad = adSpace(sizeName, place);
      if (where.startsWith('after:')) block(where.slice(6)).after(ad);
      if (where === 'split') {
        const first = block('new-this-week');
        const last = block('brain-teasers');
        const split = document.createElement('div');
        split.className = 'ad-split';
        const column = document.createElement('div');
        column.className = 'min-w-0';
        first.before(split);
        let node = first;
        while (node) {
          const next = node.nextElementSibling;
          column.append(node);
          if (node === last) break;
          node = next;
        }
        split.append(column, ad);
      }
    }
  }

  const button =
    'inline-flex items-center justify-center gap-2 rounded-full font-bold motion-press motion-safe:hover:-translate-y-0.5 disabled:opacity-45 border-line border-ink bg-panel px-5 font-display text-ink aria-pressed:bg-ink aria-pressed:text-ground min-h-11 text-base';
  const tight = `${button} px-3!`;
  const link = 'font-extrabold text-ink underline decoration-2 underline-offset-3';
  const privacy = `<a href="#privacy" class="${link}">Privacy</a>`;
  const pair = (allow, no, group) =>
    `<div role="group" aria-label="${group}" class="mt-2.5 grid grid-cols-2 gap-2"><button type="button" class="${tight}">${allow}</button><button type="button" class="${tight}">${no}</button></div>`;

  const banners = {
    a: `<p>We'd like to use two kinds of cookies. Choose each one; every game plays the same either way. ${privacy}</p>
      <div class="consent-rows">
        <div class="consent-row"><b>Analytics</b><p>See which pages people visit and where they come from, so we can improve the site.</p>${pair('Allow analytics', 'No thanks', 'Analytics cookies')}</div>
        <div class="consent-row"><b>Ads</b><p>Let Google show the ads that help keep every game free.</p>${pair('Allow ads', 'No thanks', 'Ad cookies')}</div>
      </div>`,
    b: `<p>We'd like to use analytics cookies to improve the site, and ad cookies so Google can show the ads that keep every game free. ${privacy}</p>
      <div class="consent-grid">
        <span id="cg-a">Analytics</span><button type="button" aria-describedby="cg-a" class="${tight}">Allow</button><button type="button" aria-describedby="cg-a" class="${tight}">No thanks</button>
        <span id="cg-b">Ads</span><button type="button" aria-describedby="cg-b" class="${tight}">Allow</button><button type="button" aria-describedby="cg-b" class="${tight}">No thanks</button>
      </div>`,
    c: `<p class="consent-step">1 of 2 · Analytics</p><p class="mt-1">We'd like to use analytics cookies to see which pages people visit and where they come from, so we can improve the site. ${privacy}</p>${pair('Allow analytics', 'No thanks', 'Analytics cookies')}`,
    c2: `<p class="consent-step">2 of 2 · Ads</p><p class="mt-1">We'd like to use ad cookies so Google can show the ads that help keep every game free. ${privacy}</p>${pair('Allow ads', 'No thanks', 'Ad cookies')}`,
  };

  if (consent === 'banner' || consent === 'banner2') {
    const section = document.createElement('section');
    section.setAttribute('aria-label', 'Cookie choices');
    const base = 'rounded-lg border-line border-ink bg-panel p-3.5 text-sm font-bold';
    section.innerHTML = banners[consent === 'banner2' ? 'c2' : variant];
    if (page === 'home') {
      section.className = `${base} fixed inset-x-3 bottom-21 z-20 shadow-float md:right-auto md:bottom-4 md:left-[max(4vw,--spacing(4))] md:w-100`;
      document.body.append(section);
    } else {
      section.className = `${base} mt-4 md:max-w-100`;
      const report = [...main.querySelectorAll('button')].find((b) =>
        b.textContent.includes('Report a problem'),
      );
      const heading = report.closest('.lg\\:col-start-1');
      topChild(report, heading).before(section);
    }
  }

  const pressed = (label, on) =>
    `<button type="button" aria-pressed="${on}" class="${tight}">${on ? '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>' : ''}${label}</button>`;
  const rightNow = (text, why) =>
    `<p aria-live="polite" class="consent-right-now text-sm font-bold">Right now: <b>${text}</b><br>${why}</p>`;
  const sheets = {
    groups: `<p class="mt-2 text-sm text-soft">We ask about two kinds of cookie. Every game plays the same either way.</p>
      <div class="consent-group mt-3"><h3>Analytics</h3><p class="mt-1 text-sm text-soft">Analytics cookies let us see which pages people visit and where they come from, so we can improve the site.</p>${rightNow('Analytics on', 'You chose “Allow analytics” on December 23, 2026.')}<div role="group" aria-label="Analytics cookies" class="mt-3 grid grid-cols-2 gap-2">${pressed('Allow analytics', true)}${pressed('No thanks', false)}</div></div>
      <div class="consent-group"><h3>Ads</h3><p class="mt-1 text-sm text-soft">Ad cookies let Google show and measure the ads on the home page and Game pages. Saying no removes the ad spaces at once.</p>${rightNow('Ads on', 'You chose “Allow ads” on December 23, 2026.')}<div role="group" aria-label="Ad cookies" class="mt-3 grid grid-cols-2 gap-2">${pressed('Allow ads', true)}${pressed('No thanks', false)}</div></div>
      <p class="mt-3 text-sm"><a href="#privacy" class="${link}">Read the privacy policy</a></p>`,
    grid: `<p class="mt-2 text-sm text-soft">We ask about two kinds of cookie: analytics, to see which pages people visit so we can improve the site, and ads, so Google can show the ads that keep every game free. Every game plays the same either way.</p>
      ${rightNow('Analytics on · Ads on', 'You chose both on December 23, 2026.')}
      <div class="consent-grid text-sm font-bold"><span id="sg-a">Analytics</span>${pressed('Allow', true).replace('<button', '<button aria-describedby="sg-a"')}${pressed('No thanks', false).replace('<button', '<button aria-describedby="sg-a"')}<span id="sg-b">Ads</span>${pressed('Allow', true).replace('<button', '<button aria-describedby="sg-b"')}${pressed('No thanks', false).replace('<button', '<button aria-describedby="sg-b"')}</div>
      <p class="mt-3 text-sm"><a href="#privacy" class="${link}">Read the privacy policy</a></p>`,
  };

  if (consent === 'settings') {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-labelledby', 'cookie-settings-title');
    dialog.className =
      'm-0 mt-auto w-full max-w-none rounded-t-xl bg-ground p-0 text-ink shadow-float backdrop:bg-stage/50 md:m-auto md:w-[min(620px,calc(100%-32px))] md:rounded-xl';
    dialog.innerHTML = `<div class="px-4 pb-5 md:px-6 md:pb-6 pt-2.5 md:pt-5"><span aria-hidden="true" class="mx-auto mb-2.5 block h-1.5 w-11 rounded-full bg-skeleton md:hidden"></span><div class="flex items-center justify-between gap-3"><h2 id="cookie-settings-title" class="text-display-md md:text-display-lg">Cookie settings</h2><button type="button" aria-label="Close" class="inline-flex items-center justify-center gap-2 rounded-full font-bold size-11 text-ink"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${variant === 'b' ? sheets.grid : sheets.groups}</div>`;
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('button[aria-label="Close"]').blur();
  }
})();

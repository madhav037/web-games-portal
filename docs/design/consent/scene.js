const win = globalThis;
const art = (n) => `../canvas/assets/${n}.webp`;
const arts = [
  '0662d6d5b3e7f5f0f8481614cd74ac52',
  '067ae3d25502e034db97dcbf9513410b',
  '38952b3929c00b28f4a284f7d3359328',
  '48dffd16451942956f46b827a2c9cd85',
  '4ff6d2687904e45f37fb61cdf861bea9',
  '690a9e58a0b3f2fa47ca355f1d682eb9',
  '691286e0c410b1022d9ed1b3ff0dd7c3',
  '734925d828a877fc14f424c83f9d6de0',
  '91739e962a86a791f606673343ed8699',
  '93c9a5318440763158b7121563091292',
  '957a6fe2cbbd3bf5b1adade5ba6ba0e2',
  'acf3cf733f9920439692e10f18961463',
];
const names = [
  'Moto Rush',
  'Sushi Stack',
  'Basket Champs',
  'Snake Duel',
  'Tank Trouble',
  'Cake Shop',
  'Pool Party',
  'Air Hockey',
  'Block Drop',
  'Word Hunt',
  'Farm Days',
  'Sky Jump',
];
const tiles = (n, cls = '') =>
  arts
    .slice(0, n)
    .map((a, i) => `<a class="tile ${cls}" href="#"><img src="${art(a)}" alt="">${names[i]}</a>`)
    .join('');
const scene =
  new URLSearchParams(win.location.search).get('scene') ??
  win.document.body.dataset.scene ??
  'home';
const isGame = scene === 'game' || scene === 'install';

const defaultFooter = `<footer class="site-foot"><div class="in"><p class="promise">Every game here is family-safe.</p><p class="why">We hide horror, gambling and games built on other companies' characters.</p><nav aria-label="Legal"><ul class="legal"><li><a href="#">Privacy</a></li><li><a href="#">Terms</a></li><li><a href="#">Contact</a></li><li><button type="button" data-cookie-settings>Cookie settings</button></li></ul></nav><div id="settings-slot"></div></div></footer>`;
const footer = win.document.getElementById('footer')?.innerHTML ?? defaultFooter;

const home = `<div class="page" style="padding-bottom:0"><header class="site-head"><span class="wordmark">playnest</span><span class="search">Search 2,928 games</span><span class="trust">Free · No sign-up · Family-safe</span></header>
<section class="hero"><div><p class="kicker">Today's pick · 10 December</p><h1>Moto Rush</h1><p style="margin-top:8px">Flip, land, beat the clock.</p></div><img src="${art('35496db3efdaa87ab1399354f09b7246')}" alt="Moto Rush"></section>
<h2 class="section-h">Keep playing</h2><div class="grid">${tiles(6)}</div>
<h2 class="section-h">New this week</h2><div class="grid">${tiles(12)}</div></div>`;

const game = `<div class="page" style="padding-bottom:0"><header class="topbar"><a class="icon-btn sun" href="#" aria-label="Back to games"><svg class="i" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></a><div class="wm"><span class="wordmark">playnest</span></div><h1 class="title">Sky Jump</h1><div class="acts"><button class="icon-btn outline" aria-label="Fullscreen"><svg class="i" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button><button class="icon-btn outline" aria-label="Share this game"><svg class="i" viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></button></div></header>
<div class="layout"><div class="main-col"><div class="stage tall"><img src="${art('acf3cf733f9920439692e10f18961463')}" alt=""><span class="disc">Play</span><span class="controls">The Game's own controls often sit here</span></div>
<div class="heading-row"><div class="meta"><a class="chip sm" href="#">Platformer &amp; Obby</a><span class="small soft">Phone and PC</span></div><button class="btn btn-sun">Play this with me</button></div><div id="banner-slot"></div></div>
<aside class="side-col"><h2 class="section-h" style="margin-top:0">Play next</h2><div class="grid">${tiles(6, 'wide')}</div></aside></div>
<h2 class="section-h">More games like this</h2><div class="grid">${tiles(12)}</div></div>`;

win.document.body.insertAdjacentHTML(
  'afterbegin',
  (isGame ? game : home) +
    footer +
    (isGame
      ? ''
      : '<div class="tab-space"></div><nav class="tabbar" aria-label="Main"><span class="on">Home</span><span>Browse</span><span>Search</span><span>Library</span></nav>'),
);

const banner = win.document.querySelector('[data-banner]');
if (banner) {
  if (isGame) {
    banner.classList.add('inflow');
    win.document.getElementById('banner-slot').append(banner);
  } else if (banner.classList.contains('strip')) {
    win.document.body.prepend(banner);
  }
  if (scene !== 'home' && scene !== 'game' && scene !== 'install') banner.hidden = true;
  banner
    .querySelectorAll('.choices button')
    .forEach((b) => b.addEventListener('click', () => (banner.hidden = true)));
}

const settings = win.document.querySelector('[data-settings]');
if (settings) {
  if (settings.classList.contains('inline'))
    win.document.getElementById('settings-slot').append(settings);
  const open = (on) => {
    settings.hidden = !on;
    win.document.querySelector('[data-scrim]')?.toggleAttribute('hidden', !on);
    win.document
      .querySelectorAll('[data-cookie-settings]')
      .forEach((b) => b.setAttribute('aria-expanded', String(on)));
  };
  win.document
    .querySelectorAll('[data-cookie-settings]')
    .forEach((b) => b.addEventListener('click', () => open(settings.hidden)));
  settings
    .querySelectorAll('[data-close]')
    .forEach((b) => b.addEventListener('click', () => open(false)));
  win.document.querySelector('[data-scrim]')?.addEventListener('click', () => open(false));
  win.addEventListener('keydown', (e) => e.key === 'Escape' && open(false));
  const status = settings.querySelector('[data-status]');
  settings.querySelectorAll('.pick .btn').forEach((b) =>
    b.addEventListener('click', () => {
      settings
        .querySelectorAll('.pick .btn')
        .forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      status.textContent = b.dataset.value === 'granted' ? 'Analytics on' : 'Analytics off';
    }),
  );
  const sw = settings.querySelector('[role=switch]');
  sw?.addEventListener('click', () => {
    const on = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-checked', String(on));
    status.textContent = on
      ? 'On: Google Analytics loads and sets its cookies.'
      : "Off: Google Analytics doesn't load and sets no cookies.";
  });
  open(scene === 'settings');
}

if (scene === 'footer' || scene === 'settings')
  win.addEventListener('load', () => win.scrollTo(0, win.document.body.scrollHeight));

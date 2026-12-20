const STATES = [
  ['poster', 'Card before Play'],
  ['playing', 'Card while a Game runs'],
  ['loading', 'Loading'],
  ['empty', 'Empty (no Swipe-feed Games yet)'],
  ['offline', 'Offline'],
  ['end', 'End card'],
  ['entry', 'Entry points: home page and site menu'],
];

const win = globalThis;
const doc = win.document;
const ART = '../canvas/assets/';
const NOW = {
  art: '91739e962a86a791f606673343ed8699',
  title: 'Block Blast',
  cat: 'Puzzle',
  liked: 92,
  howto: 'Tap a block, then tap where it goes. Fill a row to clear it.',
};
const NEXT = { art: '93c9a5318440763158b7121563091292', title: 'Chess Online' };
const PREV = { art: 'e8b7be3295aa788f5a3bfdb1e06bb148', title: 'Bubble Pop' };
const MORE = [
  '957a6fe2cbbd3bf5b1adade5ba6ba0e2',
  'acf3cf733f9920439692e10f18961463',
  'f0cd2959e1403dbb3e3290e972e8bf58',
  'fc1de9ddc8be5f85e5d6a390708eafb7',
];
const POS = 3;
const TOTAL = 20;

const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  play: '<path d="M7 4.5v15l12.5-7.5z"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  like: '<path d="M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 3 2l-1 4h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>',
  dislike:
    '<path d="M7 13V4H4v9zM7 13l4 7a2 2 0 0 0 3-2l-1-4h5a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 16.8 4H7"/>',
  heart:
    '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  open: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  again: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/>',
  offline:
    '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.2-2.5M19 13a10 10 0 0 0-2.6-1.9M2 9.5a15 15 0 0 1 4.3-2.8M22 9.5A15 15 0 0 0 11 5.1M12 20h.01"/>',
  stack: '<rect x="6" y="3" width="12" height="14" rx="2"/><path d="M4 8v11a2 2 0 0 0 2 2h10"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  library: '<path d="M5 4h4v16H5zM11 4h4v16h-4zM17 5l3 .8-3.6 14.6-3-.8"/>',
  browse: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  swipe:
    '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M12 15V8M9.5 10.5L12 8l2.5 2.5"/>',
};
const icon = (name, size = 20) =>
  `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${PATHS[name]}</svg>`;
const img = (art, cls = '', alt = '') =>
  `<img class="${cls}" src="${ART}${art}.webp" alt="${alt}">`;

const variant = doc.documentElement.dataset.variant;
const state = STATES.some(([key]) => key === win.location.hash.slice(1))
  ? win.location.hash.slice(1)
  : 'poster';
const inFeed = !['loading', 'empty', 'offline', 'end'].includes(state);
const atEnd = state === 'end';

const position = () => {
  if (state === 'loading') return '<span class="sr-only">Loading games</span>';
  if (state === 'empty' || state === 'offline') return '';
  if (atEnd) return `End · ${TOTAL} of ${TOTAL}`;
  return `<span aria-label="Game ${POS} of ${TOTAL}">${POS} of ${TOTAL}</span>`;
};

const topBar = () => {
  const back = `<a class="icon-btn sun" href="#" aria-label="Back">${icon('back', 22)}</a>`;
  const home = `<a class="icon-btn outline" href="#" aria-label="Home">${icon('home', 22)}</a>`;
  const wm = '<span class="wordmark wm">playnest</span>';
  if (variant === 'c')
    return `<header class="fbar"><div class="grp">${back}${home}</div>${wm}<p class="pos">${position()}</p></header>`;
  return `<header class="fbar">${back}${wm}<p class="pos">${position()}</p>${home}</header>`;
};

const actions = (labelled = true) => {
  const list = [
    ['like', 'Like', 'aria-pressed="false"'],
    ['dislike', 'Dislike', 'aria-pressed="false"'],
    ['heart', 'Favorite', 'aria-pressed="false"'],
    ['share', 'Share', ''],
    ['flag', 'Report', ''],
    ['open', 'Full page', ''],
  ];
  return `<div class="acts" role="group" aria-label="${NOW.title}">${list
    .map(([name, label, extra]) =>
      name === 'open'
        ? `<a class="act" href="#" aria-label="Open ${NOW.title}'s full page">${icon(name)}${labelled ? label : ''}</a>`
        : `<button class="act" ${extra} aria-label="${label}">${icon(name)}${labelled ? label : ''}</button>`,
    )
    .join('')}</div>`;
};

const nextButton = (cls) =>
  `<button class="btn ${cls} btn-sm" aria-label="Next game: ${NEXT.title}">Next ${icon('down')}</button>`;
const gameFrame = () =>
  `<div class="game">${img(NOW.art)}<p class="label">Game frame<br>(the Feed's own page)</p></div>`;

const deskSides = (details) => {
  const prev = `<button class="round" aria-label="Previous game: ${PREV.title}"><span class="c">${icon('up', 26)}</span>Previous</button>`;
  const next = `<button class="round" aria-label="Next game: ${NEXT.title}"${atEnd || !inFeed ? ' disabled' : ''}><span class="c">${icon('down', 26)}</span>Next</button>`;
  const kbd = '<p class="kbd">or the ↑ ↓ keys</p>';
  if (variant === 'a')
    return {
      left: '<div class="side left desk"></div>',
      right: `<div class="side desk">${inFeed || atEnd ? prev + next + kbd : ''}</div>`,
    };
  if (variant === 'b') {
    const buttons = `<div style="display:flex;gap:8px"><button class="btn btn-outline btn-sm" aria-label="Previous game: ${PREV.title}">${icon('up')}Previous</button><button class="btn btn-ink btn-sm"${atEnd || !inFeed ? ' disabled' : ''} aria-label="Next game: ${NEXT.title}">Next${icon('down')}</button></div>`;
    return {
      left: '<div class="side left desk"></div>',
      right: `<div class="side right desk">${details && inFeed ? `<h2>${NOW.title}</h2><p class="howto">${NOW.howto}</p>` : ''}${inFeed || atEnd ? buttons + kbd : ''}</div>`,
    };
  }
  return {
    left: '<div class="side left desk"></div>',
    right: `<div class="side desk">${inFeed ? kbd : ''}</div>`,
  };
};

const posterA = () => `
  <div class="poster">${img(NOW.art, 'fill')}
    <div class="body">
      ${img(NOW.art, 'art', `${NOW.title} poster`)}
      <div class="meta-row"><span class="tag">${NOW.cat}</span><span class="small">${NOW.liked}% liked</span></div>
      <h1>${NOW.title}</h1>
      <p class="howto">${NOW.howto}</p>
      <div><button class="btn btn-sun big">${icon('play')}Play</button></div>
    </div>
  </div>
  <div class="peek" aria-hidden="true">${img(NEXT.art, 'peek-thumb')}Next: ${NEXT.title}</div>`;

const playingA = () => `${gameFrame()}${actions()}
  <div class="strip" aria-label="Swipe strip"><span class="grab"></span><p class="say">${icon('swipe')}Swipe up here for the next game</p>${nextButton('btn-ink on-stage')}</div>`;

const posterB = () => `
  <div class="tile-card"><div class="poster">
    ${img(NOW.art, 'art square', `${NOW.title} poster`)}
    <div class="body">
      <div class="meta-row"><span class="tag">${NOW.cat}</span><span class="small soft">${NOW.liked}% liked</span></div>
      <h1>${NOW.title}</h1>
      <p class="howto soft">${NOW.howto}</p>
      <button class="btn btn-sun big wide">${icon('play')}Play</button>
    </div>
  </div></div>
  <div class="next-edge" aria-hidden="true">${img(NEXT.art, 'peek-thumb')}${NEXT.title}</div>`;

const playingB = () => `
  <div class="tile-card">${gameFrame()}
    <div class="card-foot"><h2>${NOW.title}</h2><a class="full" href="#">Full page ${icon('open', 16)}</a></div>
    <div class="strip" aria-label="Swipe strip"><span class="grab"></span>
      <button class="icon-btn" aria-pressed="false" aria-label="Like">${icon('like', 22)}</button>
      <button class="icon-btn" aria-pressed="false" aria-label="Dislike">${icon('dislike', 22)}</button>
      <button class="icon-btn" aria-pressed="false" aria-label="Favorite">${icon('heart', 22)}</button>
      <button class="icon-btn" aria-label="Share">${icon('share', 22)}</button>
      <button class="icon-btn" aria-label="Report">${icon('flag', 22)}</button>
      ${nextButton('btn-ink')}
    </div>
  </div>
  <div class="b-gap"></div>`;

const dock = (label = 'Up next', title = NEXT.title, art = NEXT.art, go = 'down') =>
  `<button class="dock" aria-label="${label}: ${title}"><span class="grab"></span>${img(art, 'peek-thumb')}<span class="txt"><span class="k">${label}</span><span class="t">${title}</span></span><span class="go">${icon(go, 24)}</span></button>`;
const prevBar = (title = PREV.title) =>
  `<button class="prev-bar" aria-label="Previous game: ${title}">${icon('up')}Previous: ${title}</button>`;

const posterC = () => `${prevBar()}
  <div class="poster">${img(NOW.art, 'art', `${NOW.title} poster`)}
    <div class="body">
      <div class="meta-row"><span class="tag">${NOW.cat}</span><span class="small soft">${NOW.liked}% liked</span></div>
      <h1>${NOW.title}</h1>
      <p class="howto soft">${NOW.howto}</p>
      <div><button class="btn btn-sun big">${icon('play')}Play</button></div>
    </div>
  </div>${dock()}`;

const playingC = () => `${prevBar()}${gameFrame()}${actions(false)}${dock('Next', NEXT.title)}`;

const message = ({ ico, title, text, choices }) =>
  `<div class="msg-card" role="status">${ico ? `<span class="ico">${icon(ico)}</span>` : ''}<h1>${title}</h1><p class="howto">${text}</p><div class="choices">${choices}</div></div>`;

const endChoices = () => {
  const items = [
    ['grid', 'Browse all games'],
    ['home', 'Home'],
    ['again', 'Start again'],
  ];
  if (variant === 'b')
    return `<div class="tile-row">${items.map(([i, l]) => `<a href="#">${icon(i)}${l}</a>`).join('')}</div>`;
  const cls = variant === 'a' ? 'btn btn-outline on-stage wide' : 'btn btn-outline wide';
  return items.map(([i, l]) => `<a class="${cls}" href="#">${icon(i)}${l}</a>`).join('');
};

const stateBody = () => {
  if (state === 'loading') {
    const skel = `<div class="msg-card" aria-busy="true"><div class="skel" style="aspect-ratio:16/9"></div><div class="skel line" style="width:40%"></div><div class="skel line" style="width:70%;height:30px"></div><div class="skel line" style="width:90%"></div><div class="skel" style="width:150px;height:64px;border-radius:999px"></div></div>`;
    return variant === 'b' ? `<div class="tile-card">${skel}</div><div class="b-gap"></div>` : skel;
  }
  if (state === 'empty') {
    const m = message({
      ico: 'stack',
      title: 'No games here yet',
      text: 'We are still trying games on phones to pick the ones that play well with a swipe. Every game is on Browse in the meantime.',
      choices: `<a class="btn btn-ink wide${variant === 'a' ? ' on-stage' : ''}" href="#">${icon('grid')}Browse all games</a><a class="btn btn-outline wide${variant === 'a' ? ' on-stage' : ''}" href="#">${icon('home')}Home</a>`,
    });
    return variant === 'b' ? `<div class="tile-card">${m}</div><div class="b-gap"></div>` : m;
  }
  if (state === 'offline') {
    const m = message({
      ico: 'offline',
      title: 'You are offline',
      text: 'The games need a connection to load. Games you played recently are in your Library.',
      choices: `<button class="btn btn-ink wide${variant === 'a' ? ' on-stage' : ''}">${icon('again')}Try again</button><a class="btn btn-outline wide${variant === 'a' ? ' on-stage' : ''}" href="#">${icon('library')}Library</a>`,
    });
    return variant === 'b' ? `<div class="tile-card">${m}</div><div class="b-gap"></div>` : m;
  }
  if (state === 'end') {
    const m = message({
      ico: '',
      title: "That's all for now",
      text: `You have seen all ${TOTAL} games in the feed. Pick where to go next.`,
      choices: endChoices(),
    });
    if (variant === 'b') return `<div class="tile-card">${m}</div><div class="b-gap"></div>`;
    if (variant === 'c') return `${prevBar('Hexa Merge')}${m}`;
    return m;
  }
  const builders = { a: [posterA, playingA], b: [posterB, playingB], c: [posterC, playingC] }[
    variant
  ];
  return builders[state === 'playing' ? 1 : 0]();
};

const homePage = () => {
  const tabs = [
    ['home', 'Home', true],
    ['browse', 'Browse'],
    ['search', 'Search'],
    ['library', 'Library'],
  ];
  if (variant === 'a') tabs.splice(2, 0, ['swipe', 'Swipe', false, true]);
  const tabbar = `<nav class="tabbar phone-only" aria-label="Main">${tabs.map(([i, l, cur, isNew]) => `<a href="#"${cur ? ' aria-current="page"' : ''}${isNew ? ' class="new"' : ''}>${icon(i, 22)}${l}</a>`).join('')}</nav>`;
  const headSwipe =
    variant === 'c'
      ? ''
      : `<a class="text-link desk-only new-mark" href="#">${icon('swipe')}Swipe</a>`;
  const phoneHeadSwipe =
    variant === 'b'
      ? `<a class="icon-btn phone-only new-mark" href="#" aria-label="Swipe through games">${icon('swipe', 22)}</a>`
      : '';
  const head = `<header class="site-head"><span class="wordmark">playnest</span><span class="search">${icon('search')}Search games</span>${headSwipe}<a class="text-link" href="#">Library</a>${phoneHeadSwipe}<a class="icon-btn phone-only" href="#" aria-label="Search games">${icon('search', 22)}</a></header>`;
  const hero = `<div class="hero">${img(MORE[0])}<p>Today's pick</p></div>`;
  const moodNames = ['Quick', 'Chill', 'Brainy', 'Silly', 'Action'];
  const moods = `<div class="moods">${variant === 'b' ? `<a class="chip new-mark" href="#" style="background:var(--color-bar);color:var(--color-white)">${icon('swipe', 18)}Swipe 20 games</a>` : ''}${moodNames.map((m) => `<span class="chip">${m}</span>`).join('')}</div>`;
  const row = (title) =>
    `<section class="sec"><h2>${title}</h2><div class="row">${MORE.map((a) => img(a)).join('')}</div></section>`;
  const band = `<a class="swipe-band new-mark" href="#">${icon('swipe', 28)}<span><b>Swipe through 20 games</b><span class="soft">One at a time. Tap Play on the ones you like.</span></span><span class="go">${icon('back', 22).replace('M15 5l-7 7 7 7', 'M9 5l7 7-7 7')}</span></a>`;
  const fan = `<section class="fan-panel new-mark"><div><h2>One after another</h2><p style="margin:6px 0 12px">20 quick games, one at a time. Swipe up for the next one.</p><a class="btn btn-ink btn-sm" href="#">${icon('swipe')}Start swiping</a></div><div class="fan" aria-hidden="true">${img(MORE[1])}${img(MORE[2])}${img(MORE[3])}</div></section>`;
  const foot = `<footer class="foot"><a href="#">About</a><a href="#">Privacy</a><a href="#">Contact</a>${variant === 'c' ? '<a class="new" href="#">Swipe through games</a>' : ''}</footer>`;
  const entry = { a: band, b: '', c: fan }[variant];
  return `<div class="home">${head}${hero}${moods}${variant === 'a' ? entry : ''}${row('New this week')}${variant === 'c' ? entry : ''}${row('Our picks')}${foot}<div class="spacer"></div>${tabbar}</div>`;
};

const statePicker = () =>
  `<details class="states"><summary>States</summary><div>${STATES.map(([k, l]) => `<a href="#${k}">${l}</a>`).join('')}<a href="index.html">All variants</a></div></details>`;

const render = () => {
  if (state === 'entry') {
    doc.body.innerHTML = homePage() + statePicker();
    return;
  }
  const sides = deskSides(state === 'playing' || state === 'poster');
  doc.body.innerHTML = `<div class="app">${topBar()}<main class="area">${sides.left}<section class="col" aria-roledescription="card" aria-label="${inFeed ? `Game ${POS} of ${TOTAL}: ${NOW.title}` : 'Swipe feed'}">${stateBody()}</section>${sides.right}</main></div><p class="sr-only" aria-live="polite">${inFeed ? `Game ${POS} of ${TOTAL}: ${NOW.title}` : ''}</p>${statePicker()}`;
};

if (win.self !== win.top || new URLSearchParams(win.location.search).has('bare'))
  doc.documentElement.classList.add('bare');
doc.documentElement.classList.add(variant);
render();
win.addEventListener('hashchange', () => win.location.reload());

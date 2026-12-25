const win = globalThis;
const doc = win.document;
const variant = doc.documentElement.dataset.variant;
const wide = win.matchMedia('(min-width: 1024px)');

const REASONS = [
  ['swipe-or-drag', 'Needs a swipe or drag', 12],
  ['hold-or-aim', 'Needs holding or aiming', 7],
  ['does-not-fit-upright', 'Doesn’t fit upright', 4],
  ['slow-or-broken', 'Slow or broken', 3],
  ['ads-in-the-way', 'Ads in the way', 2],
  ['not-family-safe', 'Not family-safe', 0],
  ['not-fun', 'Not fun', 2],
  ['other', 'Other', 1],
];

const RANKS = {
  1: 'Best match',
  2: 'Strong match',
  3: 'Check the controls',
  4: 'No controls data',
  5: 'Orientation not stated',
};

const CATEGORIES = {
  Puzzle: '#3d9bff',
  Arcade: '#d4e83a',
  'Idle & Clicker': '#ffb020',
  'Word & Quiz': '#7fa8ff',
  Animals: '#8fd14f',
};

const ON = 'var(--color-on-brand)';
const WHITE = 'var(--color-white)';
const SUN = 'var(--color-sun)';
const TOMATO = 'var(--color-tomato)';
const COBALT = 'var(--color-cobalt)';
const each = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
const tile = (x, y, size, fill, text = '') =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="14" fill="${fill}" stroke="${ON}" stroke-width="6"/><text x="${x + size / 2}" y="${y + size * 0.69}" text-anchor="middle" font-family="var(--font-display)" font-weight="700" font-size="${size * 0.55}" fill="${ON}">${text}</text>`;

const ART = {
  lanterns: () =>
    `<path d="M0 74q320 90 640 0" fill="none" stroke="${ON}" stroke-width="6"/>${each(5, (i) => {
      const x = 80 + i * 120;
      const y = 112 + [0, 16, 22, 16, 0][i];
      const lit = i === 1 || i === 2;
      return `<path d="M${x} ${y - 22}v24" stroke="${ON}" stroke-width="6"/><rect x="${x - 42}" y="${y}" width="84" height="112" rx="36" fill="${lit ? SUN : WHITE}" stroke="${ON}" stroke-width="6"/><path d="M${x - 14} ${y + 4}q-12 52 0 104M${x + 14} ${y + 4}q12 52 0 104M${x} ${y + 112}v26" fill="none" stroke="${ON}" stroke-width="5"/>`;
    })}`,
  boxes: () =>
    `<path d="M0 320h640v40H0z" fill="${ON}"/>${each(4, (i) => tile(270 + [0, 14, -8, 60][i], 250 - i * 68 + (i === 3 ? -14 : 0), 68, [WHITE, TOMATO, SUN, WHITE][i]))}`,
  numbers: () =>
    each(8, (i) =>
      tile(
        140 + (i % 4) * 92,
        92 + Math.floor(i / 4) * 92,
        80,
        [WHITE, SUN, WHITE, WHITE, WHITE, WHITE, SUN, TOMATO][i],
        [3, 5, 1, 4, 2, 8, 5, 9][i],
      ),
    ),
  rocket: () =>
    `<path d="M40 330Q240 320 330 210" fill="none" stroke="${ON}" stroke-width="6" stroke-dasharray="4 20" stroke-linecap="round"/><path d="M312 214 520 70 440 290l-56-52z" fill="${WHITE}" stroke="${ON}" stroke-width="6" stroke-linejoin="round"/><path d="M384 238 520 70 352 200z" fill="${TOMATO}" stroke="${ON}" stroke-width="6" stroke-linejoin="round"/>`,
  fish: () =>
    `<path d="M0 90q40-26 80 0t80 0 80 0 80 0 80 0 80 0 80 0 80 0v270H0z" fill="${COBALT}"/>${each(
      3,
      (i) => {
        const [x, y, fill] = [
          [190, 170, SUN],
          [400, 210, TOMATO],
          [250, 288, WHITE],
        ][i];
        return `<path d="M${x + 60} ${y}l46-30v60z" fill="${fill}" stroke="${ON}" stroke-width="6" stroke-linejoin="round"/><ellipse cx="${x}" cy="${y}" rx="72" ry="40" fill="${fill}" stroke="${ON}" stroke-width="6"/><circle cx="${x - 38}" cy="${y - 8}" r="7" fill="${ON}"/>`;
      },
    )}`,
  letters: () =>
    each(5, (i) =>
      tile(78 + i * 98, 128 + [0, 18, -10, 12, -4][i], 88, i === 2 ? SUN : WHITE, 'CRUMB'[i]),
    ),
  shelf: () =>
    `<path d="M90 170h460M90 300h460" stroke="${ON}" stroke-width="14" stroke-linecap="round"/>${each(
      8,
      (i) => {
        const height = [90, 64, 78, 90, 60, 92, 70, 84][i];
        const fill = [SUN, WHITE, TOMATO, WHITE, WHITE, TOMATO, WHITE, SUN][i];
        return `<rect x="${120 + (i % 4) * 106}" y="${(i < 4 ? 163 : 293) - height}" width="${[60, 80, 46, 70][i % 4]}" height="${height}" rx="12" fill="${fill}" stroke="${ON}" stroke-width="6"/>`;
      },
    )}`,
  farm: () =>
    `<circle cx="500" cy="96" r="48" fill="${SUN}" stroke="${ON}" stroke-width="6"/><path d="M0 280q320-70 640 0v80H0z" fill="${WHITE}" stroke="${ON}" stroke-width="6"/><path d="M190 270V160l80-60 80 60v110z" fill="${TOMATO}" stroke="${ON}" stroke-width="6" stroke-linejoin="round"/><path d="M242 270v-64h56v64" fill="${WHITE}" stroke="${ON}" stroke-width="6" stroke-linejoin="round"/>`,
};

const phone = [true, 'Plays on phones'];
const noClash = [true, 'No swipe, drag or joystick words'];
const says = (word, ok = true) => [ok, `How to play says “${word}”`];

const GAMES = [
  {
    title: 'Lantern Tap',
    feed: 'Playgama',
    category: 'Puzzle',
    rank: 1,
    held: 'Portrait',
    art: 'lanterns',
    words: ['tap'],
    checks: [phone, [true, 'Portrait'], says('tap'), noClash],
    how: 'Tap two or more lanterns of the same colour to light them. Clear the board before your moves run out.',
  },
  {
    title: 'Box Stacker',
    feed: 'Playgama',
    category: 'Arcade',
    rank: 1,
    held: 'Portrait',
    art: 'boxes',
    words: ['tap'],
    checks: [phone, [true, 'Portrait'], says('tap'), noClash],
    how: 'A box moves from side to side. Tap to drop it on the tower. Miss three times and the tower falls.',
  },
  {
    title: 'Fish Pond Clicker',
    feed: 'Playgama',
    category: 'Idle & Clicker',
    rank: 1,
    held: 'Portrait',
    art: 'fish',
    words: ['tap'],
    checks: [phone, [true, 'Portrait'], [true, 'Tag: clicker'], says('tap'), noClash],
    how: 'Tap the pond to feed the fish. Spend your coins on new fish that feed themselves.',
  },
  {
    title: 'Number Garden',
    feed: 'Playgama',
    category: 'Puzzle',
    rank: 2,
    held: 'Portrait or landscape',
    art: 'numbers',
    words: ['click'],
    checks: [phone, [true, 'Portrait or landscape'], says('click'), noClash],
    how: 'Click two numbers that add up to ten and they bloom. Fill the whole garden to finish.',
  },
  {
    title: 'Word Crumbs',
    feed: 'Playgama',
    category: 'Word & Quiz',
    rank: 2,
    held: 'Portrait or landscape',
    art: 'letters',
    words: ['tap'],
    checks: [phone, [true, 'Portrait or landscape'], says('tap'), noClash],
    how: 'Tap the letters in order to spell the word from the clue.',
  },
  {
    title: 'Paper Rocket',
    feed: 'Playgama',
    category: 'Arcade',
    rank: 3,
    held: 'Portrait',
    art: 'rocket',
    words: ['tap', 'hold'],
    checks: [phone, [true, 'Portrait'], says('tap'), noClash, says('hold', false)],
    how: 'Tap to launch, then hold to climb. Let go to glide through the rings.',
  },
  {
    title: 'Farm Day Quiz',
    feed: 'Playgama',
    category: 'Animals',
    rank: 3,
    held: 'Portrait',
    art: 'farm',
    words: ['tap', 'draw'],
    checks: [phone, [true, 'Portrait'], says('tap'), noClash, says('draw', false)],
    how: 'Tap the right answer. In bonus rounds, draw a line from each animal to its home.',
  },
  {
    title: 'Tidy Shelf',
    feed: 'GamePix',
    category: 'Puzzle',
    rank: 4,
    held: 'Portrait',
    art: 'shelf',
    words: [],
    checks: [phone, [true, 'Portrait'], [false, 'The Feed sends no controls']],
    how: '',
  },
];

const PATHS = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" fill="currentColor"/>',
  back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
};
const icon = (name, size = 20) =>
  `<svg class="icon" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${PATHS[name]}</svg>`;

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-bold motion-press motion-safe:hover:-translate-y-0.5 disabled:opacity-45';
const LOOKS = {
  ink: `${BASE} bg-bar px-7 font-display text-white min-h-12 text-base`,
  sun: `${BASE} border-heavy border-on-brand sun-surface px-7 font-display shadow-press min-h-12 text-base`,
  outline: `${BASE} border-line border-ink bg-panel px-5 font-display text-ink min-h-12 text-base`,
  text: `${BASE} min-h-11 px-2.5 text-sm text-soft`,
  icon: `${BASE} size-11 text-ink`,
};
const button = (look, act, label, extra = '') =>
  `<button type="button" class="${LOOKS[look]}" data-act="${act}" ${extra}>${label}</button>`;
const PILL =
  'inline-flex min-h-6.5 items-center gap-1 rounded-full border-2 px-2.5 text-xs font-extrabold';

const FRESH = {
  screen: 'queue',
  at: 0,
  live: false,
  peek: false,
  tried: false,
  reasons: false,
  filters: false,
  feed: '',
  category: '',
  problem: '',
  done: [],
  later: [],
  last: null,
  approved: 28,
  declined: 31,
  waiting: 255,
};
const JUDGING = { tried: true, peek: true, live: variant !== 'c' || wide.matches };
const PRESETS = {
  candidate: {},
  'weaker-word': { at: 5 },
  'no-controls': { at: 7 },
  trying: { live: true, tried: true },
  verdict: JUDGING,
  reasons: { ...JUDGING, reasons: true },
  undo: {
    at: 1,
    done: [0],
    approved: 29,
    waiting: 254,
    last: { at: 0, text: 'approved', before: FRESH },
  },
  filters: { filters: true, category: 'Puzzle' },
  loading: { screen: 'loading' },
  empty: { screen: 'empty', approved: 104, declined: 207, waiting: 3, later: [3, 5, 6] },
  'empty-filter': { screen: 'empty', feed: 'GamePix', category: 'Arcade', filters: true },
  error: { screen: 'error' },
  'error-save': { ...JUDGING, problem: 'save' },
  refused: { ...JUDGING, problem: 'refused' },
};

let state = { ...FRESH, ...PRESETS[win.location.hash.slice(1)] };
let stageKey = '';

const matches = (index) =>
  (!state.feed || GAMES[index].feed === state.feed) &&
  (!state.category || GAMES[index].category === state.category);
const queue = () =>
  GAMES.map((_, index) => index).filter(
    (index) => !state.done.includes(index) && !state.later.includes(index) && matches(index),
  );
const game = () => GAMES[state.at];
const esc = (text) => text.replace('&', '&amp;');
const chosenFilters = () => [state.feed, state.category].filter(Boolean).map(esc);
const colour = (one) => `--cat:${CATEGORIES[one.category]}`;
const picture = (one) =>
  `<svg class="art" style="${colour(one)}" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="640" height="360" fill="var(--cat)"/>${ART[one.art]()}</svg>`;

const target = (approved) => {
  if (approved < 40) return `${40 - approved} more to reach 40, enough to switch on`;
  if (approved < 100) return `Enough to switch on, ${100 - approved} more to reach 100`;
  return '100 reached';
};
const progress = () => {
  const { approved, declined, waiting } = state;
  return `<div class="progress"><p class="counts"><span><b>${approved}</b> approved</span><span><b>${declined}</b> turned down</span><span><b>${waiting}</b> waiting</span></p><div class="meter" aria-hidden="true"><i style="width:${Math.min(100, approved)}%"></i><s></s></div><p class="targets"><span>${target(approved)}</span><span aria-hidden="true">100</span></p></div>`;
};

const select = (name, label, options) =>
  `<label class="pick"><span class="sr-only">${label}</span><select data-filter="${name}"><option value="">All ${label}</option>${options.map((option) => `<option${state[name] === option ? ' selected' : ''}>${esc(option)}</option>`).join('')}</select>${icon('chevron', 18)}</label>`;
const selects = () =>
  `<div class="filters">${select('feed', 'Feeds', ['Playgama', 'GamePix'])}${select('category', 'Categories', Object.keys(CATEGORIES))}</div>`;
const foldedFilters = () => {
  const on = chosenFilters().join(', ');
  const open = state.filters || (variant === 'c' && wide.matches);
  return `<details class="fold"${open ? ' open' : ''}><summary>${on ? `Showing ${on}` : 'Filter the queue'}${icon('chevron', 18)}</summary>${selects()}</details>`;
};

const undoLine = () => {
  if (!state.last) return '';
  const { at, text } = state.last;
  return `<div class="undo"><p role="status">${icon('check', 18)}<span><b>${GAMES[at].title}</b> ${text}</span></p><button type="button" data-act="undo" aria-label="Undo: ${GAMES[at].title} ${text}">${icon('undo', 18)}Undo</button></div>`;
};

const problemLine = () => {
  if (!state.problem) return '';
  const { title } = game();
  const text =
    state.problem === 'save'
      ? `Couldn’t save that. ${title} is still here, so try again.`
      : `Can’t approve ${title}: the swipe feed shows only Games that play on phones held upright. Turn it down or leave it for later.`;
  return `<p class="problem" role="alert">${text}</p>`;
};

const facts = (one) =>
  `<p class="facts"><span class="cat" style="${colour(one)}">${esc(one.category)}</span><span>${one.feed}</span><span>${one.held}</span></p>`;
const rank = (one) => `<p class="rank"><b>Rank ${one.rank} of 5</b> ${RANKS[one.rank]}</p>`;
const spoken = (ok) => `<span class="sr-only">${ok ? 'Passed: ' : 'Look out: '}</span>`;
const pills = (one) =>
  `<ul class="pills" aria-label="Swipe feed checks">${one.checks.map(([ok, text]) => `<li class="${PILL} ${ok ? 'border-ink bg-sun text-on-brand' : 'border-bar bg-bar text-white'}">${icon(ok ? 'check' : 'close', 16)}${spoken(ok)}${text}</li>`).join('')}</ul>`;
const checklist = (one) =>
  `<ul class="checklist" aria-label="Swipe feed checks">${one.checks.map(([ok, text]) => `<li class="${ok ? 'ok' : 'no'}">${icon(ok ? 'check' : 'close', 18)}${spoken(ok)}${text}</li>`).join('')}</ul>`;
const foldedChecks = (one) => {
  const failed = one.checks.find(([ok]) => !ok);
  const summary = failed
    ? `${icon('close', 18)}Look out: ${failed[1]}`
    : `${icon('check', 18)}All ${one.checks.length} checks passed`;
  return `<details class="fold checks ${failed ? 'no' : 'ok'}"${wide.matches ? ' open' : ''}><summary>${summary}${icon('chevron', 18)}</summary>${checklist(one)}</details>`;
};
const how = (one) => {
  const marked = one.words.reduce(
    (text, word) =>
      text.replace(new RegExp(`\\b${word}\\b`, 'i'), (found) => `<mark>${found}</mark>`),
    one.how,
  );
  const missing = `${one.feed} sends no how-to-play text. Find out how it is controlled when you try it.`;
  return `<div class="how"><h3>How to play</h3><p>${marked || missing}</p></div>`;
};
const title = (one) => `<h2 tabindex="-1" data-title>${one.title}</h2>`;
const tryWord = () => (state.live ? 'Keep trying' : state.tried ? 'Try again' : 'Try it');
const tryButton = (look = 'sun') =>
  `<span class="small-only">${button(
    look,
    state.live ? 'keep' : 'try',
    `${icon('play')}${tryWord()}`,
    `aria-label="${tryWord()}: ${game().title}"`,
  )}</span>`;

const reasonButtons = (withCounts) =>
  `<div class="reasons">${REASONS.map(([key, label, count]) => `<button type="button" data-act="reason:${key}">${label}${withCounts ? `<span class="tally"><span class="sr-only">, used </span>${count}<span class="sr-only"> times</span></span>` : ''}</button>`).join('')}</div>`;
const approve = () =>
  state.tried
    ? button('ink', 'approve', `${icon('check')}Approve`)
    : '<p class="hint">Approve appears once you have tried it.</p>';
const down = () => button('outline', 'down', 'Turn down');
const later = () => button('text', 'later', 'Later');

const infoViews = {
  a: (one) => `${title(one)}${facts(one)}${rank(one)}${pills(one)}${how(one)}`,
  b: (one) =>
    `<div class="lead"><div>${title(one)}</div>${tryButton()}</div>${facts(one)}${rank(one)}${foldedChecks(one)}${how(one)}`,
  c: (one) =>
    `<div class="lead"><span class="thumb">${picture(one)}</span><div>${title(one)}${facts(one)}${rank(one)}</div></div>${checklist(one)}${how(one)}`,
};

const verdictViews = {
  a: () => {
    const stop = state.live
      ? button('icon', 'stop', icon('close', 22), 'aria-label="Stop the Game"')
      : '';
    return `${undoLine()}${problemLine()}${state.live ? '' : tryButton()}<div class="row">${stop}${later()}${down()}${approve()}</div>`;
  },
  b: () => {
    if (state.reasons) {
      return `<div class="ask"><h3 tabindex="-1" data-ask>Why turn it down?</h3>${button('icon', 'close', icon('close', 22), 'aria-label="Back to the verdict"')}</div>${reasonButtons(false)}`;
    }
    return `${problemLine()}<div class="row">${later()}${down()}${approve()}</div>`;
  },
  c: () =>
    `${problemLine()}<div class="row">${state.tried ? `${approve()}${tryButton('outline')}` : `${tryButton()}${approve()}`}${later()}</div><h3>Or turn it down with one press</h3>${reasonButtons(wide.matches)}`,
};

const queueRow = (index) => {
  const one = GAMES[index];
  return `<li><button type="button" data-act="jump:${index}"${index === state.at ? ' aria-current="true"' : ''}><span class="thumb">${picture(one)}</span><span class="who"><b>${one.title}</b><span>Rank ${one.rank}, ${esc(one.category)}</span></span></button></li>`;
};
const rail = () =>
  `${undoLine()}<h3>Best first</h3><ol class="no-scrollbar">${queue().map(queueRow).join('')}</ol>`;

const topViews = {
  a: () => `<h1>Swipe review</h1>${progress()}${selects()}`,
  b: () =>
    `<div class="float"><a href="#" class="${LOOKS.icon}" aria-label="Back to the admin panel">${icon('back', 22)}</a><h1>Swipe review</h1>${progress()}</div>${foldedFilters()}${undoLine()}`,
  c: () => `<h1>Swipe review</h1>${progress()}${foldedFilters()}`,
};

const message = (heading, text, actions) =>
  `<div class="message"><h2 tabindex="-1" data-title>${heading}</h2><p>${text}</p><div class="row">${actions}</div></div>`;
const screens = {
  loading: () =>
    '<div class="skeleton" aria-busy="true"><span class="sr-only">Loading</span><i></i><i></i><i></i></div>',
  error: () =>
    message(
      'Couldn’t reach the server',
      'Check your connection, then try again. Verdicts you already gave are saved.',
      button('outline', 'retry', 'Try again'),
    ),
  empty: () => {
    const chosen = chosenFilters();
    if (chosen.length) {
      return message(
        'No candidates match',
        `Nothing is waiting in ${chosen.join(' and ')}. The rest of the queue is still there.`,
        button('outline', 'clear', 'Show the whole queue'),
      );
    }
    const left = state.later.length;
    return message(
      'That’s the whole queue',
      left
        ? `You chose Later for ${left}. Every other candidate has a verdict, and the next Feed sync may add new ones.`
        : 'Every candidate has a verdict. The next Feed sync may add new ones.',
      `<a href="#" class="${LOOKS.outline}">See approved Games</a>${left ? button('outline', 'again', `Review the ${left} left`) : ''}`,
    );
  },
};

const region = (name) => doc.querySelector(`[data-r="${name}"]`);

const stageViews = {
  live: (one) =>
    `<iframe src="sample-game.html" title="Play ${one.title}" sandbox="allow-scripts allow-same-origin allow-popups allow-forms" allow="fullscreen; autoplay; gamepad"></iframe>`,
  poster: (one) =>
    `<div class="poster"><div class="blur">${picture(one)}</div>${picture(one)}<button type="button" class="${BASE} disc border-heavy border-on-brand sun-surface font-display shadow-press" data-act="try" aria-label="${tryWord()}: ${one.title}">${icon('play', 34)}${tryWord()}</button></div>`,
};
const drawStage = () => {
  const view = state.live ? 'live' : 'poster';
  const key = state.screen === 'queue' ? `${state.at}:${view}:${state.tried}` : '';
  if (key === stageKey) return;
  stageKey = key;
  region('stage').innerHTML = key ? stageViews[view](game()) : '';
};

const bars = {
  a: () => '',
  b: () => button('icon', 'peek', icon('menu'), 'aria-label="Show the verdict"'),
  c: () => `<b>${game().title}</b>${button('ink', 'stop', 'Done trying')}`,
};

const render = () => {
  const queued = state.screen === 'queue';
  const known = queued || state.screen === 'empty';
  const main = doc.querySelector('main');
  main.dataset.screen = state.screen;
  main.toggleAttribute('data-live', queued && state.live);
  main.toggleAttribute('data-peek', state.peek);
  main.toggleAttribute('data-tried', queued && state.tried);
  region('top').innerHTML = known ? topViews[variant]() : '<h1>Swipe review</h1>';
  region('rail').innerHTML = queued && variant === 'c' ? rail() : '';
  region('info').innerHTML = queued ? infoViews[variant](game()) : screens[state.screen]();
  region('verdict').innerHTML = queued ? verdictViews[variant]() : '';
  region('bar').innerHTML = queued && state.live ? bars[variant]() : '';
  drawStage();
  const sheet = doc.querySelector('dialog');
  const open = variant === 'a' && state.reasons;
  if (open && !sheet.open) {
    sheet.showModal();
    sheet.querySelector('.reasons button').focus({ preventScroll: true });
  }
  if (!open && sheet.open) sheet.close();
  const current = doc.querySelector('ol [aria-current]');
  if (current) {
    const list = current.closest('ol');
    const [box, row] = [list.getBoundingClientRect(), current.getBoundingClientRect()];
    list.scrollBy(Math.max(0, row.right + 16 - box.right), Math.max(0, row.bottom - box.bottom));
  }
};

const advance = () => {
  const [next] = queue();
  Object.assign(state, {
    live: false,
    peek: false,
    tried: false,
    reasons: false,
    problem: '',
    screen: next === undefined ? 'empty' : 'queue',
    at: next ?? state.at,
  });
  if (next === undefined && !chosenFilters().length) state.waiting = state.later.length;
};

const judge = (text, counts) => {
  const before = { ...state, live: false, peek: false, reasons: false, problem: '', last: null };
  const { at } = state;
  Object.assign(state, counts, { done: [...state.done, at], waiting: state.waiting - 1 });
  advance();
  state.last = { at, text, before };
};

const ACTIONS = {
  try: () => Object.assign(state, { live: true, tried: true, peek: false, problem: '' }),
  keep: () => Object.assign(state, { peek: false }),
  peek: () => Object.assign(state, { peek: true }),
  stop: () => Object.assign(state, { live: false, peek: false }),
  approve: () => judge('approved', { approved: state.approved + 1 }),
  down: () => Object.assign(state, { reasons: true }),
  close: () => Object.assign(state, { reasons: false }),
  reason: (key) => {
    const [, label] = REASONS.find(([reason]) => reason === key);
    judge(`turned down: ${label.toLowerCase()}`, { declined: state.declined + 1 });
  },
  later: () => {
    state.later = [...state.later, state.at];
    state.last = null;
    advance();
  },
  undo: () => {
    state = { ...state.last.before };
  },
  jump: (index) =>
    Object.assign(state, { at: Number(index), live: false, tried: false, problem: '' }),
  clear: () => {
    Object.assign(state, { feed: '', category: '', filters: false });
    advance();
  },
  again: () => Object.assign(state, { at: state.later[0], later: [], screen: 'queue' }),
  retry: () => {
    state = { ...FRESH };
  },
};
const FOCUS = {
  try: '[data-act="peek"], [data-act="stop"]',
  keep: '[data-act="peek"], [data-act="stop"]',
  peek: '[data-act="keep"], [data-act="approve"]',
  stop: '[data-act="approve"]',
  down: '[data-ask], dialog [data-act^="reason"]',
  close: '[data-act="down"]',
};

const act = (name, value) => {
  ACTIONS[name](value);
  render();
  [...doc.querySelectorAll(FOCUS[name] ?? '[data-title]')]
    .find((element) => element.getClientRects().length > 0)
    ?.focus({ preventScroll: true });
};

const nav = ['Reports', 'Chat reports', 'Games', 'Swipe review', 'Analytics']
  .map(
    (label) =>
      `<a href="#" class="${LOOKS.text}"${label === 'Swipe review' ? ' aria-current="page"' : ''}>${label}</a>`,
  )
  .join('');
const header = `<header class="admin-head"><span class="font-display text-display-md font-bold lowercase">Playnest</span><span class="tag bg-bar text-xs font-extrabold text-white uppercase">Admin</span><nav aria-label="Admin" class="no-scrollbar">${nav}</nav><button type="button" class="${LOOKS.text} out">Sign out</button></header>`;
const sheetMarkup = `<dialog aria-labelledby="sheet-title"><div class="ask"><h2 id="sheet-title" class="text-display-md">Why turn it down?</h2>${button('icon', 'close', icon('close', 22), 'aria-label="Close"')}</div><p class="hint">One press saves it and brings the next Game.</p>${reasonButtons(false)}</dialog>`;
const bare = win.self !== win.top || new URLSearchParams(win.location.search).has('bare');
const picker = bare
  ? ''
  : `<details class="mock"><summary>States</summary><nav aria-label="Mock-up states">${Object.keys(
      PRESETS,
    )
      .map((name) => `<a href="#${name}">${name}</a>`)
      .join('')}<a href="index.html">All variants</a></nav></details>`;

doc.body.innerHTML = `${header}<main><section data-r="top"></section><section data-r="rail"></section><div data-r="stage"></div><div data-r="bar"></div><div class="panel"><section data-r="info"></section><section data-r="verdict" aria-label="Your verdict"></section></div></main>${sheetMarkup}${picker}`;

doc.addEventListener('click', (event) => {
  const pressed = event.target.closest('a[href="#"], [data-act]');
  if (!pressed) return;
  if (!pressed.dataset.act) {
    event.preventDefault();
    return;
  }
  act(...pressed.dataset.act.split(':'));
});
doc.addEventListener('change', (event) => {
  const { filter } = event.target.dataset;
  if (!filter) return;
  Object.assign(state, { [filter]: event.target.value, filters: true });
  advance();
  render();
  doc.querySelector(`[data-filter="${filter}"]`)?.focus();
});
doc.querySelector('dialog').addEventListener('close', () => {
  if (state.reasons) act('close');
});
wide.addEventListener('change', render);
win.addEventListener('hashchange', () => win.location.reload());
render();

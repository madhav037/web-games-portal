const STATES = [
  ['suggested', 'Game page: suggested, not reviewed'],
  ['approved', 'Game page: in the swipe feed'],
  ['declined', 'Game page: turned down'],
  ['not-ready', 'Game page: landscape-only (refused)'],
  ['list', 'Games list: Swipe filters and marker'],
];

const win = globalThis;
const doc = win.document;
const ART = '../canvas/assets/';
const variant = doc.documentElement.dataset.variant;
const state = STATES.some(([key]) => key === win.location.hash.slice(1))
  ? win.location.hash.slice(1)
  : 'suggested';

const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  duo: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M11 20c0-3 2.2-5 5-5s5 2 5 5"/>',
  swipe:
    '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M12 15V8M9.5 10.5L12 8l2.5 2.5"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  open: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
};
const icon = (name, size = 18) =>
  `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${PATHS[name]}</svg>`;

const ready = state !== 'not-ready';
const game = ready
  ? {
      title: 'Find the Frog',
      slug: 'find-the-frog',
      feed: 'Playgama',
      art: '91739e962a86a791f606673343ed8699',
    }
  : {
      title: 'Tank Duel',
      slug: 'tank-duel',
      feed: 'Playgama',
      art: '0662d6d5b3e7f5f0f8481614cd74ac52',
    };
const reasons = ready
  ? [
      [true, 'Plays on phones'],
      [true, 'Portrait'],
      [true, 'Tag: clicker'],
      [true, 'How to play says "tap"'],
      [true, 'No swipe, drag, joystick or keyboard words'],
    ]
  : [
      [true, 'Plays on phones'],
      [false, 'Landscape only'],
      [false, 'How to play says "arrow keys"'],
    ];
const reviewed = { suggested: null, approved: true, declined: false, 'not-ready': null }[state];

const abar = (current) =>
  `<header class="abar"><span class="wordmark">playnest</span><span class="atag">Admin</span><nav class="anav" aria-label="Admin"><a href="#">${icon('flag')}Reports <span class="count">3</span></a><a href="#list"${current === 'games' ? ' aria-current="page"' : ''}>${icon('grid')}Games</a></nav><button class="text-link out">Sign out</button></header>`;

const refusal = `<p class="err" role="alert" style="margin-top:8px">${icon('alert')}Can't add Tank Duel: it is landscape-only, and the feed shows Games held upright.</p>`;
const savedLine = (text) => `<p role="status" class="small" style="margin-top:8px">${text}</p>`;
const when = 'by you · 19 Dec, 16:40';

const reasonChips = () =>
  `<ul class="meta-line" style="list-style:none;padding:0;margin:8px 0 0" aria-label="Why it was suggested">${reasons
    .map(
      ([ok, text]) =>
        `<li class="pill ${ok ? 'flag' : 'hidden'}">${icon(ok ? 'check' : 'x', 14)}${text}</li>`,
    )
    .join('')}</ul>`;

const reasonChecklist = () =>
  `<ul style="list-style:none;padding:0;margin:10px 0 0;display:grid;gap:6px" aria-label="Swipe feed checks">${reasons
    .map(
      ([ok, text]) =>
        `<li style="display:flex;gap:8px;align-items:center;font-weight:700"><span style="color:var(--color-${ok ? 'safe' : 'tomato'})">${icon(ok ? 'check' : 'x', 18)}</span>${text}</li>`,
    )
    .join('')}</ul>`;

const statusTag = () => {
  if (reviewed === true)
    return `<span class="pill active">${icon('check', 14)}In swipe feed</span><span class="why">Approved ${when}</span>`;
  if (reviewed === false)
    return `<span class="pill hidden">Turned down</span><span class="why">Turned down ${when}</span>`;
  if (!ready) return `<span class="pill flag">Not suggested, not reviewed</span>`;
  return `<span class="pill flag">${icon('swipe', 14)}Suggested, not reviewed</span>`;
};

const swipeA = () => {
  const buttons =
    reviewed === true
      ? `<button class="btn btn-outline btn-sm">Turn down</button>`
      : reviewed === false
        ? `<button class="btn btn-ink btn-sm">${icon('check')}Approve</button>`
        : `<button class="btn btn-ink btn-sm">${icon('check')}Approve</button><button class="btn btn-outline btn-sm">Turn down</button>`;
  return `<div class="switch-row" style="display:block"><p style="font-weight:800">Swipe feed</p><p class="small soft" style="font-weight:600">Try it on a phone first. Only tap-only Games held upright belong in the feed. Feed syncs keep your choice.</p><div class="meta-line" style="margin-top:8px">${statusTag()}</div>${reasonChips()}<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">${buttons}</div>${state === 'not-ready' ? refusal : ''}${state === 'approved' ? savedLine('Saved. Players see it within minutes once the feed is on.') : ''}</div>`;
};

const swipeB = () => {
  const on = reviewed === true;
  const hint =
    reviewed === false
      ? `Turned down ${when}. Switch on to approve.`
      : reviewed === true
        ? `Approved ${when}.`
        : ready
          ? 'Suggested by the Feed sync, not reviewed yet.'
          : 'Not suggested by the Feed sync, not reviewed yet.';
  return `<div class="switch-row"><div><p style="font-weight:800">Swipe feed ${reviewed === null && ready ? '<span class="pill flag" style="margin-left:4px">Suggested</span>' : ''}</p><p class="small soft" style="font-weight:600">${hint}</p><p class="small soft" style="font-weight:600">Why: ${reasons.map(([ok, t]) => (ok ? t : `<b style="color:var(--color-ink)">not ${t.toLowerCase()}</b>`)).join(' · ')}</p></div><button class="switch" role="switch" aria-checked="${on}" aria-label="Swipe feed"></button></div>${reviewed === null ? `<p style="margin-top:4px"><button class="text-link">Turn down without approving</button></p>` : ''}${state === 'not-ready' ? refusal : ''}${state === 'approved' ? savedLine('Saved. Players see it within minutes once the feed is on.') : ''}`;
};

const swipeC = () => {
  const approve = ready
    ? `<button class="btn btn-ink btn-sm"${reviewed === true ? ' disabled' : ''}>${icon('check')}Approve</button>`
    : `<button class="btn btn-ink btn-sm" disabled aria-describedby="nr">${icon('check')}Approve</button>`;
  const decline = `<button class="btn btn-outline btn-sm"${reviewed === false ? ' disabled' : ''}>Turn down</button>`;
  return `<section class="card sec"><h2>${icon('swipe', 22)} Swipe feed</h2><div class="meta-line">${statusTag()}</div><p class="soft" style="margin-top:8px">Checks from the Feed's data. Try the Game on a phone before you approve it.</p>${reasonChecklist()}<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">${approve}${decline}</div>${ready ? '' : `<p class="err" id="nr" style="margin-top:8px">${icon('alert')}Landscape-only Games can't join the feed.</p>`}${state === 'approved' ? savedLine('Saved. Players see it within minutes once the feed is on.') : ''}</section>`;
};

const gamePage = () => {
  const where = `<div class="switch-row"><div><p style="font-weight:800">Featured</p><p class="small soft" style="font-weight:600">In the home page's featured row.</p></div><button class="switch" role="switch" aria-checked="false" aria-label="Featured"></button></div><div class="switch-row"><div><p style="font-weight:800">Same-screen 2-player</p><p class="small soft" style="font-weight:600">Listed on /two-player and the home panel. Feed syncs keep your choice.</p></div><button class="switch" role="switch" aria-checked="false" aria-label="Same-screen 2-player"></button></div>`;
  const swipeInWhere = variant === 'a' ? swipeA() : variant === 'b' ? swipeB() : '';
  return `<div class="page">${abar('games')}<main style="max-width:960px"><a class="back" href="#list">${icon('back')}Games</a><div class="head-row" style="margin-bottom:16px"><img class="thumb lg" src="${ART}${game.art}.webp" alt=""><div class="stack" style="gap:6px"><h1>${game.title}</h1><p class="slug">${game.slug} · ${game.feed}</p><a class="ext" href="#">View public page ${icon('open', 14)}</a></div></div><div class="stack" style="gap:16px"><section class="card sec"><h2>Status</h2><span class="meta-line"><span class="pill active">${icon('check', 14)}Active</span><span class="why">On the site</span></span></section><section class="card sec"><h2>Where it shows</h2>${where}${swipeInWhere ? `<div style="border-top:1px solid var(--color-skeleton)">${swipeInWhere}</div>` : ''}</section>${variant === 'c' ? swipeC() : ''}</div></main></div>`;
};

const ROWS = [
  ['find-the-frog', 'Find the Frog', '91739e962a86a791f606673343ed8699', 'suggested'],
  ['chess-online', 'Chess Online', '93c9a5318440763158b7121563091292', 'suggested'],
  ['bubble-pop', 'Bubble Pop', 'e8b7be3295aa788f5a3bfdb1e06bb148', 'suggested'],
  ['hexa-merge', 'Hexa Merge', 'f0cd2959e1403dbb3e3290e972e8bf58', 'suggested'],
];

const marker = (kind) => {
  if (variant === 'a')
    return kind === 'approved'
      ? `<span class="pill flag" title="In swipe feed">${icon('swipe', 14)}Swipe</span>`
      : `<span class="pill flag" title="Swipe: suggested" style="background:none;border-style:dashed">${icon('swipe', 14)}Suggested</span>`;
  if (variant === 'b')
    return `<span class="pill flag" title="${kind === 'approved' ? 'In swipe feed' : 'Swipe: suggested'}">${kind === 'approved' ? 'SW' : 'SW?'}</span>`;
  return `<span title="${kind === 'approved' ? 'In swipe feed' : 'Swipe: suggested'}" style="display:inline-flex;align-items:center;gap:4px;font:800 .8125rem/1 var(--font-sans)">${icon('swipe', 16)}${kind === 'approved' ? 'In feed' : 'Review'}</span>`;
};

const listPage = () => {
  const filters = `<div class="filters" role="search"><input class="input q" type="search" placeholder="Search title or slug" aria-label="Search by title or slug"><div class="seg sm" role="group" aria-label="Status"><button aria-pressed="true">All</button><button aria-pressed="false">Active</button><button aria-pressed="false">Hidden</button><button aria-pressed="false">Broken</button></div><button class="toggle-chip" aria-pressed="false">${icon('star', 16)}Featured</button><button class="toggle-chip" aria-pressed="false">${icon('duo', 16)}Same-screen 2-player</button>${
    variant === 'b'
      ? `<div class="seg sm" role="group" aria-label="Swipe feed"><button aria-pressed="false">Swipe: any</button><button aria-pressed="true">Suggested</button><button aria-pressed="false">In feed</button><button aria-pressed="false">Turned down</button></div>`
      : `<button class="toggle-chip" aria-pressed="true">${icon('swipe', 16)}Swipe: suggested <span class="count">38</span></button><button class="toggle-chip" aria-pressed="false">${icon('swipe', 16)}In swipe feed</button>`
  }</div>`;
  const rows = ROWS.map(
    ([slug, title, art, kind]) =>
      `<tr><td><img class="thumb" src="${ART}${art}.webp" alt=""></td><td><a class="t" href="#suggested">${title}</a><div class="slug">${slug}</div></td><td><span class="meta-line"><span class="pill active">${icon('check', 14)}Active</span>${marker(kind)}</span></td><td class="why">Portrait · phones</td><td>19 Dec</td></tr>`,
  ).join('');
  const table = `<div class="desk-only"><table class="tbl"><thead><tr><th><span class="sr-only">Thumbnail</span></th><th>Game</th><th>Status</th><th>Why suggested</th><th>Updated</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const phoneRows = `<div class="phone-only">${ROWS.map(([, title, art, kind]) => `<a class="arow" href="#suggested"><img class="thumb" src="${ART}${art}.webp" alt=""><span class="body"><span class="t">${title}</span><span class="meta-line"><span class="pill active">${icon('check', 14)}Active</span>${marker(kind)}</span></span></a>`).join('')}</div>`;
  return `<div class="page">${abar('games')}<main><h1 style="margin-bottom:12px">Games</h1>${filters}<p class="small soft" style="margin-bottom:8px">38 Games suggested for the swipe feed, not reviewed yet</p>${table}${phoneRows}</main></div>`;
};

const picker = () =>
  `<details style="position:fixed;left:8px;bottom:8px;z-index:9" class="states-pick"><summary class="btn btn-ink btn-sm">States</summary><div class="card" style="display:grid;gap:4px;margin-top:6px;padding:10px">${STATES.map(([k, l]) => `<a href="#${k}">${l}</a>`).join('')}<a href="index.html">All variants</a></div></details>`;

const bare = win.self !== win.top || new URLSearchParams(win.location.search).has('bare');
doc.body.innerHTML = (state === 'list' ? listPage() : gamePage()) + (bare ? '' : picker());
win.addEventListener('hashchange', () => win.location.reload());

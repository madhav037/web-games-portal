const win = globalThis;
const doc = win.document;
const variant = doc.documentElement.dataset.variant;
const STATES =
  variant === 'b'
    ? [
        ['list', 'Blocked players'],
        ['open', 'List open'],
        ['unblocked', 'After Unblock'],
        ['empty', 'Empty'],
      ]
    : [
        ['list', 'Blocked players'],
        ['unblocked', 'After Unblock'],
        ['empty', 'Empty'],
      ];
const state = STATES.some(([key]) => key === win.location.hash.slice(1))
  ? win.location.hash.slice(1)
  : 'list';

const PATHS = {
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  lib: '<path d="M5 4v16M9 4v16M13 5l4 15"/>',
};
const icon = (name, size = 20) =>
  `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${PATHS[name]}</svg>`;

const all = ['Leo', 'Rex_22', 'Sam'];
const names = state === 'empty' ? [] : state === 'unblocked' ? all.slice(1) : all;
const what =
  '<p class="soft">You don\u2019t see their messages in any room, and they don\u2019t see yours. They aren\u2019t told.</p>';
const emptyLine =
  '<p class="soft">You haven\u2019t blocked anyone. You can block someone from the member list in a friend room.</p>';
const list = () =>
  `<ul class="blocked-list">${names.map((n) => `<li><span class="n">${n}</span><button class="btn btn-outline btn-sm" aria-label="Unblock ${n}">Unblock</button></li>`).join('')}</ul>`;

const blockedCard = () => {
  const title = '<h2 class="display" style="font-size:var(--text-display-sm)">Blocked players</h2>';
  if (variant === 'a')
    return `<div class="card stack">${title}${names.length ? what + list() : emptyLine}</div>`;
  if (variant === 'b') {
    const count = names.length
      ? `<span class="soft">${names.length}</span>`
      : '<span class="soft">None</span>';
    return `<div class="card" style="padding-block:8px"><button class="setting-row" aria-haspopup="dialog"${names.length ? '' : ' disabled'}>${icon('block')}<span class="n">Blocked players</span>${count}${names.length ? icon('next', 18) : ''}</button></div>`;
  }
  const chips = `<div class="name-chips">${names.map((n) => `<button aria-label="Unblock ${n}">${n}${icon('x', 18)}</button>`).join('')}</div>`;
  return `<div class="card stack">${title}${names.length ? `${what}${chips}<p class="small soft">Tap a name to unblock.</p>` : emptyLine}</div>`;
};

const sheet = () =>
  variant === 'b' && state === 'open'
    ? `<div class="scrim"><div class="sheet stack" role="dialog" aria-modal="true" aria-labelledby="bl-t"><button class="icon-btn close" aria-label="Close">${icon('x')}</button><p class="title-md" id="bl-t">Blocked players</p>${what}${list()}</div></div>`
    : '';
const toast = state === 'unblocked' ? '<p class="toast" role="status">Leo unblocked.</p>' : '';

const NOTES = {
  a: '<b>A \u00b7 Card.</b> A "Blocked players" card between Sign out and Delete account, listing every blocked chat name with its own Unblock button and one line on what a block does. Unblock acts at once with no confirm: it is easy to undo from any room\u2019s member list.',
  b: '<b>B \u00b7 Settings row.</b> One row with the count; it opens a Sheet with the list and the Unblock buttons. The page stays short for the many Players who never block anyone.',
  c: '<b>C \u00b7 Name chips.</b> Each blocked chat name is a chip with an \u00d7; tapping it unblocks. Compact, but the action is only an icon, so each chip carries the label "Unblock Leo".',
};

const tab = (name, label, current) =>
  `<a href="#"${current ? ' aria-current="page"' : ''}>${icon(name, 22)}${label}</a>`;

doc.body.className = win.self !== win.top ? 'embed' : '';
doc.body.innerHTML = `<nav class="state-bar" aria-label="States">${STATES.map(([key, label]) => `<a href="#${key}"${key === state ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</nav>
<div class="page"><header class="site-head"><span class="wordmark">playnest</span><div class="acts"><a class="avatar" href="#" aria-label="Your account">S</a></div></header>
<main style="max-width:640px"><h1 class="display title-xl" style="margin:8px 0 16px">Account</h1><div class="stack">
<div class="card" style="display:flex;gap:14px;align-items:center"><span class="avatar" aria-hidden="true">S</span><div><p class="small soft">Signed in as</p><p style="font-weight:800">sam@example.com</p></div></div>
<div class="card stack"><h2 class="display" style="font-size:var(--text-display-sm)">Sign out</h2><p class="soft">Signing out clears Recently played on this device, so the next person doesn\u2019t see your games.</p><div style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn btn-outline">${icon('out')}Sign out</button></div></div>
${blockedCard()}
<div class="card stack" style="border-color:var(--color-tomato)"><h2 class="display" style="font-size:var(--text-display-sm)">Delete account</h2><p class="soft">Erases your email, Favorites, Recently played, Ratings and blocks at once.</p><button class="btn btn-outline" style="justify-self:start">Delete account\u2026</button></div>
</div><p class="note" style="margin-top:24px">${NOTES[variant]}</p></main></div>
<nav class="tabbar" aria-label="Main">${tab('home', 'Home')}${tab('grid', 'Browse')}${tab('search', 'Search')}${tab('lib', 'Library', true)}</nav>${sheet()}${toast}`;
win.addEventListener('hashchange', () => win.location.reload());

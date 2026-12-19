const win = globalThis;
const variant = win.document.documentElement.dataset.variant;
const icon = win.kitIcon;
const STATES = [
  ['list', 'Friends'],
  ['invite', 'Room invite'],
  ['menu', 'Row actions'],
  ['remove', 'Remove confirm'],
  ['block', 'Block confirm'],
  ['add', 'Add a friend'],
  ['copied', 'Link copied'],
  ['name', 'Chat-name prompt'],
  ['paused', 'Chat paused'],
  ['off', 'Activity off'],
  ['empty', 'Empty'],
  ['account', 'Entry points'],
];
const state = win.kitState(STATES, 'list');
const empty = state === 'empty';
const paused = state === 'paused';
const friends = empty ? [] : win.KIT_FRIENDS;
const links = empty
  ? []
  : [
      { code: 'k7m2q9xd', made: 'Made today', until: 'Works until Sat 26 Dec' },
      { code: 'p4wz8c3n', made: 'Made Thu 17 Dec', until: 'Works until Thu 24 Dec' },
    ];
const LINK = 'playnest.com/f/k7m2q9xd';
const contact = '<a class="text-link" href="#">Contact us</a>';

const addBtn = (cls = 'btn btn-ink') =>
  `<button class="${cls}"${paused ? ' disabled aria-describedby="paused-line"' : ''}>${icon('plus')}Add a friend</button>`;

const pausedBanner = paused
  ? `<div class="banner" id="paused-line" role="status">${icon('clock')}<div><p>Chat is paused until Tue 22 Dec, 14:00.</p><p class="small soft">Until then you can\u2019t add friends or invite them into rooms, and room invites don\u2019t reach you. Your friends stay here and every game still plays. Questions? ${contact}</p></div></div>`
  : '';

const inviteCard = () => {
  if (state !== 'invite') return '';
  if (variant === 'c')
    return `<div class="inv-line" role="status">${icon('friends')}<p class="t">Mia invited you to play Color by Number <span class="hint">\u00b7 2 min ago</span></p><div class="row"><a class="btn btn-ink btn-sm" href="#">Join</a><button class="btn btn-text btn-sm">Dismiss</button></div></div>`;
  return `<section class="invite-card" aria-label="Room invite" role="status"><p class="t">Mia invited you to play Color by Number</p><p class="small">2 min ago. It goes away by itself after 10 minutes.</p><div class="row"><a class="btn btn-ink btn-sm" href="#">Join</a><button class="btn btn-outline btn-sm">Dismiss</button></div></section>`;
};

const confirmFor = (f) => {
  if (f.n !== 'Leo') return '';
  if (state === 'remove')
    return `<div class="confirm" role="group" aria-label="Remove Leo"><span>Remove Leo from your friends? You\u2019ll both leave each other\u2019s list. To be friends again, one of you sends a new link.</span><div class="row"><button class="btn btn-ink btn-sm">Remove</button><button class="btn btn-outline btn-sm">Cancel</button></div></div>`;
  if (state === 'block')
    return `<div class="confirm" role="group" aria-label="Block Leo"><span>Block Leo? This ends the friendship. Neither of you sees the other\u2019s messages in any room, and Leo\u2019s links and invites stop. Leo isn\u2019t told; for Leo it looks like a removal.</span><div class="row"><button class="btn btn-ink btn-sm">Block Leo</button><button class="btn btn-outline btn-sm">Cancel</button></div></div>`;
  return '';
};

const avatar = (f) => `<span class="avatar sm quiet" aria-hidden="true">${f.n[0]}</span>`;
const whoBlock = (f) =>
  `<span class="who"><span class="n">${f.n}</span>${win.kitPresence(f)}</span>`;

const rowA = (f) => {
  const open = f.n === 'Leo' && state === 'menu';
  const menu = open
    ? `<div class="menu-pop" role="menu"><button role="menuitem">${icon('minus', 18)}Remove Leo</button><button role="menuitem">${icon('block', 18)}Block Leo</button></div>`
    : '';
  return `<li>${avatar(f)}${whoBlock(f)}<button class="icon-btn" aria-label="Options for ${f.n}" aria-haspopup="menu" aria-expanded="${open}">${icon('more')}</button>${menu}${confirmFor(f)}</li>`;
};
const rowB = (f) => {
  const open = f.n === 'Leo' && ['menu', 'remove', 'block'].includes(state);
  const acts =
    open && !confirmFor(f)
      ? `<div class="acts full"><button class="btn btn-outline mini">${icon('minus', 18)}Remove</button><button class="btn btn-outline mini">${icon('block', 18)}Block</button></div><p class="hint" style="flex-basis:100%">Remove takes you off each other\u2019s list. Block also hides each other\u2019s messages in every room. Leo isn\u2019t told either way.</p>`
      : '';
  return `<li${open ? ' class="open"' : ''}><button class="row-btn" aria-expanded="${open}">${avatar(f)}${whoBlock(f)}${icon(open ? 'x' : 'next', 18)}</button>${acts}${confirmFor(f)}</li>`;
};
const rowC = (f) =>
  `<li>${avatar(f)}${whoBlock(f)}<div class="acts"><button class="btn btn-outline mini" aria-label="Remove ${f.n}">Remove</button><button class="btn btn-outline mini" aria-label="Block ${f.n}">Block</button></div>${confirmFor(f)}</li>`;
const row = { a: rowA, b: rowB, c: rowC }[variant];

const emptyBlock = `<div class="empty">${icon('friends', 40)}<p class="display" style="font-size:var(--text-display-sm)">No friends here yet</p><p class="soft" style="max-width:38ch">Send a friend link to someone you play with. Only the person you send it to can use it, and nobody can find you by searching.</p>${variant === 'c' ? '' : addBtn('btn btn-outline')}</div>`;

const friendList = () => {
  if (!friends.length) return emptyBlock;
  if (variant !== 'c') return `<ul class="friend-list">${friends.map(row).join('')}</ul>`;
  const groups = [
    ['Playing now', friends.filter((f) => ['in-room', 'playing'].includes(f.p))],
    ['Online', friends.filter((f) => f.p === 'online')],
    ['Everyone else', friends.filter((f) => f.p === 'none')],
  ].filter(([, list]) => list.length);
  return groups
    .map(
      ([h, list]) =>
        `<h2 class="group-h">${h}<span class="soft">${list.length}</span></h2><ul class="friend-list">${list.map(row).join('')}</ul>`,
    )
    .join('');
};

const linkActions = () => {
  const copied =
    state === 'copied'
      ? `<span class="copied" role="status">${icon('check', 18)}Link copied</span>`
      : '';
  return `<div class="link-line"><span>${LINK}</span><button class="btn btn-ink btn-sm">${icon('share', 18)}Share</button></div><div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><button class="btn btn-outline btn-sm">${icon('copy', 18)}Copy link</button>${copied}</div>`;
};
const linkRules =
  '<p class="hint">Send it to one friend. It works once and stops after 7 days. Anyone who opens it sees your chat name, so send it only to someone you know.</p>';

const openLinks = () => {
  if (!links.length) return '';
  const items = links
    .map(
      (l) =>
        `<li><span class="code"><b>playnest.com/f/${l.code}</b><span class="hint">${l.made} \u00b7 ${l.until}</span></span><button class="btn btn-outline mini" aria-label="Cancel link ${l.code}">Cancel</button></li>`,
    )
    .join('');
  return `<h2 class="display" style="font-size:var(--text-display-sm)">Links waiting to be opened</h2><p class="hint">Cancel one you sent to the wrong chat; it stops working at once.</p><ul class="open-links">${items}</ul>`;
};

const activity = () => {
  const on = state !== 'off';
  const line = on
    ? 'Friends see when you\u2019re online, playing a game or in a room. Never when you were last on.'
    : 'Friends don\u2019t see when you\u2019re on or what you play. You still see theirs.';
  return `<div class="switch-row"><div><p style="font:700 1.0625rem/1.2 var(--font-display)" id="act-l">Show my activity to friends</p><p class="hint" id="act-h">${line}</p></div><button class="switch" role="switch" aria-checked="${on}" aria-labelledby="act-l" aria-describedby="act-h"></button></div>`;
};

const nameSheet = () =>
  `<div class="scrim"><div class="sheet stack" role="dialog" aria-modal="true" aria-labelledby="nm-t"><button class="icon-btn close" aria-label="Close">${icon('x')}</button><p class="title-md" id="nm-t">Pick a chat name</p><p class="soft">Friends see this name, never your email. You can change it later.</p><label class="label" for="cn">Chat name</label><input id="cn" class="input" maxlength="20" value="Sam" aria-describedby="cn-h"><p id="cn-h" class="hint">2 to 20 letters, numbers, spaces, - or _</p><div style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn btn-ink">Save and make link</button><button class="btn btn-outline">Cancel</button></div></div></div>`;

const addSheet = () =>
  `<div class="scrim"><div class="sheet stack" role="dialog" aria-modal="true" aria-labelledby="add-t"><button class="icon-btn close" aria-label="Close">${icon('x')}</button><p class="title-md" id="add-t">Your friend link</p>${linkActions()}${linkRules}</div></div>`;

const sheets = () => {
  if (state === 'name') return nameSheet();
  if (variant === 'a' && ['add', 'copied'].includes(state)) return addSheet();
  return '';
};
const toast =
  variant === 'a' && state === 'copied' ? '<p class="toast" role="status">Link copied</p>' : '';

const NOTES = {
  a: '<b>A \u00b7 One column.</b> Room invites sit on top as sun cards, then the list (in a room, playing and online first) with a \u22ef menu per Friend for Remove and Block, each with one inline confirm. Open links and the activity switch follow as their own cards. Add a friend opens a Sheet with the link, Share (phones, the system share sheet) and Copy link.',
  b: '<b>B \u00b7 List and side card.</b> Desktop: the list on the left, a sticky card on the right with Add a friend (the link appears inside the card) and the open links. Phone: that card comes first. Tapping a Friend opens their row with Remove and Block and one line on each, then the inline confirm.',
  c: '<b>C \u00b7 Grouped by Presence.</b> Friends sit under "Playing now", "Online" and "Everyone else", each with its real count. Remove and Block are small buttons on every row. Room invites are slim lines at the top; the link appears right under the heading. The activity switch sits at the top.',
};

const header = () => {
  if (variant === 'c')
    return `<div class="head-acts"><h1 class="display title-xl">Friends</h1>${addBtn()}</div>${['add', 'copied'].includes(state) ? `<div class="card stack" style="margin-bottom:16px">${linkActions()}${linkRules}</div>` : ''}<div class="card" style="padding-block:6px;margin-bottom:12px">${activity()}</div>`;
  if (variant === 'b') return '<h1 class="display title-xl" style="margin:8px 0 16px">Friends</h1>';
  return `<div class="head-acts"><h1 class="display title-xl">Friends</h1>${addBtn()}</div>`;
};

const body = () => {
  if (state === 'account') return accountPage();
  if (variant === 'a')
    return `<div class="stack">${pausedBanner}${inviteCard()}<div class="card">${friendList()}</div>${links.length ? `<div class="card stack">${openLinks()}</div>` : ''}<div class="card" style="padding-block:6px">${activity()}</div></div>`;
  if (variant === 'b') {
    const addCard = `<div class="card stack sticky"><h2 class="display" style="font-size:var(--text-display-sm)">Add a friend</h2>${['add', 'copied'].includes(state) ? `${linkActions()}${linkRules}` : `<p class="hint">Make a link and send it to one friend. Nobody can find you by searching.</p>${addBtn()}`}${links.length ? `<hr style="border:0;border-top:1px solid var(--color-skeleton);width:100%;margin:0">${openLinks()}` : ''}</div>`;
    return `<div class="aside-grid">${addCard}<div class="stack">${pausedBanner}${inviteCard()}<div class="card">${friendList()}</div><div class="card" style="padding-block:6px">${activity()}</div></div></div>`;
  }
  return `<div class="stack">${pausedBanner}${inviteCard()}<div>${friendList()}</div>${links.length ? `<div class="card stack">${openLinks()}</div>` : ''}</div>`;
};

const accountPage = () => {
  const entry = {
    a: `<div class="card stack"><h2 class="display" style="font-size:var(--text-display-sm)">Friends</h2><p class="soft">People you added with a friend link. Invite them into a room, or see who\u2019s on.</p><a class="btn btn-outline" style="justify-self:start" href="#">${icon('friends')}Open Friends</a></div>`,
    b: `<div class="card" style="padding-block:8px"><a class="setting-row" href="#" style="text-decoration:none">${icon('friends')}<span class="n">Friends</span><span class="soft">5</span>${icon('next', 18)}</a></div>`,
    c: `<div class="card" style="padding-block:8px"><a class="setting-row" href="#" style="text-decoration:none">${icon('friends')}<span class="n">Friends</span>${icon('next', 18)}</a></div>`,
  }[variant];
  return `<h1 class="display title-xl" style="margin:8px 0 16px">Account</h1><div class="stack"><div class="card" style="display:flex;gap:14px;align-items:center"><span class="avatar" aria-hidden="true">S</span><div><p class="small soft">Signed in as</p><p style="font-weight:800">sam@example.com</p></div></div>${entry}<div class="card stack"><h2 class="display" style="font-size:var(--text-display-sm)">Sign out</h2><button class="btn btn-outline" style="justify-self:start">${icon('out')}Sign out</button></div><div class="card stack"><h2 class="display" style="font-size:var(--text-display-sm)">Blocked players</h2><p class="soft">Leo</p></div><div class="card stack" style="border-color:var(--color-tomato)"><h2 class="display" style="font-size:var(--text-display-sm)">Delete account</h2><p class="soft">Erases your email, Favorites, Recently played, Ratings, blocks and friends at once.</p></div></div>`;
};

const ENTRY_NOTES = {
  a: '<b>Entry points, A.</b> A Friends card on the account page, and "All friends" in the room\u2019s invite sheet. Nothing on the home or Game page.',
  b: '<b>Entry points, B.</b> A Friends row with the real count on the account page, the "All friends" link in the room\u2019s invite sheet, and a Friends row at the top of the Library page (its own route, already signed-in only). Nothing on the home or Game page.',
  c: '<b>Entry points, C.</b> B\u2019s rows plus a plain "Friends" link in the desktop header, beside Library. It is markup only, the same for everyone (Guests land on the sign-in step), so it adds no script, but it shows on every page even with no friends.',
};
const headExtra =
  variant === 'c' && state === 'account'
    ? '<a class="btn btn-text btn-sm" href="#" style="margin-right:4px">Friends</a>'
    : '';

win.kitRender(
  `${win.kitBar(STATES, state)}<div class="page">${win.kitHead(headExtra)}<main style="max-width:${variant === 'b' && state !== 'account' ? '1040px' : '720px'}">${state === 'account' ? '' : header()}${body()}<p class="note">${state === 'account' ? ENTRY_NOTES[variant] : NOTES[variant]}</p></main></div>${win.kitTabbar(state === 'account' ? 'lib' : '')}${sheets()}${toast}`,
);

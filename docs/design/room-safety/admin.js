const win = globalThis;
const doc = win.document;
const variant = doc.documentElement.dataset.variant;
const STATES = [
  ['queue', 'Queue'],
  ['empty', 'Queue empty'],
  ['account', 'Account page'],
  ['strike', 'Confirm strike'],
  ['remove', 'Confirm remove now'],
  ['hidden', 'Message hidden'],
  ['removed', 'Chat removed: Restore'],
];
const state = STATES.some(([key]) => key === win.location.hash.slice(1))
  ? win.location.hash.slice(1)
  : 'queue';
const onAccount = !['queue', 'empty'].includes(state);

const PATHS = {
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
};
const icon = (name, size = 20) =>
  `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${PATHS[name]}</svg>`;

const QUEUE = [
  {
    name: 'Leo',
    reasons: [
      ['Personal details or meeting', 2],
      ['Sexual or creepy', 1],
    ],
    strikes: 1,
    access: 'ok',
    newest: '8 min ago',
  },
  { name: 'Kai', reasons: [['Mean or bullying', 3]], strikes: 0, access: 'ok', newest: '1 h ago' },
  { name: 'Zed', reasons: [['Spam', 1]], strikes: 2, access: 'paused', newest: 'Yesterday' },
];
const access = (kind) =>
  ({
    ok: `<span class="pill active">${icon('check', 14)}Chat on</span>`,
    paused: `<span class="pill paused">${icon('clock', 14)}Paused until Tue 22 Dec, 14:00</span>`,
    removed: `<span class="pill removed">${icon('block', 14)}Chat removed</span>`,
  })[kind];
const reasons = (list) =>
  `<span class="reasons">${list.map(([r, n]) => `<span class="reason"><b>${n}</b>${r}</span>`).join('')}</span>`;
const strikes = (n) =>
  `<span class="small">${n} ${n === 1 ? 'strike' : 'strikes'} in 180 days</span>`;
const time = (label) => `<time class="slug">${label}</time>`;

const abar = `<header class="abar"><span class="wordmark">playnest</span><span class="atag">Admin</span><nav class="anav" aria-label="Admin"><a href="#">${icon('flag', 18)}Reports</a><a href="#" aria-current="page">${icon('chat', 18)}Chat reports <span class="count" aria-label="3 Accounts with open chat reports">3</span></a><a href="#">${icon('grid', 18)}Games</a></nav><button class="text-link out">Sign out</button></header>`;

const queueTable = () =>
  `<table class="tbl chat"><thead><tr><th>Chat name</th><th>Open reports</th><th>Strikes</th><th>Chat access</th><th>Newest</th></tr></thead><tbody>${QUEUE.map((q) => `<tr><td><a class="t" href="#account">${q.name}</a></td><td>${reasons(q.reasons)}</td><td>${q.strikes}</td><td>${access(q.access)}</td><td>${time(q.newest)}</td></tr>`).join('')}</tbody></table>`;
const queueRows = (current) =>
  QUEUE.map(
    (q, i) =>
      `<a class="arow" href="#account" style="align-items:flex-start"${current && i === 0 ? ' aria-current="true"' : ''}><div class="body"><span class="t">${q.name}</span><span class="meta-line">${access(q.access)}${time(q.newest)}</span>${reasons(q.reasons)}${strikes(q.strikes)}</div></a>`,
  ).join('');
const queueCards = () =>
  `<div class="qcards">${QUEUE.map((q) => `<article class="rcard"><div class="meta-line" style="justify-content:space-between"><h2 class="title-md">${q.name}</h2>${time(q.newest)}</div>${access(q.access)}${reasons(q.reasons)}${strikes(q.strikes)}<a class="btn btn-outline btn-sm" style="justify-self:start" href="#account">Open reports${icon('next', 18)}</a></article>`).join('')}</div>`;
const empty = `<div class="empty"><svg class="i" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg><p class="title-md">No open chat reports</p><p class="soft">Reports from friend rooms show up here, newest first.</p></div>`;

const hiddenNow = state === 'hidden' || state === 'removed';
const leoAccess = state === 'removed' ? 'removed' : 'ok';
const REPORTS = [
  {
    reason: 'Asking for personal details or to meet',
    kind: 'A message',
    room: 'k7wq9mxe',
    at: 'Today 16:10',
    ev: [
      ['Mia', 'ok who wants to go first', '16:02'],
      ['Sam', 'me! give me a sec', '16:03'],
      ['Leo', 'level 12 is so hard', '16:07'],
      ['Leo', 'whats ur school? send me ur snap', '16:09', true],
    ],
  },
  {
    reason: 'Sexual or creepy',
    kind: 'The member, no single message',
    room: 'p2xd8kqa',
    at: 'Today 15:31',
    ev: [
      ['Leo', 'hey', '15:20'],
      ['Ava', 'hi who is this', '15:21'],
      ['Leo', 'how old r u', '15:24'],
      ['Ava', 'why', '15:25'],
    ],
  },
];
const evLine = ([who, text, at, reported]) => {
  const gone = reported && hiddenNow;
  const cls = `ev${reported ? ' reported' : ''}${gone ? ' gone' : ''}`;
  const hide =
    who === 'Leo'
      ? gone
        ? '<span class="pill flag hide-btn">Hidden for everyone</span>'
        : `<button class="btn btn-outline mini hide-btn" aria-label="Hide this message for everyone">Hide</button>`
      : '';
  return `<li class="${cls}"><span class="who">${who}</span><span class="txt">${reported ? '<span class="sr-only">Reported message: </span>' : ''}${text}</span>${hide}<time>${at}</time></li>`;
};
const reportCard = (r) =>
  `<article class="rcard"><div class="meta-line"><span class="reason"><b>1</b>${r.reason}</span><span class="slug">${r.kind} \u00b7 room ${r.room} \u00b7 ${r.at}</span></div><ol class="evidence" aria-label="Evidence, oldest first">${r.ev.map(evLine).join('')}</ol></article>`;
const reportsBlock = `<section class="sec" aria-labelledby="rep-h"><h2 id="rep-h">Open reports (2)</h2>${REPORTS.map(reportCard).join('')}</section>`;

const confirm = () => {
  if (state === 'strike')
    return `<div class="confirm" role="group" aria-label="Confirm strike"><p>Give Leo a 2nd strike? Chat pauses for 7 days, the 1 reported message is hidden for everyone, both reports are closed as upheld, and Leo leaves the rooms they\u2019re in now.</p><div class="group"><button class="btn btn-ink btn-sm">Give the strike</button><button class="btn btn-outline btn-sm">Cancel</button></div></div>`;
  if (state === 'remove')
    return `<div class="confirm" role="group" aria-label="Confirm remove chat access" style="border-color:var(--color-tomato)"><p>Remove Leo\u2019s chat access now? Leo leaves every room at once and can\u2019t chat until an admin restores it. No strike is added; the reports stay open for a decision.</p><div class="group"><button class="btn btn-tomato btn-sm">Remove chat access</button><button class="btn btn-outline btn-sm">Cancel</button></div></div>`;
  return '';
};
const decisionButtons = () => {
  if (state === 'removed')
    return `<div class="group"><button class="btn btn-outline btn-sm">Dismiss reports</button><button class="btn btn-ink btn-sm">Give a strike</button><button class="btn btn-outline btn-sm">Restore chat access</button><button class="btn btn-text btn-sm">Reset chat name</button></div>`;
  return `<div class="group"><button class="btn btn-outline btn-sm"${state === 'strike' || state === 'remove' ? ' disabled' : ''}>Dismiss reports</button><button class="btn btn-ink btn-sm" aria-expanded="${state === 'strike'}">Give a strike</button><button class="btn btn-danger btn-sm" aria-expanded="${state === 'remove'}">Remove chat access now</button><button class="btn btn-text btn-sm">Reset chat name</button></div>`;
};
const ladderLine =
  state === 'removed'
    ? '<p class="small soft">Chat removed today at 16:20 by you. Restore clears the removal and keeps the strikes.</p>'
    : '<p class="small soft">A strike now is Leo\u2019s 2nd in 180 days: chat paused for 7 days. Dismiss closes both reports with no consequence.</p>';
const decisions = (title = true) =>
  `<div class="decide">${title ? '<h2 class="title-md">Decision</h2>' : ''}${ladderLine}${decisionButtons()}${confirm()}</div>`;
const facts = `<div class="facts">${access(leoAccess)}${strikes(1)}<span class="small">2 open reports</span></div>`;
const history = `<section class="sec" aria-labelledby="hist-h"><h2 id="hist-h">Strikes, last 180 days</h2><ul class="history"><li>10 Nov 2026 \u00b7 Strike, chat paused 24 h \u00b7 Ana</li>${state === 'removed' ? '<li>Today 16:20 \u00b7 Chat access removed \u00b7 You</li>' : ''}</ul></section>`;
const backLink = `<a class="text-link" href="#queue" style="display:inline-flex;align-items:center;gap:4px">${icon('back', 18)}Chat reports</a>`;
const heading = `<h1 class="title-lg" style="margin:8px 0">Leo</h1>`;

const accountView = () => {
  if (variant === 'a')
    return `${backLink}${heading}${facts}<div class="stack" style="margin-top:16px"><div class="card">${decisions()}</div>${reportsBlock}<div class="card">${history}</div></div>`;
  if (variant === 'b')
    return `${backLink}${heading}<div class="aside-grid" style="margin-top:12px"><aside class="card stack sticky">${facts}${decisions()}${history}</aside><div class="stack">${reportsBlock}</div></div>`;
  return `<div class="inbox"><div class="desk-only"><p class="small soft" style="margin-bottom:8px">3 Accounts \u00b7 newest first</p>${queueRows(true)}</div><div><div class="phone-only">${backLink}</div>${heading}${facts}<div class="stack" style="margin-top:12px">${reportsBlock}${history}</div><div class="action-bar">${decisions(false)}</div></div></div>`;
};
const queueView = () => {
  if (state === 'empty')
    return `<h1 class="title-lg" style="margin-bottom:12px">Chat reports</h1>${empty}`;
  const lead =
    '<p class="small soft" style="margin-bottom:8px">3 Accounts with open reports \u00b7 newest report first</p>';
  if (variant === 'a')
    return `<h1 class="title-lg" style="margin-bottom:12px">Chat reports</h1>${lead}<div class="desk-only">${queueTable()}</div><div class="phone-only">${queueRows(false)}</div>`;
  if (variant === 'b')
    return `<h1 class="title-lg" style="margin-bottom:12px">Chat reports</h1>${lead}${queueCards()}`;
  return `<h1 class="title-lg" style="margin-bottom:12px">Chat reports</h1><div class="inbox"><div>${lead}${queueRows(false)}</div><div class="desk-only"><div class="empty"><p class="title-md">Pick an Account</p><p class="soft">Its reports, evidence and strikes open here.</p></div></div></div>`;
};

const lift = variant === 'c' ? ' style="bottom:160px"' : '';
const toast =
  {
    hidden: `<p class="toast" role="status"${lift}>Message hidden for everyone in the room.</p>`,
    removed: `<p class="toast" role="status"${lift}>Leo\u2019s chat access removed. Leo left 1 room.</p>`,
  }[state] || '';

const NOTES = {
  a: '<b>A \u00b7 Table and one column.</b> The queue is the Game reports table (#112) with chat columns: chat name, a chip per reason with its count, strikes in 180 days, chat access and the newest report. The Account page reads top to bottom: chat access and strikes, the Decision card (with what a strike would do now), each report with its evidence, then the strike history. Strike and remove-now ask once, inline, under the buttons.',
  b: '<b>B \u00b7 Cards and side panel.</b> The queue is a card per Account. On desktop the Account page puts the evidence on the left and a sticky panel on the right with chat access, the decision buttons and the strike history, so the buttons stay in view while the admin reads. On phones the panel comes first.',
  c: '<b>C \u00b7 Inbox.</b> On desktop the queue stays on the left and the open Account fills the right, so the admin moves from one Account to the next without going back. The decision buttons sit in a bar pinned to the bottom of the screen. On phones the list and the Account are two screens.',
};

doc.body.className = `admin${win.self !== win.top ? ' embed' : ''}`;
doc.body.innerHTML = `<nav class="state-bar" aria-label="States">${STATES.map(([key, label]) => `<a href="#${key}"${key === state ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</nav><div class="page">${abar}<main>${onAccount ? accountView() : queueView()}</main><p class="note" style="margin-top:24px">${NOTES[variant]}</p></div>${toast}`;
win.addEventListener('hashchange', () => win.location.reload());

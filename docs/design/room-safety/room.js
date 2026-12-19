const STATES = [
  ['chat', 'Room chat'],
  ['menu', 'Message menu'],
  ['report', 'Report reasons'],
  ['failed', 'Report not sent'],
  ['thanks', 'Thanks + Block'],
  ['members', 'Member list'],
  ['paused', 'Chat paused'],
  ['removed', 'Chat removed'],
];
const REASONS = [
  'Mean or bullying',
  'Sexual or creepy',
  'Asking for personal details or to meet',
  'Spam',
  'Seems under 13',
  'Something else',
];
const PICKED = 2;

const win = globalThis;
const doc = win.document;
const ART = '../canvas/assets/';
const NEXT = [
  ['91739e962a86a791f606673343ed8699', 'Block Blast'],
  ['93c9a5318440763158b7121563091292', 'Water Sort'],
  ['957a6fe2cbbd3bf5b1adade5ba6ba0e2', 'Mahjong Link'],
  ['acf3cf733f9920439692e10f18961463', 'Tile Trip'],
];
const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  friends:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  send: '<path d="M4 12l16-8-6 16-3-7z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  leave: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6"/>',
};
const icon = (name, size = 20) =>
  `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${PATHS[name]}</svg>`;

const variant = doc.documentElement.dataset.variant;
const state = STATES.some(([key]) => key === win.location.hash.slice(1))
  ? win.location.hash.slice(1)
  : 'chat';
const sanctioned = ['paused', 'removed'].includes(state);
const drawerOpen = !(variant === 'c' && sanctioned);

const ownerTag = `<span class="tag">${icon('crown', 14)}Owner</span>`;
const REPORTED = 'whats ur school? send me ur snap';
const bubble = (who, text, opts = {}) =>
  `<div class="msg${opts.me ? ' me' : ''}${opts.picked ? ' picked' : ''}"><div class="who">${who}${opts.owner ? ownerTag : ''}</div><p>${text}</p></div>`;

const reasonRadios = (checked) =>
  `<fieldset style="border:0;margin:0;padding:0"><legend class="sr-only">Why are you reporting this message?</legend><ul class="reason-list">${REASONS.map((r, i) => `<li><label class="reason-opt"><input type="radio" name="why"${i === checked ? ' checked' : ''}>${r}</label></li>`).join('')}</ul></fieldset>`;
const reasonButtons = (pressed) =>
  `<ul class="reason-list">${REASONS.map((r, i) => `<li><button class="reason-opt"${i === pressed ? ' aria-pressed="true"' : ''}>${r}<span class="go">${icon('next', 18)}</span></button></li>`).join('')}</ul>`;
const reasonChips = (pressed) =>
  `<div class="reason-chips" role="group" aria-label="Reason">${REASONS.map((r, i) => `<button aria-pressed="${i === pressed}">${r}</button>`).join('')}</div>`;

const notSent = `<div class="notice" role="alert">${icon('alert', 18)}<span>Your report wasn't sent. Check your connection and try again; your choice is kept.</span></div>`;
const privacyLine =
  '<p class="hint">Leo isn\u2019t told who reported. We keep a copy of this message and the ones just before it for our team.</p>';
const blockLine =
  '<p class="hint">Block hides Leo\u2019s messages from you and yours from Leo, in every room. Leo isn\u2019t told.</p>';

const leoMessage = () => {
  if (variant === 'b') {
    const picked = state === 'menu';
    const row = picked
      ? `<div class="act-row"><button>${icon('flag', 18)}Report</button><button>Cancel</button></div>`
      : '';
    return `<div class="msg-row" style="flex-direction:column;align-items:flex-start">${bubble('Leo', REPORTED, { picked })}${row}</div>`;
  }
  const open = state === 'menu';
  const items =
    variant === 'a'
      ? `<button>${icon('flag', 18)}Report message</button>`
      : `<button>${icon('flag', 18)}Report message</button><button>${icon('mute', 18)}Mute Leo</button><button>${icon('block', 18)}Block Leo</button>`;
  const menu = open ? `<div class="menu-pop" role="menu">${items}</div>` : '';
  const trigger = `<button class="icon-btn more" aria-label="Message options" aria-haspopup="menu" aria-expanded="${open}">${icon('more', 18)}</button>`;
  return `<div class="msg-row">${bubble('Leo', REPORTED, { picked: open })}${trigger}${menu}</div>`;
};
const other = (who, text, opts = {}) => {
  const trigger =
    variant === 'b'
      ? ''
      : `<button class="icon-btn more" aria-label="Message options" aria-haspopup="menu" aria-expanded="false">${icon('more', 18)}</button>`;
  return `<div class="msg-row">${bubble(who, text, opts)}${trigger}</div>`;
};
const inlineReport = () => {
  if (variant !== 'c') return '';
  if (state === 'report' || state === 'failed')
    return `<div class="inline-card" role="group" aria-label="Report Leo's message"><span>Why are you reporting this?</span>${reasonChips(state === 'failed' ? PICKED : -1)}${state === 'failed' ? notSent : ''}<div class="row"><button class="btn btn-ink btn-sm">${state === 'failed' ? 'Try again' : 'Send report'}</button><button class="btn btn-outline btn-sm">Cancel</button></div>${privacyLine}</div>`;
  if (state === 'thanks')
    return `<div class="inline-card" role="status"><span>${icon('check', 18)} Thanks. We\u2019ll look at it.</span><div class="row"><button class="btn btn-outline btn-sm">${icon('block', 18)}Block Leo</button><button class="btn btn-text btn-sm">Close</button></div>${blockLine}</div>`;
  return '';
};
const messages = () =>
  [
    '<p class="sys">Mia made this room \u00b7 Today 4:02 pm</p>',
    other('Mia', 'ok who wants to go first', { owner: true }),
    bubble('You', 'me! give me a sec', { me: true }),
    other('Leo', 'level 12 is so hard'),
    leoMessage(),
    inlineReport(),
    other('Mia', 'leo stop', { owner: true }),
  ].join('');

const composer = `<div class="composer"><form onsubmit="return false"><label class="sr-only" for="msg">Message your friends</label><input id="msg" class="field" maxlength="500" placeholder="Message your friends"><button class="send" aria-label="Send">${icon('send')}</button></form></div>`;

const card = (title, lines, action = '') =>
  `<div class="card"><h3>${title}</h3>${lines}${action}</div>`;
const contact = '<a class="text-link" href="#">Contact us</a>';
const pausedCard = () => {
  const until =
    variant === 'b'
      ? `<p class="small soft">Chat comes back</p><p class="until">Tue 22 Dec, 14:00</p>`
      : '<p class="soft">Until Tue 22 Dec, 14:00.</p>';
  return card(
    `${icon('clock', 22)} Chat is paused`,
    `${until}<p class="soft">An admin checked a report and found a message from you that broke the room rules.</p><p class="soft">Every game still plays. Questions? ${contact}</p>`,
  );
};
const removedCard = () =>
  card(
    `${icon('block', 22)} Chat is off for your account`,
    `<p class="soft">After reports about messages from you, an admin turned chat off for your account. It stays off until an admin turns it back on.</p><p class="soft">Every game still plays. Think this is a mistake? ${contact}</p>`,
  );

const memberActs = (name, blocked) =>
  blocked
    ? `<button class="btn btn-outline mini">Unblock</button>`
    : `<button class="btn btn-outline mini" aria-pressed="false">Mute</button><button class="btn btn-outline mini">Report</button><button class="btn btn-outline mini">Block</button>`;
const memberRow = (name, opts = {}) => {
  const tags = `${opts.owner ? ownerTag : ''}${opts.blocked ? `<span class="tag quiet">${icon('block', 14)}Blocked</span>` : ''}`;
  const nm = `<span class="nm">${name}${tags}</span>`;
  const cls = opts.blocked ? ' class="blocked"' : '';
  if (variant === 'a')
    return `<li${cls}>${nm}<div class="acts">${memberActs(name, opts.blocked)}</div></li>`;
  if (variant === 'b') {
    const trig = `<button class="icon-btn more" aria-label="Options for ${name}" aria-expanded="${!!opts.open}">${icon('more', 18)}</button>`;
    const extra = opts.blocked
      ? `<button class="btn btn-outline mini">Unblock</button>`
      : `<button class="btn btn-outline mini" aria-pressed="false">Mute</button>${trig}`;
    const panel = opts.open
      ? `<div class="more-acts"><button class="btn btn-outline btn-sm" style="justify-self:start">${icon('flag', 18)}Report ${name}</button><button class="btn btn-outline btn-sm" style="justify-self:start">${icon('block', 18)}Block ${name}</button><p class="hint">Block hides ${name}\u2019s messages from you and yours from ${name}, in every room. ${name} isn\u2019t told.</p></div>`
      : '';
    return `<li${cls}>${nm}${extra}${panel}</li>`;
  }
  const open = opts.open ? ' open' : '';
  const body = opts.open
    ? `<div class="acts">${memberActs(name, opts.blocked)}</div><p class="hint" style="flex-basis:100%">Mute: hide ${name} here, on this device. Block: neither of you sees the other\u2019s messages, in any room. ${name} isn\u2019t told either way.</p>`
    : '';
  return `<li class="${opts.blocked ? 'blocked' : ''}${open}"><button class="nm" style="border:0;background:none;padding:0;text-align:left" aria-expanded="${!!opts.open}">${name}${tags}</button>${opts.blocked && !opts.open ? '<button class="btn btn-outline mini">Unblock</button>' : ''}${body}</li>`;
};
const memberList = () => {
  const hint =
    variant === 'b'
      ? '4 of 8 in this room.'
      : 'Mute hides someone here, on this device. Block hides their messages from you and yours from them, in every room. Nobody is told.';
  const rows = [
    `<li><span class="nm">You</span><button class="btn btn-text mini">Change name</button></li>`,
    memberRow('Mia', { owner: true }),
    memberRow('Leo', { open: variant !== 'a' }),
    memberRow('Sam', { blocked: true }),
  ];
  return `<p class="hint">${hint}</p><ul class="members">${rows.join('')}</ul><p class="hint">Sam\u2019s messages are hidden because you blocked Sam.</p><button class="btn btn-text" style="justify-self:start">${icon('leave', 18)}Leave room</button>`;
};

const panelView = () => {
  if (state === 'members') return { title: 'In this room', body: memberList(), foot: '' };
  if (state === 'paused') return { title: 'Room chat', body: pausedCard(), foot: '', bare: true };
  if (state === 'removed') return { title: 'Room chat', body: removedCard(), foot: '', bare: true };
  if (variant === 'b' && ['report', 'failed'].includes(state))
    return {
      title: 'Report Leo\u2019s message',
      back: true,
      body: `<div class="msg-row">${bubble('Leo', REPORTED)}</div><p style="font:700 1rem/1.2 var(--font-display)">Why are you reporting it?</p>${state === 'failed' ? `${notSent}<button class="btn btn-ink btn-sm" style="align-self:flex-start">Try again</button>` : ''}${reasonButtons(state === 'failed' ? PICKED : -1)}${privacyLine}`,
      foot: '',
    };
  if (variant === 'b' && state === 'thanks')
    return {
      title: 'Report sent',
      back: true,
      body: card(
        `${icon('check', 22)} Thanks for telling us`,
        `<p class="soft">Our team will look at it. Leo isn\u2019t told who reported.</p>${blockLine}`,
        '<div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn btn-outline btn-sm">Block Leo</button><button class="btn btn-outline btn-sm">Back to chat</button></div>',
      ),
      foot: '',
    };
  return { title: 'Room chat', body: messages(), foot: composer };
};

const panel = () => {
  const v = panelView();
  const close = `<button class="icon-btn phone-only" aria-label="Close chat">${icon('x')}</button>`;
  const back = v.back
    ? `<button class="icon-btn" aria-label="Back to chat">${icon('back')}</button>`
    : '';
  const acts = v.bare
    ? ''
    : `<button class="icon-btn" aria-label="Members"${state === 'members' ? ' aria-pressed="true"' : ''}>${icon('friends')}</button><button class="icon-btn" aria-label="Invite friends">${icon('link')}</button>`;
  const sub = v.bare || v.back ? '' : '<span class="who">4 of 8 in this room</span>';
  return `<section class="panel" aria-label="Room chat"><div class="panel-head">${back}<h2>${v.title}${sub}</h2>${v.back ? '' : acts}${close}</div><div class="panel-body" aria-live="polite">${v.body}</div>${v.foot}</section>`;
};

const sheet = () => {
  if (variant !== 'a' || !['report', 'failed', 'thanks'].includes(state)) return '';
  const body =
    state === 'thanks'
      ? `<h2 id="sh">Thanks for telling us</h2><p class="soft">Our team will look at it. Leo isn\u2019t told who reported.</p>${blockLine}<div class="row"><button class="btn btn-outline">${icon('block')}Block Leo</button><button class="btn btn-outline">Done</button></div>`
      : `<h2 id="sh">Report Leo\u2019s message</h2><p class="soft" style="font-style:italic">\u201c${REPORTED}\u201d</p>${state === 'failed' ? notSent : ''}${reasonRadios(state === 'failed' ? PICKED : -1)}${privacyLine}<div class="row"><button class="btn btn-ink">${state === 'failed' ? 'Try again' : 'Send report'}</button><button class="btn btn-outline">Cancel</button></div>`;
  return `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh" style="max-height:92vh;overflow-y:auto"><span class="grab" aria-hidden="true"></span><button class="icon-btn x" aria-label="Close">${icon('x')}</button>${body}</div>`;
};

const tiles = NEXT.map(
  ([art, title]) =>
    `<a class="tile wide" href="#"><img src="${ART}${art}.webp" alt="">${title}</a>`,
).join('');
const rail = `<section aria-label="Play next"><h2 class="section-h">Play next</h2><div class="rail">${tiles}</div></section>`;
const column = `<section aria-label="Play next"><h2 class="section-h" style="margin-top:16px">Play next</h2><div class="grid">${tiles}</div></section>`;

const dock = () => {
  if (variant === 'c' && sanctioned) {
    const text =
      state === 'paused' ? 'Chat paused until Tue 22 Dec, 14:00' : 'Chat is off for your account';
    return `<button class="dock paused" aria-expanded="false">${icon(state === 'paused' ? 'clock' : 'block')}<span class="last">${text}</span>${icon('next', 18)}</button>`;
  }
  return `<button class="dock" aria-expanded="${drawerOpen}">${icon('chat')}<span>Chat</span><span class="last">Mia: leo stop</span></button>`;
};

const sidePaused = () =>
  `<div class="desk-only"><div class="paused-strip" style="border-radius:var(--radius-lg)">${state === 'paused' ? `<p style="font:700 1.125rem/1.2 var(--font-display)">${icon('clock', 18)} Chat paused until Tue 22 Dec, 14:00</p><p class="small soft">An admin found a message from you that broke the room rules. Every game still plays. Questions? ${contact}</p>` : `<p style="font:700 1.125rem/1.2 var(--font-display)">${icon('block', 18)} Chat is off for your account</p><p class="small soft">After reports, an admin turned chat off until they turn it back on. Every game still plays. Think this is a mistake? ${contact}</p>`}</div>${column}</div>`;

const NOTES = {
  a: '<b>A \u00b7 Menu and Sheet.</b> A \u22ef button beside every message from someone else opens a one-item menu, "Report message". The reasons open in the existing Sheet as six radio rows with "Send report" (two taps after the menu). The thank-you replaces the Sheet\u2019s body and offers "Block Leo" and "Done" as equal outline buttons. The member list shows Mute, Report and Block on every other member\u2019s row. Paused and removed are the same card as spec 21\u2019s room states.',
  b: '<b>B \u00b7 In the panel.</b> Tapping a message from someone else selects it and shows "Report" under it. The reasons replace the chat inside the panel (the drawer on phones), so the Game stays in view; tapping a reason sends at once. The thank-you is a panel card with "Block Leo" and "Back to chat". Each member row keeps Mute and puts Report and Block behind its \u22ef. The paused card leads with the date chat comes back.',
  c: '<b>C \u00b7 Inline.</b> The \u22ef menu holds Report message, Mute Leo and Block Leo. The reasons appear as chips in a card right under the message, with "Send report"; the thank-you stays there with "Block Leo". Tapping a member opens their row with Mute, Report and Block and one line on each. When chat is paused or off, the room column goes back to Play next under a small grey strip, and the phone dock shows the date.',
};

const render = () => {
  const side = variant === 'c' && sanctioned ? sidePaused() : panel();
  doc.body.className = `v-b${drawerOpen ? ' drawer-open' : ''}${win.self !== win.top ? ' embed' : ''}`;
  doc.body.innerHTML = `<nav class="state-bar" aria-label="States">${STATES.map(([key, label]) => `<a href="#${key}"${key === state ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</nav>
<div class="page"><header class="topbar"><a class="icon-btn sun" href="#" aria-label="Back to games">${icon('back', 22)}</a><div class="wm"><span class="wordmark">playnest</span></div><p class="title">Color by Number</p><div class="acts"><button class="icon-btn outline" aria-label="Fullscreen">${icon('full')}</button><button class="icon-btn outline" aria-label="Share this game">${icon('share')}</button></div></header><div class="layout"><div class="main-col"><div class="stage"><img src="${ART}0662d6d5b3e7f5f0f8481614cd74ac52.webp" alt=""><span class="disc">Play</span></div>${dock()}<div class="heading-row"><div><h1>Color by Number</h1></div>${sanctioned ? '' : `<button class="btn btn-outline">${icon('friends')}Invite friends</button>`}</div>${variant === 'c' && sanctioned ? `<div class="phone-only">${rail}</div>` : rail}<p class="note">${NOTES[variant]}</p></div><aside class="side-col">${drawerOpen ? '<div class="scrim phone-only"></div>' : ''}${side}</aside></div></div>${sheet()}`;
};

render();
win.addEventListener('hashchange', () => win.location.reload());

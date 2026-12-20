const win = globalThis;
const variant = win.document.documentElement.dataset.variant;
const icon = win.kitIcon;
const STATES = [
  ['request', 'Request'],
  ...(variant === 'c' ? [['choice', 'Decline step']] : []),
  ['guest', 'Guest'],
  ['name', 'Chat-name prompt'],
  ['accepted', 'Accepted'],
  ['declined', 'Declined'],
  ['own', 'Your own link'],
  ['gone', 'No longer works'],
  ['already', 'Already friends'],
  ['limit', '200-friend limit'],
  ['paused', 'Chat paused'],
];
const state = win.kitState(STATES, 'request');
const contact = '<a class="text-link" href="#">Contact us</a>';
const btn = (cls, label, ic = '') =>
  `<button class="btn ${cls}">${ic ? icon(ic) : ''}${label}</button>`;
const toFriends = (cls = 'btn-outline') =>
  `<a class="btn ${cls}" href="#">${icon('friends')}Open Friends</a>`;
const toGames = '<a class="btn btn-outline" href="#">Back to games</a>';

const declineRow = () => {
  if (variant === 'c')
    return state === 'choice'
      ? `<div class="choice" role="group" aria-label="Decline"><p style="font-weight:800">Decline Mia\u2019s link?</p><div class="row">${btn('btn-outline btn-sm', 'Just decline')}${btn('btn-outline btn-sm', 'Decline and block Mia', 'block')}</div><p class="hint">Mia isn\u2019t told either way. Block also hides each other\u2019s messages in every room and stops Mia\u2019s links.</p></div>`
      : '';
  if (variant === 'b') return '';
  return `<button class="btn btn-text btn-sm">${icon('block', 18)}Decline and block Mia</button>`;
};
const answerButtons = () => {
  if (variant === 'b')
    return `<div class="row">${btn('btn-ink', 'Accept', 'check')}${btn('btn-outline', 'Decline')}${btn('btn-outline', 'Decline and block', 'block')}</div>`;
  if (variant === 'c')
    return `<div class="row">${btn('btn-ink', 'Accept', 'check')}<button class="btn btn-outline" aria-expanded="${state === 'choice'}">Decline\u2026</button></div>${declineRow()}`;
  return `<div class="row">${btn('btn-ink', 'Accept', 'check')}${btn('btn-outline', 'Decline')}</div>${declineRow()}`;
};

const KNOWS = [
  ['friends', 'You both see each other\u2019s chat name, never an email.'],
  ['eye', 'You see what each other is playing. One switch on your Friends screen turns yours off.'],
  ['heart', 'You can invite each other into a friend room.'],
  ['minus', 'Either of you can remove the other at any time.'],
];
const knows = `<ul class="knows">${KNOWS.map(([i, t]) => `<li>${icon(i)}<span class="soft">${t}</span></li>`).join('')}</ul>`;
const knowsShort =
  '<p class="soft">Friends see each other\u2019s chat name and what they\u2019re playing, and can invite each other into rooms. Either of you can remove the other.</p>';

const VIEWS = {
  request: () => ({
    who: 'M',
    title: 'Mia wants to be friends',
    lines: variant === 'b' ? '' : knowsShort,
    acts: answerButtons(),
  }),
  choice: () => VIEWS.request(),
  guest: () => ({
    title: 'A friend sent you a friend link',
    lines:
      '<p class="soft">Sign in to see who it\u2019s from and answer. Friends are for signed-in players; you come straight back here.</p>',
    acts: `<div class="row">${btn('btn-ink', 'Sign in')}${toGames}</div>`,
  }),
  name: () => VIEWS.request(),
  accepted: () => ({
    who: 'M',
    title: 'You and Mia are friends',
    lines: '<p class="soft">Mia is on your Friends screen now, and you\u2019re on Mia\u2019s.</p>',
    acts: `<div class="row">${toFriends('btn-ink')}${toGames}</div>`,
  }),
  declined: () => ({
    title: 'Declined',
    lines: '<p class="soft">This link doesn\u2019t work any more. Mia isn\u2019t told.</p>',
    acts: `<div class="row">${toGames}</div>`,
  }),
  own: () => ({
    title: 'This is your link',
    lines:
      '<p class="soft">Send it to one friend. It works once, until Sat 26 Dec. You can cancel it on your Friends screen.</p><div class="link-line" style="width:100%"><span>playnest.com/f/k7m2q9xd</span><button class="btn btn-ink btn-sm">' +
      icon('copy', 18) +
      'Copy</button></div>',
    acts: `<div class="row">${toFriends()}</div>`,
  }),
  gone: () => ({
    title: 'This link no longer works',
    lines:
      '<p class="soft">Friend links work once and stop after 7 days. Ask your friend for a new one, or send them yours.</p>',
    acts: `<div class="row"><a class="btn btn-ink" href="#">${icon('plus')}Add a friend</a>${toGames}</div>`,
  }),
  already: () => ({
    who: 'M',
    title: 'You\u2019re already friends with Mia',
    lines: '<p class="soft">Nothing to do here. Mia is on your Friends screen.</p>',
    acts: `<div class="row">${toFriends('btn-ink')}</div>`,
  }),
  limit: () => ({
    who: 'M',
    title: 'Friends list full',
    lines:
      '<p class="soft">You or Mia already have 200 friends, the most an account can have. Remove someone on your Friends screen, then open this link again. It works until Sat 26 Dec.</p>',
    acts: `<div class="row">${toFriends('btn-ink')}${btn('btn-outline', 'Decline')}</div>`,
  }),
  paused: () => ({
    who: 'M',
    title: 'Mia wants to be friends',
    lines: `<div class="banner" role="status">${icon('clock')}<div><p>Chat is paused until Tue 22 Dec, 14:00.</p><p class="small soft">You can\u2019t accept friend links until then. This one works until Sat 26 Dec, so you can come back to it. Questions? ${contact}</p></div></div>`,
    acts: `<div class="row">${btn('btn-ink', 'Accept', 'check').replace('<button', '<button disabled')}${btn('btn-outline', 'Decline')}${btn('btn-text', 'Decline and block', 'block')}</div>`,
  }),
};

const v = VIEWS[state]();
const disc = v.who ? `<span class="avatar quiet" aria-hidden="true">${v.who}</span>` : '';

const layout = () => {
  if (variant === 'b') {
    const band = `<section class="band-head">${disc}<h1 class="display" style="font-size:var(--text-display-2xl, var(--text-display-xl))">${v.title}</h1></section>`;
    const side =
      ['request', 'name', 'paused', 'limit'].includes(state) &&
      `<div class="card stack"><h2 class="display" style="font-size:var(--text-display-sm)">What being friends means</h2>${knows}</div>`;
    return `${band}<div class="aside-grid"><div class="stack" style="align-content:start">${v.lines}${v.acts}</div>${side || ''}</div>`;
  }
  return `<div class="card center-card">${disc}<h1 class="display title-xl">${v.title}</h1>${v.lines}${v.acts}</div>`;
};

const nameSheet =
  state === 'name'
    ? `<div class="scrim"><div class="sheet stack" role="dialog" aria-modal="true" aria-labelledby="nm-t"><button class="icon-btn close" aria-label="Close">${icon('x')}</button><p class="title-md" id="nm-t">Pick a chat name</p><p class="soft">Mia will see this name, never your email. You can change it later.</p><label class="label" for="cn">Chat name</label><input id="cn" class="input" maxlength="20" value="Sam" aria-describedby="cn-h"><p id="cn-h" class="hint">2 to 20 letters, numbers, spaces, - or _</p><div style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn btn-ink">Save and accept</button><button class="btn btn-outline">Cancel</button></div></div></div>`
    : '';

const NOTES = {
  a: '<b>A \u00b7 Card.</b> One centred card: Mia\u2019s initial, "Mia wants to be friends", one line on what friends share, then Accept and Decline as equal buttons and "Decline and block Mia" as a quieter text button under them. Every other state is the same card with its own title and a way on.',
  b: '<b>B \u00b7 Sun band.</b> The request is a big sun band, like the home page bands. Accept, Decline and Decline and block are three buttons in one row; on desktop a card beside them lists what being friends means.',
  c: '<b>C \u00b7 Two-step decline.</b> A\u2019s card with only Accept and "Decline\u2026". Decline opens one inline choice, "Just decline" or "Decline and block Mia", so nobody blocks by a slip and nobody has to read about blocking just to say no.',
};

win.kitRender(
  `${win.kitBar(STATES, state)}<div class="page">${win.kitHead()}<main style="max-width:${variant === 'b' ? '1040px' : '720px'};margin-inline:auto">${layout()}<p class="note">${NOTES[variant]}</p></main></div>${nameSheet}`,
);

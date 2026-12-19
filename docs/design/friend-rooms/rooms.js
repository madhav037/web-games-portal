const STATES = [
  ['button', 'Play with friends button'],
  ['invite', 'Invite after making a room'],
  ['chat', 'Room with chat'],
  ['drawer', 'Phone drawer open'],
  ['members', 'Member list (owner)'],
  ['name', 'Chat-name prompt'],
  ['guest', 'Guest panel'],
  ['full', 'Room full'],
  ['removed', 'Removed'],
  ['closed', 'Room closed'],
  ['refused', 'Message refused'],
  ['slow', 'Slow down'],
  ['reconnecting', 'Reconnecting'],
  ['fullscreen', 'Fullscreen bubble'],
];

const win = globalThis;
const ART = '../canvas/assets/';
const NEXT = [
  ['91739e962a86a791f606673343ed8699', 'Block Blast'],
  ['93c9a5318440763158b7121563091292', 'Water Sort'],
  ['957a6fe2cbbd3bf5b1adade5ba6ba0e2', 'Mahjong Link'],
  ['acf3cf733f9920439692e10f18961463', 'Tile Trip'],
  ['e8b7be3295aa788f5a3bfdb1e06bb148', 'Bubble Pop'],
  ['f0cd2959e1403dbb3e3290e972e8bf58', 'Hexa Merge'],
];

const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  friends:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  send: '<path d="M4 12l16-8-6 16-3-7z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  leave: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
};
const icon = (name, size = 20) =>
  `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${PATHS[name]}</svg>`;

const ROOM_URL = 'playnest.com/r/k7wq9mxe';
const MEMBERS = [{ name: 'Mia', owner: true }, { name: 'You', me: true }, { name: 'Leo' }];
const UNREAD = 3;

const variant = win.document.documentElement.dataset.variant;
const state = STATES.some(([key]) => key === win.location.hash.slice(1))
  ? win.location.hash.slice(1)
  : 'chat';
const inRoom = state !== 'button';
const drawerOpen =
  !['button', 'chat', 'fullscreen'].includes(state) && !(state === 'invite' && variant !== 'b');
const unread = !['invite', 'drawer'].includes(state);

const ownerTag = `<span class="tag">${icon('crown', 14)}Owner</span>`;
const message = (who, text, opts = {}) =>
  `<div class="msg${opts.me ? ' me' : ''}"><div class="who">${who}${opts.owner ? ownerTag : ''}</div><p>${text}</p></div>`;
const messages = () =>
  [
    '<p class="sys">Mia made this room · Today 4:02 pm</p>',
    '<p class="sys">You joined</p>',
    message('Mia', 'ok who wants to go first', { owner: true }),
    message('You', 'me! give me a sec', { me: true }),
    '<p class="sys">Leo joined</p>',
    message('Leo', 'level 12 is so hard'),
    message('Mia', 'ugh that ***** saw again', { owner: true }),
    message('Leo', 'try jumping before the gap'),
  ].join('');

const shareLabel = 'Share the link';
const linkBox = () =>
  `<div class="link-box"><span>${ROOM_URL}</span><button class="btn btn-ink btn-sm">${icon('copy', 18)}Copy</button></div>`;

const composer = () => {
  const drafts = { refused: 'come play at www.blockblast.io', slow: 'go go go' };
  const notices = {
    refused: `<div class="notice" role="alert">${icon('alert', 18)}<span>Not sent: links can't be shared in rooms. Take the link out and send again.</span></div>`,
    slow: `<div class="notice calm" role="status">${icon('clock', 18)}<span>Slow down a little. You can send again in a few seconds.</span></div>`,
  };
  return `<div class="composer"><form onsubmit="return false"><label class="sr-only" for="msg">Message your friends</label><input id="msg" class="field" maxlength="500" placeholder="Message your friends" value="${drafts[state] || ''}"><button class="send" aria-label="Send"${state === 'slow' ? ' disabled' : ''}>${icon('send')}</button></form>${notices[state] || ''}</div>`;
};

const card = (title, lines, action) =>
  `<div class="card"><h3>${title}</h3>${lines}${action || ''}</div>`;
const newRoom = (kind = 'outline') =>
  `<button class="btn btn-${kind} btn-sm">${icon('friends', 18)}Start a new room</button>`;

const memberList = () => {
  const mute = (pressed) =>
    `<button class="btn btn-outline mini" aria-pressed="${pressed}">${pressed ? 'Muted' : 'Mute'}</button>`;
  const remove = '<button class="btn btn-text mini">Remove</button>';
  const rows = [
    `<li><span class="nm">Mia <span class="tag quiet">You</span>${ownerTag}</span><button class="btn btn-text mini">Change name</button></li>`,
    `<li><span class="nm">Sam</span>${mute(false)}${remove}</li>`,
    `<li><span class="nm">Leo</span>${mute(true)}${remove}<div class="confirm" role="group" aria-label="Remove Leo"><span>Remove Leo from this room? They can't come back through this link.</span><div><button class="btn btn-ink btn-sm">Remove Leo</button><button class="btn btn-outline btn-sm">Cancel</button></div></div></li>`,
    `<li><span class="nm">Ava</span>${mute(false)}${remove}</li>`,
  ];
  return `<p class="hint">Seen by Mia, the room owner. 4 of 8 in this room. Mute hides someone's messages for you only; everyone can mute, only the owner can remove.</p><ul class="members">${rows.join('')}</ul><button class="btn btn-text" style="justify-self:start">${icon('leave', 18)}Leave room</button>`;
};

const panelContent = () => {
  if (state === 'members') return { body: memberList(), foot: '' };
  if (state === 'name')
    return {
      body: card(
        'Pick a chat name',
        '<p class="soft">Friends in this room see this name, never your email. You can change it later.</p><label class="lbl" for="cn">Chat name</label><input id="cn" class="field boxed" style="width:100%" maxlength="20" value="Sam" aria-describedby="cn-h"><p id="cn-h" class="hint">2 to 20 letters, numbers, spaces, - or _</p>',
        '<button class="btn btn-ink btn-sm">Join the chat</button>',
      ),
      foot: '',
    };
  if (state === 'guest')
    return {
      body: card(
        'Sign in to chat with your friends',
        '<p class="soft">The game works without an account. Chat is for friends who are signed in.</p>',
        '<button class="btn btn-ink btn-sm">Sign in</button>',
      ),
      foot: '',
    };
  if (state === 'full')
    return {
      body: card(
        'This room is full',
        '<p class="soft">A room holds 8 friends. You can still play the game here, or make a room of your own.</p>',
        newRoom(),
      ),
      foot: '',
    };
  if (state === 'removed')
    return {
      body: card(
        'You were removed from this room',
        '<p class="soft">The room owner removed you. You can still play the game here.</p>',
        newRoom(),
      ),
      foot: '',
    };
  if (state === 'closed')
    return {
      body: card(
        'This room has closed',
        '<p class="soft">Its chat has ended, but the game still plays here.</p>',
        newRoom('ink'),
      ),
      foot: '',
    };
  if (state === 'invite') {
    const empty =
      '<p class="sys" style="margin:auto 0">No messages yet. Send your friends the link and say hi.</p>';
    const inline =
      variant === 'b'
        ? `<div class="invite-card"><h3>Your room is ready</h3><p class="small">Send this link to up to 7 friends. Only people with the link can join.</p>${linkBox()}</div>`
        : '';
    return { body: inline + empty, foot: composer() };
  }
  const status =
    state === 'reconnecting'
      ? `<div class="status" role="status"><span class="pulse" aria-hidden="true"></span>Reconnecting… missed messages will fill in.</div>`
      : '';
  return { status, body: messages(), foot: composer() };
};

const members = state === 'members' ? 4 : 3;
const headSub = `${members} of 8 in this room`;
const closeBtn = `<button class="icon-btn phone-only" data-close aria-label="Close chat">${icon('x')}</button>`;
const showRoomInfo = !['guest', 'full', 'removed', 'closed', 'name'].includes(state);

const panel = () => {
  const { status = '', body, foot } = panelContent();
  if (variant === 'b') {
    const tab = state === 'members' ? 'friends' : 'chat';
    return `<section class="panel" aria-label="Room"><div class="tabs" role="tablist"><button role="tab" aria-selected="${tab === 'chat'}">${icon('chat', 18)}Chat</button><button role="tab" aria-selected="${tab === 'friends'}">${icon('friends', 18)}Friends${showRoomInfo ? ` ${members}` : ''}</button><button role="tab" aria-selected="false" class="desk-only">Play next</button>${closeBtn}</div>${status}<div class="panel-body" aria-live="polite">${body}</div>${foot}</section>`;
  }
  const actions = showRoomInfo
    ? `<button class="icon-btn" aria-label="Members"${state === 'members' ? ' aria-pressed="true"' : ''}>${icon('friends')}</button>${variant === 'a' ? `<button class="icon-btn" aria-label="Invite friends">${icon('link')}</button>` : ''}`
    : '';
  const title = state === 'members' ? 'In this room' : 'Room chat';
  return `<section class="panel" aria-label="Room chat"><div class="panel-head"><h2>${title}${showRoomInfo ? `<span class="who">${headSub}</span>` : ''}</h2>${actions}${closeBtn}</div>${status}<div class="panel-body" aria-live="polite">${body}</div>${foot}</section>`;
};

const tiles = (cls) =>
  NEXT.map(
    ([art, title]) =>
      `<a class="tile wide" href="#"><img src="${ART}${art}.webp" alt="">${title}</a>`,
  )
    .join('')
    .replace(/class="tile wide"/g, `class="tile wide${cls}"`);
const playNextColumn = `<section class="play-next" aria-label="Play next"><h2 class="section-h" style="margin-top:${variant === 'c' && inRoom ? '24px' : '0'}">Play next</h2><div class="grid">${tiles('')}</div></section>`;
const playNextRail = `<section aria-label="Play next"><h2 class="section-h">Play next</h2><div class="rail">${tiles('')}</div></section>`;

const friendsButton = () => {
  if (variant === 'a')
    return `<button class="btn btn-outline">${icon('friends')}${inRoom ? 'Invite friends' : 'Play with friends'}</button>`;
  if (variant === 'b')
    return `<button class="btn btn-ink">${icon('chat')}${inRoom ? 'Invite friends' : 'Play with friends'}</button>`;
  return '';
};
const togetherCard = `<section class="together" aria-labelledby="tg"><h2 id="tg">Play together</h2><p class="small">Make a private room with chat. Up to 8 friends join with your link.</p><button class="btn btn-ink btn-sm">${icon('friends', 18)}Play with friends</button></section>`;

const heading = `<div class="heading-row"><div><h1>Color by Number</h1><div class="meta"><a class="chip sm" style="--cat:var(--cat-puzzle)" href="#">Puzzle</a><span class="small soft">Phone and PC</span></div></div><div style="display:flex;flex-wrap:wrap;gap:12px">${friendsButton()}<button class="btn btn-sun">${icon('friends')}Play this with me</button></div></div>`;

const roomStrip = () => {
  if (variant !== 'c' || !inRoom) return '';
  if (state === 'invite')
    return `<section class="ribbon" aria-labelledby="rr"><h2 id="rr">Your room is ready. Send your friends the link</h2><p class="small">Up to 8 friends can join. Only people with the link get in.</p>${linkBox()}<button class="icon-btn x" aria-label="Close">${icon('x')}</button></section>`;
  const names = showRoomInfo
    ? MEMBERS.map(
        (m) => `<span class="tag quiet">${m.owner ? icon('crown', 14) : ''}${m.name}</span>`,
      ).join('')
    : '<span class="small">Friend room</span>';
  const chat = `<button class="btn btn-ink btn-sm phone-only" data-open style="background:var(--color-sun);color:var(--color-on-brand)">${icon('chat', 18)}Chat${showRoomInfo && unread ? ` <span class="badge" aria-label="${UNREAD} new messages" style="background:var(--color-bar);color:var(--color-white)">${UNREAD}</span>` : ''}</button>`;
  const invite = showRoomInfo
    ? `<button class="icon-btn outline" aria-label="Invite friends">${icon('link')}</button>`
    : '';
  return `<section class="strip" aria-label="Friend room"><div class="names">${names}</div>${invite}${chat}</section>`;
};

const topbar = `<header class="topbar"><a class="icon-btn sun" href="#" aria-label="Back to games">${icon('back', 22)}</a><div class="wm"><span class="wordmark">playnest</span></div><p class="title">Color by Number</p><div class="acts"><button class="icon-btn outline" aria-label="Fullscreen">${icon('full')}</button><button class="icon-btn outline" aria-label="Share this game">${icon('share')}</button></div></header>`;

const stage = `<div class="stage"><img src="${ART}0662d6d5b3e7f5f0f8481614cd74ac52.webp" alt=""><span class="disc">Play</span></div>`;

const dock = () => {
  if (variant !== 'b' || !inRoom) return '';
  const label =
    unread && showRoomInfo
      ? `<span>Chat</span><span class="last">Leo: try jumping before the gap</span><span class="badge" aria-label="${UNREAD} new messages">${UNREAD}</span>`
      : '<span>Room chat</span><span class="last">Tap to open</span>';
  return `<button class="dock" data-open aria-expanded="${drawerOpen}">${icon('chat')}${label}</button>`;
};
const fab = () => {
  if (variant !== 'a' || !inRoom) return '';
  const badge =
    showRoomInfo && unread
      ? `<span class="badge" aria-label="${UNREAD} new messages">${UNREAD}</span>`
      : '';
  return `<button class="fab" data-open aria-expanded="${drawerOpen}">${icon('chat')}Chat${badge}</button>`;
};

const inviteSheet = () =>
  variant === 'a' && state === 'invite'
    ? `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh"><span class="grab" aria-hidden="true"></span><h2 id="sh">Your room is ready</h2><button class="icon-btn x" aria-label="Close">${icon('x')}</button><p class="soft">Send this link to up to 7 friends. Only people with the link can join, and you can remove anyone.</p>${linkBox()}<div class="row"><button class="btn btn-ink">${icon('share')}${shareLabel}</button><button class="btn btn-outline">Start playing</button></div></div>`
    : '';

const fullscreen = () => {
  const placement = { a: 'br', b: 'pill', c: 'edge' }[variant];
  const inner =
    variant === 'b'
      ? `${icon('chat', 18)}Chat <span class="badge" aria-label="2 new messages">2</span>`
      : `${icon('chat', 22)}<span class="badge" aria-label="2 new messages">2</span>`;
  return `<div class="fs"><img src="${ART}0662d6d5b3e7f5f0f8481614cd74ac52.webp" alt="Color by Number, playing"><button class="icon-btn exit" aria-label="Exit fullscreen">${icon('exit')}</button><button class="bubble ${placement}" aria-label="Open chat, 2 new messages">${inner}</button></div>`;
};

const NOTES = {
  a: '<b>A · Side panel.</b> Desktop: the chat panel takes the right-hand column and Play next moves under the Game as a rail. Phone: a floating Chat button with the new-message count opens a bottom drawer. The invite is a Sheet. Members open from the people icon.',
  b: '<b>B · Tabs and dock.</b> Desktop: the right-hand column becomes a panel with Chat, Friends and Play next tabs. Phone: a dark dock under the Game shows the newest line and the count; it opens a drawer that stops at the bottom edge of the Game, so the Game stays visible while you chat. The invite is a card at the top of the chat.',
  c: '<b>C · Room strip.</b> A dark strip above the Game lists who is in the room. Desktop: the chat panel sits above Play next in the right-hand column. Phone: the strip\u2019s Chat button opens a drawer from the right side. The invite is a sun ribbon in the strip\u2019s place.',
};

const render = () => {
  const roomPanel = inRoom ? panel() : '';
  const side =
    variant === 'a' && inRoom
      ? roomPanel
      : variant === 'b' && inRoom
        ? roomPanel
        : `${roomPanel}${variant === 'c' && !inRoom ? togetherCard : ''}${playNextColumn}`;
  const underStage = variant === 'a' && inRoom ? playNextRail : '';
  const phoneRail =
    variant !== 'a' || !inRoom ? `<div class="phone-only">${playNextRail}</div>` : '';
  win.document.body.className = `v-${variant}${drawerOpen ? ' drawer-open' : ''}${win.self !== win.top ? ' embed' : ''}`;
  win.document.body.innerHTML = `<nav class="state-bar" aria-label="States">${STATES.map(([key, label]) => `<a href="#${key}"${key === state ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</nav>
<div class="page">${topbar}${roomStrip()}<div class="layout"><div class="main-col">${stage}${dock()}${heading}${variant === 'c' && !inRoom ? `<div class="phone-only">${togetherCard}</div>` : ''}${underStage}${phoneRail}<p class="note">${NOTES[variant]}</p></div><aside class="side-col">${drawerOpen ? '<div class="scrim phone-only" data-close></div>' : ''}${side}</aside></div></div>${drawerOpen ? '' : fab()}${inviteSheet()}${state === 'fullscreen' ? fullscreen() : ''}`;
  win.document
    .querySelectorAll('[data-open]')
    .forEach((el) => el.addEventListener('click', () => (win.location.hash = 'drawer')));
  win.document
    .querySelectorAll('[data-close]')
    .forEach((el) => el.addEventListener('click', () => (win.location.hash = 'chat')));
};

render();
win.addEventListener('hashchange', () => win.location.reload());

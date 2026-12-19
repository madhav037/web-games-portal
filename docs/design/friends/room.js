const win = globalThis;
const doc = win.document;
const variant = doc.documentElement.dataset.variant;
const icon = win.kitIcon;
const STATES = [
  ['sheet', 'Invite sheet with Friends'],
  ['sent', 'Invite sent'],
  ['nofriends', 'No friends yet'],
  ['paused', 'Chat paused'],
  ['card', 'Room invite in the panel'],
  ['dock', 'Room invite, drawer closed'],
];
const state = win.kitState(STATES, 'sheet');
const ART = '../canvas/assets/';
const LINK = 'playnest.com/r/b7k2m9qp';

const inviteSheetFlow = ['sheet', 'sent', 'nofriends', 'paused'].includes(state);
const inSheet = inviteSheetFlow && variant !== 'c';
const drawerOpen = (inviteSheetFlow && variant === 'c') || state === 'card';

const FRIENDS = win.KIT_FRIENDS.map((f) =>
  f.n === 'Mia' ? { ...f, p: 'in-room', g: 'Color by Number', member: true } : f,
);

const inviteCell = (f) => {
  if (f.member) return '<span class="tag quiet">In this room</span>';
  if (state === 'paused') return '';
  if (state === 'sent' && f.n === 'Ava')
    return `<span class="sent" role="status">${icon('check', 18)}Invited</span>`;
  return `<button class="btn btn-outline mini" aria-label="Invite ${f.n}">Invite</button>`;
};
const friendRows = () =>
  `<ul class="friend-list compact">${FRIENDS.map((f) => `<li><span class="who"><span class="n">${f.n}</span>${f.member ? '' : win.kitPresence(f)}</span>${inviteCell(f)}</li>`).join('')}</ul>`;

const allFriends = '<a class="text-link" href="#">All friends</a>';
const friendsHint =
  state === 'paused'
    ? '<div class="notice calm" role="status"><span>Chat is paused until Tue 22 Dec, 14:00, so you can\u2019t invite friends until then. You can still send the room link.</span></div>'
    : `<p class="hint">Your invite shows on their Friends screen, or in the room they\u2019re in, for 10 minutes. Nobody gets a notification. ${allFriends}</p>`;
const friendsBlock = () => {
  if (state === 'nofriends')
    return `<p class="soft">Friends you add show here, so you can invite them without a link. <a class="text-link" href="#">Add a friend</a></p>`;
  return `${friendRows()}${friendsHint}`;
};

const linkBox = `<div class="link-box"><span>${LINK}</span><button class="btn btn-ink btn-sm">${icon('copy', 18)}Copy</button></div>`;

const sheet = () => {
  if (!inSheet) return '';
  const head = `<span class="grab" aria-hidden="true"></span><h2 id="sh">Invite friends</h2><button class="icon-btn x" aria-label="Close">${icon('x')}</button>`;
  if (variant === 'b') {
    const tabs = `<div class="tabs" role="tablist" style="padding:0;border:0"><button role="tab" aria-selected="false">${icon('link', 18)}Send the link</button><button role="tab" aria-selected="true">${icon('friends', 18)}Your friends</button></div>`;
    return `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">${head}${tabs}${friendsBlock()}</div>`;
  }
  return `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">${head}<p class="soft">Send this link, or invite a friend straight in. Up to 8 in a room.</p>${linkBox}<h3 style="font-size:var(--text-display-sm)">Your friends</h3>${friendsBlock()}</div>`;
};

const invite = (cls) =>
  `<section class="invite-card" aria-label="Room invite"><p class="t">Leo invited you to play Water Sort</p><p class="small">Join opens Leo\u2019s room in this tab.</p><div class="row"><a class="btn btn-ink btn-sm" href="#">Join</a><button class="btn btn-outline btn-sm">Dismiss</button></div></section>`.replace(
    'class="invite-card"',
    `class="invite-card${cls}"`,
  );
const strip = `<div class="inv-line strip" role="status"><p class="t">Leo invited you to Water Sort</p><div class="row"><a class="btn btn-ink btn-sm" href="#">Join</a><button class="btn btn-text btn-sm" aria-label="Dismiss Leo\u2019s invite">${icon('x', 18)}</button></div></div>`;

const messages = [
  '<p class="sys">Mia made this room \u00b7 Today 4:02 pm</p>',
  '<div class="msg"><div class="who">Mia</div><p>ok who wants to go first</p></div>',
  '<div class="msg me"><div class="who">You</div><p>me! give me a sec</p></div>',
  '<div class="msg"><div class="who">Mia</div><p>level 12 is so hard</p></div>',
].join('');
const composer = `<div class="composer"><form onsubmit="return false"><label class="sr-only" for="msg">Message your friends</label><input id="msg" class="field" maxlength="500" placeholder="Message your friends"><button class="send" aria-label="Send">${icon('next')}</button></form></div>`;

const panel = () => {
  const close = `<button class="icon-btn phone-only" aria-label="Close chat">${icon('x')}</button>`;
  if (variant === 'c' && inviteSheetFlow)
    return `<section class="panel" aria-label="Room"><div class="panel-head"><button class="icon-btn" aria-label="Back to chat">${icon('back')}</button><h2>Invite friends</h2>${close}</div><div class="panel-body">${linkBox}<h3 style="font-size:var(--text-display-sm)">Your friends</h3>${friendsBlock()}</div></section>`;
  const showCard = ['card', 'dock'].includes(state);
  const top = showCard && variant === 'a' ? invite('') : '';
  const bottom = showCard && variant === 'b' ? invite('') : '';
  const stripHtml = showCard && variant === 'c' ? strip : '';
  return `<section class="panel" aria-label="Room chat"><div class="panel-head"><h2>Room chat<span class="who">2 of 8 in this room</span></h2><button class="icon-btn" aria-label="Members">${icon('friends')}</button><button class="icon-btn" aria-label="Invite friends"${inviteSheetFlow ? ' aria-expanded="true"' : ''}>${icon('link')}</button>${close}</div>${stripHtml}<div class="panel-body" aria-live="polite">${top}${messages}${bottom}</div>${composer}</section>`;
};

const dock = () => {
  const line = state === 'dock' ? 'Leo invited you to Water Sort' : 'Mia: level 12 is so hard';
  return `<button class="dock" aria-expanded="${drawerOpen}">${icon('friends')}<span>Chat</span><span class="last">${line}</span></button>`;
};

const NEXT = [
  ['91739e962a86a791f606673343ed8699', 'Block Blast'],
  ['93c9a5318440763158b7121563091292', 'Water Sort'],
  ['957a6fe2cbbd3bf5b1adade5ba6ba0e2', 'Mahjong Link'],
];
const rail = `<section aria-label="Play next"><h2 class="section-h">Play next</h2><div class="rail">${NEXT.map(([a, t]) => `<a class="tile wide" href="#"><img src="${ART}${a}.webp" alt="">${t}</a>`).join('')}</div></section>`;

const NOTES = {
  a: '<b>A \u00b7 In the Sheet.</b> Spec 21\u2019s invite Sheet keeps the room link on top and lists your Friends under it, each with Presence and Invite; a Friend already in the room is marked. A Room invite for another room arrives as a sun card pinned to the top of the chat.',
  b: '<b>B \u00b7 Sheet tabs.</b> The same Sheet with two tabs, "Send the link" and "Your friends". A Room invite for another room arrives as a sun card at the bottom of the chat, where new messages appear.',
  c: '<b>C \u00b7 Panel view.</b> The panel\u2019s link icon opens an "Invite friends" view inside the panel (the drawer on phones, which stops at the Game\u2019s edge), with the link and your Friends; back returns to the chat. A Room invite for another room is a slim sun strip under the panel header with Join and \u00d7.',
};

doc.body.className = `v-b${drawerOpen ? ' drawer-open' : ''}${win.self !== win.top ? ' embed' : ''}`;
doc.body.innerHTML = `${win.kitBar(STATES, state)}<div class="page"><header class="topbar"><a class="icon-btn sun" href="#" aria-label="Back to games">${icon('back', 22)}</a><div class="wm"><span class="wordmark">playnest</span></div><p class="title">Color by Number</p><div class="acts"><button class="icon-btn outline" aria-label="Share this game">${icon('share')}</button></div></header><div class="layout"><div class="main-col"><div class="stage"><img src="${ART}0662d6d5b3e7f5f0f8481614cd74ac52.webp" alt=""><span class="disc">Play</span></div>${dock()}<div class="heading-row"><div><h1>Color by Number</h1></div><button class="btn btn-outline">${icon('friends')}Invite friends</button></div>${rail}<p class="note">${NOTES[variant]}</p></div><aside class="side-col">${drawerOpen ? '<div class="scrim phone-only"></div>' : ''}${panel()}</aside></div></div>${sheet()}`;
win.addEventListener('hashchange', () => win.location.reload());

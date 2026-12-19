const STATES = [
  ['join', 'Join voice'],
  ['asking', 'Mic: asking'],
  ['refused', 'Mic: blocked'],
  ['nomic', 'No microphone'],
  ['talking', 'In Voice (4)'],
  ['micoff', 'Mic off (2)'],
  ['playing', 'Playing, drawer shut'],
  ['full', 'Voice is full'],
  ['unavailable', 'Chat paused'],
  ['reconnecting', 'Reconnecting'],
  ['tile', 'Tile options'],
  ['report', 'Report from a tile'],
  ['members', 'Member list'],
  ['fullscreen', 'Fullscreen pill'],
];
const REASONS = [
  'Mean or bullying',
  'Sexual or creepy',
  'Asking for personal details or to meet',
  'Spam',
  'Seems under 13',
  'Something else',
];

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
  exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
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
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5z"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  micoff:
    '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6"/>',
};
const icon = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

const variant = doc.documentElement.dataset.variant;
const state = STATES.some(([key]) => key === win.location.hash.slice(1))
  ? win.location.hash.slice(1)
  : 'join';
const IN_VOICE = [
  'talking',
  'micoff',
  'playing',
  'reconnecting',
  'tile',
  'report',
  'members',
  'fullscreen',
];
const MIC_STEPS = ['asking', 'refused', 'nomic'];
const inVoice = IN_VOICE.includes(state);
const paused = state === 'unavailable';
const micOn = state !== 'micoff';
const panelViews = ['report', 'members', 'unavailable'];
const drawerOpen = (() => {
  if (['join', 'playing', 'fullscreen'].includes(state)) return false;
  if (variant === 'b') return panelViews.includes(state);
  return true;
})();

const YOU = { name: 'You', face: 'sun', me: true };
const MIA = { name: 'Mia', face: 'cobalt' };
const LEO = { name: 'Leo', face: 'puzzle' };
const AVA = { name: 'Ava', face: '' };
const people = () => {
  if (state === 'micoff')
    return [
      { ...YOU, off: true },
      { ...MIA, speaking: true },
    ];
  if (state === 'reconnecting')
    return [YOU, { ...MIA, connecting: true }, { ...LEO, connecting: true }];
  return [YOU, { ...MIA, speaking: true }, { ...LEO, off: true }, { ...AVA, connecting: true }];
};
const seated = state === 'full' ? [MIA, LEO, AVA, { name: 'Zed', face: 'sun' }] : [MIA, LEO];

const face = (p) => `<span class="face ${p.face}" aria-hidden="true">${p.name[0]}</span>`;
const faces = (list) => `<span class="faces">${list.map(face).join('')}</span>`;
const names = (list) =>
  list.length === 1
    ? list[0].name
    : `${list
        .slice(0, -1)
        .map((p) => p.name)
        .join(', ')} and ${list[list.length - 1].name}`;

const status = (p) => {
  if (p.connecting) return '<span class="st"><span class="pulse"></span>Connecting</span>';
  if (p.me)
    return `<span class="st">${icon(p.off ? 'micoff' : 'mic')}Mic ${p.off ? 'off' : 'on'}</span>`;
  if (p.off) return '<span class="st">Mic off</span>';
  if (p.speaking) return '<span class="st">Talking</span>';
  return '<span class="st">&nbsp;</span>';
};
const tile = (p) => {
  const cls = `vtile${p.me ? ' me' : ''}${p.speaking ? ' speaking' : ''}${p.connecting ? ' connecting' : ''}`;
  const mark = p.off ? `<span class="mark" title="Mic off">${icon('micoff')}</span>` : '';
  const open = state === 'tile' && p === people()[2];
  const opt = p.me
    ? ''
    : `<button class="icon-btn opt" aria-label="Options for ${p.name}" aria-expanded="${open}">${icon('more')}</button>`;
  const label = `${p.name}${p.me ? ', you' : ''}${p.speaking ? ', talking' : ''}${p.off ? ', mic off' : ''}${p.connecting ? ', connecting' : ''}`;
  const txt = `<span class="txt"><span class="nm">${p.name}</span>${status(p)}</span>`;
  return `<li class="${cls}" aria-label="${label}">${variant === 'b' ? `${face(p)}${txt}${mark}${opt}` : `${opt}${face(p)}${txt}${mark}`}</li>`;
};
const tiles = () =>
  `<ul class="tiles" aria-label="In Voice" aria-live="polite">${people().map(tile).join('')}</ul>`;

const never = `<p class="hint never">${icon('lock')}Voice is never recorded.</p>`;
const btnOutline = variant === 'b' ? 'btn on-bar-outline' : 'btn btn-outline';
const btnMain = variant === 'b' ? 'btn on-bar' : 'btn btn-ink';
const micToggle = () =>
  `<button class="${btnOutline} btn-sm" aria-pressed="${!micOn}">${icon(micOn ? 'mic' : 'micoff')}Mic off</button>`;
const leaveBtn = `<button class="btn btn-text btn-sm">${icon('leave')}Leave voice</button>`;
const controls = () => `<div class="controls">${micToggle()}${leaveBtn}</div>`;

const joinHead = () => {
  const who = seated.length
    ? `${names(seated)} ${seated.length === 1 ? 'is' : 'are'} in Voice`
    : 'Nobody is in Voice yet';
  const button =
    state === 'full' ? '' : `<button class="${btnMain} btn-sm">${icon('mic')}Join voice</button>`;
  return `<div class="voice-head">${faces(seated)}<span class="grow">Voice<span class="who">${who}</span></span>${button}</div>`;
};

const vcard = (title, body, opts = {}) =>
  `<div class="vcard${opts.stop ? ' stop' : ''}" role="${opts.stop ? 'alert' : 'status'}"><h3>${icon(opts.icon || 'mic')}${title}</h3>${body}</div>`;
const notNow = '<button class="btn btn-text btn-sm">Not now</button>';
const stillChat = '<p class="hint">You can still chat and play.</p>';
const micCard = () => {
  if (state === 'asking')
    return vcard(
      'Allow your microphone',
      `<p class="small soft">Your browser is asking to use your microphone. Choose <b>Allow</b> to start talking.</p><div class="row"><button class="btn btn-outline btn-sm">Cancel</button></div>`,
    );
  if (state === 'refused')
    return vcard(
      'Your microphone is blocked',
      `<p class="small soft">Your browser is set to block the microphone here. To talk:</p><ol><li>Tap the icon beside the web address (a lock or sliders).</li><li>Set Microphone to Allow.</li><li>Come back and tap Try again.</li></ol><div class="row"><button class="btn btn-ink btn-sm">Try again</button>${notNow}</div>${stillChat}`,
      { stop: true, icon: 'micoff' },
    );
  return vcard(
    'No microphone found',
    `<p class="small soft">We couldn\u2019t find a microphone on this device. Plug in a headset or check your sound settings, then try again.</p><div class="row"><button class="btn btn-ink btn-sm">Try again</button>${notNow}</div>${stillChat}`,
    { stop: true, icon: 'micoff' },
  );
};
const fullCard = () =>
  vcard(
    'Voice is full',
    `<p class="small soft">${names(seated)} are in Voice; 4 is the most at once. Join voice comes back when someone leaves. The chat works as usual.</p>`,
    { icon: 'friends' },
  );
const reconnectLine =
  '<div class="status" role="status"><span class="pulse"></span>Reconnecting Voice\u2026 Your mic stays as you set it.</div>';
const tileMenu = () =>
  state === 'tile'
    ? `<div class="tile-menu" role="group" aria-label="Leo"><b class="display">Leo</b><div class="row"><button class="btn btn-outline btn-sm" aria-pressed="false" aria-label="Mute Leo: hide messages and voice">${icon('mute')}Mute</button><button class="btn btn-outline btn-sm">${icon('flag')}Report Leo</button></div><p class="hint">Mute: hide Leo\u2019s messages and voice, on this device. Leo isn\u2019t told.</p></div>`
    : '';

const voiceContent = () => {
  if (MIC_STEPS.includes(state)) return `${joinHead()}${micCard()}${never}`;
  if (state === 'full') return `${joinHead()}${fullCard()}`;
  if (!inVoice) return `${joinHead()}${never}`;
  return `${state === 'reconnecting' ? reconnectLine : ''}${tiles()}${tileMenu()}${controls()}`;
};

const ownerTag = `<span class="tag">${icon('crown')}Owner</span>`;
const bubble = (who, text, opts = {}) =>
  `<div class="msg${opts.me ? ' me' : ''}"><div class="who">${who}${opts.owner ? ownerTag : ''}</div><p>${text}</p></div>`;
const messages = () =>
  [
    '<p class="sys">Mia made this room \u00b7 Today 4:02 pm</p>',
    bubble('Mia', 'ok who wants to go first', { owner: true }),
    bubble('You', 'me! give me a sec', { me: true }),
    inVoice ? '<p class="sys">Leo joined Voice</p>' : '',
    bubble('Leo', 'level 12 is so hard'),
    bubble('Mia', 'join voice its easier', { owner: true }),
  ].join('');
const composer = `<div class="composer"><form onsubmit="return false"><label class="sr-only" for="msg">Message your friends</label><input id="msg" class="field" maxlength="500" placeholder="Message your friends"><button class="send" aria-label="Send">${icon('send')}</button></form></div>`;

const inVoiceTag = () => {
  if (variant === 'c')
    return `<span class="soft" title="In Voice">${icon('mic')}<span class="sr-only">in Voice</span></span>`;
  return `<span class="tag quiet">${icon('mic')}In Voice</span>`;
};
const memberRow = (name, opts = {}) => {
  const tags = `${opts.owner ? ownerTag : ''}${opts.voice && variant !== 'b' ? inVoiceTag() : ''}`;
  if (opts.me)
    return `<li><span class="nm">You${tags}</span><button class="btn btn-text mini">Change name</button></li>`;
  return `<li><span class="nm">${name}${tags}</span><div class="acts"><button class="btn btn-outline mini" aria-pressed="false" aria-label="Mute ${name}: hide messages and voice">Mute</button><button class="btn btn-outline mini">Report</button><button class="btn btn-outline mini">Block</button></div></li>`;
};
const memberList = () => {
  const hint =
    '<p class="hint">Mute: hide messages and voice from someone, on this device. Block: neither of you sees the other\u2019s messages or hears the other in Voice, in any room. Nobody is told.</p>';
  const voiceRows = [
    memberRow('You', { me: true, voice: true }),
    memberRow('Mia', { owner: true, voice: true }),
    memberRow('Leo', { voice: true }),
    memberRow('Ava', { voice: true }),
  ];
  const restRows = [memberRow('Sam')];
  const list =
    variant === 'b'
      ? `<h3 class="group-h">${icon('mic')} In Voice (4)</h3><ul class="members">${voiceRows.join('')}</ul><h3 class="group-h">In the room</h3><ul class="members">${restRows.join('')}</ul>`
      : `<ul class="members">${[...voiceRows, ...restRows].join('')}</ul>`;
  return `${hint}${list}<button class="btn btn-text start">${icon('leave')}Leave room</button>`;
};
const reportView = () =>
  `<div class="voice-head">${face(LEO)}<span class="grow">Leo<span class="who">In Voice with you</span></span></div><p class="ask">Why are you reporting Leo?</p><ul class="reason-list">${REASONS.map((r) => `<li><button class="reason-opt">${r}<span class="go">${icon('next')}</span></button></li>`).join('')}</ul><p class="hint">Leo isn\u2019t told who reported. Voice is never recorded, so our team looks at your reason and the room\u2019s recent messages.</p>`;
const contact = '<a class="text-link" href="#">Contact us</a>';
const pausedCard = `<div class="card"><h3>${icon('clock')} Chat is paused</h3><p class="soft">Until Tue 22 Dec, 14:00.</p><p class="soft">An admin checked a report and found a message from you that broke the room rules. Voice is paused until then too.</p><p class="soft">Every game still plays. Questions? ${contact}</p></div>`;

const panelView = () => {
  if (state === 'members') return { title: 'In this room', back: true, body: memberList() };
  if (state === 'report') return { title: 'Report Leo', back: true, body: reportView() };
  if (paused) return { title: 'Room chat', bare: true, body: pausedCard };
  return { title: 'Room chat', body: messages(), foot: composer };
};
const cTab = () => {
  if (variant !== 'c' || paused || ['members', 'report'].includes(state)) return '';
  const voiceTab = [...MIC_STEPS, 'talking', 'micoff', 'full', 'reconnecting', 'tile'].includes(
    state,
  );
  const count = inVoice ? people().length : seated.length;
  return {
    voiceTab,
    html: `<div class="tabs" role="tablist"><button role="tab" aria-selected="${!voiceTab}">${icon('chat')}Chat</button><button role="tab" aria-selected="${voiceTab}">${icon(inVoice && !micOn ? 'micoff' : 'mic')}Voice <span class="count">${count} in Voice</span></button></div>`,
  };
};
const cStrip = () =>
  inVoice
    ? `<div class="voice-strip" role="status"><span class="dot${micOn ? '' : ' off'}"></span><span class="grow">In Voice \u00b7 Mic ${micOn ? 'on' : 'off'}</span>${micToggle()}</div>`
    : `<div class="voice-strip">${faces(seated)}<span class="grow">${names(seated)} are in Voice</span><button class="btn btn-ink btn-sm">${icon('mic')}Join voice</button></div>`;

const panel = () => {
  const v = panelView();
  const close = `<button class="icon-btn phone-only" aria-label="Close chat">${icon('x')}</button>`;
  const back = v.back
    ? `<button class="icon-btn" aria-label="Back to chat">${icon('back')}</button>`
    : '';
  const acts =
    v.bare || v.back
      ? ''
      : `<button class="icon-btn" aria-label="Members">${icon('friends')}</button><button class="icon-btn" aria-label="Invite friends">${icon('link')}</button>`;
  const sub =
    v.bare || v.back
      ? ''
      : `<span class="who">${state === 'full' ? 5 : 4} of 8 in this room</span>`;
  const head = `<div class="panel-head">${back}<h2>${v.title}${sub}</h2>${acts}${close}</div>`;
  let middle = '';
  let body = v.body;
  let foot = v.foot || '';
  if (variant === 'a' && !paused)
    middle = `<div class="voice" aria-label="Voice">${voiceContent()}</div>`;
  const tab = cTab();
  if (tab) {
    middle = tab.html;
    if (tab.voiceTab) {
      body = `<div class="voice-view">${voiceContent()}</div>`;
      foot = '';
    } else middle += cStrip();
  }
  if (variant === 'c' && ['members', 'report'].includes(state)) middle = cStrip();
  return `<section class="panel" aria-label="Room chat">${head}${middle}<div class="panel-body" aria-live="polite">${body}</div>${foot}</section>`;
};

const dock = () => {
  const chat = `<button class="dock" aria-expanded="${drawerOpen}">${icon('chat')}<span>Chat</span><span class="last">Mia: join voice its easier</span></button>`;
  if (paused || variant === 'b') return chat;
  if (variant === 'a') {
    let btn = `<button class="dock-voice">${icon('mic')}Join voice</button>`;
    if (state === 'full')
      btn = `<button class="dock-voice" disabled>${icon('mic')}Voice full</button>`;
    if (MIC_STEPS.includes(state))
      btn = `<button class="dock-voice" disabled>${icon('mic')}Join voice</button>`;
    if (inVoice)
      btn = `<button class="dock-voice on" aria-pressed="${!micOn}">${micOn ? '<span class="dot"></span>' : ''}${icon(micOn ? 'mic' : 'micoff')}Mic off</button>`;
    return `<div class="dockbar">${chat}${btn}</div>`;
  }
  const seg = inVoice
    ? `<button class="dock-seg" aria-label="Voice, mic ${micOn ? 'on' : 'off'}">${micOn ? '<span class="dot"></span>' : ''}${icon(micOn ? 'mic' : 'micoff')}Mic ${micOn ? 'on' : 'off'}</button>`
    : `<button class="dock-seg">${icon('mic')}Voice ${seated.length}</button>`;
  return `<div class="dockbar">${chat}${seg}</div>`;
};

const vbar = () => {
  if (variant !== 'b' || paused) return '';
  return `<section class="vbar" aria-label="Voice">${voiceContent()}</section>`;
};

const fullscreen = () => {
  if (state !== 'fullscreen') return '';
  const dot = micOn ? '<span class="dot"></span>' : '';
  const chatPill = `<button class="bubble pill" aria-label="Open chat, 2 new messages">${icon('chat')}Chat <span class="badge">2</span></button>`;
  const mic = (cls, text) =>
    `<button class="mic-pill ${cls}" aria-pressed="${!micOn}" aria-label="Mic off">${dot}${icon(micOn ? 'mic' : 'micoff')}${text}</button>`;
  const controlsFs = {
    a: `<div class="combo">${chatPill}${mic('', 'Mic off')}</div>`,
    b: `${chatPill}${mic('left', 'Mic off')}`,
    c: `${chatPill}${mic('under', '')}`,
  }[variant];
  return `<div class="fs"><img src="${ART}0662d6d5b3e7f5f0f8481614cd74ac52.webp" alt="Color by Number, playing"><button class="icon-btn exit" aria-label="Exit fullscreen">${icon('exit')}</button>${controlsFs}</div>`;
};

const railTiles = NEXT.map(
  ([art, title]) =>
    `<a class="tile wide" href="#"><img src="${ART}${art}.webp" alt="">${title}</a>`,
).join('');
const rail = `<section aria-label="Play next"><h2 class="section-h">Play next</h2><div class="rail">${railTiles}</div></section>`;

const NOTES = {
  a: '<b>A \u00b7 Voice at the top of the panel.</b> On desktop a Voice block sits between the panel header and the messages: who is in Voice and Join voice, then once you join a row of up to 4 tiles with Mic off and Leave voice. On phones the dock under the Game gains a Join voice button that becomes the Mic off toggle once you are in, so the mic state and Mic off are always on screen without opening the drawer; the drawer opens on the same Voice block. Fullscreen: Mic off joins the Chat pill as one pill.',
  b: '<b>B \u00b7 Voice bar under the Game.</b> A dark bar right under the Game holds Voice on every screen: who is in Voice and Join voice, the mic prompts, then small round tiles with Mic off and Leave voice. The chat panel and the dock stay exactly as specs 21 and 22 built them. The bar pushes the page down by its height on phones while you are in Voice. Fullscreen: a separate Mic off pill beside the Chat pill.',
  c: '<b>C \u00b7 Voice tab in the panel.</b> The room panel gets Chat and Voice tabs; the Voice tab shows large 2-by-2 tiles with Mic off and Leave voice, and the Chat tab shows a thin "In Voice \u00b7 Mic on" strip with Mic off while you are in. On phones the dock gains a Voice segment showing the mic state; tapping it opens the drawer on the Voice tab. Fullscreen: a round mic button under the exit button.',
};

const render = () => {
  doc.body.className = `v-b${drawerOpen ? ' drawer-open' : ''}${win.self !== win.top ? ' embed' : ''}`;
  doc.body.innerHTML = `<nav class="state-bar" aria-label="States">${STATES.map(([key, label]) => `<a href="#${key}"${key === state ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</nav>
<div class="page"><header class="topbar"><a class="icon-btn sun" href="#" aria-label="Back to games">${icon('back')}</a><div class="wm"><span class="wordmark">playnest</span></div><p class="title">Color by Number</p><div class="acts"><button class="icon-btn outline" aria-label="Fullscreen">${icon('full')}</button><button class="icon-btn outline" aria-label="Share this game">${icon('share')}</button></div></header><div class="layout"><div class="main-col"><div class="stage"><img src="${ART}0662d6d5b3e7f5f0f8481614cd74ac52.webp" alt=""><span class="disc">Play</span></div>${vbar()}${dock()}<div class="heading-row"><div><h1>Color by Number</h1></div>${paused ? '' : `<button class="btn btn-outline">${icon('friends')}Invite friends</button>`}</div>${rail}<p class="note">${NOTES[variant]}</p></div><aside class="side-col">${drawerOpen ? '<div class="scrim phone-only"></div>' : ''}${panel()}</aside></div></div>${fullscreen()}`;
};

render();
win.addEventListener('hashchange', () => win.location.reload());

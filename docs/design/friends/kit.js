const kitWin = globalThis;

const KIT_PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  friends:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  lib: '<path d="M5 4v16M9 4v16M13 5l4 15"/>',
  out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
};

const kitIcon = (name, size = 20) =>
  `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${KIT_PATHS[name]}</svg>`;

const kitState = (states, fallback) => {
  const key = kitWin.location.hash.slice(1);
  return states.some(([k]) => k === key) ? key : fallback;
};

const kitBar = (states, current) =>
  `<nav class="state-bar" aria-label="States">${states.map(([key, label]) => `<a href="#${key}"${key === current ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</nav>`;

const kitTab = (name, label, current) =>
  `<a href="#"${current ? ' aria-current="page"' : ''}>${kitIcon(name, 22)}${label}</a>`;

const kitTabbar = (current) =>
  `<nav class="tabbar" aria-label="Main">${kitTab('home', 'Home', current === 'home')}${kitTab('grid', 'Browse', false)}${kitTab('search', 'Search', false)}${kitTab('lib', 'Library', current === 'lib')}</nav>`;

const kitHead = (extra = '') =>
  `<header class="site-head"><span class="wordmark">playnest</span><div class="acts">${extra}<a class="avatar" href="#" aria-label="Your account">S</a></div></header>`;

const kitPresence = (f) => {
  if (f.p === 'in-room')
    return `<span class="presence in-room"><span class="dot" aria-hidden="true"></span>In a room \u00b7 ${f.g}</span>`;
  if (f.p === 'playing')
    return `<span class="presence"><span class="dot" aria-hidden="true"></span>Playing ${f.g}</span>`;
  if (f.p === 'online')
    return '<span class="presence"><span class="dot" aria-hidden="true"></span>Online</span>';
  return '';
};

const KIT_FRIENDS = [
  { n: 'Mia', p: 'in-room', g: 'Color by Number' },
  { n: 'Leo', p: 'playing', g: 'Water Sort' },
  { n: 'Ava', p: 'online' },
  { n: 'Rex_22', p: 'none' },
  { n: 'Zoe', p: 'none' },
];

const kitRender = (html) => {
  kitWin.document.body.className = kitWin.self !== kitWin.top ? 'embed' : '';
  kitWin.document.body.innerHTML = html;
  kitWin.addEventListener('hashchange', () => kitWin.location.reload());
};

Object.assign(kitWin, {
  kitIcon,
  kitState,
  kitBar,
  kitTabbar,
  kitHead,
  kitPresence,
  kitRender,
  KIT_FRIENDS,
});

{
  const { document, location } = globalThis;

  const paths = {
    play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
    search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>',
    monitor:
      '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    friends:
      '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
    home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    browse:
      '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    library: '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>',
    bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
    bellOff:
      '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742"/><path d="m2 2 20 20"/><path d="M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    share:
      '<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
    add: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 12h8"/><path d="M12 8v8"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="M4.929 4.929 19.07 19.071"/>',
    signOut:
      '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
    devices:
      '<path d="M10 14v4"/><path d="M18 5a2 2 0 00-2-2H4a2 2 0 00-2 2v7a2 2 0 002 2h7"/><path d="M7 18h4"/><rect x="15" y="9" width="7" height="12" rx="2"/>',
    moon: '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
    send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    chess:
      '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
    plane:
      '<path d="M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904z"/><path d="M6 12h16"/>',
    marble: '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="12" r="10"/>',
    tiles:
      '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
    rocket:
      '<path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09"/><path d="M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05"/>',
  };

  const icon = (name, size = 20, className = '') =>
    `<svg class="i flex-none ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;

  const looks = {
    ink: 'bg-bar px-7 font-display text-white',
    outline: 'border-line border-ink bg-panel px-5 font-display text-ink',
    onSun: 'border-line border-on-brand! bg-transparent! px-5 font-display text-on-brand!',
    text: 'px-2.5 text-soft',
  };

  const button = (label, { look = 'outline', size = 'min-h-12', go = '', wide = false } = {}) =>
    `<button type="button" class="inline-flex items-center justify-center gap-2 rounded-full font-bold motion-press text-base ${size} ${looks[look]} ${wide ? 'w-full' : ''}"${go ? ` data-go="${go}"` : ''}>${label}</button>`;

  const switchButton = (checked, label, go = '') =>
    `<button type="button" role="switch" aria-checked="${checked}" aria-label="${label}"${go ? ` data-go="${go}"` : ''} class="relative h-8 w-13 flex-none rounded-full border-line border-ink bg-skeleton p-0 focus-visible:focus-ring after:absolute after:top-0.75 after:left-0.75 after:size-5.25 after:rounded-full after:bg-ink after:transition-[translate] after:duration-200 after:ease-spring after:content-[''] aria-checked:bg-sun aria-checked:after:translate-x-5 aria-checked:after:bg-on-brand"></button>`;

  const card = (body) =>
    `<div class="grid gap-3.5 rounded-lg border-line border-ink bg-panel p-5">${body}</div>`;

  const games = {
    chess: { title: 'Master Chess', category: 'Board & Card', colour: '#c39bff', glyph: 'chess' },
    plane: { title: 'Paper Plane Drift', category: 'Arcade', colour: '#d4e83a', glyph: 'plane' },
    marble: { title: 'Marble Garden', category: 'Puzzle', colour: '#3d9bff', glyph: 'marble' },
    tiles: { title: 'Tower of Tiles', category: 'Puzzle', colour: '#3d9bff', glyph: 'tiles' },
    rocket: { title: 'Rocket Rally', category: 'Racing', colour: '#ff7043', glyph: 'rocket' },
  };

  const art = (game, className = '') =>
    `<span class="pn-art ${className}" style="--cat: ${games[game].colour}" aria-hidden="true">${icon(games[game].glyph, 24)}</span>`;

  const phrases = {
    invite: (game, who) => [`${who} invited you to play ${game}`, `${who} invited you to play`],
    challenge: (game) => [
      `A friend opened your ${game} challenge`,
      'A friend opened your challenge',
    ],
    weekly: (game) => [`New this week: ${game}`, 'New this week'],
  };

  const message = (variant, kind, game = 'Master Chess', who = 'Sam') => {
    const [whole, phrase] = phrases[kind](game, who);
    if (variant === 'a') return { title: whole };
    return variant === 'b' ? { title: phrase, body: game } : { title: game, body: phrase };
  };

  const notice = (variant, kind, { game = 'chess', title = games[game].title, who } = {}) => {
    const text = message(variant, kind, title, who);
    const picture = { b: art(game, 'pn-side'), c: art(game, 'pn-wide') }[variant] ?? '';
    return `<div class="pn-note"><span class="pn-app" aria-hidden="true">${icon('play', 20)}</span><div class="pn-words"><span class="pn-from">playnest.example · now</span><strong>${text.title}</strong>${text.body ? `<span>${text.body}</span>` : ''}</div>${picture}</div>`;
  };

  const tabs = { home: 'Home', browse: 'Browse', search: 'Search', library: 'Library' };

  const page = (main) => `
<header class="page-container flex flex-wrap items-center justify-between gap-x-2 gap-y-1 md:gap-x-6 pt-2 pb-3 md:gap-y-3 md:pt-4 md:pb-3">
  <span class="inline-flex min-h-11 items-center gap-1 font-display font-bold lowercase text-display-xl">Playnest${icon('play', 18, 'fill-current text-tomato')}</span>
  <div class="flex items-center md:order-last md:gap-1">
    <span class="hidden md:block">${button('Library', { look: 'text', size: 'min-h-11' })}</span>
    <span class="inline-flex size-11 items-center justify-center md:hidden">${icon('search', 24)}</span>
    <span class="flex h-11 w-22 flex-none items-center justify-end md:w-26"><span class="inline-flex size-11 items-center justify-center rounded-full border-line border-on-brand sun-surface font-display text-xl leading-none font-bold">P</span></span>
  </div>
  <div class="hidden max-w-140 flex-1 basis-70 md:block"><span class="flex h-12.5 items-center gap-2 rounded-full border-line border-ink bg-panel px-4.5 text-lg font-bold text-soft">${icon('search')}Find a game</span></div>
  <ul class="flex w-full flex-wrap gap-x-3.5 gap-y-1 text-xs font-bold text-soft md:ml-auto md:w-auto md:gap-x-4 md:text-sm">${['Free', 'No sign-up', 'Family-safe games'].map((line) => `<li class="inline-flex items-center gap-1">${icon('check', 16, 'text-safe')}${line}</li>`).join('')}</ul>
</header>
${main}
<div aria-hidden="true" class="h-26 md:hidden"></div>
<nav aria-label="Main" class="fixed inset-x-3 bottom-3 z-10 rounded-lg bg-bar p-1.5 text-white shadow-float md:hidden"><ul class="grid grid-cols-4 gap-1">${Object.entries(
    tabs,
  )
    .map(
      ([name, label]) =>
        `<li><span class="flex min-h-11 flex-col items-center gap-px rounded-md pt-1.5 pb-1 text-xs font-extrabold">${icon(name, 22)}${label}</span></li>`,
    )
    .join('')}</ul></nav>`;

  const query = new URLSearchParams(location.search);
  const choice = (name, allowed) =>
    allowed.includes(query.get(name)) ? query.get(name) : allowed[0];

  const mount = (render, step) => {
    const root = document.querySelector('#app');
    root.innerHTML = render();
    document.addEventListener('click', ({ target }) => {
      const pressed = target.closest('button');
      if (!pressed) return;
      const { go } = pressed.dataset;
      if (!go) {
        if (pressed.getAttribute('role') === 'switch') {
          pressed.setAttribute('aria-checked', pressed.getAttribute('aria-checked') !== 'true');
        }
        return;
      }
      step(go);
      root.innerHTML = render();
      (
        root.querySelector('[data-focus]') ??
        root.querySelector(`[data-go="${go}"]`) ??
        root.querySelector('[data-after]')
      )?.focus();
    });
  };

  globalThis.kit = {
    icon,
    button,
    switchButton,
    card,
    games,
    art,
    message,
    notice,
    page,
    choice,
    mount,
    limits: 'At most 5 a day in total, and none from 9&nbsp;pm to 8&nbsp;am.',
  };
}

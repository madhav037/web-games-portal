{
  const { icon, button, switchButton, card, notice, page, choice, mount, limits } = globalThis.kit;

  const variant = choice('v', ['a', 'b', 'c']);
  const invited = choice('invite', ['0', '1']) === '1';
  let answer = choice('s', ['ask', 'on', 'later', 'blocked']);

  const pair = (look, size) =>
    button('Turn on', { look, size, go: 'on', wide: true }) +
    button('Not now', { look, size, go: 'later', wide: true });

  const answers = {
    on: ['bell', 'Room invites are on for this device. You can change this in Account.'],
    later: ['check', 'OK, we won’t ask again on this device. You can turn it on in Account.'],
    blocked: [
      'bellOff',
      'Your browser is blocking notifications. Account shows how to allow them.',
    ],
  };

  const answered = () => {
    const [name, line] = answers[answer];
    return `<p role="status" tabindex="-1" data-focus class="flex items-start gap-2.5 text-sm font-bold">${icon(name)}<span>${line}</span></p>`;
  };

  const preview = () =>
    `<section aria-labelledby="offer-title">${card(`
<div class="grid gap-3.5 md:grid-cols-2 md:items-center md:gap-x-6">
  <div class="grid gap-2">
    <h2 id="offer-title" class="text-display-sm">Know when a friend invites you</h2>
    <p class="text-soft">We send room invites only. ${limits}</p>
  </div>
  <div class="pn-sample">${notice('a', 'invite')}</div>
</div>
<div class="grid grid-cols-2 gap-2.5">${pair('outline')}</div>
<p class="text-sm text-soft">If you turn it on, your browser asks you next. You can change it in Account.</p>`)}</section>`;

  const row = () => `<section aria-labelledby="offer-title" class="pn-row-offer">
  <div>
    <h2 id="offer-title" class="font-display text-lg font-bold">Notify me of room invites</h2>
    <p class="text-sm text-soft">On this device, only when a friend invites you to play. ${limits}</p>
  </div>
  <div class="grid grid-cols-2 gap-2">${pair('outline', 'min-h-11')}</div>
</section>`;

  const band = () => `<section aria-labelledby="offer-title" class="pn-band sun-surface">
  <h2 id="offer-title" class="text-display-lg">Get room invites on this device</h2>
  <ul class="grid gap-2 font-bold">
    <li class="flex items-start gap-2.5">${icon('friends', 24)}Only when a friend invites you to play</li>
    <li class="flex items-start gap-2.5">${icon('bell', 24)}At most 5 a day in total</li>
    <li class="flex items-start gap-2.5">${icon('moon', 24)}None from 9&nbsp;pm to 8&nbsp;am</li>
  </ul>
  <div class="pn-pair grid grid-cols-2 gap-2.5">${pair('onSun')}</div>
  <p class="text-sm font-bold">If you turn it on, your browser asks you next. You can change it in Account.</p>
</section>`;

  const offer = {
    a: () => (answer === 'ask' ? preview() : card(answered())),
    b: () =>
      `<div class="border-t border-skeleton pt-3.5">${answer === 'ask' ? row() : answered()}</div>`,
    c: () => (answer === 'ask' ? band() : card(answered())),
  }[variant];

  const people = {
    'Playing now': [
      ['Riley', 'In a room · Master Chess', true],
      ['Sam', 'Playing Marble Garden'],
    ],
    Online: [['Alex', 'Online']],
    'Everyone else': [['Jo'], ['Kit']],
  };

  const presence = (line, inRoom) =>
    `<span class="flex items-center gap-1.5 text-sm font-bold ${inRoom ? 'text-ink' : 'text-soft'}"><span aria-hidden="true" class="size-2.5 flex-none rounded-full ${inRoom ? 'border-2 border-on-brand bg-sun' : 'bg-safe'}"></span>${line}</span>`;

  const friend = ([name, line, inRoom]) => `
<li class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-skeleton py-3 last:border-b-0">
  <span aria-hidden="true" class="grid flex-none place-items-center rounded-full bg-skeleton font-display size-10 text-lg">${name[0]}</span>
  <span class="grid min-w-0 flex-[1_1_9rem] grid-cols-1 gap-0.5"><span class="font-display text-lg leading-tight font-bold">${name}</span>${line ? presence(line, inRoom) : ''}</span>
  <span class="flex flex-wrap gap-1.5">${button('Remove', { size: 'min-h-11' })}${button('Block', { size: 'min-h-11' })}</span>
</li>`;

  const invite = `
<div class="grid grid-cols-1 gap-2.5 rounded-lg border-line border-on-brand p-4 sun-surface">
  <p class="font-display text-lg leading-tight font-bold">Sam invited you to play Master Chess</p>
  <p class="text-sm">Join opens Sam’s room in this tab. It goes away by itself after 10 minutes.</p>
  <div class="flex flex-wrap gap-2">${button('Join', { look: 'ink', size: 'min-h-11' })}${button('Dismiss', { look: 'onSun', size: 'min-h-11' })}</div>
</div>`;

  const activity = () =>
    card(`<div class="flex items-center justify-between gap-3">
  <div>
    <p class="font-display text-lg font-bold">Show my activity to friends</p>
    <p class="text-sm text-soft">Friends see when you’re online, playing a game or in a room. Never when you were last on.</p>
  </div>
  ${switchButton(true, 'Show my activity to friends')}
</div>${variant === 'b' ? offer() : ''}`);

  const group = ([title, friends], index) => `<section>
  <h2 class="mt-2 flex items-baseline gap-2 text-display-sm">${title} <span class="font-sans text-sm font-bold text-soft">${friends.length}</span></h2>
  <ul>${friends.map(friend).join('')}</ul>
</section>${variant === 'c' && index === 0 ? offer() : ''}`;

  mount(
    () =>
      page(`<main class="page-container grid max-w-180 grid-cols-[minmax(0,1fr)_auto] content-start items-center gap-x-3 gap-y-3.5 py-4 md:py-6">
  <h1 class="row-start-1 text-display-xl">Friends</h1>
  <span>${button(`${icon('friends')}Add a friend`, { look: 'ink' })}</span>
  <div class="col-span-full grid gap-3.5">
    ${activity()}
    ${invited ? invite : ''}
    ${variant === 'a' ? offer() : ''}
    ${Object.entries(people).map(group).join('')}
  </div>
</main>`),
    (go) => {
      answer = go;
    },
  );
}

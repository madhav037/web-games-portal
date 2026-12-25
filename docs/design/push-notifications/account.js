{
  const { document } = globalThis;
  const { icon, button, switchButton, card, message, page, choice, mount, limits } = globalThis.kit;

  const variant = choice('v', ['a', 'b', 'c']);
  const captions = {
    on: 'Allowed and on',
    tested: 'After “Send me a test”',
    off: 'Off',
    blocked: 'Blocked in the browser',
    unsupported: 'Not supported',
    iphone: 'iPhone or iPad without the Home Screen app',
  };
  const states = Object.keys(captions);
  const board = choice('s', [...states, 'all']) === 'all';
  let state = choice('s', states);
  let open = variant === 'b' && choice('sheet', ['1', '0']) === '1';

  const steps = (lines) =>
    `<ol class="grid list-decimal gap-1.5 pl-5">${lines.map((line) => `<li>${line}</li>`).join('')}</ol>`;

  const unblock = `
<div class="md:hidden">${steps(['Tap the icon beside the web address.', 'Open Permissions, then Notifications.', 'Choose Allow, then come back here.'])}</div>
<div class="hidden md:block">${steps(['Click the icon beside the web address.', 'Set Notifications to Allow.', 'Come back to this page.'])}</div>`;

  const homeScreen = steps([
    `Tap Share <span class="pn-inline">${icon('share', 18)}</span>, then Add to Home <span class="pn-inline">Screen ${icon('add', 18)}</span>`,
    'Open playnest from the new icon and log in.',
    'Come back to Account there and turn notifications on.',
  ]);

  const on = {
    icon: 'bell',
    word: 'On',
    title: 'On for this device',
    line: 'Messages arrive here.',
  };

  const device = {
    on,
    tested: on,
    off: {
      icon: 'bellOff',
      word: 'Off',
      title: 'Off for this device',
      line: 'Nothing arrives here. If you turn it on, your browser asks you next.',
    },
    blocked: {
      icon: 'ban',
      word: 'Blocked',
      title: 'Blocked by your browser',
      line: 'Your browser is set to block notifications from playnest. Only you can change that:',
      help: unblock,
    },
    unsupported: {
      icon: 'bellOff',
      word: 'Not available',
      title: 'Not available in this browser',
      line: 'This browser can’t show notifications from websites. Room invites still show on your Friends screen, and your choices still work on your other devices.',
    },
    iphone: {
      icon: 'phone',
      word: 'Needs Home Screen',
      title: 'Add playnest to your Home Screen first',
      line: 'On iPhone and iPad, only sites on the Home Screen can send notifications.',
      help: homeScreen,
    },
  };

  const isOn = (now) => device[now] === on;

  const test = (now, look = 'outline') =>
    isOn(now)
      ? button(`${icon('send', 18)}Send me a test`, { look, size: 'min-h-11', go: 'tested' })
      : '';

  const sent = (now) =>
    now === 'tested'
      ? '<p role="status" class="basis-full text-sm font-bold">Sent. It should show in a few seconds. Nothing there? Check that your device lets your browser show notifications.</p>'
      : '';

  const again = (now) =>
    now === 'blocked' ? button('Check again', { size: 'min-h-11', go: 'blocked' }) : '';

  const actions = (buttons) =>
    buttons ? `<div class="flex flex-wrap items-center gap-2.5">${buttons}</div>` : '';

  const kinds = [
    [
      'invite',
      'Room invites',
      'When a friend invites you to play. An invite stays open for 10 minutes.',
    ],
    [
      'challenge',
      'A friend opened your challenge',
      'Once for each link you send, the first time it’s opened.',
    ],
    ['weekly', 'New games this week', 'One new game, at most once a week.'],
  ];

  const quote = (kind) =>
    `<p class="pn-quote">${message('a', kind, kind === 'weekly' ? 'Paper Plane Drift' : 'Master Chess').title}</p>`;

  const kindList = (quoted = false) =>
    `<ul class="pn-kinds">${kinds
      .map(
        ([kind, title, hint]) => `<li>
  <div class="min-w-0">
    <p class="font-display text-lg leading-tight font-bold">${title}</p>
    <p class="mt-1 text-sm text-soft">${hint}</p>
    ${quoted ? quote(kind) : ''}
  </div>
  ${switchButton(kind === 'invite', title)}
</li>`,
      )
      .join('')}</ul>`;

  const quiet = `<p class="flex items-start gap-2.5 text-sm font-bold">${icon('moon')}<span>${limits} We go by the clock on each device.</span></p>`;

  const deviceRow = (now) => {
    const { title, line, help, icon: name } = device[now];
    const simple = isOn(now) || now === 'off';
    return `<div class="grid gap-2.5">
  <div class="flex items-start justify-between gap-3">
    <div>
      <h3 class="font-display text-lg leading-tight font-bold">${simple ? 'This device' : title}</h3>
      <p class="mt-1 text-sm text-soft">${line}</p>
    </div>
    ${simple ? switchButton(isOn(now), 'Notifications on this device', isOn(now) ? 'off' : 'on') : icon(name, 24)}
  </div>
  ${help ? `<div class="rounded-md bg-skeleton p-3 text-sm font-bold">${help}</div>` : ''}
  ${actions(test(now) + sent(now) + again(now))}
</div>`;
  };

  const oneCard = (now) =>
    card(`<h2 class="text-display-sm">Notifications</h2>
${deviceRow(now)}
<div class="grid gap-3.5 border-t border-skeleton pt-3.5">
  <div><h3 class="font-display text-lg font-bold">What we send</h3><p class="text-sm text-soft">These choices follow your account to every device you turn on.</p></div>
  ${kindList(true)}
</div>
${quiet}`);

  const sheetRow = (now) =>
    `<div class="rounded-lg border-line border-ink bg-panel px-5 py-2"><button type="button" aria-haspopup="dialog" data-go="open" class="flex min-h-14 w-full items-center gap-3 text-left font-display text-lg font-bold">${icon('bell')}<span class="mr-auto">Notifications</span><span class="font-sans text-base text-soft">${device[now].word}</span>${icon('chevron', 18)}</button></div>`;

  const devicePanel = (now) => `<section aria-label="Notifications" class="pn-device-card">
  <div class="pn-device ${isOn(now) ? 'sun-surface' : 'bg-skeleton'}">
    <span aria-hidden="true" class="pn-round">${icon(device[now].icon, 24)}</span>
    <h2 tabindex="-1" data-after class="text-display-md">${device[now].title}</h2>
    <p class="text-sm font-bold">${device[now].line}</p>
    ${device[now].help ? `<div class="text-sm font-bold">${device[now].help}</div>` : ''}
    ${actions(
      (now === 'off' ? button('Turn on', { size: 'min-h-11', go: 'on' }) : '') +
        test(now, 'onSun') +
        (isOn(now) ? button('Turn off', { look: 'onSun', size: 'min-h-11', go: 'off' }) : '') +
        sent(now) +
        again(now),
    )}
  </div>
  <div class="pn-messages">
    <div><h3 class="font-display text-lg font-bold">Notify me about</h3><p class="text-sm text-soft">The same on every device you turn on.</p></div>
    ${kindList()}
    ${quiet}
  </div>
</section>`;

  const section = { a: oneCard, b: sheetRow, c: devicePanel }[variant];

  const sheetBody = (now) => `
<span aria-hidden="true" class="mx-auto mb-2.5 block h-1.5 w-11 rounded-full bg-skeleton md:hidden"></span>
<div class="flex items-center justify-between gap-3"><h2 class="text-display-md md:text-display-lg">Notifications</h2><button type="button" aria-label="Close" data-go="close" class="inline-flex size-11 items-center justify-center rounded-full">${icon('close', 22)}</button></div>
<div class="mt-2 grid gap-3.5">
  ${deviceRow(now)}
  <div class="grid gap-3.5 border-t border-skeleton pt-3.5"><p class="text-sm text-soft">The same on every device you turn on.</p>${kindList()}</div>
  ${quiet}
</div>`;

  const sheet = () =>
    open
      ? `<div class="pn-scrim"><div role="dialog" aria-modal="true" aria-label="Notifications" class="pn-sheet bg-ground text-ink shadow-float">${sheetBody(state)}</div></div>`
      : '';

  const account = () => `<main class="page-container py-4 md:py-6">
  <h1 class="mb-4 text-display-xl">Account</h1>
  <div class="grid items-start gap-4 md:grid-cols-[1fr_1.3fr]">
    <section aria-label="Your Library" class="grid gap-3 rounded-xl p-5 sun-surface md:p-7">
      <span aria-hidden="true" class="grid size-16 place-items-center rounded-full border-line border-on-brand font-display text-display-md">P</span>
      <p class="font-extrabold">player@example.com</p>
      <p>4 Favorites · 12 Recently played</p>
      <div>${button(`${icon('library')}Open your Library`, { look: 'ink' })}</div>
    </section>
    <div class="grid gap-3.5">
      ${card(`<h2 class="text-display-sm">Friends</h2><p class="text-soft">People you added with a friend link.</p><div>${button(`${icon('friends')}Open Friends`)}</div>`)}
      ${section(state)}
      ${card(`<div class="flex flex-wrap gap-2.5">${button(`${icon('signOut')}Log out`)}${button(`${icon('devices')}Log out everywhere`)}</div><p class="text-sm text-soft">Logging out clears Recently played on this device, so the next person doesn’t see your games. It also stops notifications here.</p>`)}
      <div class="rounded-lg border-line border-ink bg-panel px-5 py-2"><span class="flex min-h-14 items-center gap-3 font-display text-lg font-bold">${icon('ban')}<span class="mr-auto">Blocked players</span><span class="font-sans text-base text-soft">None</span>${icon('chevron', 18)}</span></div>
      <div class="rounded-lg border-line border-ink bg-panel px-5 py-2">${button('Delete my account', { look: 'text', size: 'min-h-11' })}</div>
    </div>
  </div>
</main>`;

  const still = (now) =>
    variant === 'b'
      ? `<div class="grid gap-3">${sheetRow(now)}<div class="pn-sheet-still border-line border-ink bg-ground">${sheetBody(now)}</div></div>`
      : section(now);

  if (board) {
    document.querySelector('#app').innerHTML = `<main class="pn-board">${states
      .map(
        (now) =>
          `<section data-state="${now}"><h2 class="pn-caption">${captions[now]}</h2>${still(now)}</section>`,
      )
      .join('')}</main>`;
  } else {
    mount(
      () => page(account()) + sheet(),
      (go) => {
        if (go === 'open' || go === 'close') open = go === 'open';
        else state = go;
      },
    );
  }
}

{
  const { icon, art, games, notice, choice, mount } = globalThis.kit;

  const variant = choice('v', ['a', 'b', 'c']);
  let state = choice('s', ['pick', 'confirm', 'sent', 'empty']);
  let picked = 'plane';

  const people = '1,284';
  const fresh = {
    plane: 'Fri 25 Dec',
    marble: 'Wed 23 Dec',
    tiles: 'Tue 22 Dec',
    rocket: 'Mon 21 Dec',
  };
  const past = [
    ['14 Dec', 'marble', '1,240', '18', '206 (17%)'],
    ['7 Dec', 'rocket', '1,198', '22', '171 (14%)'],
    ['30 Nov', 'tiles', '1,102', '9', '188 (17%)'],
  ];

  const press = (label, look, go) =>
    `<button type="button" class="btn btn-${look} btn-sm" data-go="${go}">${label}</button>`;

  const skipped = `<p class="soft pn-small">Players whose clock shows 9&nbsp;pm to 8&nbsp;am when you send don’t get this one. It isn’t sent later.</p>`;

  const review = () => press('Review and send', 'ink', 'confirm');

  const decide = () =>
    `<div class="actions">${press(`Send to ${people} Players`, 'ink', 'sent')}${press('Keep editing', 'outline', 'pick')}</div>`;

  const sentBanner = () =>
    `<div class="banner" role="status" tabindex="-1" data-focus>${icon('check')}<div>This week’s note is out: <b>${games[picked].title}</b>. Sent today at 3:10 pm. The next one can go out from Monday 28 December.</div></div>`;

  const emptyBanner = `<div class="banner info">${icon('bellOff')}<div>No Game was added in the last 7 days, so there is nothing to send this week.</div></div>`;

  const radio = (game) =>
    `<label class="arow pn-pick"><input type="radio" name="game" value="${game}"${game === picked ? ' checked' : ''}>${art(game, 'thumb')}<span class="body"><span class="t">${games[game].title}</span><span class="why">${games[game].category} · added ${fresh[game]}</span></span></label>`;

  const row = ([week, game, sent, failed, opened]) =>
    `<tr><td>${week}</td><td class="t">${games[game].title}</td><td>${sent}</td><td>${failed}</td><td>${opened}</td></tr>`;

  const now = () => ['21 Dec', picked, '1,040', '11', '0 (0%)'];

  const table = (first = '') => `<table class="tbl pn-tbl">
  <thead><tr><th>Week of</th><th>Game</th><th>Sent</th><th>Failed</th><th>Opened</th></tr></thead>
  <tbody>${first}${past.map(row).join('')}</tbody>
</table>`;

  const history = () =>
    `<section class="sec pn-gap"><h2>Past notes</h2>${table(state === 'sent' ? row(now()) : '')}</section>`;

  const title = `<div><h1 class="title-lg">Weekly note</h1><p class="soft">One new Game, once a week, to Players who switched on “New games this week”.</p></div>`;

  const preview = () =>
    `<div class="pn-sample">${notice(variant, 'weekly', { game: picked })}</div>`;

  const composer = () => {
    if (state === 'sent') return sentBanner() + history();
    if (state === 'empty') return emptyBanner + history();
    const dialog =
      state === 'confirm'
        ? `<div class="scrim"><div class="sheet stack" role="dialog" aria-modal="true" aria-labelledby="sure"><h2 id="sure" class="title-lg" tabindex="-1" data-focus>Send this week’s note?</h2>${preview()}<p>It goes to <b>${people} Players</b> at once and can’t be taken back. You can’t send another before Monday 28 December.</p>${skipped}${decide()}</div></div>`
        : '';
    return `<div class="pn-compose">
  <section class="card sec"><h2>Pick a Game</h2><p class="soft">Added in the last 7 days.</p><div>${Object.keys(fresh).map(radio).join('')}</div></section>
  <section class="card sec"><h2>What Players get</h2>${preview()}<p><b>${people} Players</b> switched this on.</p>${skipped}<div>${review()}</div></section>
</div>${history()}${dialog}`;
  };

  const ledger = () => {
    const select = `<select class="input" name="game" aria-label="Game for this week">${Object.keys(
      fresh,
    )
      .map(
        (game) =>
          `<option value="${game}"${game === picked ? ' selected' : ''}>${games[game].title}, added ${fresh[game]}</option>`,
      )
      .join('')}</select>`;
    const thisWeek = {
      pick: `<tr class="pn-now"><td>21 Dec<br><span class="why">This week</span></td><td colspan="3">${select}</td><td>${review()}</td></tr>`,
      confirm: `<tr class="pn-now"><td>21 Dec<br><span class="why">This week</span></td><td colspan="4"><div class="sec" role="group" aria-label="Send this week’s note"><p tabindex="-1" data-focus>Send this to <b>${people} Players</b>? It can’t be taken back, and the next one can go out from Monday 28 December.</p>${preview()}${skipped}${decide()}</div></td></tr>`,
      sent: row(now()),
      empty: `<tr class="pn-now"><td>21 Dec<br><span class="why">This week</span></td><td colspan="4" class="soft">No Game was added in the last 7 days, so there is nothing to send.</td></tr>`,
    }[state];
    return `${state === 'sent' ? sentBanner() : ''}<div class="pn-gap">${table(thisWeek)}</div>`;
  };

  const tile = (game) =>
    `<label class="gcard pn-pick"><span class="art">${art(game, 'pn-wide')}</span><span class="body"><span class="t"><input type="radio" name="game" value="${game}"${game === picked ? ' checked' : ''}> ${games[game].title}</span><span class="why">Added ${fresh[game]}</span></span></label>`;

  const guided = () => {
    const side = `<aside class="sec"><h2>Past notes</h2>${(state === 'sent'
      ? [now(), ...past]
      : past
    )
      .map(
        ([week, game, sent, failed, opened]) =>
          `<div class="arow">${art(game, 'thumb')}<span class="body"><span class="t">${games[game].title}</span><span class="why">Week of ${week} · ${sent} sent · ${failed} failed · ${opened} opened</span></span></div>`,
      )
      .join('')}</aside>`;
    const main = {
      sent: sentBanner,
      empty: () => emptyBanner,
      pick: () => `<ol class="steps">
  <li><h2 class="title-md">Pick a Game</h2><div class="cards pn-cards">${Object.keys(fresh).map(tile).join('')}</div></li>
  <li><h2 class="title-md">Read it the way Players will</h2>${preview()}</li>
  <li><h2 class="title-md">Send it</h2><div class="sec"><p><b>${people} Players</b> switched this on.</p>${skipped}<div>${review()}</div></div></li>
</ol>`,
      confirm: () => `<ol class="steps">
  <li><h2 class="title-md">Pick a Game</h2><p>${games[picked].title}</p></li>
  <li><h2 class="title-md">Read it the way Players will</h2>${preview()}</li>
  <li><h2 class="title-md" tabindex="-1" data-focus>Send it to ${people} Players?</h2><div class="sec"><p>It can’t be taken back, and the next one can go out from Monday 28 December.</p>${skipped}${decide()}</div></li>
</ol>`,
    }[state]();
    return `<div class="pn-guided"><div>${main}</div>${side}</div>`;
  };

  const body = { a: composer, b: ledger, c: guided }[variant];
  const links = ['Reports', 'Chat reports', 'Games', 'Analytics', 'Weekly note'];

  const render = () => `<div class="page">
  <header class="abar"><span class="wordmark">playnest</span><span class="atag">Admin</span><nav class="anav" aria-label="Admin">${links.map((link) => `<a href="#"${link === 'Weekly note' ? ' aria-current="page"' : ''}>${link}</a>`).join('')}</nav><button type="button" class="btn btn-text">Sign out</button></header>
  <main class="sec">${title}${body()}</main>
</div>`;

  mount(render, (go) => {
    state = go;
  });

  globalThis.document.addEventListener('change', ({ target }) => {
    if (target.name !== 'game') return;
    picked = target.value;
    globalThis.document.querySelector('#app').innerHTML = render();
    globalThis.document.querySelector(`[value="${picked}"]`)?.focus();
  });
}

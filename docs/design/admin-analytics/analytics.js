const win = globalThis;
const doc = win.document;
const DAY = 864e5;
const TODAY = Date.UTC(2026, 11, 22);
const FIRST_MEASURED = Date.UTC(2026, 11, 18);
const ZERO_DAY = Date.UTC(2026, 11, 19);
const BACKFILLED = ['plays', 'minutes', 'new_accounts'];
const ROOM_KEYS = ['rooms_created', 'messages_sent', 'voice_joins', 'voice_minutes'];

const LABEL = {
  plays: 'Plays',
  minutes: 'Minutes played',
  new_accounts: 'New Accounts',
  likes: 'Likes',
  dislikes: 'Dislikes',
  rooms_created: 'Rooms created',
  messages_sent: 'Messages sent',
  voice_joins: 'Voice joins',
  voice_minutes: 'Voice minutes',
  swipe_plays: 'Swipe feed Plays',
  swipe_minutes: 'Swipe feed minutes',
};
const SITE_TOTAL = { swipe_plays: 'plays', swipe_minutes: 'minutes' };

const GROUPS = [
  { id: 'plays', h: 'Plays and minutes played', keys: ['plays', 'minutes'] },
  { id: 'people', h: 'New Accounts and Ratings', keys: ['new_accounts', 'likes', 'dislikes'] },
  { id: 'rooms', h: 'Rooms, messages and Voice', keys: ROOM_KEYS },
  { id: 'swipe', h: 'Swipe feed', keys: ['swipe_plays', 'swipe_minutes'] },
];

const GAMES = [
  ['golf-orbit', 'Golf Orbit', 'broken', 2410, 2.1],
  ['tank-duel', 'Tank Duel', 'active', 2280, 6.4],
  ['pizza-rush', 'Pizza Rush', 'active', 1960, 5.2],
  ['block-tower', 'Block Tower', 'active', 1710, 7.9],
  ['moto-canyon', 'Moto Canyon', 'active', 1530, 4.4],
  ['word-garden', 'Word Garden', 'hidden', 1320, 8.6],
  ['neon-stacker', 'Neon Stacker', 'active', 1240, 0.3],
  ['penguin-slide', 'Penguin Slide', 'active', 1100, 3.7],
  ['chess-pop', 'Chess Pop', 'active', 990, 11.2],
  ['candy-match', 'Candy Match', 'active', 920, 6.1],
];
const FEW = [
  ['neon-stacker', 'Neon Stacker', 'active', 1240, 0.3],
  ['bubble-farm', 'Bubble Farm', 'active', 410, 0.4],
  ['sky-hopper', 'Sky Hopper', 'active', 96, 0.2],
];

const STATES = {
  default: { daily: 'ok', games: 'ok', waiting: 'ok', ga4: true },
  'ga4-off': { daily: 'ok', games: 'ok', waiting: 'ok', ga4: false },
  tables: { daily: 'ok', games: 'ok', waiting: 'ok', ga4: true, tables: true },
  loading: { daily: 'loading', games: 'loading', waiting: 'loading', ga4: true },
  partial: { daily: 'ok', games: 'loading', waiting: 'ok', ga4: true },
  error: { daily: 'ok', games: 'error', waiting: 'error', ga4: true },
  'error-daily': { daily: 'error', games: 'ok', waiting: 'ok', ga4: true },
  empty: { daily: 'empty', games: 'empty', waiting: 'empty', ga4: false },
};

const ICON = {
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  table: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M9 10v9"/>',
};
const icon = (name, size = 18) =>
  `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICON[name]}</svg>`;

const fmt = (n) => n.toLocaleString('en-US');
const dateLabel = (t) =>
  new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const noise = (t, salt) => {
  const x = Math.sin((t / DAY) * 12.9898 + salt * 78.233) * 43758.5453;
  return 0.88 + (x - Math.floor(x)) * 0.24;
};

function makeDays(n, empty) {
  return Array.from({ length: n }, (_, i) => {
    const t = TODAY - (n - 1 - i) * DAY;
    const isToday = t === TODAY;
    const dow = new Date(t).getUTCDay();
    const scale =
      (1 + ((t - TODAY) / DAY) * 0.004) *
      (dow === 0 || dow === 6 ? 1.18 : 1) *
      (isToday ? 0.58 : 1);
    const v = (base, salt) => (empty ? 0 : Math.max(0, Math.round(base * scale * noise(t, salt))));
    const row = {
      t,
      isToday,
      plays: v(21400, 1),
      minutes: v(89800, 2),
      new_accounts: v(260, 3),
      likes: v(640, 4),
      dislikes: v(132, 5),
      rooms_created: v(44, 6),
      messages_sent: v(1180, 7),
      voice_joins: v(31, 8),
      voice_minutes: v(214, 9),
      swipe_plays: v(2620, 10),
      swipe_minutes: v(7340, 11),
    };
    if (t === ZERO_DAY && !empty) ROOM_KEYS.forEach((k) => (row[k] = 0));
    if (t < FIRST_MEASURED) {
      Object.keys(LABEL).forEach((k) => {
        if (!BACKFILLED.includes(k)) row[k] = null;
      });
    }
    return row;
  });
}

function total(days, key) {
  const measured = days.filter((d) => d[key] !== null);
  return {
    sum: measured.reduce((s, d) => s + d[key], 0),
    measured: measured.length,
    from: measured.length ? measured[0].t : null,
  };
}

function measuredNote(days, key) {
  const { measured, from } = total(days, key);
  if (measured === days.length) return '';
  if (!measured) return 'Not measured in this range';
  return `Measured from ${dateLabel(from)} (${measured} of ${days.length} days)`;
}

function runs(days, key) {
  const out = [];
  days.forEach((d, i) => {
    if (d[key] !== null) return;
    const last = out[out.length - 1];
    if (last && last.end === i - 1) last.end = i;
    else out.push({ start: i, end: i });
  });
  return out;
}

function gapBands(days, key) {
  const n = days.length;
  return runs(days, key)
    .map(({ start, end }) => {
      const len = end - start + 1;
      const tag = len / n >= 0.22 ? '<span class="tag nm">not measured</span>' : '';
      return `<div class="gap-band" style="left:${(start / n) * 100}%;width:${(len / n) * 100}%" aria-hidden="true">${tag}</div>`;
    })
    .join('');
}

function axis(days) {
  return `<div class="axis" aria-hidden="true"><span>${dateLabel(days[0].t)}</span><span>Today, ${dateLabel(TODAY)} <span class="tag">so far</span></span></div>`;
}

function chartHead(key, days, extra = '') {
  const { sum } = total(days, key);
  return `<div class="chart-head"><span class="label">${extra}${LABEL[key]}</span><span class="val">${fmt(sum)}</span></div>`;
}

function chartFoot(days, key) {
  const note = measuredNote(days, key);
  return note ? `<p class="sub">${note}. Striped days are not measured, not zero.</p>` : '';
}

function barChart(key, days) {
  const n = days.length;
  const vals = days.map((d) => d[key]).filter((v) => v !== null);
  const max = Math.max(1, ...vals);
  const bars = days
    .map((d) => {
      const v = d[key];
      if (v === null) return '<div class="bar gap"></div>';
      if (v === 0) return '<div class="bar zero"></div>';
      return `<div class="bar${d.isToday ? ' today' : ''}" style="height:${(v / max) * 100}%"></div>`;
    })
    .join('');
  const zeros =
    n <= 30
      ? days
          .map((d, i) =>
            d[key] === 0
              ? `<span class="zero-mark" style="left:${((i + 0.5) / n) * 100}%">0</span>`
              : '',
          )
          .join('')
      : '';
  return `<figure class="chart" style="margin:0">${chartHead(key, days)}<div class="plot"><div class="bars${n > 30 ? ' dense' : ''}" aria-hidden="true">${bars}</div>${gapBands(days, key)}${zeros}</div>${axis(days)}${chartFoot(days, key)}</figure>`;
}

function overlayChart(key, days) {
  const site = SITE_TOTAL[key];
  const n = days.length;
  const max = Math.max(1, ...days.map((d) => d[site]));
  const bars = days
    .map((d) => {
      const share = d[key] === null ? 0 : (d[key] / Math.max(1, d[site])) * 100;
      return `<div class="bar outline${d.isToday ? ' today' : ''}" style="height:${(d[site] / max) * 100}%"><i style="height:${share}%"></i></div>`;
    })
    .join('');
  const t = total(days, key);
  const siteSum = days.filter((d) => d[key] !== null).reduce((s, d) => s + d[site], 0);
  const share = siteSum ? Math.round((t.sum / siteSum) * 100) : 0;
  return `<figure class="chart" style="margin:0"><div class="chart-head"><span class="label">${LABEL[key]} beside all ${LABEL[site].toLowerCase()}</span><span class="val">${fmt(t.sum)} <span class="sub">of ${fmt(siteSum)} · ${share}%</span></span></div><div class="plot tall"><div class="bars${n > 30 ? ' dense' : ''}" aria-hidden="true">${bars}</div>${gapBands(days, key)}</div>${axis(days)}${chartFoot(days, key)}</figure>`;
}

function sparkline(key, days, { tall = false, withSite = false } = {}) {
  const n = days.length;
  const site = SITE_TOTAL[key];
  const pool = days.map((d) => d[key]).concat(withSite ? days.map((d) => d[site]) : []);
  const max = Math.max(1, ...pool.filter((v) => v !== null));
  const x = (i) => (n === 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v) => 40 - (v / max) * 36;
  const lines = (k, cls) => {
    const segs = [];
    let cur = [];
    days.forEach((d, i) => {
      if (d[k] === null || d.isToday) {
        if (cur.length) segs.push(cur);
        cur = [];
        return;
      }
      cur.push(`${x(i)},${y(d[k])}`);
    });
    if (cur.length) segs.push(cur);
    const main = segs.map((s) => `<polyline class="${cls}" points="${s.join(' ')}"/>`).join('');
    const a = days[n - 2];
    const b = days[n - 1];
    const sofar =
      a && a[k] !== null && b[k] !== null
        ? `<polyline class="${cls} sofar" points="${x(n - 2)},${y(a[k])} ${x(n - 1)},${y(b[k])}"/>`
        : '';
    return main + sofar;
  };
  const svg = `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">${withSite ? lines(site, 'second') : ''}${lines(key, '')}</svg>`;
  const pct = (v) => (v / max) * 90;
  const today = days[n - 1];
  const todayPt =
    today[key] === null
      ? ''
      : `<span class="pt" style="left:100%;bottom:${pct(today[key])}%" aria-hidden="true"></span>`;
  const zeros = days
    .map((d, i) =>
      d[key] === 0 && !d.isToday
        ? `<span class="pt zero" style="left:${x(i)}%;bottom:0" aria-hidden="true"></span>`
        : '',
    )
    .join('');
  return `<div class="plot${tall ? ' tall' : ''}">${gapBands(days, key)}${svg}${zeros}${todayPt}</div>`;
}

function legend(items) {
  return `<p class="legend">${items.map(([cls, text]) => `<span><i class="swatch ${cls}"></i>${text}</span>`).join('')}</p>`;
}
const BAR_LEGEND = legend([
  ['', 'Day'],
  ['today', 'Today, so far'],
  ['gap', 'Not measured'],
  ['zero', 'Zero'],
]);
const LINE_LEGEND = legend([
  ['line', 'Per day'],
  ['dot', 'Today, so far (dashed)'],
  ['gap', 'Not measured'],
]);

function dataTable(group, days, extraClass = '') {
  const keys = group.keys.concat(group.id === 'swipe' ? ['plays', 'minutes'] : []);
  const head = keys
    .map(
      (k) =>
        `<th scope="col" class="num">${group.id === 'swipe' && SITE_TOTAL[`swipe_${k}`] ? `All ${k === 'plays' ? 'Plays' : 'minutes played'}` : LABEL[k]}</th>`,
    )
    .join('');
  const rows = days
    .slice()
    .reverse()
    .map(
      (d) =>
        `<tr><th scope="row"><time datetime="${iso(d.t)}">${dateLabel(d.t)}</time>${d.isToday ? ' (today, so far)' : ''}</th>${keys
          .map((k) =>
            d[k] === null
              ? '<td class="nm">not measured</td>'
              : `<td class="num">${fmt(d[k])}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  return `<div class="tbl-scroll ${extraClass}"><table class="tbl"><caption>${group.h} per day, newest first (UTC)</caption><thead><tr><th scope="col">Day</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function showTable(group, days, open) {
  return `<details class="show-table"${open ? ' open' : ''}><summary>${icon('table')}Show table</summary>${dataTable(group, days)}</details>`;
}

function pill(status) {
  if (status === 'active') return `<span class="pill active">${icon('check', 14)}Active</span>`;
  if (status === 'hidden') return '<span class="pill hidden">Hidden</span>';
  return `<span class="pill broken">${icon('alert', 14)}Broken</span>`;
}

function gameNums(g, n) {
  const plays = Math.round((g[3] * n) / 7);
  const minutes = Math.floor(plays * g[4]);
  return { plays, minutes, mpp: g[4].toFixed(1) };
}

function gameList(list, n, caption, compact) {
  const rows = list.map((g) => ({ g, ...gameNums(g, n) }));
  const table = `<div class="tbl-scroll${compact ? ' sr-only' : ' desk-only'}"><table class="tbl"><caption class="sr-only">${caption}</caption><thead><tr><th scope="col">Game</th><th scope="col">Status</th><th scope="col" class="num">Plays</th><th scope="col" class="num">Minutes</th><th scope="col" class="num">Min per Play</th></tr></thead><tbody>${rows
    .map(
      ({ g, plays, minutes, mpp }) =>
        `<tr><td><a class="t" href="/admin/games/${g[0]}">${g[1]}</a></td><td>${pill(g[2])}</td><td class="num">${fmt(plays)}</td><td class="num">${fmt(minutes)}</td><td class="num">${mpp}</td></tr>`,
    )
    .join('')}</tbody></table></div>`;
  const cards = `<div class="${compact ? '' : 'phone-only'}" aria-hidden="${compact ? 'true' : 'false'}">${rows
    .map(
      ({ g, plays, minutes, mpp }) =>
        `<div class="g-row"><a class="t" href="/admin/games/${g[0]}">${g[1]}</a>${pill(g[2])}<span class="nums"><span><b>${fmt(plays)}</b> Plays</span><span><b>${fmt(minutes)}</b> min</span><span><b>${mpp}</b> min per Play</span></span></div>`,
    )
    .join('')}</div>`;
  return table + cards;
}

function skel(kind) {
  if (kind === 'totals')
    return `<div class="totals" aria-busy="true">${'<div class="total"><div class="skel line" style="width:50%"></div><div class="skel num"></div></div>'.repeat(6)}<p class="sr-only">Loading totals</p></div>`;
  if (kind === 'list')
    return `<div aria-busy="true" class="stack" style="gap:10px">${'<div class="skel line"></div>'.repeat(5)}<p class="sr-only">Loading Games</p></div>`;
  if (kind === 'rows')
    return `<div aria-busy="true" class="stack" style="gap:10px">${'<div class="skel line"></div>'.repeat(2)}<p class="sr-only">Loading</p></div>`;
  return '<div aria-busy="true"><div class="skel block"></div><p class="sr-only">Loading chart</p></div>';
}

function secError(text) {
  return `<div class="sec-err" role="alert"><p>${icon('alert', 20)}${text}</p><button class="btn btn-outline btn-sm" data-go="default">Try again</button></div>`;
}

function secEmpty(title, body) {
  return `<div class="sec-empty"><p class="t">${title}</p><p class="soft small">${body}</p></div>`;
}

const EMPTY_DAILY = ['No Plays yet', 'Plays show up here within 5 minutes of the first one.'];

function daily(state, ok, kind = 'chart') {
  if (state.daily === 'loading') return skel(kind);
  if (state.daily === 'error') return secError("Couldn't load the daily numbers.");
  if (state.daily === 'empty' && kind !== 'totals') return secEmpty(...EMPTY_DAILY);
  return ok();
}

function totalsRow(days, keys, strip) {
  return `<div class="totals${strip ? ' strip' : ''}">${keys
    .map((k) => {
      const t = total(days, k);
      const note =
        t.measured < days.length ? (t.measured ? `from ${dateLabel(t.from)}` : 'not measured') : '';
      return `<div class="total"><span class="k">${LABEL[k]}</span><span class="n">${t.measured ? fmt(t.sum) : '–'}</span>${note ? `<span class="m">${note}</span>` : ''}</div>`;
    })
    .join('')}</div>`;
}
const TOTAL_KEYS = [
  'plays',
  'minutes',
  'new_accounts',
  'swipe_plays',
  'likes',
  'dislikes',
  'rooms_created',
  'messages_sent',
  'voice_joins',
  'voice_minutes',
];

function waitingCard(state) {
  let body;
  if (state.waiting === 'loading') body = skel('rows');
  else if (state.waiting === 'error') body = secError("Couldn't load the reports waiting.");
  else {
    const empty = state.waiting === 'empty';
    const row = (href, ico, title, count, age) =>
      `<a class="wait-row" href="${href}">${icon(ico, 20)}<span class="body"><span class="t">${title}</span><span class="sub">${count ? `Oldest waiting ${age}` : 'Nothing waiting'}</span></span><span class="count${count ? '' : ' none'}" aria-label="${count} waiting">${count}</span></a>`;
    body =
      row(
        '/admin/reports',
        'flag',
        'Game reports',
        empty ? 0 : 3,
        '<time datetime="2026-12-20T09:12Z" title="20 Dec, 09:12 UTC">2 days</time>',
      ) +
      row(
        '/admin/chat-reports',
        'chat',
        'Chat reports',
        empty ? 0 : 1,
        '<time datetime="2026-12-22T14:40Z" title="22 Dec, 14:40 UTC">4 h</time>',
      );
  }
  return `<section class="an-card" aria-labelledby="h-wait"><h2 id="h-wait">Reports waiting</h2><div>${body}</div></section>`;
}

function ga4Card(state) {
  const body = state.ga4
    ? `<p class="sub">Visitors, traffic sources and countries stay in GA4. This page never copies them.</p><a href="https://analytics.google.com/analytics/web/" target="_blank" rel="noopener noreferrer">Visitors, sources and countries in Google Analytics${icon('ext', 16)}<span class="sr-only">(opens in a new tab)</span></a>`
    : '<p class="banner info" style="font-weight:700">Google Analytics is not set up yet; the owner adds the measurement ID.</p>';
  return `<section class="an-card ga4" aria-labelledby="h-ga4"><h2 id="h-ga4">Visitors</h2>${body}</section>`;
}

function gamesSection(state, n, inner) {
  if (state.games === 'loading') return skel('list');
  if (state.games === 'error') return secError("Couldn't load the Games.");
  if (state.games === 'empty')
    return secEmpty('No Games played yet', 'Games show up here once they get Plays in this range.');
  return inner();
}

function shell(main) {
  const nav = [
    ['/admin/reports', 'Reports'],
    ['/admin/chat-reports', 'Chat reports'],
    ['/admin/games', 'Games'],
    ['#', 'Analytics'],
  ]
    .map(
      ([href, text]) =>
        `<a href="${href}"${text === 'Analytics' ? ' aria-current="page"' : ''}>${text}</a>`,
    )
    .join('');
  return `<div class="page"><header class="abar"><span class="wordmark">playnest</span><span class="atag">Admin</span><nav class="anav" aria-label="Admin">${nav}</nav><button class="text-link out">Sign out</button></header><main>${main}</main></div>`;
}

function head(n, hash) {
  const range = [7, 30, 90]
    .map((d) => `<a href="?days=${d}${hash}"${d === n ? ' aria-current="page"' : ''}>${d} days</a>`)
    .join('');
  const first = TODAY - (n - 1) * DAY;
  return `<div class="an-head"><div class="stack" style="gap:6px"><h1>Analytics</h1><p class="soft small">Last ${n} days, ${dateLabel(first)} to ${dateLabel(TODAY)} (UTC). Today counts so far; numbers refresh every 5 minutes.</p></div><nav class="seg sm" aria-label="Range">${range}</nav></div>`;
}

const LAYOUT = {
  a(n, days, s, hash) {
    const group = (id) => GROUPS.find((g) => g.id === id);
    const card = (id, cols, charts, legendHtml = BAR_LEGEND) =>
      `<section class="an-card" aria-labelledby="h-${id}"><h2 id="h-${id}">${group(id).h}</h2>${daily(s, () => `${legendHtml}<div class="multi ${cols}">${charts}</div>${showTable(group(id), days, s.tables)}`)}</section>`;
    return `${head(n, hash)}<div class="an-grid">
      <section aria-label="Totals for the range">${daily(s, () => totalsRow(days, TOTAL_KEYS), 'totals')}</section>
      <div class="an-two">${waitingCard(s)}${ga4Card(s)}</div>
      ${card(
        'plays',
        '',
        group('plays')
          .keys.map((k) => barChart(k, days))
          .join(''),
      )}
      <div class="an-two">
        <section class="an-card" aria-labelledby="h-top"><h2 id="h-top">Top Games</h2><p class="sub">Most Plays in the range</p>${gamesSection(s, n, () => gameList(GAMES, n, 'Top Games'))}</section>
        <section class="an-card" aria-labelledby="h-few"><h2 id="h-few">Games with Plays but few minutes</h2><p class="sub">Active, at least 50 Plays, under half a minute per Play: probably broken</p>${gamesSection(s, n, () => gameList(FEW, n, 'Games with Plays but few minutes'))}</section>
      </div>
      ${card(
        'people',
        'cols-3',
        group('people')
          .keys.map((k) => barChart(k, days))
          .join(''),
      )}
      ${card('rooms', 'cols-2', ROOM_KEYS.map((k) => barChart(k, days)).join(''))}
      ${card(
        'swipe',
        'cols-2',
        ['swipe_plays', 'swipe_minutes'].map((k) => overlayChart(k, days)).join(''),
        legend([
          ['', 'Swipe feed'],
          ['outline', 'All Plays on the site'],
          ['today', 'Today, so far'],
          ['gap', 'Swipe feed not measured'],
        ]),
      )}
    </div>`;
  },
  b(n, days, s, hash) {
    const tile = (k, cls = '', opts = {}) => {
      const t = total(days, k);
      const today = days[days.length - 1][k];
      return `<div class="an-card tile-k ${cls}"><div class="chart-head"><span class="label">${LABEL[k]}</span>${today === null || s.daily !== 'ok' ? '' : `<span class="tag">today so far ${fmt(today)}</span>`}</div>${s.daily === 'loading' ? '<div class="skel num"></div>' : s.daily === 'error' ? '' : `<span class="big">${t.measured ? fmt(t.sum) : '–'}</span>`}${daily(s, () => sparkline(k, days, opts) + axis(days) + chartFoot(days, k))}</div>`;
    };
    const hidden = (id) =>
      s.daily === 'ok'
        ? dataTable(
            GROUPS.find((g) => g.id === id),
            days,
            s.tables ? '' : 'sr-only',
          )
        : '';
    const games = `<section class="an-card" aria-labelledby="h-games"><div class="chart-head"><h2 id="h-games">Games</h2><div class="seg sm" role="tablist" aria-label="Games list"><button role="tab" aria-selected="true" aria-pressed="true" data-tab="top">Top</button><button role="tab" aria-selected="false" aria-pressed="false" data-tab="few">Few minutes</button></div></div><div data-panel="top"><p class="sub">Most Plays in the range</p>${gamesSection(s, n, () => gameList(GAMES, n, 'Top Games'))}</div><div data-panel="few" hidden><p class="sub">Active, at least 50 Plays, under half a minute per Play: probably broken</p>${gamesSection(s, n, () => gameList(FEW, n, 'Games with Plays but few minutes'))}</div></section>`;
    return `${head(n, hash)}<div class="dash"><div class="an-grid">
      ${LINE_LEGEND}
      <section aria-labelledby="h-plays" class="stack" style="gap:10px"><h2 id="h-plays" class="sr-only">Plays and minutes played</h2><div class="tiles">${tile('plays', 'half', { tall: true })}${tile('minutes', 'half', { tall: true })}</div>${hidden('plays')}</section>
      ${games}
      <section aria-labelledby="h-people" class="stack" style="gap:10px"><h2 id="h-people" style="font-size:var(--text-display-sm)">New Accounts and Ratings</h2><div class="tiles">${tile('new_accounts', 'half')}${tile('likes')}${tile('dislikes')}</div>${hidden('people')}</section>
      <section aria-labelledby="h-rooms" class="stack" style="gap:10px"><h2 id="h-rooms" style="font-size:var(--text-display-sm)">Rooms, messages and Voice</h2><div class="tiles">${ROOM_KEYS.map((k) => tile(k)).join('')}</div>${hidden('rooms')}</section>
      <section aria-labelledby="h-swipe" class="stack" style="gap:10px"><h2 id="h-swipe" style="font-size:var(--text-display-sm)">Swipe feed</h2>${legend(
        [
          ['line', 'Swipe feed'],
          ['zero', 'All Plays on the site (dotted)'],
        ],
      )}<div class="tiles">${tile('swipe_plays', 'half', { withSite: true })}${tile('swipe_minutes', 'half', { withSite: true })}</div>${hidden('swipe')}</section>
    </div><aside class="side-cards">${waitingCard(s)}${ga4Card(s)}</aside></div>`;
  },
  c(n, days, s, hash) {
    const group = GROUPS.find((g) => g.id === (win.cGroup || 'plays'));
    const tabs = GROUPS.map(
      (g) =>
        `<button class="toggle-chip" aria-pressed="${g === group}" data-group="${g.id}">${g.h}</button>`,
    ).join('');
    const keys = group.keys;
    const max = Object.fromEntries(
      keys.map((k) => [k, Math.max(1, ...days.map((d) => d[k]).filter((v) => v !== null))]),
    );
    const cell = (d, k) => {
      const v = d[k];
      if (v === null) return '<td class="gapcell">not measured</td>';
      const cls = v === 0 ? ' zero' : d.isToday ? ' today' : '';
      const site = SITE_TOTAL[k];
      const of = site ? `<span class="sub">of ${fmt(d[site])}</span>` : '';
      return `<td class="cell num"><span class="cellbar${cls}"><span>${fmt(v)} ${of}</span><i aria-hidden="true" style="width:${v === 0 ? 2 : (v / max[k]) * 100}%"></i></span></td>`;
    };
    const rows = days
      .slice()
      .reverse()
      .map(
        (d) =>
          `<tr${d.isToday ? ' class="is-today"' : ''}><th scope="row"><time datetime="${iso(d.t)}">${dateLabel(d.t)}</time>${d.isToday ? ' <span class="tag">so far</span>' : ''}</th>${keys.map((k) => cell(d, k)).join('')}</tr>`,
      )
      .join('');
    const foot = `<tr><th scope="row">Total</th>${keys.map((k) => `<td class="num"><b>${fmt(total(days, k).sum)}</b></td>`).join('')}</tr>`;
    const table = `<div class="tbl-scroll"><table class="tbl day-tbl"><caption class="sr-only">${group.h} per day, newest first (UTC). Bars show each day against the busiest day in the range.</caption><thead><tr><th scope="col">Day</th>${keys.map((k) => `<th scope="col" class="num">${LABEL[k]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody><tfoot>${foot}</tfoot></table></div>`;
    const compactList = (list, cap) => gamesSection(s, n, () => gameList(list, n, cap, true));
    return `${head(n, hash)}
      <section aria-label="Totals for the range" style="margin-bottom:16px">${daily(s, () => totalsRow(days, TOTAL_KEYS, true), 'totals')}</section>
      <div class="dash"><section class="an-card" aria-labelledby="h-days"><h2 id="h-days">Day by day</h2><div class="group-tabs" role="group" aria-label="Numbers">${tabs}</div>${legend(
        [
          ['', 'Bar: the day against the busiest day'],
          ['today', 'Today, so far'],
          ['gap', 'Not measured'],
          ['zero', 'Zero'],
        ],
      )}${daily(s, () => table)}</section>
      <aside class="side-cards">${waitingCard(s)}
        <section class="an-card" aria-labelledby="h-top"><h2 id="h-top">Top Games</h2>${compactList(GAMES.slice(0, 5), 'Top Games')}<a class="text-link" href="#" style="padding:0">All 20 top Games</a></section>
        <section class="an-card" aria-labelledby="h-few"><h2 id="h-few">Plays but few minutes</h2><p class="sub">Active, 50+ Plays, under 0.5 min per Play</p>${compactList(FEW, 'Games with Plays but few minutes')}</section>
        ${ga4Card(s)}</aside></div>`;
  },
};

const NOTES = {
  a: '<b>A · Report.</b> One column of cards in reading order: totals, what needs action (reports waiting, GA4), then one card per question. Every number gets its own small bar chart, so no chart mixes two scales and each series is named by its heading. Today is a hatched bar with a "so far" tag; days before a number was measured are a striped, dashed band labelled "not measured"; a real zero is a thin stub with a "0". Each card has a "Show table" toggle with the same numbers.',
  b: '<b>B · Tiles.</b> A dashboard: one tile per number with the range total in large type, today so far as a tag and a sparkline. Today is the dashed last segment ending in an open dot; not measured is a gap in the line over a striped band. The Swipe feed tiles draw the site total as a dotted second line. Reports waiting and GA4 sit in a sticky right rail on desktop. Tables are always in the page but visually hidden (the "tables" state shows them).',
  c: '<b>C · Day table.</b> The table is the chart: one row per day, newest first, each cell a number with a bar against the busiest day. Chips switch between the four groups of numbers, so a phone only ever shows two to four columns. Top Games (first 5) and the few-minutes list sit in the right rail with Reports waiting and GA4.',
};

function render() {
  const variant = doc.body.dataset.variant;
  const matched = Object.keys(STATES).find((k) => `#${k}` === win.location.hash);
  const stateName = matched ?? 'default';
  const state = STATES[stateName];
  const hash = matched ? `#${matched}` : '';
  const daysParam = new URLSearchParams(win.location.search).get('days');
  const n = [7, 30, 90].find((d) => String(d) === daysParam) ?? 7;
  const days = makeDays(n, state.daily === 'empty');
  const states = Object.keys(STATES)
    .map((k) => `<a href="#${k}"${k === stateName ? ' aria-current="true"' : ''}>${k}</a>`)
    .join(' · ');
  doc.body.innerHTML =
    shell(LAYOUT[variant](n, days, state, hash)) +
    `<div class="page" style="padding-top:0"><p class="note">${NOTES[variant]}</p><p class="mock-bar">States: ${states}</p><p class="mock-bar">Range (also the page's own links): <a href="?days=7${hash}">7</a> · <a href="?days=30${hash}">30</a> · <a href="?days=90${hash}">90</a></p></div>`;
  doc.querySelectorAll('[data-go]').forEach((b) =>
    b.addEventListener('click', () => {
      win.location.hash = b.dataset.go;
    }),
  );
  doc.querySelectorAll('[data-group]').forEach((b) =>
    b.addEventListener('click', () => {
      win.cGroup = b.dataset.group;
      render();
    }),
  );
  doc.querySelectorAll('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      doc.querySelectorAll('[data-tab]').forEach((o) => {
        o.setAttribute('aria-selected', String(o === b));
        o.setAttribute('aria-pressed', String(o === b));
      });
      doc
        .querySelectorAll('[data-panel]')
        .forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
    }),
  );
}

win.addEventListener('hashchange', render);
render();

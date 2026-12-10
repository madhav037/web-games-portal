const { document, location } = globalThis;
const fail = new URLSearchParams(location.search).has('fail');
const check =
  '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const art = [
  '38952b3929c00b28f4a284f7d3359328',
  '48dffd16451942956f46b827a2c9cd85',
  '4ff6d2687904e45f37fb61cdf861bea9',
];
const names = ['Basket Champs', 'Snake Duel', 'Tank Trouble'];
const picks = `<ul class="quick">${art.map((a, i) => `<li><a href="#"><img src="../canvas/assets/${a}.webp" alt="">${names[i]}</a></li>`).join('')}</ul>`;

function thanks(reason) {
  if (reason === 'not-loading') {
    return `<div class="card on-light"><div class="thanks">${check}<div><h3>Thanks, we'll check this game</h3><p class="soft" style="margin:6px 0 12px">Play one of these meanwhile:</p></div></div>${picks}</div>`;
  }
  return `<div class="card thanks">${check}<div><h3>Thanks for telling us</h3><p class="soft" style="margin-top:6px">We'll take a look at this game.</p></div></div>`;
}

document.querySelectorAll('[data-report]').forEach((root) => {
  const open = root.querySelector('[data-open]');
  const panel = root.querySelector('[data-panel]');
  const live = root.querySelector('[data-live]');
  const inPanel = panel.contains(live);

  open?.addEventListener('click', () => {
    if (panel.showModal) return panel.showModal();
    const isOpen = open.getAttribute('aria-expanded') === 'true';
    open.setAttribute('aria-expanded', String(!isOpen));
    panel.hidden = isOpen;
  });

  const send = (reason) => {
    if (fail) {
      live.innerHTML =
        '<p class="row err"><span class="err-mark" aria-hidden="true">!</span>Couldn\'t send, try again</p>';
      return;
    }
    const done = document.createElement('span');
    done.className = 'report-done';
    done.innerHTML = `${check}Reported, thanks`;
    (open ?? root.querySelector('[data-done-slot]'))?.replaceWith(done);
    if (inPanel) root.querySelectorAll('[data-reasons]').forEach((el) => (el.hidden = true));
    else panel.hidden = true;
    live.innerHTML = thanks(reason);
    live.tabIndex = -1;
    live.focus();
  };

  panel
    .querySelectorAll('[data-reason]')
    .forEach((b) => b.addEventListener('click', () => send(b.dataset.reason)));
  root.querySelector('form[data-panel]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const reason = new FormData(event.target).get('reason');
    if (reason) send(reason);
  });
});

{
  const { document } = globalThis;
  const { icon, notice, choice } = globalThis.kit;

  const variant = choice('v', ['a', 'b', 'c']);
  const longest = {
    game: 'marble',
    title: 'Find the Frog: Hidden Objects',
    who: 'MarbleGardenExplorer',
  };

  const lock = `<section data-shot="android" class="pn-lock">
  <p class="pn-clock">7:42</p>
  <p class="pn-date">Saturday 26 December</p>
  ${notice(variant, 'invite')}
  <span class="pn-lock-foot">${icon('lock', 24)}</span>
</section>`;

  const desktop = `<section data-shot="desktop" class="pn-desk">
  <div class="pn-window"><span></span><span></span><span></span></div>
  <div class="pn-corner">${notice(variant, 'invite')}</div>
  <div class="pn-taskbar"><span></span><span></span><span></span><b>7:42 pm</b></div>
</section>`;

  const wording = `<section data-shot="wording" class="pn-wording">
  <h2 class="pn-caption">A long name and title, cut to one line</h2>
  <div class="pn-cut">${notice(variant, 'invite', longest)}</div>
  <h2 class="pn-caption">A friend opened your challenge (off by default)</h2>
  ${notice(variant, 'challenge')}
  <h2 class="pn-caption">New games this week (off by default)</h2>
  ${notice(variant, 'weekly', { game: 'plane' })}
</section>`;

  document.querySelector('#app').innerHTML =
    `<main class="pn-scenes">${lock}<div class="grid gap-4">${desktop}${wording}</div></main>`;
}

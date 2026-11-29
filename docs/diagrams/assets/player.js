const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SVG_NS = 'http://www.w3.org/2000/svg';

function button(label, onClick) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', onClick);
  return el;
}

function setup(figure) {
  const svg = figure.querySelector('svg');
  const parts = [...svg.querySelectorAll('[data-step]')];
  const items = [...figure.querySelectorAll('ol.steps > li')];
  const total = Math.max(items.length, ...parts.map((el) => Number(el.dataset.step)));
  const token = document.createElementNS(SVG_NS, 'circle');
  token.setAttribute('r', '6');
  token.setAttribute('class', 'token');
  token.style.display = 'none';
  svg.append(token);

  let current = 0;
  let timer = null;
  let frame = 0;

  const moveToken = (path) => {
    cancelAnimationFrame(frame);
    token.style.display = 'none';
    if (!path || reducedMotion) return;
    const length = path.getTotalLength();
    const start = performance.now();
    token.style.display = '';
    const tick = (now) => {
      const progress = Math.min((now - start) / 1200, 1);
      const point = path.getPointAtLength(length * progress);
      token.setAttribute('cx', point.x);
      token.setAttribute('cy', point.y);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  const counter = document.createElement('span');
  counter.className = 'counter';

  const show = (step) => {
    current = step;
    for (const el of parts) {
      const own = Number(el.dataset.step);
      el.classList.toggle('future', step > 0 && own > step);
      el.classList.toggle('active', own === step);
    }
    items.forEach((li, i) => li.classList.toggle('active', i + 1 === step));
    counter.textContent = step ? `Step ${step} of ${total}` : `${total} steps · whole flow`;
    const flow = parts.find((el) => Number(el.dataset.step) === step && el.matches('.flow'));
    const nested = parts.find(
      (el) => Number(el.dataset.step) === step && el.querySelector('.flow'),
    );
    moveToken(flow ?? nested?.querySelector('.flow'));
  };

  const playButton = button('Play', () => {
    if (timer) return stop();
    if (current >= total) show(0);
    advance();
    timer = setInterval(advance, 2400);
    playButton.textContent = 'Pause';
  });

  function stop() {
    clearInterval(timer);
    timer = null;
    playButton.textContent = 'Play';
  }

  function advance() {
    if (current >= total) return stop();
    show(current + 1);
  }

  const goTo = (step) => {
    stop();
    show(Math.min(Math.max(step, 1), total));
  };

  const player = document.createElement('div');
  player.className = 'player';
  player.append(
    button('◀ Back', () => goTo(current - 1)),
    playButton,
    button('Next ▶', () => goTo(current + 1)),
    button('Whole flow', () => {
      stop();
      show(0);
    }),
    counter,
  );
  svg.after(player);

  items.forEach((li, i) => {
    li.tabIndex = 0;
    li.addEventListener('click', () => goTo(i + 1));
    li.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        goTo(i + 1);
      }
    });
  });

  show(0);
}

document.querySelectorAll('figure.diagram[data-animated]').forEach(setup);

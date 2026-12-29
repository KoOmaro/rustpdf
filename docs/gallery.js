const controls = document.querySelector('.gallery-controls');
const full = document.querySelector('#full');
let shot = document.querySelector('#shot');
let requestId = 0;
let animation;
let selected = [...controls.querySelectorAll('[aria-pressed=true]')];
controls.hidden = false;

// Match the Windows ThemeSplash timing, travel and scalloped edge.
function reveal(previous) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const w = canvas.width = previous.clientWidth;
  const h = canvas.height = previous.clientHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx || !w || !h) return;
  previous.after(canvas);
  const x = w * .935, y = h * .035;
  const distance = Math.hypot(x, h - y);
  const start = performance.now();
  function draw() {
    const p = Math.min(1, (performance.now() - start) / 1550);
    if (p >= 1) {
      canvas.remove();
      return;
    }
    const radius = distance * p * (.6 + .4 * p * (3 - 2 * p));
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(previous, 0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    for (let i = 0; i < 384; i++) {
      const a = i * 2 * Math.PI / 384;
      const lobe = .07 * Math.sin(9*a) + .045 * Math.cos(17*a) + .025 * Math.sin(31*a);
      const edge = radius * (1 + lobe * (1 - p*p));
      ctx.lineTo(x + Math.cos(a)*edge, y + Math.sin(a)*edge);
    }
    ctx.closePath();
    ctx.filter = 'blur(' + (1 + 6 * Math.sin(Math.PI*p)) * w / 2640 + 'px)';
    ctx.fill();
    ctx.filter = 'none';
    animation = requestAnimationFrame(draw);
  }
  draw();
}

controls.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const id = ++requestId;
  for (const option of button.parentElement.children) {
    option.setAttribute('aria-pressed', String(option === button));
  }
  const tab = controls.querySelector('[data-shot][aria-pressed=true]');
  const mode = controls.querySelector('[data-mode][aria-pressed=true]').dataset.mode;
  const next = shot.cloneNode();
  next.src = 'images/windows/' + tab.dataset.shot + '-' + mode + '.png';
  next.alt = tab.textContent + ' in ' + mode + ' mode. ' + tab.dataset.description;
  try {
    await next.decode();
  } catch {
    if (id !== requestId) return;
    for (const option of controls.querySelectorAll('button')) {
      option.setAttribute('aria-pressed', String(selected.includes(option)));
    }
    return;
  }
  if (id !== requestId || shot.src === next.src) return;
  selected = [tab, controls.querySelector('[data-mode][aria-pressed=true]')];
  cancelAnimationFrame(animation);
  full.querySelector('canvas')?.remove();
  // The theme buttons explicitly demo the Windows splash in both directions.
  if (button.dataset.mode && shot.naturalWidth) {
    reveal(shot);
  }
  shot.replaceWith(next);
  shot = next;
  full.href = next.src;
});

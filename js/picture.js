// Draws one of the dot pictures from assets/best-for.json. Each digit is the size of one dot.
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function dotPicture(dots, size, width) {
  const canvas = document.createElement('canvas');
  const sharp = Math.min(3, Math.max(2, devicePixelRatio));
  canvas.width = canvas.height = width * sharp;
  canvas.style.width = canvas.style.height = `${width}px`;
  canvas.className = 'picture';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const gap = canvas.width / size;
  const draw = (progress) => {
    const light = document.documentElement.dataset.theme === 'light';
    ctx.clearRect(0, 0, canvas.width, canvas.width);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink');
    ctx.beginPath();
    for (let i = 0; i < dots.length; i++) {
      const level = Number(dots[i]);
      if (!level) continue;
      const x = i % size, y = Math.floor(i / size);
      const wait = (Math.hypot(x - size / 2, y - size / 2) / size) * 0.7; // opens from the middle
      const grown = Math.min(1, Math.max(0, (progress - wait) / 0.4));
      if (!grown) continue;
      const radius = gap * (0.12 + 0.36 * ((light ? Math.max(2.5, 8 - level) : level) / 7)) * grown;
      ctx.moveTo((x + 0.5) * gap + radius, (y + 0.5) * gap);
      ctx.arc((x + 0.5) * gap, (y + 0.5) * gap, radius, 0, Math.PI * 2);
    }
    ctx.fill();
  };
  if (still.matches) draw(1);
  requestAnimationFrame((start) => {
    const step = (now) => { const p = still.matches ? 1 : Math.min(1, (now - start) / 520); draw(p); if (p < 1) requestAnimationFrame(step); };
    step(start);
  });
  canvas.redraw = () => draw(1);
  return canvas;
}

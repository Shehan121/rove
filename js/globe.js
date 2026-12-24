import createGlobe from '../vendor/cobe.js';
import { mountStill } from './stillglobe.js';

const LOOK = {
  dark: { dark: 1, diffuse: 1.3, mapBrightness: 7, baseColor: [0.34, 0.34, 0.34], glowColor: [0.13, 0.13, 0.13], ink: [1, 1, 1], go: [1, 0.9, 0], alert: [1, 0.33, 0.08] },
  light: { dark: 0, diffuse: 0.5, mapBrightness: 2.2, baseColor: [1, 1, 1], glowColor: [0.94, 0.94, 0.94], ink: [0.04, 0.04, 0.04], go: [0.04, 0.04, 0.04], alert: [0.77, 0.24, 0] },
};
const TILT = 0.42;
const facing = (longitude) => Math.PI - ((longitude * Math.PI) / 180 - Math.PI / 2);

// COBE fails silently without WebGL, so ask a spare canvas first.
function canDraw() {
  const spare = document.createElement('canvas');
  const gl = spare.getContext('webgl2') || spare.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
}
// Without CSS anchors, the labels follow the markers by hand.
const ANCHORS = CSS.supports('anchor-name', '--a') && CSS.supports('bottom', 'anchor(top)');

/** Draws the dotted globe and the flight. Returns setters for the page state and theme. */
export function mountGlobe(host, { from, to }) {
  if (!canDraw()) return mountStill(host, { from, to }, TILT);
  const canvas = host.querySelector('canvas');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const home = facing((from.location[1] + to.location[1]) / 2);
  let theme = 'dark';
  let state = 'calm';
  let turn = 0; // how far the visitor has dragged the globe
  let shown = 0;
  let drawn = still.matches ? 1 : 0;
  let began = 0;
  let drag = null;
  let frame = 0;
  let visible = true;
  let dirty = true;

  const arcs = (now) => {
    const { ink, go, alert } = LOOK[theme];
    const color = state === 'broken' ? alert : ink;
    const moving = state === 'broken' ? alert : go; // yellow can't be seen on white, so the light theme stays black
    const path = { from: from.location, to: to.location };
    const faint = color.map((c) => (theme === 'dark' ? c * 0.45 : c + (1 - c) * 0.6));
    const list = [{ ...path, color: still.matches ? color : faint, progress: drawn }];
    if (drawn >= 1 && !still.matches) {
      const head = state === 'broken' ? 0.72 : ((now / 4200) % 1.25);
      const range = [Math.max(0, head - 0.22), Math.min(1, head)];
      if (range[1] > range[0]) list.push({ ...path, color: moving, progress: range });
    }
    return list;
  };

  const look = () => {
    const { ink, go, alert, ...rest } = LOOK[theme];
    const end = state === 'broken' || state === 'stopped' ? alert : go;
    return { ...rest, markerColor: ink, arcColor: ink, markers: [{ location: from.location, size: 0.025, id: 'from' }, { location: to.location, size: 0.035, id: 'to', color: end }] };
  };

  const size = () => host.clientWidth;
  const globe = createGlobe(canvas, {
    width: size(), height: size(), devicePixelRatio: Math.min(devicePixelRatio, 2),
    phi: home, theta: TILT, mapSamples: 22000, markerElevation: 0.01, arcWidth: 0.55, arcHeight: 0.28, scale: 1,
    ...look(), arcs: arcs(0),
  });

  const labels = ['from', 'to'].map((name) => host.querySelector(`.place-${name}`));
  if (!ANCHORS) labels.forEach((label) => label.classList.add('placed'));
  const followMarkers = () => {
    canvas.parentElement.querySelectorAll('canvas ~ div').forEach((marker, i) => {
      if (labels[i]) Object.assign(labels[i].style, { left: marker.style.left, top: marker.style.top });
    });
  };

  let lost = false;
  canvas.addEventListener('webglcontextlost', () => { lost = true; mountStill(host, { from, to }, TILT); }, { once: true });

  const tick = (now) => {
    frame = 0;
    if (!visible || lost) return;
    if (!drag && !still.matches) turn *= 0.985; // drift back so the route stays in view
    const before = shown;
    shown += (turn - shown) * (still.matches ? 1 : 0.12);
    began ||= now;
    if (drawn < 1) drawn = Math.min(1, (now - began) / 1600);
    if (!still.matches || dirty || before !== shown) {
      const sway = still.matches ? 0 : Math.sin(now / 5200) * 0.16;
      globe.update({ phi: home + sway + shown, arcs: arcs(now), ...(dirty ? look() : {}) });
      dirty = false;
      if (!ANCHORS) followMarkers();
    }
    if (!still.matches) frame = requestAnimationFrame(tick);
  };
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };

  host.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, turn }; host.setPointerCapture(e.pointerId); });
  host.addEventListener('pointermove', (e) => { if (drag) { turn = drag.turn + (e.clientX - drag.x) / 200; wake(); } });
  for (const end of ['pointerup', 'pointercancel']) host.addEventListener(end, () => { drag = null; });
  new ResizeObserver(() => { globe.update({ width: size(), height: size() }); dirty = true; wake(); }).observe(host);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }).observe(host);
  still.addEventListener('change', () => { drawn = 1; dirty = true; wake(); });
  requestAnimationFrame(() => host.classList.add('ready'));

  return {
    setState(next) { state = next; dirty = true; wake(); },
    setTheme(next) { theme = next; dirty = true; wake(); },
  };
}

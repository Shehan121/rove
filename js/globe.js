import createGlobe from '../vendor/cobe.js';
import { angleBetween, midpoint } from './airports.js';
import { toPlace, toScreen } from './sphere.js';
import { mountStill } from './stillglobe.js';

const LOOK = {
  dark: { dark: 1, diffuse: 1.3, mapBrightness: 7, baseColor: [0.34, 0.34, 0.34], glowColor: [0.13, 0.13, 0.13], ink: [1, 1, 1], go: [1, 0.9, 0], alert: [1, 0.33, 0.08], big: [1, 0.9, 0], small: [0.72, 0.63, 0] },
  light: { dark: 0, diffuse: 0.5, mapBrightness: 2.2, baseColor: [1, 1, 1], glowColor: [0.94, 0.94, 0.94], ink: [0.04, 0.04, 0.04], go: [0.04, 0.04, 0.04], alert: [0.77, 0.24, 0], big: [0.86, 0.6, 0], small: [0.92, 0.74, 0.25] },
};
const SURFACE = 0.8;
const RADIUS = 0.81; // where COBE draws markers: the globe is 0.8 of the box, plus their height
const ZOOM = [1, 5];
const clamp = (n, [low, high]) => Math.min(high, Math.max(low, n));
const facing = (longitude) => Math.PI - ((longitude * Math.PI) / 180 - Math.PI / 2);
const HALF = Math.PI / 180;

// COBE fails silently without WebGL, so ask a spare canvas first.
function canDraw() {
  const spare = document.createElement('canvas');
  const gl = spare.getContext('webgl2') || spare.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
}
// Without CSS anchors, the labels follow the markers by hand.
const ANCHORS = CSS.supports('anchor-name', '--a') && CSS.supports('bottom', 'anchor(top)');

/** The view that shows a whole route: turned to its middle, and closer when it's short. */
function viewOf({ from, to }) {
  const [lat, lon] = midpoint(from.location, to.location);
  const scale = clamp(0.8 / Math.max(0.01, angleBetween(from.location, to.location)), [1, 3.4]);
  const lean = 0.55 + 0.45 * clamp((scale - 1) / 1.2, [0, 1]); // a wide view leans gently; a close one looks straight at the route
  return { phi: facing(lon), theta: clamp(lat * HALF * lean, [-1.3, 1.3]), scale };
}

/** Draws the dotted globe, the flight and the airports. `onPoint` reports the airport under the pointer; `onPick` reports everything `lookAt` finds under a click. */
export function mountGlobe(host, first, { onPoint = () => {}, onPick = () => {}, onMove = () => {} } = {}) {
  if (!canDraw()) return mountStill(host, first);
  const canvas = host.querySelector('canvas');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let route = first;
  let target = viewOf(route);
  let view = { ...target };
  let theme = 'dark';
  let state = 'calm';
  let exploring = false;
  let held = false; // the visitor has turned the globe, so it stays where they left it
  let airports = [];
  let watched = null; // an airport whose position the page wants to follow
  let drawn = still.matches ? 1 : 0;
  let began = 0;
  let frame = 0;
  let visible = true;
  let dirty = true;
  let lost = false;
  const lift = { x: 0, y: 0, power: 0, speed: 0, at: null }; // the airport dots that pop at the cursor; `at` is where it is, or null

  const arcs = (now) => {
    const { ink, go, alert } = LOOK[theme];
    const color = state === 'broken' ? alert : ink;
    const moving = state === 'broken' ? alert : go; // yellow can't be seen on white, so the light theme stays black
    const path = { from: route.from.location, to: route.to.location };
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
    const { ink, go, alert, big, small, ...rest } = LOOK[theme];
    const end = state === 'broken' || state === 'stopped' ? alert : go;
    const near = view.scale ** -0.4; // dots grow more slowly than the map, so crowded places open up
    const dots = exploring ? airports.map((a) => ({ location: a.location, size: (a.big ? 0.011 : 0.0065) * near, color: a.big ? big : small })) : [];
    return {
      ...rest, mapBrightness: rest.mapBrightness / view.scale ** (theme === 'dark' ? 1.5 : 0.6), mapSamples: view.scale > 1.8 ? 44000 : 22000, markerColor: ink, arcColor: ink, arcWidth: 0.55 / view.scale, arcHeight: Math.min(0.28, 0.33 * angleBetween(route.from.location, route.to.location)),
      markers: [...dots, { location: route.from.location, size: 0.025 * near, id: 'from' }, { location: route.to.location, size: 0.035 * near, id: 'to', color: end }],
    };
  };

  const angles = () => ({ phi: view.now, theta: view.theta });
  const project = (location) => toScreen(location, angles(), RADIUS * view.scale);
  view.now = view.phi;

  const size = () => host.clientWidth;
  const globe = createGlobe(canvas, {
    width: size(), height: size(), devicePixelRatio: Math.min(devicePixelRatio, 2),
    phi: view.phi, theta: view.theta, mapSamples: 22000, markerElevation: 0.01, scale: 1, ...look(), arcs: arcs(0),
  });
  const labels = ['from', 'to'].map((name) => host.querySelector(`.place-${name}`));
  if (!ANCHORS) labels.forEach((label) => label.classList.add('placed'));
  const followMarkers = () => {
    canvas.parentElement.querySelectorAll('canvas ~ div').forEach((marker, i) => {
      if (labels[i]) Object.assign(labels[i].style, { left: marker.style.left, top: marker.style.top });
    });
  };
  canvas.addEventListener('webglcontextlost', () => { lost = true; fallback = mountStill(host, route); }, { once: true });
  let fallback = null;

  /** Pops the airport dots right at the cursor, to show they can be clicked. Shares COBE's units: the globe's radius is 0.8. */
  const raise = () => {
    if (lift.at) {
      const pull = lift.power < 0.02 ? 1 : 0.5; // appears under the cursor, then follows it
      lift.x += (lift.at.x - lift.x) * pull;
      lift.y += (lift.at.y - lift.y) * pull;
    }
    lift.speed = (lift.speed + ((lift.at && exploring ? 1 : 0) - lift.power) * 0.09) * 0.74;
    lift.power = Math.max(0, lift.power + lift.speed);
    return [lift.x / view.scale, lift.y / view.scale, 0.075 / view.scale, still.matches ? 0 : lift.power];
  };
  const point = (event) => {
    const box = host.getBoundingClientRect();
    lift.at = event ? { x: ((event.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((event.clientY - box.top) / box.height) * 2 } : null;
  };

  const tick = (now) => {
    frame = 0;
    if (!visible || lost) return;
    const ease = still.matches ? 1 : 0.09;
    const before = view.scale;
    let moving = false;
    for (const key of ['phi', 'theta', 'scale']) {
      const gap = target[key] - view[key];
      if (Math.abs(gap) > 0.0004) { view[key] += gap * ease; moving = true; } else view[key] = target[key];
    }
    if (Math.abs(before - view.scale) > 0.001) dirty = true; // dot sizes depend on the zoom
    began ||= now;
    if (drawn < 1) drawn = Math.min(1, (now - began) / 1600);
    if (!still.matches || dirty || moving) {
      const sway = still.matches || held ? 0 : (Math.sin(now / 5200) * 0.16) / view.scale;
      view.now = view.phi + (view.sway = (view.sway ?? 0) + (sway - (view.sway ?? 0)) * ease);
      globe.update({ phi: view.now, theta: view.theta, scale: view.scale, lift: raise(), ...(dirty ? look() : {}), arcs: arcs(now) });
      dirty = false;
      if (!ANCHORS) followMarkers();
      host.classList.toggle('near', view.scale > 1.08);
      if (watched) onMove(project(watched.location));
    }
    if (!still.matches || moving) frame = requestAnimationFrame(tick);
  };
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  const aim = (next) => {
    const turn = Math.PI * 2;
    next.phi = view.phi + ((((next.phi - view.phi + Math.PI) % turn) + turn) % turn) - Math.PI; // the short way round
    target = next;
    wake();
  };

  /**
   * What is under the pointer: the nearest airport, how far off it is in pixels, and the place itself.
   * On the whole globe a dot has to be hit exactly, and by finger only big airports count, so most clicks find a country.
   */
  const lookAt = (event) => {
    if (!exploring) return {};
    const mouse = event.pointerType === 'mouse', close = view.scale > 1.6;
    const reach = close ? (mouse ? 12 : 24) : (mouse ? 6 : 10);
    const box = host.getBoundingClientRect();
    const px = event.clientX - box.left, py = event.clientY - box.top;
    let airport = null, gap = reach;
    for (const one of airports) {
      if (!mouse && !close && !one.big) continue;
      const p = project(one.location);
      if (!p.front) continue;
      const far = Math.hypot(p.x * box.width - px, p.y * box.height - py) - (one.big ? 2 : 0);
      if (far < gap) { gap = far; airport = one; }
    }
    const place = toPlace({ x: px / box.width, y: py / box.height }, angles(), SURFACE * view.scale);
    return { airport, gap, place, degrees: ((mouse ? 12 : 24) * 2) / (box.width * SURFACE * view.scale) / HALF };
  };

  const pointers = new Map();
  let start = null;
  let spread = 0;
  host.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.pin')) return;
    pointers.set(event.pointerId, event);
    host.setPointerCapture(event.pointerId);
    start = { x: event.clientX, y: event.clientY, phi: target.phi, theta: target.theta, moved: pointers.size > 1 };
    spread = 0;
  });
  host.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') point(event.target.closest('.pin') ? null : event);
    if (!pointers.has(event.pointerId)) {
      if (event.pointerType === 'mouse' && !event.target.closest('.pin')) onPoint(lookAt(event).airport ?? null);
      return;
    }
    pointers.set(event.pointerId, event);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const next = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (spread) zoom(next / spread);
      spread = next;
      start.moved = true;
      return;
    }
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 5) return;
    start.moved = true;
    held = true;
    onPoint(null);
    const pull = 2.4 / (size() * view.scale);
    target.phi = start.phi + dx * pull;
    if (exploring) target.theta = clamp(start.theta + dy * pull, [-1.35, 1.35]);
    wake();
  });
  for (const end of ['pointerup', 'pointercancel']) {
    host.addEventListener(end, (event) => {
      if (!pointers.delete(event.pointerId)) return;
      if (end === 'pointerup' && !start.moved && !pointers.size && exploring) onPick(lookAt(event));
      if (pointers.size) { const [left] = pointers.values(); start = { x: left.clientX, y: left.clientY, phi: target.phi, theta: target.theta, moved: true }; }
      else if (!exploring) { held = false; aim(viewOf(route)); } // drift back so the route stays in view
    });
  }
  host.addEventListener('pointerleave', () => { onPoint(null); point(null); });
  host.addEventListener('wheel', (event) => {
    if (!exploring || !event.ctrlKey) return; // a pinch on a trackpad; plain scrolling still moves the page
    event.preventDefault();
    zoom(Math.exp(-event.deltaY / 120));
  }, { passive: false });

  function zoom(by) {
    held = true;
    target.scale = clamp(target.scale * by, ZOOM);
    wake();
  }

  new ResizeObserver(() => { if (!host.offsetWidth) return; globe.update({ width: size(), height: size() }); dirty = true; wake(); }).observe(host);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }).observe(host);
  still.addEventListener('change', () => { drawn = 1; dirty = true; wake(); });
  requestAnimationFrame(() => host.classList.add('ready'));

  const refresh = () => { dirty = true; wake(); };
  return {
    setState(next) { state = next; refresh(); },
    setTheme(next) { theme = next; refresh(); },
    setAirports(next) { airports = next; refresh(); },
    setExplore(next) { exploring = next; if (!next) { held = false; aim(viewOf(route)); } refresh(); },
    setRoute(next) {
      if (fallback) { fallback.setRoute(next); return; }
      if (next.from.code === route.from.code && next.to.code === route.to.code) return;
      route = next;
      held = false;
      if (!still.matches) { drawn = 0; began = 0; }
      aim(viewOf(route));
      refresh();
    },
    /** Follows a place across the screen. The globe stops swaying meanwhile, so an open card keeps still. */
    watch(place) { watched = place; if (place) held = true; refresh(); },
    zoom,
  };
}

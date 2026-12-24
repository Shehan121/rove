// A still dotted globe with the route, for browsers that can't draw the moving one.
import { midpoint } from './airports.js';

const NS = 'http://www.w3.org/2000/svg';
const DOTS = 1500;
const SIZE = 0.4; // radius as a share of the box
const rad = (deg) => (deg * Math.PI) / 180;

/** Places a point on the page, looking at the middle of the route. `lift` raises it off the surface. */
function project([lat, lon], centre, tilt, lift = 1) {
  const a = rad(lat), b = rad(lon - centre);
  const x = Math.cos(a) * Math.sin(b), y = Math.sin(a), z = Math.cos(a) * Math.cos(b);
  return { x: 0.5 + SIZE * lift * x, y: 0.5 - SIZE * lift * (y * Math.cos(tilt) - z * Math.sin(tilt)), depth: y * Math.sin(tilt) + z * Math.cos(tilt) };
}

export function mountStill(host, { from, to }) {
  const [middle, centre] = midpoint(from.location, to.location);
  const tilt = rad(middle) * 0.55;
  host.querySelector('svg.still')?.remove();
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1 1');
  svg.setAttribute('class', 'still');
  svg.setAttribute('aria-hidden', 'true');
  const dot = (p, r, className, opacity) => {
    const node = document.createElementNS(NS, 'circle');
    node.setAttribute('cx', p.x.toFixed(4));
    node.setAttribute('cy', p.y.toFixed(4));
    node.setAttribute('r', r);
    node.setAttribute('class', className);
    if (opacity) node.setAttribute('opacity', opacity.toFixed(2));
    svg.append(node);
  };
  for (let i = 0; i < DOTS; i++) {
    const lat = (Math.asin(1 - (2 * (i + 0.5)) / DOTS) * 180) / Math.PI;
    const p = project([lat, (i * 137.508) % 360], centre, tilt);
    if (p.depth > 0.03) dot(p, 0.0018, 'surface', 0.25 + 0.5 * p.depth);
  }
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const mix = (n) => from.location[n] + (to.location[n] - from.location[n]) * t;
    dot(project([mix(0), mix(1)], centre, tilt, 1 + 0.18 * Math.sin(Math.PI * t)), i % 34 ? 0.0032 : 0.008, i === 34 ? 'path end' : 'path');
  }
  host.classList.add('flat', 'ready');
  host.prepend(svg);
  for (const [name, place] of [['from', from], ['to', to]]) {
    const p = project(place.location, centre, tilt);
    const label = host.querySelector(`.place-${name}`);
    label.classList.add('placed');
    label.style.left = `${p.x * 100}%`;
    label.style.top = `${p.y * 100}%`;
    label.style.opacity = 1;
  }
  const nothing = () => {};
  return { setState: nothing, setTheme: nothing, setAirports: nothing, setExplore: nothing, watch: nothing, zoom: nothing, setRoute: (route) => mountStill(host, route) };
}

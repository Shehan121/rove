import { trip, planRepairs, formatTime, isNextDay } from './trip.js';
import { createDots } from './dots.js';
import { mountGlobe } from './globe.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const flight = trip.stops[0];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const pause = (ms) => new Promise((done) => setTimeout(done, reduced.matches ? 0 : ms));
const count = (n) => ['No bookings', 'One booking', 'Two bookings', 'Three bookings'][n];
const hours = (minutes) => (minutes === 60 ? '1 hour' : `${minutes / 60} hours`);

createDots($('wordmark'), 'ROVE');
const clock = createDots($('clock'), formatTime(flight.time));
let globe;
try { globe = mountGlobe($('globe'), trip); } catch (error) { console.error('The globe could not start', error); }

let run = 0; // cancels an older sequence when a newer one starts

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}
function button(label, onClick, className = '') {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
const clockText = (time) => formatTime(time) + (isNextDay(time) ? ' +1 day' : '');

function setState(state) { root.dataset.state = state; globe?.setState(state); }
function say(headline, detail) { $('headline').textContent = headline; $('detail').textContent = detail; }
function setArrival(time) { clock.set(formatTime(time)); $('arrival-text').textContent = `Arrives at ${clockText(time)}`; }

/** Draws one stop. `was` is the old time, shown crossed out. */
function row(stop, { time = stop.time, was, note, tone = '' } = {}) {
  const when = el('span', 'time');
  if (was !== undefined) when.append(el('span', 'sr', 'was '), el('s', '', formatTime(was)), el('span', 'sr', ' now '));
  when.append(clockText(time));
  const node = el('li', `stop ${tone}`, el('span', 'kind', stop.kind), el('span', 'name', stop.name), when);
  node.id = `stop-${stop.id}`;
  if (note) node.append(el('span', 'note', note));
  return node;
}
// The pressed button is about to vanish. Focus goes to the headline, never to a button that spends money.
const holdFocus = () => $('headline').focus({ preventScroll: true });
const replaceRow = (stop, options) => $(`stop-${stop.id}`).replaceWith(row(stop, options));
const stopFor = (fix) => trip.stops.find((s) => s.id === fix.id);

function calm() {
  run++;
  setState('calm');
  setArrival(flight.time);
  say('Everything is on time.', 'Four bookings, one trip. Try a delay to see what Rove does.');
  $('stops').replaceChildren(...trip.stops.map((s) => row(s)));
  $('actions').replaceChildren(el('span', 'label', 'Delay the flight by'), ...[60, 180, 360].map((d) => button(hours(d), () => delay(d))));
}

function restart() { calm(); holdFocus(); }

async function delay(minutes) {
  const id = ++run;
  const plan = planRepairs(trip, minutes);
  setState('broken');
  setArrival(plan.landing);
  say(`Your flight is ${hours(minutes)} late.`, `${count(plan.fixes.length)} no longer fit. Rove is working out the rest of your trip.`);
  $('actions').replaceChildren();
  holdFocus();
  replaceRow(flight, { time: plan.landing, was: flight.time, tone: 'hit' });
  for (const fix of plan.fixes) {
    await pause(320);
    if (id !== run) return;
    replaceRow(stopFor(fix), { note: 'No longer fits', tone: 'hit' });
  }
  await pause(900);
  if (id !== run) return;
  setState('ready');
  for (const fix of plan.fixes) {
    const stop = stopFor(fix);
    replaceRow(stop, { time: fix.time, was: stop.time, note: fix.note, tone: 'changed' });
    await pause(260);
    if (id !== run) return;
  }
  review(plan);
}

function review(plan) {
  say('Here is your new plan.', `${count(plan.fixes.length)} will change${plan.cost ? `, for €${plan.cost} extra` : ' at no extra cost'}. Nothing changes until you approve.`);
  const approve = button(plan.cost ? `Approve all for €${plan.cost}` : 'Approve all', () => approved(plan), 'main');
  $('actions').replaceChildren(approve, button('Not now', () => declined(plan)));
}

function approved(plan) {
  setState('calm');
  for (const fix of plan.fixes) replaceRow(stopFor(fix), { time: fix.time, note: fix.note });
  replaceRow(flight, { time: plan.landing, note: 'New arrival time' });
  say('All sorted.', 'Your trip fits together again. Have a good flight.');
  finish(button('Start again', restart));
}

function declined(plan) {
  setState('broken');
  for (const fix of plan.fixes) replaceRow(stopFor(fix), { note: 'Still needs a change', tone: 'hit' });
  say('Nothing was changed.', `${count(plan.fixes.length)} still clash with your new arrival time.`);
  const again = button('Review the plan', () => {
    setState('ready');
    for (const fix of plan.fixes) { const stop = stopFor(fix); replaceRow(stop, { time: fix.time, was: stop.time, note: fix.note, tone: 'changed' }); }
    review(plan);
  }, 'main');
  finish(again, button('Start again', restart));
}
function finish(...buttons) { $('actions').replaceChildren(...buttons); holdFocus(); }

function setTheme(theme) {
  root.dataset.theme = theme;
  $('theme').textContent = theme === 'dark' ? 'Light' : 'Dark';
  $('theme').setAttribute('aria-label', `Switch to the ${theme === 'dark' ? 'light' : 'dark'} theme`);
  document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#000000' : '#ffffff';
  globe?.setTheme(theme);
}
$('theme').addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'));

setTheme('dark');
calm();

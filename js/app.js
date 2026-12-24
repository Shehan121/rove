import { trip, planRepairs, findChanges, formatTime, isNextDay } from './trip.js';
import { chooseSites, offers } from './trust.js';
import { readRequest, today, addDays, formatDay, LIMIT_DAYS } from './request.js';
import { buildItinerary } from './itinerary.js';
import { showTicket } from './ticket.js';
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
for (const digit of document.querySelectorAll('[data-dots]')) createDots(digit, digit.dataset.dots);
const clock = createDots($('clock'), formatTime(flight.time));
let globe;
try { globe = mountGlobe($('globe'), trip); } catch (error) { console.error('The globe could not start', error); }

let run = 0; // cancels an older sequence when a newer one starts
let request = null; // what the visitor asked for
let nightRate; // the transfer's price right now, when the demo raises it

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
function setStep(step) { root.dataset.step = step; $('edit').hidden = step !== 'offer'; }
function setArrival(time) { clock.set(formatTime(time)); $('arrival-text').textContent = `Arrives at ${clockText(time)}`; }

/** Draws one stop. `was` is the old time, shown crossed out. */
function row(stop, { time = stop.time, was, note, tone = '' } = {}) {
  const when = el('span', 'time');
  if (was !== undefined) when.append(el('span', 'sr', 'was '), el('s', '', formatTime(was)), el('span', 'sr', ' now '));
  when.append(el('span', 'fresh', clockText(time)));
  const node = el('li', `stop ${tone}`, el('span', 'kind', stop.kind), el('span', 'name', stop.name), when);
  node.id = `stop-${stop.id}`;
  if (note) node.append(el('span', 'note', note));
  return node;
}
// The pressed button is about to vanish. Focus goes to the trip panel, never to a button that spends money.
// The panel isn't a live region, so a screen reader still hears each headline once.
const holdFocus = () => $('trip').focus({ preventScroll: true });
const replaceRow = (stop, options) => $(`stop-${stop.id}`).replaceWith(row(stop, options));
const stopFor = (fix) => trip.stops.find((s) => s.id === fix.id);

const choices = chooseSites(offers);
const total = choices.reduce((sum, c) => sum + c.site.quote, 0);
const price = (n) => (n ? `€${n}` : 'Free');
const VERDICTS = { clear: 'Clear', caution: 'Caution', stop: 'Stopped' };

/** Draws one site: four dots, one per check, and the evidence behind them. */
function siteRow(site, report, { shown = report ? 4 : 0, replaced } = {}) {
  const meter = el('span', 'meter');
  meter.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) meter.append(el('i', i < shown ? (report.checks[i].passed ? 'pass' : 'fail') : ''));
  const name = el('span', 'name');
  if (replaced) name.append(el('span', 'sr', 'instead of '), el('s', '', replaced), ' ');
  name.append(site.name);
  const done = report && shown === 4;
  const node = el('li', `stop ${done && report.verdict === 'stop' ? 'hit' : ''} ${replaced ? 'changed' : ''}`, el('span', 'kind', site.kind), name, el('span', 'time', meter, el('span', 'price', price(site.quote))));
  node.id = `stop-${site.id}`;
  if (done) {
    const list = el('ul', '');
    for (const c of report.checks) list.append(el('li', c.passed ? '' : 'failed', el('b', '', `${c.label}: ${c.passed ? 'passed' : 'failed'}. `), c.evidence));
    node.append(el('details', 'note', el('summary', '', `${VERDICTS[report.verdict]}, ${report.passed} of 4 checks passed`), list));
  } else {
    node.append(el('span', 'note', report ? 'Checking' : 'Not checked yet'));
  }
  return node;
}
const replaceSite = (site, ...rest) => $(`stop-${site.id}`).replaceWith(siteRow(site, ...rest));

const FIELDS = ['from', 'to', 'day', 'budget'];

function showErrors(errors) {
  for (const id of FIELDS) {
    $(`${id}-error`).textContent = errors[id] ?? '';
    if (errors[id]) $(id).setAttribute('aria-invalid', 'true');
    else $(id).removeAttribute('aria-invalid');
  }
}

/** Shows the trip form. A finished demo starts from the sample answers again; "Edit trip" keeps the visitor's own. */
function start({ keep = false } = {}) {
  run++;
  nightRate = undefined;
  setState('calm');
  setStep('plan');
  setArrival(flight.time);
  const now = today();
  $('day').min = addDays(now, 1);
  $('day').max = addDays(now, LIMIT_DAYS);
  if (!keep) {
    $('from').value = trip.from.name;
    $('to').value = trip.to.name;
    $('day').value = addDays(now, 14);
    $('budget').value = 600;
  }
  showErrors({});
  $('route').textContent = '';
  say('Roam freely.', 'Rove plans your trip, checks every site, and fixes the plan if your flight is late.');
  $('stops').replaceChildren();
  $('actions').replaceChildren();
}

$('ask').addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = Object.fromEntries(FIELDS.map((id) => [id, $(id).value]));
  const result = readRequest(fields, { trip, now: today() });
  showErrors(result.errors);
  if (!result.request) { $(FIELDS.find((id) => result.errors[id])).focus(); return; }
  request = result.request;
  $('route').textContent = `${request.from} to ${request.to}, ${formatDay(request.day)}`;
  $('stops').replaceChildren(...choices.map((c) => siteRow(c.stopped[0]?.site ?? c.site)));
  check();
});
$('edit').addEventListener('click', () => { start({ keep: true }); $('from').focus(); });

async function check() {
  const id = ++run;
  setStep('check');
  $('actions').replaceChildren();
  holdFocus();
  say('Checking each site.', 'Nothing about you has been shared.');
  const scan = async (site, report, options) => {
    for (let shown = 0; shown <= 4; shown++) {
      replaceSite(site, report, { ...options, shown });
      await pause(shown === 4 ? 260 : 170);
      if (id !== run) return false;
    }
    return true;
  };
  for (const { site, report, stopped } of choices) {
    for (const bad of stopped) {
      if (!(await scan(bad.site, bad.report))) return;
      setState('stopped');
      say(`${bad.site.name} was stopped.`, 'It failed the checks and never saw your details. Rove is trying the next hotel.');
      await pause(1900);
      if (id !== run) return;
      setState('calm');
    }
    if (!(await scan(site, report, { replaced: stopped[0]?.site.name }))) return;
  }
  offer();
}

function offer() {
  setStep('offer');
  const over = total - request.budget;
  const { site, stopped: [bad] } = choices.find((c) => c.stopped.length);
  say('One site didn’t pass.', `Rove found ${site.name} instead. It’s €${bad.site.checkout - site.quote} cheaper than ${bad.site.name}’s real checkout price.${over > 0 ? ` The trip is €${over} over your budget.` : ''}`);
  const evidence = button('Why it was stopped', () => {
    replaceSite(bad.site, bad.report);
    const row = $(`stop-${bad.site.id}`);
    row.querySelector('details').open = true;
    evidence.replaceWith(back);
    row.querySelector('summary').focus();
  });
  const back = button(`Back to ${site.name}`, () => { replaceSite(site, choices.find((c) => c.site === site).report, { replaced: bad.site.name }); back.replaceWith(evidence); evidence.focus(); });
  $('actions').replaceChildren(button(`${over > 0 ? 'Book anyway' : 'Book the trip'} for €${total}`, () => { calm(); holdFocus(); }, 'main'), evidence, el('span', 'label', 'Checks can catch warning signs, but can’t prove that a site is honest.'));
}

function calm() {
  run++;
  setStep('booked');
  setState('calm');
  setArrival(flight.time);
  say('Booked, and on time.', 'Four bookings, one trip. Try a delay to see what Rove does.');
  $('stops').replaceChildren(...trip.stops.map((s) => row(s)));
  $('actions').replaceChildren(el('span', 'label', 'Delay the flight by'), ...[60, 180, 360].map((d) => button(hours(d), () => delay(d))), itineraryButton());
}

function itineraryButton(plan) {
  return button('See itinerary', () => showTicket($('itinerary'), buildItinerary({ request, trip, choices, plan })));
}

function restart() { start(); holdFocus(); }
$('reset').addEventListener('click', () => {
  restart();
  scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
});

async function delay(minutes) {
  const id = ++run;
  const plan = planRepairs(trip, minutes, { nightRate });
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
  offerApproval(plan);
}

function offerApproval(plan) {
  const approve = button(plan.cost ? `Approve all for €${plan.cost}` : 'Approve all', () => confirm(plan), 'main');
  $('actions').replaceChildren(approve, button('Not now', () => declined(plan)));
  // Prices only move in this demo when the visitor asks for it, once per plan.
  if (!plan.cost || nightRate) return;
  const raise = button('Raise the taxi price first', () => {
    nightRate = plan.cost + 3;
    demo.textContent = 'The taxi price just went up. Now try to approve.';
    approve.focus();
  }, 'link');
  const demo = el('span', 'label', 'Demo: ', raise);
  demo.setAttribute('role', 'status');
  $('actions').append(demo);
}

/** Prices are read again at the last moment. Any difference stops the approval. */
function confirm(plan) {
  const latest = planRepairs(trip, plan.delay, { nightRate });
  const changes = findChanges(plan, latest);
  if (!changes.length) { approved(plan); return; }
  const [{ id, was, now }] = changes;
  const stop = trip.stops.find((s) => s.id === id);
  replaceRow(stop, { time: now.time, was: stop.time, note: `Was €${was.cost} extra, now €${now.cost}`, tone: 'hit' });
  say('The price changed.', `${stop.name} now wants €${now.cost} extra, not €${was.cost}. Your approval was stopped and nothing was changed.`);
  offerApproval(latest);
  holdFocus();
}

function approved(plan) {
  setState('calm');
  for (const fix of plan.fixes) replaceRow(stopFor(fix), { time: fix.time, note: fix.note });
  replaceRow(flight, { time: plan.landing, note: 'New arrival time' });
  say('All sorted.', 'Your trip fits together again. Have a good flight.');
  finish(button('Start again', restart), itineraryButton(plan));
}

function declined(plan) {
  setState('broken');
  for (const fix of plan.fixes) replaceRow(stopFor(fix), { note: 'Still needs a change', tone: 'hit' });
  say('Nothing was changed.', `${count(plan.fixes.length)} still clash with your new arrival time.`);
  const again = button('Review the plan', () => {
    holdFocus();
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
start();

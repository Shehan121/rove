import { trip, formatTime, isNextDay } from './trip.js';
import { Problem, backendFor, resumeJourney, startJourney, wake } from './journey.js';
import { readRequest, today, addDays, formatDay, LIMIT_DAYS } from './request.js';
import { buildItinerary } from './itinerary.js';
import { showTicket } from './ticket.js';
import { createDots } from './dots.js';
import { mountGlobe } from './globe.js';
import { mountHuddle } from './huddleview.js';
import { readAirports, findAirport, distanceKm, label } from './airports.js';
import { airportField } from './combobox.js';
import { dateField } from './datefield.js';
import { countryAt, countryName, readCountries } from './countries.js';
import { dotPicture } from './picture.js';
import { mountPages, showPage } from './pages.js';
import { describeTrip, refusal } from './triptools.js';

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
try { globe = mountGlobe($('globe'), trip, { onPoint: showTip, onPick: pick, onMove: movePin }); } catch (error) { console.error('The globe could not start', error); }

const demoRoute = { from: trip.from, to: trip.to };
let airports = [trip.from, trip.to].map((a) => ({ ...a, name: a.city, key: a.city.toLowerCase(), cityKey: a.city.toLowerCase(), big: true }));
let route = demoRoute; // what the globe shows

let picked = null; // the airport or country whose card is open
let land = null; // which country each part of the map is in
let best = null; // what each country is best for, with its picture
let follow = null; // the element that moves with the globe

let run = 0; // cancels an older sequence when a newer one starts
let journey = null; // the trip in progress, on the backend or on sample data
let checked = null; // the last answer from its checks
let raised = false; // the demo has raised the taxi price
let stage = 'plan'; // where the trip is, in the words Rove's agent gets
let booked = false;
let pending = null; // the newest repair plan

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
const kilometres = ({ from, to }) => `${distanceKm(from.location, to.location).toLocaleString('en-GB')} km`;
const clockText = (time) => formatTime(time) + (isNextDay(time) ? ' +1 day' : '');

function setState(state) { root.dataset.state = state; globe?.setState(state); describeMap(); }
/** `more` is for screen readers only: what the list below shows with colours and crossed-out times. */
function say(headline, detail, more = '') { $('headline').textContent = headline; $('detail').textContent = detail; $('more').textContent = more; }
/** The globe in words. It stays readable when the globe itself is hidden, as on a phone after the first step. */
function describeMap() {
  const { from, to } = route, late = root.dataset.state === 'broken', planning = root.dataset.step === 'plan';
  $('map-text').textContent = `A dotted globe shows the flight from ${from.city} to ${to.city}, ${kilometres(route)}.${late ? ' The route is orange, because the flight is late.' : ''}${planning ? ' Clicking the globe picks an airport. With a keyboard, use the From and To fields instead.' : ''}`;
}
function setStep(step) {
  root.dataset.step = step;
  $('edit').hidden = step !== 'offer';
  globe?.setExplore(step === 'plan');
  showTip(null);
  showPin(null);
  describeMap();
}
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
// Someone typing in the chat stays there.
const holdFocus = () => { if (!document.activeElement?.closest('#agent') && !driven) $('trip').focus({ preventScroll: true }); };
let driven = false; // Rove's agent or a refresh, not the visitor's press, is running this step

// The trip is remembered for this tab only, so a refresh, or connecting an AI key, doesn't lose it. The page's address never holds it.
const TRIP = 'rove-trip';
const remember = (saved = { ...journey.saved(), raised }) => { try { sessionStorage.setItem(TRIP, JSON.stringify(saved)); } catch { /* storage is off, so a refresh starts again */ } };
const forget = () => { try { sessionStorage.removeItem(TRIP); } catch { /* storage is off */ } };
const remembered = () => { try { return JSON.parse(sessionStorage.getItem(TRIP)); } catch { return null; } };
const replaceRow = (stop, options) => $(`stop-${stop.id}`).replaceWith(row(stop, options));
const stopFor = (fix) => journey.stops.find((s) => s.id === fix.id);
const backend = backendFor(location, root.dataset.backend);
const SAMPLE = $('foot').textContent;

const price = (n) => (n ? `€${n}` : 'Free');
const VERDICTS = { clear: 'Clear', caution: 'Caution', stop: 'Stopped', unchecked: 'Not checked' };

/** Draws one site: four dots, one per check, and the evidence behind them. A site that didn't answer has no price and no checks. */
function siteRow(site, report, { shown = report ? 4 : 0, replaced } = {}) {
  const meter = el('span', 'meter');
  meter.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) meter.append(el('i', i < shown && report.checks[i] ? (report.checks[i].passed ? 'pass' : 'fail') : ''));
  const name = el('span', 'name');
  if (replaced) name.append(el('span', 'sr', 'instead of '), el('s', '', replaced), ' ');
  name.append(site.name);
  const done = report && shown === 4;
  const node = el('li', `stop ${done && report.verdict === 'stop' ? 'hit' : ''} ${replaced ? 'changed' : ''}`, el('span', 'kind', site.kind), name, el('span', 'time', meter, el('span', 'price', site.quote === undefined ? '' : price(site.quote))));
  node.id = `stop-${site.id}`;
  if (done && report.checks.length) {
    const list = el('ul', '');
    for (const c of report.checks) list.append(el('li', c.passed ? '' : 'failed', el('b', '', `${c.label}: ${c.passed ? 'passed' : 'failed'}. `), c.evidence));
    node.append(el('details', 'note', el('summary', '', `${VERDICTS[report.verdict]}, ${report.passed} of 4 checks passed`), list));
  } else {
    node.append(el('span', 'note', done ? 'No answer, so not checked' : report ? 'Checking' : 'Not checked yet'));
  }
  return node;
}
const replaceSite = (site, ...rest) => $(`stop-${site.id}`).replaceWith(siteRow(site, ...rest));

/** Shows a route on the globe and says what the demo can do with it. */
function setRoute(next) {
  route = next;
  globe?.setRoute(next);
  document.querySelector('.place-from').textContent = next.from.city;
  document.querySelector('.place-to').textContent = next.to.city;
  describeMap();
  const km = `${kilometres(next)}.`;
  const tip = best?.countries[next.to.country] ? ` ${countryName(next.to.country)} is best for ${best.countries[next.to.country][1]}.` : '';
  if (next.from.code === trip.from.code && next.to.code === trip.to.code) $('route-note').replaceChildren(`${km} One way, with one hotel night.${tip}`);
  else $('route-note').replaceChildren(`${km}${tip} You can explore any route, but this demo only books New York to Lisbon. `, button('Use that route', () => fillRoute(demoRoute), 'link'));
}

/** Reads the two fields and draws the route once both are airports. */
function readRoute() {
  const from = findAirport($('from').value, airports);
  const to = findAirport($('to').value, airports);
  if (from && to && from.code !== to.code) setRoute({ from, to });
}
function fillRoute({ from, to }) {
  $('from').value = label(from);
  $('to').value = label(to);
  showErrors({});
  readRoute();
}

for (const id of ['from', 'to']) {
  airportField($(id), () => airports, () => { showErrors({}); readRoute(); });
  $(id).addEventListener('change', readRoute);
}

function showTip(airport) {
  const tip = $('tip');
  tip.hidden = !airport;
  $('globe').classList.toggle('pointing', Boolean(airport));
  if (!airport) { globe?.watch(picked); return; }
  tip.replaceChildren(el('b', '', airport.code), ` ${airport.city}`);
  follow = tip;
  globe.watch(airport);
}

/** Opens a card for what was clicked. The country under the pointer wins over an airport across the border. */
function pick({ airport, gap, place, degrees }) {
  const country = land && place ? countryAt(place, land) ?? (airport ? null : countryAt(place, land, degrees)) : null;
  if (airport && (!country || country === airport.country || gap < 4)) showPin(airport);
  else showPin(country && best?.countries[country] ? { country, location: place } : null);
}

const pictureOf = (country, width) => dotPicture(best.pictures[best.countries[country][0]], best.size, width);
const bestFor = (country) => el('p', 'pin-best', el('span', '', 'Best for '), best.countries[country][1]);

/** Shows the card for an airport, or a smaller one for a country without `code`. Null closes it. */
function showPin(airport) {
  picked = airport;
  const pin = $('pin');
  pin.hidden = !airport;
  globe?.watch(airport);
  $('pin-text').textContent = airport ? `${airport.code ? `${airport.city}, ${countryName(airport.country)}, ${airport.code}` : countryName(airport.country)}. ${best?.countries[airport.country] ? `Best for ${best.countries[airport.country][1]}.` : ''}` : '';
  if (!airport) return;
  const known = Boolean(best?.countries[airport.country]);
  pin.classList.toggle('small', !airport.code);
  pin.setAttribute('aria-label', airport.code ? 'Chosen airport' : 'Chosen country');
  $('tip').hidden = true;
  follow = pin;
  const choose = (end) => () => {
    $(end).value = label(airport);
    showPin(null);
    showErrors({});
    readRoute();
    setDemo(true);
    $(end).focus({ preventScroll: true });
  };
  if (!airport.code) {
    pin.replaceChildren(pictureOf(airport.country, 96), el('p', 'pin-city', countryName(airport.country)), bestFor(airport.country));
    return;
  }
  const title = el('div', '', el('p', 'pin-code', airport.code), el('p', 'pin-city', `${airport.city}, ${countryName(airport.country)}`));
  pin.replaceChildren(
    el('div', 'pin-top', ...(known ? [pictureOf(airport.country, 72)] : []), title),
    el('p', 'pin-name', airport.name), ...(known ? [bestFor(airport.country)] : []),
    el('div', 'pin-actions', button('Fly from', choose('from')), button('Fly to', choose('to'), 'main')),
  );
}
function movePin({ x, y, front }) {
  const node = $('tip').hidden ? $('pin') : follow;
  if (node.hidden) return;
  const box = $('globe').getBoundingClientRect();
  node.style.visibility = front ? 'visible' : 'hidden';
  // Keep the whole card on the screen, whatever its place does.
  const half = node.offsetWidth / 2 + 12;
  const left = Math.min(innerWidth - half, Math.max(half, box.left + x * box.width)) - box.left;
  const below = box.top + y * box.height < node.offsetHeight + 80;
  node.classList.toggle('below', below);
  node.style.left = `${left}px`;
  node.style.top = `${y * box.height}px`;
}

$('pin').addEventListener('click', () => { if (picked && !picked.code) showPin(null); }); // the small card has no buttons, so a tap closes it
$('closer').addEventListener('click', () => globe?.zoom(1.5));
$('wider').addEventListener('click', () => globe?.zoom(1 / 1.5));
addEventListener('keydown', (event) => { if (event.key === 'Escape' && picked) showPin(null); });

async function loadAirports() {
  try {
    const reply = await fetch('assets/airports.json');
    if (!reply.ok) throw new Error(`Status ${reply.status}`);
    airports = readAirports(await reply.json());
  } catch (error) { console.warn('The airport list could not load, so only the demo route is offered', error); return; }
  globe?.setAirports(airports);
  $('tools-text').textContent = `${airports.length.toLocaleString('en-GB')} airports. Turn the globe and pick a place.`;
  $('tools').hidden = $('globe').classList.contains('flat');
}

async function loadCountries() {
  try {
    const replies = await Promise.all(['assets/countries.txt', 'assets/best-for.json'].map((file) => fetch(file)));
    if (!replies.every((reply) => reply.ok)) throw new Error('A file is missing');
    const [map, facts] = [await replies[0].text(), await replies[1].json()];
    land = readCountries(map);
    best = facts;
  } catch (error) { console.warn('The country pictures could not load, so clicks only find airports', error); return; }
  setRoute(route);
}

// On a phone the booking demo and the ideal trip take turns, so each fits the screen.
function setDemo(on) {
  root.toggleAttribute('data-demo', on);
  $('demo').textContent = on ? 'Describe your ideal trip instead' : 'Try the booking demo';
}
$('demo').addEventListener('click', () => { const on = !root.hasAttribute('data-demo'); showPin(null); setDemo(on); });

const FIELDS = ['from', 'to', 'day', 'budget'];

const arrival = dateField($('day'), () => showErrors({}));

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
  forget();
  journey = checked = pending = null;
  raised = booked = false;
  stage = 'plan';
  $('foot').textContent = SAMPLE;
  setState('calm');
  setStep('plan');
  setArrival(flight.time);
  const now = today();
  arrival.range(now, addDays(now, 1), addDays(now, LIMIT_DAYS));
  if (!keep) {
    $('from').value = label(trip.from);
    $('to').value = label(trip.to);
    arrival.set(addDays(now, 14));
    $('budget').value = 600;
  }
  showErrors({});
  readRoute();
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
  begin(result.request);
});
// Rove's agent planned a trip: put its route on the globe. A booking demo in progress is left alone.
document.addEventListener('rove:trip', ({ detail }) => { showPage('trip'); if (root.dataset.step === 'plan') { setDemo(false); showPin(null); fillRoute(detail); } });

/** The trip as it is now, for Rove's agent. */
function look() {
  const buttons = [...$('actions').querySelectorAll(':scope > button')].map((b) => b.getAttribute('aria-label') ?? b.textContent);
  return { ok: true, ...describeTrip({ stage, booked, journey, checked, plan: pending, headline: $('headline').textContent, detail: $('detail').textContent, buttons }, (time) => clockText(time)) };
}

/** Rove's agent runs a step with the same code as the buttons. It answers with what the page shows afterwards, whatever happened. */
async function drive(act, { day, budget, hours: late }) {
  if (act === 'look') return look();
  const reason = refusal(act, { stage, booked, demo: journey?.demo ?? true });
  if (reason) return { ...look(), ok: false, reason };
  let request;
  if (act === 'start') {
    const fields = { from: label(trip.from), to: label(trip.to), day: day ?? $('day').value, budget: budget ?? $('budget').value };
    const read = readRequest(fields, { trip, now: today() });
    if (!read.request) return { ok: false, reason: `${Object.values(read.errors).join(' ')} Today is ${today()}.` };
    request = read.request;
  }
  showPage('trip');
  driven = true;
  try {
    if (request) {
      start({ keep: true });
      fillRoute(demoRoute);
      arrival.set(request.day);
      $('budget').value = request.budget;
      await begin(request);
    } else await delay(late * 60);
  } finally { driven = false; }
  const now = look();
  document.dispatchEvent(new CustomEvent('rove:driven', { detail: now }));
  return now;
}
document.addEventListener('rove:drive', ({ detail }) => { detail.answer = drive(detail.act, detail.args); });

$('edit').addEventListener('click', () => { start({ keep: true }); $('from').focus(); });

/**
 * Waits for the journey and returns its answer. Returns undefined when the visitor has moved on, or once the problem is on the page.
 * `known` has a function for each problem that needs more than "Try again".
 */
async function ask(work, again, known = {}) {
  const id = ++run;
  $('actions').replaceChildren(); // nothing can be pressed twice
  holdFocus();
  try {
    const answer = await work();
    if (id !== run) return undefined;
    if (journey) remember();
    return answer;
  } catch (problem) {
    if (!(problem instanceof Problem)) throw problem;
    if (id === run && journey) remember();
    if (id === run) (known[problem.code] ?? trouble)(problem, again);
  }
}

function trouble({ code, message, retryAfter }, again) {
  stage = 'trouble';
  const over = ['not_found', 'wrong_step', 'bad_request', 'forbidden'].includes(code); // asking again can't help
  const more = code === 'offline' ? ' You can safely try again: nothing is ever booked twice.' : retryAfter ? ` Try again in ${retryAfter} seconds.` : '';
  say(over ? 'This trip can’t go on.' : 'That didn’t work.', message + more);
  finish(...(over ? [] : [button('Try again', again, 'main')]), button('Start again', restart));
}

async function begin(request) {
  stage = 'checking';
  setRoute(demoRoute);
  $('route').textContent = `${request.from} to ${request.to}, ${formatDay(request.day)}`;
  $('stops').replaceChildren();
  setStep('check');
  say('Starting your trip.', 'Nothing about you has been shared.');
  const started = await ask(() => startJourney(request, backend), () => begin(request), {
    invalid_fields: ({ fields = {} }) => {
      start({ keep: true });
      showErrors(fields);
      $(FIELDS.find((id) => fields[id]) ?? 'from').focus();
    },
  });
  if (!started) return;
  useJourney(started);
  await check();
}

function useJourney(found) {
  journey = found;
  remember();
  if (journey.instead) $('foot').textContent = 'Rove’s backend didn’t answer, so this whole trip runs on sample data. Nothing is really booked.';
}

/** After a refresh: opens the same trip and shows the step it was at. A trip that has ended gives the form. */
async function resume(saved) {
  raised = saved.raised === true;
  remember(saved); // still there if the backend is offline and the visitor refreshes again
  stage = 'checking';
  setStep('check');
  say('Opening your trip.', 'One moment.');
  driven = true; // nobody pressed anything, so the focus stays where it is
  try {
    const found = await ask(() => resumeJourney(saved, backend), () => resume(saved));
    if (found === undefined) return;
    if (!found) { start(); return; }
    useJourney(found);
    $('route').textContent = `${journey.request.from} to ${journey.request.to}, ${formatDay(journey.request.day)}`;
    arrival.set(journey.request.day);
    $('budget').value = journey.request.budget;
    const { check: sites, booked: paid, delay: late, plan, repaired } = journey.soFar();
    checked = sites;
    if (!checked) { await check(); return; }
    if (!paid) { showChoices(); offer(); return; }
    calm();
    if (repaired) { setArrival(plan.landing); pending = plan; approved(plan); return; }
    if (!plan) { if (late) await delay(late); return; }
    setArrival(plan.landing);
    setState('ready');
    replaceRow(journey.stops[0], { time: plan.landing, was: journey.stops[0].time, tone: 'hit' });
    showFixes(plan);
    review(plan);
  } finally { driven = false; }
}

/** Every checked site as it looks once the checks are done. */
function showChoices() {
  $('stops').replaceChildren(...checked.choices.map(({ site, report, stopped }) => (site ? siteRow(site, report, { replaced: stopped[0]?.site.name }) : siteRow(stopped.at(-1).site, stopped.at(-1).report))));
}
const showFixes = (plan) => { for (const fix of plan.fixes) { const stop = stopFor(fix); replaceRow(stop, { time: fix.time, was: stop.time, note: fix.note, tone: 'changed' }); } };

async function check() {
  stage = 'checking';
  setStep('check');
  say('Checking each site.', 'Nothing about you has been shared.');
  const offers = await ask(journey.offers, check);
  if (!offers) return;
  $('stops').replaceChildren(...Object.values(offers).map((list) => siteRow(list.reduce((a, b) => (b.quote < a.quote ? b : a)))));
  const found = await ask(journey.check, check);
  if (!found) return;
  checked = found;
  const id = run;
  const scan = async (site, report, options) => {
    for (let shown = 0; shown <= 4; shown++) {
      replaceSite(site, report, { ...options, shown });
      await pause(shown === 4 ? 260 : 170);
      if (id !== run) return false;
    }
    return true;
  };
  for (const { site, report, stopped } of checked.choices) {
    for (const [i, bad] of stopped.entries()) {
      const next = site || stopped[i + 1] ? `Rove is trying the next ${bad.site.kind.toLowerCase()}.` : `There is no other ${bad.site.kind.toLowerCase()} to try.`;
      if (bad.report.verdict === 'unchecked') {
        replaceSite(bad.site, bad.report);
        say(`${bad.site.name} didn’t answer.`, `Rove can’t check it, so it won’t book it. ${next}`);
      } else {
        if (!(await scan(bad.site, bad.report))) return;
        setState('stopped');
        say(`${bad.site.name} was stopped.`, `It failed the checks and never saw your details. ${next}`);
      }
      await pause(1900);
      if (id !== run) return;
      setState('calm');
    }
    if (site && !(await scan(site, report, { replaced: stopped[0]?.site.name }))) return;
  }
  offer();
}

/** What the checks found, in words. `bad` is the site worth explaining, if there is one. */
function describeChecks({ site, stopped }, bad, failed) {
  if (!bad) return ['Every site can be used.', 'None was stopped.'];
  if (bad.report.verdict === 'unchecked') return [`${bad.site.name} didn’t answer.`, `Rove found ${site.name} instead, because it only books sites it has checked.`];
  const saved = bad.site.checkout - site.quote;
  return [failed === 1 ? 'One site didn’t pass.' : `${failed} sites didn’t pass.`, `Rove found ${site.name} instead.${saved > 0 ? ` It’s €${saved} cheaper than ${bad.site.name}’s real checkout price.` : ''}`];
}

function offer() {
  stage = 'offer';
  setStep('offer');
  const { choices, total } = checked;
  const empty = choices.find((c) => !c.site);
  if (empty) {
    stage = 'no_safe_site';
    say(`No safe ${empty.stopped[0]?.site.kind.toLowerCase() ?? 'site'} right now.`, 'Rove only books sites that pass its checks, so nothing was booked.');
    finish(button('Check again', check, 'main'));
    return;
  }
  const over = total - journey.request.budget;
  const stopped = (c) => c.stopped.find((s) => s.report.verdict === 'stop');
  const found = choices.find(stopped) ?? choices.find((c) => c.stopped.length);
  const bad = found && (stopped(found) ?? found.stopped[0]);
  const [headline, detail] = describeChecks(found ?? {}, bad, choices.flatMap((c) => c.stopped).filter((s) => s.report.verdict === 'stop').length);
  say(headline, `${detail}${over > 0 ? ` The trip is €${over} over your budget.` : ''}`, bad ? `Not used: ${bad.site.name}.` : '');
  const evidence = button('Why it was stopped', () => {
    replaceSite(bad.site, bad.report);
    const row = $(`stop-${bad.site.id}`);
    row.querySelector('details').open = true;
    evidence.replaceWith(back);
    row.querySelector('summary').focus();
  });
  const back = button(`Back to ${found?.site.name}`, () => { replaceSite(found.site, found.report, { replaced: bad.site.name }); back.replaceWith(evidence); evidence.focus(); });
  $('actions').replaceChildren(button(`${over > 0 ? 'Book anyway' : 'Book the trip'} for €${total}`, book, 'main'), ...(bad?.report.checks.length ? [evidence] : []), el('span', 'label', 'Checks can catch warning signs, but can’t prove that a site is honest.'));
}

async function book() {
  stage = 'booking';
  say('Booking your trip.', 'All four bookings, or none.');
  const done = await ask(() => journey.book(checked), book, {
    offer_changed: ({ changes = [] }) => {
      stage = 'offer_changed';
      const names = changes.map(({ id }) => checked.choices.find((c) => c.site.id === id)?.site.name).filter(Boolean);
      say('Something changed.', `${names.length ? `${names.join(' and ')} changed its offer` : 'An offer is different now'}, so nothing was booked. Please check the sites again.`);
      finish(button('Check again', check, 'main'), button('Start again', restart));
    },
  });
  if (done) calm();
}

function calm() {
  run++;
  stage = 'booked';
  booked = true;
  setStep('booked');
  setState('calm');
  setArrival(journey.stops[0].time);
  // Without the demo controls the trip simply ends here, as a real booking would.
  say('Booked, and on time.', journey.demo ? 'Four bookings, one trip. Try a delay to see what Rove does.' : 'Four bookings, one trip.');
  $('stops').replaceChildren(...journey.stops.map((s) => row(s)));
  const delays = journey.demo ? [el('span', 'label', 'Delay the flight by'), ...[60, 180, 360].map(delayButton)] : [];
  $('actions').replaceChildren(...delays, itineraryButton());
}

function delayButton(minutes) {
  const node = button(hours(minutes), () => delay(minutes));
  node.setAttribute('aria-label', `Delay the flight by ${hours(minutes)}`);
  return node;
}

function itineraryButton(plan) {
  return button('See itinerary', () => showTicket($('itinerary'), buildItinerary({ request: journey.request, trip: journey, choices: checked.choices, plan })));
}

function restart() { start(); holdFocus(); }
$('reset').addEventListener('click', () => {
  showPage('trip');
  restart();
});

async function delay(minutes) {
  stage = 'repairing';
  const again = () => delay(minutes);
  say('Checking your flight.', 'Rove is asking when it lands.');
  const late = await ask(() => journey.delay(minutes), again);
  if (!late) return;
  setState('broken');
  setArrival(late.landing);
  replaceRow(journey.stops[0], { time: late.landing, was: journey.stops[0].time, tone: 'hit' });
  say(`Your flight is ${hours(minutes)} late.`, 'Rove is checking what still fits.');
  const plan = await ask(journey.plan, again);
  if (!plan) return;
  const id = run;
  say(`Your flight is ${hours(minutes)} late.`, `${count(plan.fixes.length)} no longer fit. Rove is working out the rest of your trip.`);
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

/** Every change of a plan in one go, as the rows show it. */
const describePlan = (plan) => `The flight lands at ${clockText(plan.landing)}. ${plan.fixes.map((fix) => {
  const stop = stopFor(fix);
  return `${stop.kind}, ${stop.name}: ${clockText(fix.time)} instead of ${clockText(stop.time)}${fix.cost ? `, €${fix.cost} extra` : ''}. ${fix.note}.`;
}).join(' ')}`;

function review(plan) {
  say('Here is your new plan.', `${count(plan.fixes.length)} will change${plan.cost ? `, for €${plan.cost} extra` : ' at no extra cost'}. Nothing changes until you approve.`, describePlan(plan));
  offerApproval(plan);
}

function offerApproval(plan) {
  stage = 'new_plan';
  pending = plan;
  const approve = button(plan.cost ? `Approve all for €${plan.cost}` : 'Approve all', () => confirm(plan), 'main');
  $('actions').replaceChildren(approve, button('Not now', () => declined(plan)));
  // Prices only move in this demo when the visitor asks for it, once per plan.
  if (!plan.cost || raised || !journey.demo) return;
  const raise = button('Raise the taxi price first', async () => {
    raise.disabled = true;
    try { await journey.raise(plan.cost + 3); } catch (problem) {
      if (!(problem instanceof Problem)) throw problem;
      raise.disabled = false;
      demo.replaceChildren(`${problem.message} `, raise);
      return;
    }
    raised = true;
    remember();
    demo.textContent = 'The taxi price just went up. Now try to approve.';
    approve.focus();
  }, 'link');
  const demo = el('span', 'label', 'Demo: ', raise);
  demo.setAttribute('role', 'status');
  $('actions').append(demo);
}

/** Prices are read again at the last moment. Any difference stops the approval and brings a new plan. */
async function confirm(plan) {
  stage = 'approving';
  say('Approving your plan.', 'All of it, or none.');
  const done = await ask(() => journey.approve(plan), () => confirm(plan), { plan_changed: replan, plan_expired: replan });
  if (done) approved(plan);
}

function replan({ code, changes = [], plan }) {
  for (const stop of journey.stops.slice(1)) {
    const fix = plan.fixes.find((f) => f.id === stop.id);
    replaceRow(stop, fix && { time: fix.time, was: stop.time, note: fix.note, tone: 'changed' });
  }
  const dearer = changes.find(({ was, now }) => was && now && was.cost !== now.cost);
  if (dearer) {
    const { was, now } = dearer, stop = stopFor(now);
    replaceRow(stop, { time: now.time, was: stop.time, note: `Was €${was.cost} extra, now €${now.cost}`, tone: 'hit' });
    say('The price changed.', `${stop.name} now wants €${now.cost} extra, not €${was.cost}. Your approval was stopped and nothing was changed.`, describePlan(plan));
  } else {
    say(code === 'plan_expired' ? 'That plan was too old.' : 'The plan changed.', 'Your approval was stopped and nothing was changed. Here is the new plan.', describePlan(plan));
  }
  offerApproval(plan);
  holdFocus();
}

function approved(plan) {
  stage = 'repaired';
  setState('calm');
  for (const fix of plan.fixes) replaceRow(stopFor(fix), { time: fix.time, note: fix.note });
  replaceRow(journey.stops[0], { time: plan.landing, note: 'New arrival time' });
  say('All sorted.', 'Your trip fits together again. Have a good flight.');
  finish(button('Start again', restart), itineraryButton(plan));
}

function declined(plan) {
  stage = 'declined';
  setState('broken');
  for (const fix of plan.fixes) replaceRow(stopFor(fix), { note: 'Still needs a change', tone: 'hit' });
  say('Nothing was changed.', `${count(plan.fixes.length)} still clash with your new arrival time.`);
  const again = button('Review the plan', () => {
    holdFocus();
    setState('ready');
    showFixes(plan);
    review(plan);
  }, 'main');
  finish(again, button('Start again', restart));
}
function finish(...buttons) { $('actions').replaceChildren(...buttons); holdFocus(); }

wake(backend);
mountPages();
const earlier = remembered(); // before start() forgets it
start();
if (earlier) resume(earlier).catch((problem) => { console.error('The trip could not be opened again', problem); start(); });
loadAirports();
loadCountries();
mountHuddle();

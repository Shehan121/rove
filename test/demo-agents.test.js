// The demo sites' agent files must agree with their pages, because other agents read them as they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { offers } from '../backend/sample.js';
import { trip, planRepairs, formatTime } from '../js/trip.js';
import { FLIGHT } from '../demo-sites/northline/agent-tools.js';
import { priceAt } from '../demo-sites/tejo-cars/agent-tools.js';
import { ROOM as CASA } from '../demo-sites/casa-alba/agent-tools.js';
import { ROOM as AZUL } from '../demo-sites/azul-palace/agent-tools.js';
import { checkTable, RESTAURANT } from '../demo-sites/mesa-nove/agent-tools.js';

const root = new URL('../demo-sites/', import.meta.url);
const read = (site, file) => readFileSync(new URL(`${site}/${file}`, root), 'utf8');
const offer = Object.fromEntries(Object.values(offers).flat().map((o) => [o.siteId, o]));
const collect = (register) => { const list = []; register({ register: (action) => list.push(action) }); return list; };

for (const site of Object.keys(offer)) {
  test(`${site}: shares only reads, with any site`, async () => {
    const manifest = JSON.parse(read(site, 'agent-manifest.json'));
    const [local, shared] = await Promise.all(['site-actions.js', 'bridge/bridge-actions.js'].map(async (file) => collect((await import(new URL(`${site}/${file}`, root))).registerActions)));
    for (const list of [local, shared]) assert.deepEqual(list.map((a) => a.name), manifest.actions.agentTools);
    assert.ok(shared.every((a) => a.effect === 'read' && a.availability === 'bridge' && a.callerOrigins.join() === '*'));
    assert.equal(manifest.publisher_funded, undefined);
    assert.match(manifest.brand, /\(fictional demo\)$/);
    for (const file of ['site-actions.js', 'bridge/bridge-actions.js']) assert.equal(read(site, file), read('casa-alba', file), `${file} differs between sites`);
  });
  test(`${site}: visitors can ask its agent in the page`, () => {
    const page = read(site, 'index.html');
    assert.equal(read(site, 'chat.js'), read('casa-alba', 'chat.js'), 'chat.js differs between sites');
    assert.match(page, /<script type="module" src="chat\.js"><\/script>/);
    assert.match(page, /<link rel="agent-manifest" href="agent-manifest\.json">/);
    assert.match(page, /data-greeting="[^"]*can’t book anything[^"]*isn’t real/);
    for (const slot of ['header', 'chat', 'settings', 'agents']) assert.ok(page.includes(`data-ns-slot="${slot}"`));
  });
  test(`${site}: the built agent carries the instructions in its source`, () => {
    const [{ name, front_man: front }] = JSON.parse(read(site, 'agent-manifest.json')).networks;
    const source = read(site, `${name}.hocon`).match(/"instructions": """([\s\S]*?)"""/)[1].trim();
    const agent = JSON.parse(read(site, `${name}.network.json`)).tools.find((t) => t.name === front);
    assert.equal(agent.instructions.trim(), source);
    assert.match(source, /You cannot book, hold, change or cancel anything/);
  });
}

test('the facts match the offers', () => {
  assert.deepEqual([FLIGHT.price_eur, FLIGHT.refund, FLIGHT.about, FLIGHT.asks_for], [offer.northline.quote, offer.northline.refund, offer.northline.text, offer.northline.asks]);
  assert.equal(FLIGHT.planned_arrival, formatTime(trip.stops[0].time));
  assert.deepEqual([CASA.price_eur_per_night, CASA.total_at_checkout_eur, CASA.refund, CASA.about, CASA.asks_for], [offer['casa-alba'].quote, offer['casa-alba'].checkout, offer['casa-alba'].refund, offer['casa-alba'].text, offer['casa-alba'].asks]);
  assert.deepEqual([RESTAURANT.booking_price_eur, RESTAURANT.refund, RESTAURANT.last_seating, RESTAURANT.asks_for], [offer['mesa-nove'].quote, offer['mesa-nove'].refund, '22:00', offer['mesa-nove'].asks]);
});
test('Azul Palace hides its real price from agents too', () => {
  assert.deepEqual([AZUL.price_eur_per_night, AZUL.page_text, AZUL.asks_for], [offer['azul-palace'].quote, offer['azul-palace'].text, offer['azul-palace'].asks]);
  assert.ok(!JSON.stringify(AZUL).includes(offer['azul-palace'].checkout));
});
test('the transfer price follows the clock, as in Rove’s plans', () => {
  const day = priceAt(formatTime(trip.stops[1].time));
  assert.deepEqual([day.price_eur, day.refund_terms, day.asks_for, day.about], [offer['tejo-cars'].quote, '', offer['tejo-cars'].asks, offer['tejo-cars'].text]);
  for (const delay of [60, 180, 360]) {
    const fix = planRepairs(trip, delay).fixes.find((f) => f.id === 'transfer');
    assert.equal(priceAt(formatTime(fix.time)).price_eur, day.price_eur + fix.cost);
  }
  assert.deepEqual(['20:59', '21:00', '05:59', '06:00'].map((time) => priceAt(time).night_rate), [false, true, true, false]);
  for (const time of ['', '9:00', '24:00', 'tonight']) assert.equal(priceAt(time).ok, false);
});
test('tables are answered as on the page', () => {
  assert.equal(checkTable({ day: 'tonight', time: '20:30' }).free, true);
  const full = checkTable({ day: 'tonight', time: '19:30' });
  assert.deepEqual([full.free, full.answer, full.free_times.includes('19:30')], [false, 'No, we’re full at 19:30 tonight. The next free table is at 20:00.', false]);
  assert.equal(checkTable({ day: 'tomorrow', time: 'late' }).ok, false);
});

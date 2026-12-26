import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { makeTrip } from '../tools/live-trip.mjs';
import { offers as sample } from '../backend/sample.js';
import { startBackend } from './start-backend.js';

const backend = async (t, options) => { const it = await startBackend(options); t.after(it.stop); return it; };
const hotels = (change) => async () => ({ ...sample, hotel: change(structuredClone(sample.hotel)) });

test('a working backend can make the whole trip', async (t) => {
  const { address, store } = await backend(t);
  let tripId;
  await makeTrip(address, { get: async (url, options) => { tripId ??= url.match(/trp_\w+/)?.[0]; return fetch(url, options); } });
  assert.equal((await store.getTrip(tripId)).status, 'repaired');
});

test('each broken request is named by its step', async (t) => {
  const { address } = await backend(t);
  const breaks = { '/trips': 'start a trip', '/checks': 'check the sites', '/bookings': 'book it', '/delay': 'delay the flight', '/plans': 'make a repair plan', '/approval': 'approve the plan' };
  for (const [path, step] of Object.entries(breaks)) {
    const answers = [async () => new Response(JSON.stringify({ error: { code: 'not_found', message: 'Gone.' } }), { status: 404 }), async () => { throw new TypeError('offline'); }];
    for (const broken of answers) {
      const get = (url, options) => (url.endsWith(path) ? broken() : fetch(url, options));
      await assert.rejects(makeTrip(address, { get }), (problem) => problem.message.startsWith(`couldn’t ${step}: `), `${path} should fail at "${step}"`);
    }
  }
});

test('a reply that is wrong fails too, not only an error', async (t) => {
  const { address } = await backend(t);
  const wrong = { '/bookings': [{ status: 'booked', total: 1 }, /book it: expected a booking for €534/], '/delay': [{ landing: 1085 }, /lands 0 minutes late, not 180/], '/plans': [{ fixes: [] }, /changes nothing/], '/approval': [{ status: 'booked' }, /is booked, not repaired/] };
  for (const [path, [body, message]] of Object.entries(wrong)) {
    const get = (url, options) => (url.endsWith(path) ? Promise.resolve(new Response(JSON.stringify(body))) : fetch(url, options));
    await assert.rejects(makeTrip(address, { get }), message);
  }
});

test('wrong verdicts and silent sites are explained', async (t) => {
  const cases = [
    [hotels(([azul, casa]) => [{ ...casa, siteId: azul.siteId, name: azul.name, quote: 59, checkout: 59 }, casa]), /Azul Palace wasn’t stopped/],
    [hotels(([azul, casa]) => [azul, { ...casa, checkout: 200 }]), /every hotel was stopped/],
    [hotels(([azul]) => [azul]), /Casa Alba couldn’t be read/],
    [async () => ({}), /Northline 204, Tejo Cars, Azul Palace, Casa Alba, Mesa Nove couldn’t be read/],
  ];
  for (const [readOffers, message] of cases) {
    const { address } = await backend(t, { readOffers });
    await assert.rejects(makeTrip(address), message);
  }
});

test('npm run check-live makes the trip', async (t) => {
  const { address } = await backend(t);
  const folder = mkdtempSync(join(tmpdir(), 'rove-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, 'live.json');
  writeFileSync(file, JSON.stringify({ rove: null, backend: address, sites: { northline: null } }));
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/check-live.mjs', file], { cwd: new URL('..', import.meta.url) });
  assert.match(stdout, /^ok {4}whole trip$/m);
});

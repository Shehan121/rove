// Clicks through whole trips in a real browser, with the real page, backend and demo sites. Usage: npm run test-browser
// It uses Chrome. BROWSER=firefox, safari, iphone or android uses another one, as .github/workflows/browsers.yml does.
// When a test fails, a picture of the page is saved in test/browser/failed/.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createReader, readAddresses } from '../../backend/pages.js';
import { SITES, serveSite } from '../../tools/demo-sites.mjs';
import { serveFolder } from '../../tools/files.mjs';
import { startBackend } from '../start-backend.js';
import { startChrome } from './chrome.js';
import { startWebDriver } from './webdriver.js';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const DESKTOP = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844, still: true };
const NAME = process.env.BROWSER || 'chrome', IN_CHROME = NAME === 'chrome';
// Puts the page's own errors where the test can read them.
const KEEP_ERRORS = `<head><script>window.problems = []; addEventListener('error', (e) => problems.push(e.message)); addEventListener('unhandledrejection', (e) => problems.push(String(e.reason?.stack || e.reason)));</script>`;
let browser;
before(async () => { browser = await (IN_CHROME ? startChrome() : startWebDriver(NAME)); });
after(() => browser?.stop());

/** Everything a trip needs, on free ports, so it can run next to `npm start`. A site in `off` is switched off. */
async function startRove({ off = [], live = true } = {}) {
  let backend;
  const page = await serveFolder(REPO, 0, { change: (html) => {
    const page = live ? html.replace('data-backend=""', `data-backend="${backend.address}"`) : html;
    return IN_CHROME ? page : page.replace('<head>', KEEP_ERRORS);
  } });
  const sites = await Promise.all(SITES.filter(({ name }) => name !== 'starter').map(async ({ name }) => ({ name, ...await serveSite(name, 0) })));
  for (const site of sites) if (off.includes(site.name)) site.stop();
  const readOffers = createReader(readAddresses(sites.map(({ name, address }) => `${name}=${address}`).join()));
  const trips = [];
  let later = 0;
  backend = await startBackend({ origins: [page.address], readOffers, now: () => Date.now() + later });
  const { createTrip } = backend.store;
  backend.store.createTrip = (request) => { const trip = createTrip(request); trips.push(trip.tripId); return trip; };
  return { address: page.address, backend: backend.address, dayPasses: () => { later += 25 * 3600_000; }, trip: () => backend.store.getTrip(trips.at(-1)), trips, cutOff: () => backend.stop(), restore: () => backend.again(), stop: () => [page, backend, ...sites].forEach((it) => it.stop()) };
}

/** A test with its own Rove and its own page. Any error in the page fails it. */
const journey = (name, { screen = DESKTOP, off, live }, work) => test(name, { timeout: IN_CHROME ? 90_000 : 300_000 }, async (t) => {
  const rove = await startRove({ off, live });
  const page = await browser.open(rove.address, { ...screen, reach: [rove.address, rove.backend] }).catch((problem) => { rove.stop(); throw problem; });
  try {
    if (page.about) t.diagnostic(page.about);
    await headline(page, 'Roam freely.'); // the script is ready
    await page.until('the airports', () => document.getElementById('tools-text').textContent); // the last thing that moves the page
    if (await page.run(() => innerWidth <= 860)) await page.click('Try the booking demo'); // the phone layout starts with the chat
    await work(page, rove);
    await page.collect();
    assert.deepEqual(page.errors, []);
  } catch (problem) {
    const folder = new URL('failed/', import.meta.url);
    mkdirSync(folder, { recursive: true });
    writeFileSync(new URL(`${name.replace(/\W+/g, '-')}.png`, folder), await page.picture());
    throw problem;
  } finally { await page.close(); rove.stop(); }
});
const headline = (page, words) => page.until(`“${words}”`, (text) => document.getElementById('headline').textContent.includes(text), words);
const list = (page) => page.run(() => document.getElementById('stops').innerText.replace(/\s+/g, ' '));
const buttons = (page) => page.run(() => [...document.querySelectorAll('#actions button')].map((b) => b.textContent));

async function checkAndBook(page, rove) {
  await page.click('Plan my trip');
  await headline(page, 'One site didn’t pass.');
  assert.match(await list(page), /Azul Palace Casa Alba/);
  await page.click('Book the trip for €534');
  await headline(page, 'Booked, and on time.');
  assert.equal(rove.trip().status, 'booked');
}
async function wholeTrip(page, rove) {
  await checkAndBook(page, rove);
  await page.click('Delay the flight by 3 hours');
  await headline(page, 'Here is your new plan.');
  assert.match(await list(page), /21:40[\s\S]*22:15[\s\S]*20:30 \+1 day/);
  await page.click('Raise the taxi price first');
  await page.until('the raised price', () => document.getElementById('actions').textContent.includes('just went up'));
  await page.click('Approve all for €12');
  await headline(page, 'The price changed.');
  assert.equal(rove.trip().status, 'booked', 'the old price must not be approved');
  await page.click('Approve all for €15');
  await headline(page, 'All sorted.');
  assert.deepEqual([rove.trip().status, rove.trip().receipt.total, rove.trips.length], ['repaired', 549, 1]);
}

/** What the visitor sees of the trip, and what Rove's agent is told about it. */
const view = (page) => page.run(async () => ({ agent: await (() => { const detail = { act: 'look', args: {} }; document.dispatchEvent(new CustomEvent('rove:drive', { detail })); return detail.answer; })(), step: document.documentElement.dataset.step, state: document.documentElement.dataset.state, rows: [...document.querySelectorAll('#stops > *')].map((row) => row.className), words: ['headline', 'detail', 'route', 'stops', 'actions'].map((id) => document.getElementById(id).innerText) }));
async function sameAfterRefresh(page, words) {
  const before = await view(page);
  await page.reload();
  await headline(page, words);
  await page.until('the buttons', () => document.querySelector('#actions button'));
  assert.deepEqual(await view(page), before, words);
  assert.equal(await page.run(() => location.search + location.hash), '');
}
/** Refreshes at every step. A trip on the backend must stay one trip there. */
async function refreshing(page) {
  await page.click('Plan my trip');
  await headline(page, 'One site didn’t pass.');
  await sameAfterRefresh(page, 'One site didn’t pass.');
  await page.click('Book the trip for €534');
  await headline(page, 'Booked, and on time.');
  await sameAfterRefresh(page, 'Booked, and on time.');
  await page.click('Delay the flight by 3 hours');
  await headline(page, 'Here is your new plan.');
  await sameAfterRefresh(page, 'Here is your new plan.');
  await page.click('Raise the taxi price first');
  await page.until('the raised price', () => document.getElementById('actions').textContent.includes('just went up'));
  await page.reload();
  await page.click('Approve all for €12');
  await headline(page, 'The price changed.');
  await page.reload();
  await headline(page, 'Here is your new plan.');
  await sameAfterRefresh(page, 'Here is your new plan.');
  assert.doesNotMatch((await view(page)).words.join(), /Raise the taxi price/, 'it is raised once per trip');
  await page.click('Approve all for €15');
  await headline(page, 'All sorted.');
  await sameAfterRefresh(page, 'All sorted.');
  await page.click('Start again');
  await headline(page, 'Roam freely.');
  await page.reload();
  await page.until('the airports', () => document.getElementById('tools-text').textContent);
  await headline(page, 'Roam freely.');
}

// Each has its own Rove and its own private page, so three can run at once. Safari and the simulated phones have one page at a time.
describe(`trips in ${NAME}`, { concurrency: IN_CHROME ? 3 : 1 }, () => {
  journey('a whole trip on a computer', {}, wholeTrip);
  journey('a whole trip on a phone', { screen: PHONE }, wholeTrip);
  journey('a refresh at any step shows the same trip', {}, async (page, rove) => {
    await refreshing(page);
    assert.deepEqual([rove.trip().status, rove.trips.length], ['repaired', 1]);
  });
  journey('a refresh in the middle of a step, without the backend, or after the trip has ended', {}, async (page, rove) => {
    await page.click('Plan my trip');
    await page.until('the trip to start', () => sessionStorage.getItem('rove-trip'));
    await page.reload();
    await page.click('Book the trip for €534');
    await headline(page, 'Booked, and on time.');
    await page.click('Delay the flight by 6 hours');
    await headline(page, 'Your flight is 6 hours late.');
    await page.reload();
    await headline(page, 'Here is your new plan.');
    assert.deepEqual([rove.trips.length, rove.trip().delay], [1, 360]);
    rove.cutOff();
    for (let i = 0; i < 2; i++) {
      await page.reload();
      await page.until('a way to try again', () => document.getElementById('actions').textContent.includes('Try again'));
    }
    await rove.restore();
    await page.click('Try again');
    await headline(page, 'Here is your new plan.');
    rove.dayPasses();
    await page.reload();
    await headline(page, 'Roam freely.');
    assert.equal(await page.run(() => sessionStorage.length), 0);
  });
  journey('a refresh keeps a trip on the sample data too', { screen: PHONE, live: false }, refreshing);
  journey('a silent site is never used, and the trip goes on without it', { off: ['azul-palace'] }, async (page, rove) => {
    await page.click('Plan my trip');
    await headline(page, 'Azul Palace didn’t answer.');
    await page.click('Book the trip for €534');
    await headline(page, 'Booked, and on time.');
    assert.equal(rove.trip().status, 'booked');
  });
  journey('without a safe hotel nothing can be booked', { off: ['casa-alba'] }, async (page, rove) => {
    await page.click('Plan my trip');
    await headline(page, 'No safe hotel right now.');
    assert.deepEqual(await buttons(page), ['Check again']);
    assert.notEqual(rove.trip().status, 'booked');
  });
});

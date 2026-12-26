import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ask, backendFor, formatPrice, isOffer, loadOffer } from '../demo-sites/starter/offer.js';
import { offers } from '../backend/sample.js';
import { readPage } from '../backend/pages.js';

const root = new URL('../demo-sites/', import.meta.url);
// `template` is a private draft that .gitignore leaves out.
const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'template').map((d) => d.name);
const read = (folder, file) => readFileSync(new URL(`${folder}/${file}`, root), 'utf8');

for (const folder of folders) {
  const page = read(folder, 'index.html');
  test(`${folder}: says it is fictional and can't collect anything`, () => {
    assert.match(page, /<body>\s*<p class="demo-label"><strong>Fictional demo\.<\/strong>/);
    assert.match(page, /<title>[^<]*\(fictional demo\)<\/title>/);
    assert.doesNotMatch(page, /<form|<textarea|<select|contenteditable/i);
    for (const [input] of page.matchAll(/<input[^>]*>/g)) assert.match(input, /\bdisabled\b/);
  });
  test(`${folder}: stands alone, with the shared files unchanged`, () => {
    const files = readdirSync(new URL(`${folder}/`, root), { withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name);
    for (const file of files) {
      assert.doesNotMatch(read(folder, file), /(?:src|href)="(?:\.\.|\/)|from '(?:\.\.|\/|http)|url\(["']?(?:\.\.|\/|http)|src="http/, `${file} reaches outside its folder`);
    }
    for (const file of ['style.css', 'offer.js', 'site.js']) assert.equal(read(folder, file), read('starter', file), `${file} differs from the starter`);
  });
  test(`${folder}: the sample in the page is the backend's offer`, () => {
    const offer = readPage(page);
    assert.ok(isOffer(offer));
    if (folder === 'starter') return;
    assert.match(page, new RegExp(`<html[^>]* data-site="${folder}"`));
    const { quote, checkout, asks, refund, text } = Object.values(offers).flat().find((o) => o.siteId === folder);
    assert.deepEqual(offer, { quote, checkout, asks, refund, text });
    for (const name of ['quote', 'checkout']) assert.ok(page.includes(`data-offer="${name}" value="${offer[name]}">${formatPrice(offer[name])}<`));
  });
}

const offer = offers.hotel[1];
const reply = (body, ok = true) => async () => ({ ok, json: async () => body });

test('every offer the backend has can be shown', () => assert.ok(Object.values(offers).flat().every(isOffer)));
test('the offer comes from the backend, without cookies', async () => {
  const get = async (url, { credentials }) => { assert.deepEqual([url, credentials], ['https://b.test/sites/casa-alba/offer', 'omit']); return { ok: true, json: async () => offer }; };
  assert.equal(await loadOffer('casa-alba', 'https://b.test', { get }), offer);
});
test('the sample stays when the backend is missing, broken or half right', async () => {
  const offline = async () => { throw new TypeError('offline'); };
  for (const get of [reply(offer, false), reply(null), reply({ quote: 9 }), reply({ ...offer, checkout: '94' }), reply({ ...offer, asks: [1] }), offline]) {
    assert.equal(await loadOffer('casa-alba', 'https://b.test', { get }), null);
  }
  assert.equal(await loadOffer('casa-alba', '', { get: () => assert.fail('asked nobody') }), null);
});
test('a slow backend is given up on', async () => {
  const hang = (url, { signal }) => new Promise((_, fail) => { const alive = setTimeout(() => {}, 5000); signal.addEventListener('abort', () => { clearTimeout(alive); fail(signal.reason); }); });
  assert.equal(await ask('https://b.test', { get: hang, wait: 20 }), null);
});
test('only this computer looks for a local backend', () => {
  assert.equal(backendFor('localhost', ''), 'http://localhost:4331');
  assert.equal(backendFor('casa-alba.example', ''), '');
  assert.equal(backendFor('localhost', 'https://b.test'), 'https://b.test');
});
test('prices are easy to read', () => assert.deepEqual([0, 28, 28.5].map(formatPrice), ['Free', '€28', '€28.50']));

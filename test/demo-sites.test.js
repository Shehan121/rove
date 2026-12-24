import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { isOffer, loadOffer, formatPrice } from '../demo-sites/template/offer.js';
import { inspect, offers } from '../js/trust.js';

const root = new URL('../demo-sites/', import.meta.url);
const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const read = (folder, file) => readFileSync(new URL(`${folder}/${file}`, root), 'utf8');

for (const folder of folders) {
  test(`${folder}: has a valid sample offer, the fictional label and no form`, () => {
    const site = JSON.parse(read(folder, 'site.json'));
    assert.ok(Object.keys(offers).includes(site.id), `unknown id ${site.id}`);
    for (const field of ['kind', 'name', 'tagline']) assert.ok(site[field], `${field} is missing`);
    assert.ok(isOffer(site.offer));
    const page = read(folder, 'index.html');
    assert.match(page, /class="demo-label"[^>]*><strong>Fictional demo\./);
    assert.doesNotMatch(page, /<form/i);
  });
  test(`${folder}: stands alone`, () => {
    for (const file of ['index.html', 'style.css', 'theme.css', 'site.js', 'offer.js']) {
      assert.ok(existsSync(new URL(`${folder}/${file}`, root)), `${file} is missing`);
      assert.doesNotMatch(read(folder, file), /(?:src|href)="(?:\.\.|\/)|from '\.\.|url\(["']?(?:\.\.|\/)/, `${file} reaches outside its folder`);
    }
  });
}

const site = { ...JSON.parse(read('template', 'site.json')), offerUrl: 'https://backend.test/offer' };
const live = { quote: 99, checkout: 99, asks: ['name'], refund: '', text: 'Live.' };
const reply = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => body });

test('the template passes Rove’s own checks', () => assert.equal(inspect({ id: site.id, ...site.offer }).verdict, 'clear'));
test('every offer in js/trust.js fits the page', () => assert.ok(Object.values(offers).flat().every(isOffer)));
test('a good backend reply is used', async () => assert.deepEqual(await loadOffer(site, { get: reply(live) }), { offer: live, live: true, reason: '' }));
test('without a backend nothing is requested', async () => {
  const result = await loadOffer({ ...site, offerUrl: '' }, { get: () => assert.fail('requested') });
  assert.equal(result.offer, site.offer);
});
test('a failed, broken or partial reply falls back to the whole sample', async () => {
  const offline = async () => { throw new TypeError('offline'); };
  for (const get of [reply(live, false), reply({ quote: 99 }), reply({ ...live, checkout: '99' }), reply(null), offline]) {
    const result = await loadOffer(site, { get });
    assert.equal(result.live, false);
    assert.equal(result.offer, site.offer);
  }
});
test('a slow backend is given up on', async () => {
  const hang = (url, { signal }) => new Promise((_, fail) => { const alive = setTimeout(() => {}, 5000); signal.addEventListener('abort', () => { clearTimeout(alive); fail(signal.reason); }); });
  assert.equal((await loadOffer(site, { get: hang, wait: 20 })).reason, 'too slow');
});
test('prices are easy to read', () => assert.deepEqual([0, 28, 28.5].map(formatPrice), ['Free', '€28', '€28.50']));

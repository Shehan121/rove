import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from './serve.js';
import { offers as siteOffers, chooseSites } from '../../js/trust.js';

const withoutSiteId = ({ siteId, ...offer }) => offer;

test('every offer on the page can be fetched, with both hotels', async (t) => {
  const reply = await (await serve(t))('/offers');
  assert.equal(reply.status, 200);
  const { offers } = await reply.json();
  assert.deepEqual(Object.keys(offers), ['flight', 'transfer', 'hotel', 'dinner']);
  assert.deepEqual(offers.hotel.map((o) => o.siteId), ['azul-palace', 'casa-alba']);
  for (const id of Object.keys(offers)) assert.deepEqual(offers[id].map(withoutSiteId), siteOffers[id]);
});

test('the page’s own rules reach the same verdicts from the fetched offers', async (t) => {
  const { offers } = await (await (await serve(t))('/offers')).json();
  const outcome = (choices) => choices.map((c) => [c.site.name, c.report, c.stopped.map((s) => [s.site.name, s.report])]);
  assert.deepEqual(outcome(chooseSites(offers)), outcome(chooseSites(siteOffers)));
});

test('each demo site can fetch its own offer', async (t) => {
  const get = await serve(t);
  const { offers } = await (await get('/offers')).json();
  for (const offer of Object.values(offers).flat()) {
    const reply = await get(`/sites/${offer.siteId}/offer`);
    assert.equal(reply.status, 200);
    assert.deepEqual(await reply.json(), offer);
  }
});

test('an unknown site is not found', async (t) => {
  const get = await serve(t);
  // Both hotels share the id `hotel`, so it doesn't name one site.
  for (const siteId of ['nowhere', 'hotel', 'constructor', '']) {
    const reply = await get(`/sites/${siteId}/offer`);
    assert.equal(reply.status, 404);
    assert.equal((await reply.json()).error.code, 'not_found');
  }
});

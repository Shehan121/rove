import test from 'node:test';
import assert from 'node:assert/strict';
import { chat, checkReading, honest, provider, understand, word } from '../js/brain.js';
import { answer, asData, debate, places } from '../js/huddle.js';

const KEY = 'otk_v1_eu_example';
const facts = asData(debate(places), places);
const reply = (content, status = 200) => async () => ({ ok: status === 200, status, json: async () => ({ choices: [{ message: { content } }] }) });

test('a key only goes to the service it belongs to', async () => {
  assert.equal(new URL(provider(KEY).url).host, 'eu.api.otari.ai');
  assert.equal(new URL(provider('otk_v1_us_example').url).host, 'api.otari.ai');
  assert.equal(new URL(provider('sk-or-v1-example').url).host, 'openrouter.ai');
  for (const bad of ['', 'hello', 'sk-example', 'otk_a b']) assert.equal(provider(bad), null);
  await assert.rejects(chat('hello', [], () => assert.fail('must not send')), /doesn’t look like/);
});
test('readings are checked before the rules see them', () => {
  assert.deepEqual(checkReading('```json\n{"kind":"choose","budget":230.4,"care":"best"}\n```', places), { kind: 'choose', budget: 230, care: 'best' });
  assert.deepEqual(checkReading('{"kind":"choose","budget":-5,"care":"free"}', places), { kind: 'choose' });
  assert.deepEqual(checkReading('{"kind":"why","place":"b"}', places), { kind: 'why', place: 'b' });
  assert.equal(checkReading('{"kind":"why","place":"zzz"}', places), null);
  assert.deepEqual(checkReading('{"kind":"why","place":"Hotel Novo"}', places), { kind: 'why', place: 'c' });
  assert.equal(checkReading('{"kind":"other"}', places), null);
  assert.throws(() => checkReading('sure!', places));
});
test('made-up numbers and a changed pick are refused', () => {
  assert.ok(honest('Casa Miradouro at €250 is best: 5 stars from 180 guests.', facts, ''));
  assert.ok(!honest('Casa Miradouro at €199 is best.', facts, ''));
  assert.ok(!honest('Pension Baixo at €100 is best.', facts, ''));
  assert.ok(!honest('Casa Miradouro, see www.example.com', facts, ''));
});
test('problems come back in plain words', async () => {
  await assert.rejects(understand(KEY, 'hi', places, reply('', 402)), /out of credit/);
  await assert.rejects(understand(KEY, 'hi', places, reply('', 401)), /refused/);
  await assert.rejects(understand(KEY, 'hi', places, reply('')), /empty/);
  await assert.rejects(understand(KEY, 'hi', places, async () => { throw new TypeError('offline'); }), /Couldn’t reach/);
});
const say = (text, question = { kind: 'choose' }) => word(KEY, 'where?', question, answer(question, places), places, reply(text));
test('an untrustworthy closing answer is dropped', async () => {
  assert.equal(await say('Casa Miradouro fits your €300 budget.'), null);
  assert.equal(await say('I’d book Quinta Dourada.', { kind: 'why', place: 'b' }), null);
  assert.ok(await say('Quinta Dourada asks for your PIN. I’d book Casa Miradouro.', { kind: 'why', place: 'b' }));
  assert.equal(await say('Stay at Casa Miradouro for €80.'), null);
  const poor = { kind: 'choose', budget: 150 };
  assert.equal(await say('Casa Miradouro is worth it: 180 guests agree.', poor), null);
  assert.equal(await say('Book Hotel Novo.', poor), null);
  assert.ok(await say('Nothing fits. The nearest good one is Hotel Novo, €70 over.', poor));
  assert.match(await say('Stay at Casa Miradouro. Guests love it.'), /Casa/);
});

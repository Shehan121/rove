import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, asData, debate, explain, fairRating, places, readQuestion, total } from '../js/huddle.js';

const [cheap, fake, unproven, good] = places;
const ask = (text) => answer(readQuestion(text, places), places);

test('a good €250 place beats a €100 place with 1.3 stars', () => {
  const { pick, lost } = debate([cheap, good]);
  assert.equal(pick, good);
  assert.equal(lost.a.by, 'star');
});
test('each agent rejects what it should', () => {
  const { pick, lost } = debate(places);
  assert.equal(pick, good);
  assert.deepEqual(Object.fromEntries(Object.entries(lost).map(([id, l]) => [id, l.by])), { a: 'star', b: 'guard', c: 'star' });
});
test('a few perfect reviews count for less than many good ones', () => {
  assert.ok(fairRating({ rating: 5, reviews: 3 }) < fairRating({ rating: 4.7, reviews: 900 }));
  assert.ok(fairRating({ rating: 5, reviews: 0 }) === 3.5);
});
test('extra money has to buy something', () => {
  const near = { ...good, id: 'x', price: 100, rating: 4.6, reviews: 900 }, dear = { ...good, id: 'y', price: 250, rating: 4.8, reviews: 900 };
  assert.equal(debate([near, dear]).pick.id, 'x');
  assert.equal(debate([near, dear], { care: 'best' }).pick.id, 'y');
});
test('a small budget rejects everything and names the nearest good place', () => {
  const { pick, lines } = ask('What if I only have €150?');
  assert.equal(pick, null);
  assert.match(lines.at(-1).text, /Hotel Novo, €70 over your €150/);
});
test('questions are understood', () => {
  const kinds = { 'Why not the €100 one?': ['why', 'a'], 'what about Quinta Dourada': ['why', 'b'], 'is any of these a scam?': ['why', 'b'], 'Which is cheapest?': ['choose', undefined], 'where should I stay': ['choose', undefined] };
  for (const [text, [kind, place]] of Object.entries(kinds)) { const q = readQuestion(text, places); assert.equal(q?.kind, kind, text); assert.equal(q.place, place, text); }
  assert.equal(readQuestion('my budget is 1,200 euros', places).budget, 1200);
  assert.equal(readQuestion('what is the weather', places), null);
  assert.equal(readQuestion('', places), null);
});
test('the cheapest question still refuses bad places', () => {
  assert.equal(ask('Which is the cheapest?').pick, unproven);
});
test('asking why gets a short answer that ends with the same pick', () => {
  const { lines, pick } = explain('a', places);
  assert.equal(pick, good);
  assert.ok(lines.length <= 4 && lines.at(-1).who === 'rove');
  assert.match(answer(readQuestion('Are any of these a scam?', places), places).lines.at(-1).text, /^Skip Quinta Dourada\. I’d book Casa Miradouro/);
  assert.match(explain('d', places).lines.at(-1).text, /I’d book: Casa Miradouro/);
});
test('the data for AI agents matches the spoken answer', () => {
  const data = asData(debate(places), places);
  assert.equal(data.pick.total_eur, total(good));
  assert.equal(data.rejected.length, 3);
  assert.ok(JSON.stringify(data));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { wake } from '../js/journey.js';

test('opening the page asks the backend for its health once, without cookies', () => {
  const asked = [];
  wake('https://b.test', async (url, { credentials }) => { asked.push([url, credentials]); return new Response('{}'); });
  assert.deepEqual(asked, [['https://b.test/health', 'omit']]);
});
test('without a backend nothing is asked', () => {
  wake('', () => assert.fail('asked'));
});
test('a backend that is slow, broken or offline never holds up or troubles the page', async (t) => {
  const unhandled = t.mock.fn();
  process.on('unhandledRejection', unhandled);
  t.after(() => process.off('unhandledRejection', unhandled));
  const answers = [() => new Promise(() => {}), async () => new Response('', { status: 502 }), async () => { throw new TypeError('offline'); }];
  for (const get of answers) assert.equal(wake('https://b.test', get), undefined, 'there is nothing to wait for');
  await new Promise((done) => setTimeout(done, 20));
  assert.equal(unhandled.mock.callCount(), 0);
});

// What the chat does when the AI service is at its limit or sends an empty answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { askedWait, keepSteady } from '../js/steady.js';

const limit = (body, status = 429) => Object.assign(new Error('limit'), { status, body });
const reply = { content: 'Hello', toolCalls: [] }, empty = { content: ' ', toolCalls: [], finishReason: 'stop' };
/** An AI that gives these answers in turn, and what the page was told meanwhile. */
function start(answers, options) {
  const heard = [], asked = [];
  const llm = { chat: async (request) => { asked.push(request); const next = answers.shift(); if (next instanceof Error) throw next; return next; } };
  keepSteady(llm, { waiting: (seconds) => heard.push(seconds), sleep: async () => {}, ...options });
  return { llm, heard, asked };
}

test('the wait is read from the service’s own words', () => {
  assert.equal(askedWait('Rate limit reached. Please try again in 12.5s. Need more?'), 12.5);
  assert.equal(askedWait('Please try again in 1m2s.'), 62);
  assert.equal(askedWait('Please try again in 350ms.'), 0.35);
  assert.equal(askedWait('Please retry in 23.4s.'), 23.4);
  for (const text of ['Request too large', 'Try again in a moment', '', undefined]) assert.equal(askedWait(text), null);
});
test('a short limit is waited out, and the same question is asked again', async () => {
  const { llm, heard, asked } = start([limit('try again in 12.5s'), reply]), request = { model: 'm' };
  assert.equal(await llm.chat(request), reply);
  assert.deepEqual([heard, asked], [[14, 0], [request, request]]);
});
test('a long limit, one without a time, and any other error are shown at once', async () => {
  for (const error of [limit('try again in 7m12s'), limit('quota used up'), limit('try again in 2s', 402)]) {
    const { llm, heard, asked } = start([error, reply]);
    await assert.rejects(llm.chat({}), error);
    assert.deepEqual([heard, asked.length], [[], 1]);
  }
});
test('it never waits longer than 45 seconds in all', async () => {
  const { llm, heard } = start(Array.from({ length: 9 }, () => limit('try again in 19s')));
  await assert.rejects(llm.chat({}), /limit/);
  assert.deepEqual(heard, [20, 0, 20, 0]);
});
test('stopping the message ends the wait', async () => {
  const stop = new AbortController(), { llm, heard } = start([limit('try again in 30s'), reply], { sleep: undefined });
  const asking = llm.chat({ signal: stop.signal });
  setTimeout(() => stop.abort(new Error('stopped')), 5);
  await assert.rejects(asking, /stopped/);
  assert.deepEqual(heard, [31, 0]);
});
test('an empty answer is asked for once more, then said out loud', async (t) => {
  t.mock.method(console, 'warn', () => {});
  assert.equal(await start([empty, reply]).llm.chat({}), reply);
  await assert.rejects(start([empty, empty, reply]).llm.chat({}), /empty answer twice/);
  const tool = { content: '', toolCalls: [{}] };
  assert.equal(await start([tool]).llm.chat({}), tool, 'a tool call has no words, and is not empty');
});

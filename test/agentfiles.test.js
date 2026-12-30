// The agent's files must agree with the code, because other sites read them as they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerActions } from '../js/site-actions.js';
import { registerActions as registerShared } from '../bridge/bridge-actions.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const json = (file) => JSON.parse(read(file));
const collect = (register) => { const list = []; register({ register: (action) => list.push(action) }); return list; };

test('every tool the agent names is on the page or shared, and only the reads are shared', () => {
  const { agentTools } = json('agent-manifest.json').actions;
  const local = collect(registerActions), shared = collect(registerShared);
  const names = local.map((a) => a.name);
  assert.deepEqual([...new Set([...names, ...shared.map((a) => a.name)])].sort(), [...agentTools].sort());
  assert.deepEqual(agentTools.filter((name) => !names.includes(name)), ['plan_trip', 'compare_places'], 'the page has show_trip and show_debate for these');
  assert.deepEqual(shared.map((a) => a.name), ['plan_trip', 'compare_places', 'check_site', 'get_sample_places']);
  assert.ok(shared.every((a) => a.effect === 'read' && a.callerOrigins.join() === '*'));
  const rove = json('rove_huddle.network.json').tools.find((t) => t.name === 'rove');
  assert.deepEqual([...rove.tools].sort(), agentTools.map((name) => `website_${name}`).sort());
});
test('what the AI is sent with every message stays small enough for a free account', () => {
  const rove = json('rove_huddle.network.json').tools.find((t) => t.name === 'rove');
  const tools = collect(registerActions).map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
  const size = rove.instructions.length + JSON.stringify(tools).length;
  assert.ok(size < 11_000, `${size} characters. Groq's free account allows about 8,000 tokens a minute, and one message asks two or three times.`);
});
test('the built agent carries the instructions in its source', () => {
  const source = read('rove_huddle.hocon').match(/"instructions": """([\s\S]*?)"""/)[1].trim();
  assert.equal(json('rove_huddle.network.json').tools.find((t) => t.name === 'rove').instructions.trim(), source);
  assert.equal(json('bridge/agent-manifest.json').networks[0].name, json('agent-manifest.json').networks[0].name);
});

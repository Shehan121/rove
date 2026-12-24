// The agent's files must agree with the code, because other sites read them as they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerActions } from '../js/site-actions.js';
import { registerActions as registerShared } from '../bridge/bridge-actions.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const json = (file) => JSON.parse(read(file));
const collect = (register) => { const list = []; register({ register: (action) => list.push(action) }); return list; };

test('every tool the agent names is on the page, and only the reads are shared', () => {
  const { agentTools } = json('agent-manifest.json').actions;
  const local = collect(registerActions), shared = collect(registerShared);
  assert.deepEqual(local.map((a) => a.name).sort(), [...agentTools].sort());
  assert.deepEqual(shared.map((a) => a.name), ['plan_trip', 'compare_places', 'check_site', 'get_sample_places']);
  assert.ok(shared.every((a) => a.effect === 'read' && a.callerOrigins.join() === '*'));
  const rove = json('rove_huddle.network.json').tools.find((t) => t.name === 'rove');
  assert.deepEqual([...rove.tools].sort(), agentTools.map((name) => `website_${name}`).sort());
});
test('the built agent carries the instructions in its source', () => {
  const source = read('rove_huddle.hocon').match(/"instructions": """([\s\S]*?)"""/)[1].trim();
  assert.equal(json('rove_huddle.network.json').tools.find((t) => t.name === 'rove').instructions.trim(), source);
  assert.equal(json('bridge/agent-manifest.json').networks[0].name, json('agent-manifest.json').networks[0].name);
});

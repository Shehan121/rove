// Checks that everything public is up, and that a visitor can make a whole trip. An address that is still null in tools/live.json is skipped.
// Usage: npm run check-live [another file like tools/live.json]
import { readFileSync } from 'node:fs';
import { makeTrip } from './live-trip.mjs';

const { rove, backend, sites } = JSON.parse(readFileSync(process.argv[2] ?? new URL('live.json', import.meta.url), 'utf8'));
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const origin = (address) => new URL(address).origin;
const need = (truth, problem) => { if (!truth) throw new Error(problem); };

async function get(address, from) {
  const reply = await fetch(address, { headers: from ? { Origin: from } : {}, signal: AbortSignal.timeout(70_000) }); // a sleeping server needs a minute
  need(reply.ok, `${address} answered ${reply.status}`);
  return { text: await reply.text(), open: reply.headers.get('access-control-allow-origin') };
}

/** The page is up, and other sites' agents can read its agent files, down to the network itself. */
async function checkSite(address) {
  const page = await get(`${address}/`);
  need(page.text.includes('rel="agent-manifest"') || page.text.includes('data-backend'), `${address} isn’t our page`);
  const about = await get(`${address}/.well-known/nsdeploy.json`, 'https://example.com');
  need(about.open === '*', `${address} doesn’t let other sites read its files`);
  const { networks: [{ name }] } = JSON.parse((await get(`${address}/agent-manifest.json`)).text);
  JSON.parse((await get(`${address}/${name}.network.json`)).text);
  return page.text;
}

const checkHealth = async () => need(JSON.parse((await get(`${backend}/health`)).text).status === 'ok', 'The backend isn’t healthy');

const checks = {
  rove: rove && (() => checkSite(rove)),
  backend: backend && (async () => {
    await checkHealth();
    for (const page of [rove, ...Object.values(sites)].filter(Boolean)) {
      need((await get(`${backend}/offers`, origin(page))).open === origin(page), `The backend refuses ${origin(page)}. Add it to ALLOWED_ORIGINS`);
    }
  }),
  'whole trip': backend && (async () => {
    await checkHealth(); // a sleeping server needs a minute, and a trip doesn't wait that long
    await makeTrip(backend);
  }),
  ...Object.fromEntries(Object.entries(sites).map(([name, address]) => [name, address && (async () => {
    const page = await checkSite(address);
    need(!backend || page.includes(`data-backend="${backend}"`), `${name} was built for another backend`);
  })])),
};

const results = await Promise.all(Object.entries(checks).map(async ([name, check]) => {
  if (!check) return `skip  ${name}: no address yet`;
  for (let attempt = 1; ; attempt++) {
    try { await check(); return `ok    ${name}`; } catch (problem) {
      if (attempt === 3) { process.exitCode = 1; return `DOWN  ${name}: ${problem.message}`; }
      await pause(5000); // one lost reply is not worth an email
    }
  }
}));
console.log(results.join('\n'));

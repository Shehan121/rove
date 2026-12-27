// Drives Firefox, Safari, or a simulated iPhone or Android phone through WebDriver, which each browser's maker provides. Nothing to install from npm.
// Each test gets its own session, so it starts with nothing remembered.
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { controls } from './controls.js';
import { isTaken } from '../../tools/files.mjs';

const PORT = 4990;
const at = (folder, name) => (folder ? `${folder}/${name}` : name); // GitHub's computers keep the drivers in folders named by these settings
const BROWSERS = {
  firefox: { start: [at(process.env.GECKOWEBDRIVER, 'geckodriver'), `--port=${PORT}`], ask: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'] } } },
  safari: { start: ['safaridriver', '-p', `${PORT}`], ask: { browserName: 'safari' } },
  iphone: { start: ['safaridriver', '-p', `${PORT}`], ask: { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceType': 'iPhone' }, phone: true },
  android: { start: [at(process.env.ANDROID_CHROMEDRIVER, 'chromedriver'), `--port=${PORT}`], ask: { browserName: 'chrome', 'goog:chromeOptions': { androidPackage: 'com.android.chrome' } }, phone: true, adb: true },
};
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf'; // the name the standard gives an element

/** Starts the driver for one of BROWSERS. `phone` says that it can only show the phone layout. */
export async function startWebDriver(name) {
  const browser = BROWSERS[name];
  if (!browser) throw new Error(`BROWSER must be chrome or one of: ${Object.keys(BROWSERS).join(', ')}.`);
  if (await isTaken(PORT)) throw new Error(`Port ${PORT} is already in use.`);
  const [program, ...options] = browser.start;
  const driver = spawn(program, options, { stdio: 'ignore' });
  let trouble;
  driver.on('error', (problem) => { trouble = problem; });
  const send = async (method, path, body, wait = 60_000) => {
    const reply = await fetch(`http://localhost:${PORT}${path}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(wait) });
    const { value } = await reply.json();
    if (!reply.ok) throw new Error(`${value.error}: ${value.message}`);
    return value;
  };
  for (const end = Date.now() + 30_000; ;) {
    if (trouble) throw new Error(`${program} didn’t start: ${trouble.message}`);
    if (await send('GET', '/status').catch(() => null)) break;
    if (Date.now() > end) { driver.kill(); throw new Error(`${program} didn’t answer`); }
    await new Promise((done) => setTimeout(done, 200));
  }

  async function open(url, { width = 1280, height = 800, reach = [] } = {}) {
    // A simulated Android phone has a localhost of its own, so these addresses are passed on to this computer.
    if (browser.adb) for (const { port } of reach.map((address) => new URL(address))) await promisify(execFile)('adb', ['reverse', `tcp:${port}`, `tcp:${port}`]);
    const { sessionId, capabilities } = await send('POST', '/session', { capabilities: { alwaysMatch: browser.ask } }, 240_000); // a simulated phone starts slowly
    const ask = (method, path, body) => send(method, `/session/${sessionId}${path}`, body);
    const errors = [];
    const run = async (work, ...values) => {
      const { answer, problem } = await ask('POST', '/execute/async', {
        script: `const done = arguments[arguments.length - 1]; (async () => (${work})(...arguments[0]))().then((answer) => done({ answer: answer ?? null }), (e) => done({ problem: String(e.stack || e) }));`,
        args: [values],
      });
      if (problem) throw new Error(problem);
      return answer;
    };
    const { until, click, reload } = controls(run, async ({ x, y }) => {
      const button = await ask('POST', '/execute/sync', { script: 'return document.elementFromPoint(arguments[0], arguments[1]).closest("button");', args: [x, y] });
      await ask('POST', `/element/${button[ELEMENT]}/click`, {});
    });
    // The page keeps its own errors, because WebDriver doesn't report them. They are collected before the page goes away.
    const collect = async () => { errors.push(...await run(() => (window.problems ?? ['The page doesn’t keep its errors']).splice(0))); };
    try {
      if (!browser.phone) await ask('POST', '/window/rect', { width, height: height + 90 }); // about the height of the browser's own bars
      await ask('POST', '/timeouts', { script: 30_000, pageLoad: 60_000 });
      await ask('POST', '/url', { url });
    } catch (problem) { await ask('DELETE', '').catch(() => {}); throw problem; }
    return {
      run, until, click, errors, collect,
      about: `${capabilities.browserName} ${capabilities.browserVersion}, ${await run(() => `${innerWidth} by ${innerHeight}`)}`,
      reload: async () => { await collect(); await reload(() => ask('POST', '/refresh', {})); },
      picture: async () => Buffer.from(await ask('GET', '/screenshot'), 'base64'),
      close: () => ask('DELETE', ''),
    };
  }
  return { open, phone: browser.phone ?? false, stop: async () => { const gone = once(driver, 'exit'); driver.kill(); await gone; } };
}

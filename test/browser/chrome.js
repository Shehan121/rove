// Drives a real Chrome through its own debugging connection, with nothing to install. Set CHROME to use another path.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PLACES = [
  process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).map((folder) => join(folder, 'Google/Chrome/Application/chrome.exe')),
];
const WAIT = 30_000; // GitHub’s computers draw the globe slowly
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** Starts Chrome with an empty profile. `open` gives a fresh private page each time. */
export async function startChrome() {
  const program = PLACES.find((path) => path && existsSync(path));
  if (!program) throw new Error('Chrome wasn’t found. Install it, or set CHROME to its path.');
  const profile = mkdtempSync(join(tmpdir(), 'rove-chrome-'));
  const chrome = spawn(program, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const gone = once(chrome, 'exit');
  const address = await new Promise((done, fail) => {
    let said = '';
    const timer = setTimeout(() => fail(new Error(`Chrome didn’t start. ${said.slice(-500)}`)), 30_000);
    chrome.stderr.on('data', (part) => {
      said += part;
      const found = said.match(/DevTools listening on (ws:\S+)/);
      if (found) { clearTimeout(timer); done(found[1]); }
    });
    chrome.on('error', fail);
    gone.then(() => fail(new Error(`Chrome closed. ${said.slice(-500)}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('Chrome refused the connection')); });

  let last = 0;
  const waiting = new Map(), listeners = new Map();
  socket.onmessage = ({ data }) => {
    const { id, sessionId, method, params, result, error } = JSON.parse(data);
    if (!id) { listeners.get(sessionId)?.(method, params); return; }
    const { done, fail } = waiting.get(id);
    waiting.delete(id);
    if (error) fail(new Error(error.message)); else done(result);
  };
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++last, { done, fail });
    socket.send(JSON.stringify({ id: last, method, params, sessionId }));
  });

  async function open(url, { width = 1280, height = 800, still = false } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const ask = (method, params) => send(method, params, sessionId);
    const errors = [];
    listeners.set(sessionId, (method, params) => { if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text); });
    await ask('Runtime.enable');
    await ask('Page.enable');
    await ask('Network.enable');
    await ask('Emulation.setFocusEmulationEnabled', { enabled: true }); // Chrome pauses animations in a page that isn't in front
    await ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    if (still) await ask('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

    /** Runs a function in the page. */
    const run = async (work, ...values) => {
      const { result, exceptionDetails } = await ask('Runtime.evaluate', { expression: `(${work})(...${JSON.stringify(values)})`, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    /** Waits until a function in the page returns something, and gives it back. A reload in between is fine. */
    const until = async (what, work, ...values) => {
      for (const end = Date.now() + WAIT; ;) {
        const answer = await run(work, ...values).catch(() => null);
        if (answer) return answer;
        if (Date.now() > end) throw new Error(`Waited ${WAIT / 1000} seconds for ${what}. The page says: ${await run(() => document.querySelector('.status')?.innerText)}`);
        await pause(50);
      }
    };
    /** Clicks the button with these words where a visitor would. It must be in view, enabled, not covered and no longer moving. */
    const click = async (words) => {
      const { x, y } = await until(`a button “${words}” to click`, async (text) => {
        const node = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).includes(text) && b.checkVisibility() && !b.disabled);
        if (!node) return null;
        node.scrollIntoView({ block: 'nearest' });
        const before = node.getBoundingClientRect();
        await new Promise((done) => setTimeout(done, 120));
        const box = node.getBoundingClientRect();
        if (!node.isConnected || box.x !== before.x || box.y !== before.y) return null;
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        return node.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      }, words);
      for (const type of ['mousePressed', 'mouseReleased']) await ask('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    };
    await ask('Page.navigate', { url });
    return {
      run, until, click, errors,
      /** Refreshes, and waits until the old page has really gone. */
      reload: async () => {
        await run(() => { window.old = true; });
        await ask('Page.reload');
        await until('the new page', () => !window.old && document.readyState === 'complete');
      },
      /** Makes these addresses unreachable. An empty list brings them back. */
      cutOff: (addresses) => ask('Network.setBlockedURLs', { urls: addresses.map((address) => `${address}/*`) }),
      picture: async () => Buffer.from((await ask('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      close: async () => { listeners.delete(sessionId); await send('Target.disposeBrowserContext', { browserContextId }); },
    };
  }
  const stop = async () => {
    send('Browser.close').catch(() => {});
    const timer = setTimeout(() => chrome.kill('SIGKILL'), 2000); // it can take 20 seconds by itself, and its profile is thrown away
    await gone;
    clearTimeout(timer);
    chrome.stderr.destroy(); // a helper of Chrome's can hold it open for 20 seconds more
    socket.close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  return { open, stop };
}

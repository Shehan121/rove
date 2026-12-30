// Waiting and clicking, the same in every browser.
const WAIT = 30_000; // GitHub’s computers draw the globe slowly
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** `run` runs a function in the page, and `press` clicks at a point in it. */
export function controls(run, press) {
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
    await press(await until(`a button “${words}” to click`, async (text) => {
      const node = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).includes(text) && b.checkVisibility() && !b.disabled);
      if (!node) return null;
      node.scrollIntoView({ block: 'nearest' });
      const before = node.getBoundingClientRect();
      await new Promise((done) => setTimeout(done, 120));
      const box = node.getBoundingClientRect();
      if (!node.isConnected || box.x !== before.x || box.y !== before.y) return null;
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      return node.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    }, words));
  };
  /** Refreshes, and waits until the old page has really gone. */
  const reload = async (refresh) => {
    await run(() => { window.old = true; });
    await refresh();
    await until('the new page', () => !window.old && document.readyState === 'complete');
  };
  /** Does something, and refreshes the moment the headline says these words. The page watches for them itself, because a slow browser can miss words that show only briefly. */
  const reloadAt = async (words, act) => {
    await run((text) => {
      const headline = document.getElementById('headline');
      window.old = true;
      const watch = new MutationObserver(() => {
        if (!headline.textContent.includes(text)) return;
        watch.disconnect();
        location.reload();
      });
      watch.observe(headline, { childList: true, characterData: true, subtree: true });
    }, words);
    await act();
    await until(`“${words}” and a refresh`, () => !window.old && document.readyState === 'complete');
  };
  return { until, click, reload, reloadAt };
}

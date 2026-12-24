// Starts the chat with Rove's agent, using the challenge's browser runtime in runtime/.
// The page works without it, so any failure here only changes the status line.
const status = document.getElementById('assistant-status');
const base = new URL('../', import.meta.url).href;
const GREETING = 'Give me places to compare, with their prices, ratings and number of guests, or a travel site to check. I can’t book anything.';

async function start() {
  try {
    const { boot } = await import(new URL('runtime/index.js', base).href);
    const { engine } = await boot('#agent-app', { originUrl: base, sandboxWorkerUrl: new URL('runtime/sandbox-worker.js', base).href });
    const key = engine.byokKey && engine.byokKey !== 'demo' ? engine.byokKey : '';
    status.textContent = key ? 'Connected. Rove’s agent is ready.' : 'To chat, connect your own AI key in the settings below.';
    document.getElementById('agent-app').classList.toggle('ready', Boolean(key));
    if (key) { const first = document.querySelector('#ns-msgs .ns-msg.bot'); if (first) first.textContent = GREETING; }
    // The question box in the huddle uses the same key, so visitors connect once.
    document.getElementById('huddle').dispatchEvent(new CustomEvent('rove:key', { detail: key }));
  } catch (error) {
    status.textContent = 'The chat could not load. The rest of the page still works.';
    console.error('Rove’s chat could not start', error);
  }
}
document.getElementById('agent-address').textContent = `${base}rove_huddle`;
start();

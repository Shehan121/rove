// Starts this site's own agent in the page. It runs on the challenge's browser runtime, with the visitor's own AI key.
// The rest of the page works without it. Keep it the same in every folder.
const desk = document.getElementById('desk'), status = document.getElementById('desk-status');
const base = new URL('./', import.meta.url).href;

try {
  const { boot } = await import(new URL('runtime/index.js', base).href);
  const { engine } = await boot(desk, { originUrl: base, sandboxWorkerUrl: new URL('runtime/sandbox-worker.js', base).href });
  const ready = Boolean(engine.byokKey) && engine.byokKey !== 'demo';
  desk.classList.toggle('ready', ready);
  status.textContent = ready ? 'Connected and ready.' : 'To chat, add your own AI key under “AI model settings”.';
  if (!ready) desk.querySelector('.ns-settings')?.removeAttribute('open'); // the site comes first, so the long form waits
  const first = desk.querySelector('.ns-msg.bot');
  if (first) first.textContent = desk.dataset.greeting;
} catch (error) {
  status.textContent = 'The chat could not load. The rest of the page still works.';
  console.error('The chat could not start', error);
}

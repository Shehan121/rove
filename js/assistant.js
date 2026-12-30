// The dot in the corner and the chat it opens. The chat runs on the challenge's browser runtime in runtime/.
// The page works without it, so any failure here only changes the status line.
import { COLOURS, dotSize } from './creature.js';
import { keepSteady } from './steady.js';

const $ = (id) => document.getElementById(id);
const base = new URL('../', import.meta.url).href;
const GREETING = 'Describe your ideal trip and I’ll plan it. I can also compare places to stay, or check a travel site. To see how I handle a late flight, say “Start the booking demo”. Only you can book: you press the button.';
const chat = $('agent'), dot = $('agent-dot'), app = $('agent-app'), status = $('assistant-status');
const phone = matchMedia('(max-width: 560px)'), still = matchMedia('(prefers-reduced-motion: reduce)');

// Saving a key and signing in both reload the page, so an open chat has to come back by itself.
const remember = (open) => { try { sessionStorage.setItem('rove-chat', open ? 'open' : ''); } catch { /* storage is off */ } };
const wasOpen = () => { try { return sessionStorage.getItem('rove-chat') === 'open'; } catch { return false; } };

// On a phone the chat fills the screen, so nothing behind it can be reached.
const fill = () => { for (const part of document.querySelectorAll('body > header, body > main, body > footer')) part.inert = !chat.hidden && phone.matches; };
function show(open, focus = true) {
  chat.hidden = !open;
  dot.setAttribute('aria-expanded', String(open));
  dot.setAttribute('aria-label', open ? 'Close the chat with Rove' : 'Chat with Rove');
  document.body.classList.toggle('chatting', open);
  fill();
  remember(open);
  if (!focus) return;
  if (!open) dot.focus({ preventScroll: true });
  else ((app.classList.contains('ready') && $('ns-input')) || chat).focus({ preventScroll: true });
}
dot.addEventListener('click', () => show(chat.hidden));
$('agent-close').addEventListener('click', () => show(false));
chat.addEventListener('keydown', (event) => { if (event.key === 'Escape') show(false); });
phone.addEventListener('change', fill);
for (const link of document.querySelectorAll('a[href="#agent"]')) link.addEventListener('click', (event) => { event.preventDefault(); show(true); });

// On a narrow screen the chat hides the dots, so offer to go and watch. On a wide one they move over.
const narrow = matchMedia('(max-width: 1099px)');
let after = null;
function offer(text, go) {
  after = go;
  $('watch').firstElementChild.textContent = text;
  $('watch').hidden = !narrow.matches;
}
$('huddle').addEventListener('rove:debate', ({ detail }) => offer('Watch the dots debate it', () => $('huddle').dispatchEvent(new CustomEvent('rove:debate', { detail }))));
document.addEventListener('rove:trip', () => offer('See it on the globe', () => {}));
document.addEventListener('rove:driven', ({ detail: { step } }) => offer({ offer: 'Review and book', new_plan: 'Review the new plan' }[step] ?? 'See it on the page', () => $('trip').focus({ preventScroll: true })));
$('watch').addEventListener('click', () => {
  show(false, false);
  after();
  $('watch').hidden = true;
});

// The ideal trip from the first screen goes to the agent as a message. Without a key it waits, also through the reload.
const WISH = 'rove-wish';
const waiting = () => { try { return sessionStorage.getItem(WISH) ?? ''; } catch { return ''; } };
const keep = (text) => { try { if (text) sessionStorage.setItem(WISH, text); else sessionStorage.removeItem(WISH); } catch { /* storage is off */ } };
let started = false; // the chat has loaded
function sendWish(text) {
  if (!started || !app.classList.contains('ready')) {
    keep(text);
    if (started) status.textContent = 'Connect your AI key, and Rove starts on your trip';
    return;
  }
  keep('');
  $('ns-input').value = text;
  $('ns-send').click();
}
$('wish').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('wish-text').value.replace(/\s+/g, ' ').trim();
  if (!text) { $('wish-text').focus(); return; }
  show(true);
  sendWish(`Plan my ideal trip: ${text}`);
});
$('wish-text').addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('wish').requestSubmit(); } });

// The dot itself: Rove, watching the cursor. It ripples while the agent works.
function draw() {
  const canvas = dot.querySelector('canvas'), ctx = canvas.getContext('2d'), GRID = 17, SIZE = 72;
  const sharp = Math.min(3, Math.max(2, devicePixelRatio));
  canvas.width = canvas.height = SIZE * sharp;
  ctx.scale(sharp, sharp);
  let look = [0, 0], goal = [0, 0];
  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const box = dot.getBoundingClientRect(), dx = event.clientX - box.x - box.width / 2, dy = event.clientY - box.y - box.height / 2;
    const far = Math.max(90, Math.hypot(dx, dy));
    goal = [(dx / far) * 0.2, (dy / far) * 0.16];
  }, { passive: true });
  const frame = (now) => {
    const time = still.matches ? 0 : now, busy = app.querySelector('[data-turn-active="true"]');
    const [r, g, b] = COLOURS.agree;
    look = look.map((v, i) => v + ((still.matches ? 0 : goal[i]) - v) * 0.14);
    const shut = time && (time / 1000) % 4.6 < 0.14 ? 0.15 : 1, room = SIZE - 14, gap = room / GRID;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const x = ((i + 0.5) / GRID) * 2 - 1, y = ((j + 0.5) / GRID) * 2 - 1;
      let level = dotSize('dot', x, y, time, look, shut);
      if (busy && time) level *= 0.7 + 0.4 * Math.sin(Math.hypot(x, y) * 8 - time / 95);
      if (level < 0.07) continue;
      const px = 7 + (i + 0.5) * gap, py = 7 + (j + 0.5) * gap, size = gap * 0.47 * Math.min(1.05, level);
      ctx.moveTo(px + size, py);
      ctx.arc(px, py, size, 0, Math.PI * 2);
    }
    ctx.fill();
    if (!still.matches) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const again = () => requestAnimationFrame(frame);
  still.addEventListener('change', () => { if (!still.matches) again(); });
}

async function start() {
  try {
    const { boot } = await import(new URL('runtime/index.js', base).href);
    const { engine } = await boot('#agent-app', { originUrl: base, sandboxWorkerUrl: new URL('runtime/sandbox-worker.js', base).href });
    const key = engine.byokKey && engine.byokKey !== 'demo' ? engine.byokKey : '';
    const usual = key ? 'Connected and ready' : 'Connect your own AI key to chat';
    status.textContent = usual;
    keepSteady(engine.top.llm, { waiting: (seconds) => { status.textContent = seconds ? `Your AI service is at its limit. Rove carries on in ${seconds} seconds.` : usual; } });
    app.classList.toggle('ready', Boolean(key));
    if (key) { const first = document.querySelector('#ns-msgs .ns-msg.bot'); if (first) first.textContent = GREETING; }
    started = true;
    if (waiting()) sendWish(waiting());
    // The question box in the huddle uses the same key, so visitors connect once.
    $('huddle').dispatchEvent(new CustomEvent('rove:key', { detail: key }));
  } catch (error) {
    status.textContent = 'The chat could not load. The rest of the page still works.';
    console.error('Rove’s chat could not start', error);
  }
}
draw();
if (location.hash === '#agent' || wasOpen()) show(true, false);
$('agent-address').textContent = `${base}rove_huddle`;
start();

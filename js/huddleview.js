// The huddle on the page: four creatures made of dots that talk through a question.
import { provider, understand, word } from './brain.js';
import { AGENTS, answer, asData, debate as decide, places as samples, readQuestion, total } from './huddle.js';

const $ = (id) => document.getElementById(id);
const make = (tag, className = '', ...children) => { const node = document.createElement(tag); if (className) node.className = className; node.append(...children); return node; };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const ASK = ['Where should I stay?', 'Why not the €100 one?', 'What if I only have €150?', 'Which is cheapest?', 'Are any of these a scam?'];
const COLOURS = {
  dark: { calm: [255, 255, 255], agree: [255, 230, 0], object: [255, 84, 20] },
  light: { calm: [10, 10, 10], agree: [222, 160, 0], object: [196, 60, 0] },
};

// Each body gives a dot's size, 0 to 1, at x and y from -1 to 1.
const inStar = (x, y) => {
  const turn = Math.atan2(x, -y), fifth = (Math.PI * 2) / 5;
  const a = Math.abs((((turn + fifth / 2) % fifth) + fifth) % fifth - fifth / 2);
  const far = Math.hypot(x, y), tip = 1.08, dip = 0.62; // the edge runs from a tip to the dip beside it
  const px = far * Math.cos(a), py = far * Math.sin(a);
  const dx = dip * Math.cos(fifth / 2), dy = dip * Math.sin(fifth / 2);
  return (dx - tip) * py - dy * (px - tip) >= 0;
};
const BODY = {
  penny: (x, y) => { const r = Math.hypot(x, y); return r > 1 ? 0 : r > 0.68 && r < 0.82 ? 0.4 : 0.95; },
  star: (x, y) => (inStar(x, y + 0.02) ? 0.95 : 0),
  guard: (x, y) => {
    const wide = y < 0 ? 0.86 : 0.86 * Math.sqrt(Math.max(0, 1 - (y / 1.02) ** 2));
    if (y < -0.92 || Math.abs(x) > wide) return 0;
    return Math.abs(x) > wide - 0.16 || y < -0.8 ? 0.95 : 0.62;
  },
  rove: (x, y, now) => {
    const r = Math.hypot(x, y);
    if (r > 1) return 0;
    const lon = Math.asin(Math.max(-1, Math.min(1, x / Math.sqrt(Math.max(0.02, 1 - y * y))))) + now / 2600;
    const line = Math.min(Math.abs(Math.sin(lon * 2.5)), Math.abs(Math.sin(y * 4.4)) * 1.3);
    return 0.6 + 0.36 * smooth(0.1, 0.5, line);
  },
};
const GRID = 21;

export function mountHuddle() {
  const debate = $('debate'), canvas = debate.querySelector('canvas'), ctx = canvas.getContext('2d');
  const crew = AGENTS.map((agent) => ({ ...agent, item: make('li', '', make('b', '', agent.name), make('span', '', agent.job)), mood: 'calm', before: 'calm', since: -1e4, look: [0, 0], x: 0, y: 0, size: 0 }));
  $('agents').replaceChildren(...crew.map((c) => c.item));
  let speaker = null, talking = false, run = 0, frame = 0, visible = false, flight = null, pointer = null, box = null;

  // The hotels on show: the samples, or places Rove's agent was sent.
  let places = samples, options = {}, cards = {};
  function deal(list, chosen = {}) {
    places = list;
    options = chosen;
    cards = Object.fromEntries(places.map((place) => {
    const why = make('button', 'link', 'Why?');
    why.type = 'button';
    why.setAttribute('aria-label', `Why? ${place.name}`);
    why.addEventListener('click', () => ask(`What about ${place.name}?`));
    const score = make('div', 'score');
    score.style.setProperty('--r', place.rating);
    const cost = make('p', 'cost', `€${total(place)}`);
    if (place.fees) cost.append(' ', make('small', '', `with €${place.fees} fees`));
    const note = make('span');
    const card = make('li', '', make('h3', '', place.name), cost, score, make('p', 'guests', `${place.rating} stars, ${place.reviews} guests`), make('div', 'verdict', note, why));
    return [place.id, { card, note }];
  }));
    $('places').replaceChildren(...Object.values(cards).map((c) => c.card));
    const own = list === samples;
    $('chips').hidden = !own;
    $('sent').hidden = own;
    $('origin').textContent = own ? 'Four made-up hotels for one night in Lisbon.' : 'Places sent to Rove’s agent. Rove hasn’t checked that they are real.';
    $('question').placeholder = own ? 'Why not the €100 one?' : 'Where should I stay?';
  }

  function measure() {
    box = debate.getBoundingClientRect();
    const sharp = Math.min(2, devicePixelRatio);
    const w = Math.round(box.width * sharp), h = Math.round(box.height * sharp);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    for (const c of crew) {
      const r = c.item.getBoundingClientRect(), room = parseFloat(getComputedStyle(c.item).paddingTop);
      c.size = Math.min(r.width * 0.92, room - 14);
      c.x = r.left - box.left + r.width / 2;
      c.y = r.top - box.top + room / 2 - 4;
    }
  }

  function draw(now) {
    const colours = COLOURS[document.documentElement.dataset.theme];
    ctx.clearRect(0, 0, box.width, box.height);
    crew.forEach((c, n) => {
      const mine = c === speaker, time = still.matches ? 0 : now;
      const age = (now - c.since) / 1000;
      // Eyes go to whoever is speaking; the speaker looks at you, and at rest they all follow the cursor.
      let goal = [0, 0];
      if (speaker && !mine) goal = [Math.sign(speaker.x - c.x) * 0.16, 0.02];
      else if (!speaker && pointer) { const dx = pointer.x - c.x, dy = pointer.y - c.y, far = Math.max(120, Math.hypot(dx, dy)); goal = [(dx / far) * 0.16, (dy / far) * 0.13]; }
      c.look = c.look.map((v, i) => v + (goal[i] - v) * (still.matches ? 1 : 0.14));
      const beat = (time / 1000 + n * 1.7) % 4.6, shut = !still.matches && beat < 0.14 ? 0.15 : 1;
      const hop = mine && !still.matches ? Math.abs(Math.sin(Math.min(age, 0.5) * Math.PI * 2)) * c.size * 0.07 : 0;
      const float = Math.sin(time / 900 + n * 1.4) * c.size * 0.014;
      const gap = c.size / GRID, half = c.size / 2;
      const shades = { from: colours[c.before], to: colours[c.mood] };
      const groups = { from: new Path2D(), to: new Path2D() };
      for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
        const x = ((i + 0.5) / GRID) * 2 - 1, y = ((j + 0.5) / GRID) * 2 - 1;
        let level = BODY[c.id](x, y, time);
        if (!level) continue;
        const far = Math.hypot(x, y);
        for (const side of [-0.3, 0.3]) level *= smooth(0.8, 1.35, Math.hypot((x - side - c.look[0]) / 0.13, (y + 0.1 - c.look[1]) / (0.22 * shut)));
        if (mine && !still.matches) level *= 0.86 + 0.24 * Math.sin(far * 8 - time / 95);
        if (level < 0.07) continue;
        const radius = gap * 0.47 * Math.min(1.05, level);
        const px = c.x - half + (i + 0.5) * gap, py = c.y - half + (j + 0.5) * gap + float - hop;
        const path = groups[still.matches || age * 3.2 > far ? 'to' : 'from'];
        path.moveTo(px + radius, py);
        path.arc(px, py, radius, 0, Math.PI * 2);
      }
      for (const key of ['from', 'to']) { ctx.fillStyle = `rgb(${shades[key]})`; ctx.globalAlpha = talking && speaker && !mine ? 0.5 : 1; ctx.fill(groups[key]); }
    });
    ctx.globalAlpha = 1;
    if (flight) {
      const t = (now - flight.start) / 1000;
      ctx.fillStyle = `rgb(${colours.agree})`;
      ctx.beginPath();
      for (const d of flight.dots) {
        const p = smooth(0, 1, (t - d.wait) / 0.75);
        if (p <= 0 || p >= 1) continue;
        const x = d.x + (d.tx - d.x) * p, y = d.y + (d.ty - d.y) * p - Math.sin(p * Math.PI) * d.lift;
        ctx.moveTo(x + d.r, y);
        ctx.arc(x, y, d.r, 0, Math.PI * 2);
      }
      ctx.fill();
      if (t > 1.3) flight = null;
    }
  }
  const tick = (now) => { frame = 0; if (!visible) return; draw(now); if (!still.matches) frame = requestAnimationFrame(tick); };
  const wake = () => { if (!frame && visible) frame = requestAnimationFrame(tick); };

  const mood = (c, next) => { c.before = c.mood; c.mood = next; c.since = performance.now(); };
  function speak(line) {
    speaker = crew.find((c) => c.id === line.who);
    mood(speaker, line.mood);
    for (const c of crew) if (c !== speaker && c.mood !== 'calm') mood(c, 'calm');
    for (const c of crew) c.item.classList.toggle('quiet', talking && c !== speaker);
    $('saying-who').textContent = speaker.name;
    $('saying').textContent = line.text;
    debate.querySelector('.saying').style.setProperty('--x', `${speaker.x}px`);
    for (const [id, { card }] of Object.entries(cards)) card.classList.toggle('now', id === line.place);
    wake();
  }
  function reject(id, { by, reason }) {
    cards[id].card.classList.add('out');
    cards[id].note.textContent = `${AGENTS.find((a) => a.id === by).name}: ${reason}`;
  }
  /** Sends dots from everyone into the winning card. */
  function gather(id) {
    const to = cards[id].card.getBoundingClientRect();
    const dots = crew.flatMap((c) => Array.from({ length: 36 }, () => {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * c.size * 0.45;
      return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, tx: to.left - box.left + Math.random() * to.width, ty: to.top - box.top + Math.random() * to.height * 0.4, wait: Math.random() * 0.4, lift: 20 + Math.random() * 50, r: 1.6 + Math.random() * 1.6 };
    }));
    flight = { start: performance.now(), dots };
  }

  function finish(result) {
    talking = false;
    $('skip').hidden = true;
    const last = result.lines.at(-1);
    speak(last);
    for (const [id, why] of Object.entries(result.lost)) reject(id, why);
    for (const c of crew) { c.item.classList.remove('quiet'); if (last.mood !== 'calm' && c !== speaker) mood(c, last.mood); }
    if (result.pick) { cards[result.pick.id].card.classList.add('picked'); cards[result.pick.id].note.textContent = 'Our pick'; }
    for (const { card } of Object.values(cards)) card.classList.remove('now');
    speaker = null;
  }

  // The key comes from the chat's own settings (assistant.js) and is only used for the service it belongs to.
  let key = '';
  function connect(value) {
    key = provider(value) ? value : '';
    $('brain-title').textContent = key ? 'AI connected. Ask in your own words.' : 'Connect an AI';
    $('brain-state').textContent = key ? 'An AI reads your question and words the answer.' : 'No AI is connected.';
  }

  let skip = () => {};
  /** `smart` lets a connected AI help. The debate that plays by itself never spends anyone's credit. */
  async function ask(text, smart = true) {
    const id = ++run, using = smart ? key : '';
    skip();
    measure();
    flight = null;
    let question = readQuestion(text, places), helped = false;
    if (using) {
      talking = true;
      $('skip').hidden = true;
      speak({ who: 'rove', mood: 'calm', text: 'Let me read that.', place: null });
      // If the AI turns a question away, the built-in reading still counts.
      try { question = await understand(using, text, places) ?? question; helped = true; if (id === run) $('brain-note').textContent = ''; }
      catch (problem) { if (id === run) { $('brain-note').textContent = `${problem.message} I used the built-in rules instead.`;} }
      if (id !== run) return;
      measure();
    }
    if (!question) {
      talking = false;
      $('skip').hidden = true;
      speak({ who: 'rove', mood: 'calm', text: 'I can answer questions about price, quality, trust and budget. Try one of those.', place: null });
      speaker = null;
      return;
    }
    await play(answer(question.kind === 'choose' ? { ...options, ...question } : question, places), id, helped && { using, text, question });
  }

  /** Plays a decision, line by line. */
  async function play(result, id, ai) {
    for (const { card, note } of Object.values(cards)) { card.classList.remove('out', 'picked', 'now'); note.textContent = ''; }
    // The AI words Rove's last line while the others talk. If it is late or wrong, the rules' own line stays.
    let worded = null;
    if (ai) word(ai.using, ai.text, ai.question, result, places).then((said) => { worded = said; }, () => {});
    $('said').replaceChildren(...result.lines.map((line) => make('li', '', make('b', '', AGENTS.find((a) => a.id === line.who).name), line.text)));
    $('data').textContent = JSON.stringify(asData(result, places), null, 2);
    if (still.matches && ai) { for (let i = 0; i < 60 && !worded; i++) { await sleep(100); if (id !== run) return; } }
    if (!still.matches) {
      talking = true;
      $('skip').hidden = false;
      let skipped = false;
      const stop = new Promise((done) => { skip = () => { skipped = true; done(); }; });
      for (const line of result.lines.slice(0, -1)) {
        speak(line);
        if (line.mood === 'object' && result.lost[line.place]?.by === line.who) reject(line.place, result.lost[line.place]);
        await Promise.race([sleep(900 + line.text.length * 26), stop]);
        if (id !== run) return;
        if (skipped) break;
      }
      if (result.pick) { measure(); gather(result.pick.id); await Promise.race([sleep(skipped ? 0 : 750), stop]); }
      if (id !== run) return;
    }
    if (worded) { result.lines.at(-1).text = worded; $('said').lastChild.lastChild.textContent = worded; }
    finish(result);
  }

  $('chips').replaceChildren(...ASK.map((text) => { const chip = make('button', '', text); chip.type = 'button'; chip.addEventListener('click', () => { $('question').value = ''; ask(text); }); return chip; }));
  $('huddle-form').addEventListener('submit', (event) => { event.preventDefault(); const field = $('question'); ask(field.value.trim() || field.placeholder); });
  $('skip').addEventListener('click', () => skip());
  $('huddle').addEventListener('rove:key', (event) => connect(event.detail));
  // Rove's agent decided something: show its places and play the debate.
  $('huddle').addEventListener('rove:debate', ({ detail }) => {
    const id = ++run;
    skip();
    deal(detail.places, detail.options);
    measure();
    flight = null;
    debate.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: 'start' });
    play(decide(places, options), id);
  });
  $('samples').addEventListener('click', () => { deal(samples); ask(ASK[0], false); $('question').focus({ preventScroll: true }); });
  deal(samples);
  debate.addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse') { const r = debate.getBoundingClientRect(); pointer = { x: event.clientX - r.left, y: event.clientY - r.top }; } });
  debate.addEventListener('pointerleave', () => { pointer = null; });

  $('saying-who').textContent = 'Rove';
  $('saying').textContent = 'Ask us where to stay.';
  new ResizeObserver(() => { measure(); wake(); }).observe(debate);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) { measure(); wake(); } }).observe(debate);
  new MutationObserver(wake).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  // The first debate plays by itself, once the agents are properly in view.
  const first = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) return; first.disconnect(); if (!run) ask(ASK[0], false); }, { threshold: 0.9 });
  first.observe($('agents'));
}

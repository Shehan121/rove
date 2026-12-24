// Fills the page from site.json and the offer. Everything is added as plain text, never as HTML.
import { loadOffer, formatPrice } from './offer.js';

const $ = (id) => document.getElementById(id);
const el = (tag, ...children) => { const node = document.createElement(tag); node.append(...children); return node; };

async function start() {
  const reply = await fetch('site.json');
  if (!reply.ok) throw new Error(`site.json: status ${reply.status}`);
  const site = await reply.json();
  document.title = `${site.name} (fictional demo)`;
  for (const id of ['kind', 'name', 'tagline']) $(id).textContent = site[id];

  const { offer, live, reason } = await loadOffer(site);
  if (!live && site.offerUrl) console.warn(`Showing the sample offer: ${reason}`);
  $('text').textContent = offer.text;
  $('facts').replaceChildren(...(offer.facts ?? []).map((f) => el('div', el('dt', f.label), el('dd', f.value))));
  $('refund').textContent = offer.refund || 'This site doesn’t state its refund terms.';
  $('quote').textContent = formatPrice(offer.quote);
  $('checkout').textContent = formatPrice(offer.checkout);
  $('asks').replaceChildren(...offer.asks.map((item) => el('li', item)));
  $('source').textContent = live ? 'Current offer.' : 'Sample offer.';
}

start()
  .catch((error) => { console.error(error); $('text').textContent = 'The offer could not load. Reload the page to try again.'; })
  .finally(() => $('main').removeAttribute('aria-busy'));

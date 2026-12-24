// Shows the backend's offer in place of the sample in index.html. Text is always added as plain text, never as HTML.
import { backendFor, formatPrice, loadOffer } from './offer.js';

const { site, backend } = document.documentElement.dataset;
const part = (name) => document.querySelector(`[data-offer="${name}"]`);

function setText(name, text) {
  const node = part(name);
  if (node.textContent.replace(/\s+/g, ' ').trim() !== text) node.textContent = text;
}

function setPrice(name, amount) {
  part(name).value = amount;
  part(name).textContent = formatPrice(amount);
}

/** Every field is switched off: a demo site must never collect anything. */
function field(name) {
  const [item, label, input] = ['li', 'label', 'input'].map((tag) => document.createElement(tag));
  input.disabled = true;
  item.dataset.ask = name;
  label.append(`${name} `, input);
  item.append(label);
  return item;
}

const offer = await loadOffer(site, backendFor(location.hostname, backend));
if (offer) {
  setPrice('quote', offer.quote);
  setPrice('checkout', offer.checkout);
  setText('text', offer.text);
  setText('refund', offer.refund);
  const shown = [...part('asks').children].map((item) => item.dataset.ask);
  if (shown.join() !== offer.asks.join()) part('asks').replaceChildren(...offer.asks.map(field));
  document.getElementById('source').textContent = 'Current price.';
}

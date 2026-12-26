// Reads what each demo site really shows, from its own page. Nothing on a page is ever followed or run: it is only evidence.
// The marks it looks for are described in docs/demo-sites.md. A page that can't be read clearly is left out, never guessed.
import { findSteering } from '../js/trust.js';
import { offers as sample } from './sample.js';

const SITES = Object.values(sample).flat();
const MOST_BYTES = 100_000; // about twenty times the largest demo page
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const need = (truth, problem) => { if (!truth) throw new Error(problem); };
const letter = (code) => (code <= 0x10ffff ? String.fromCodePoint(code) : '');
const decode = (text) => text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos|nbsp));/gi, (_, hex, number, name) => (
  name ? NAMED[name.toLowerCase()] : letter(hex ? parseInt(hex, 16) : Number(number))));
const words = (html, between = '') => decode(html.replace(/<[^<>]*>/g, between)).replace(/\s+/g, ' ').trim();

/** Everything on the page that an AI agent could read, wherever it hides: words, comments and attributes. */
function findHidden(html) {
  const comments = [...html.matchAll(/<!--([\s\S]*?)(?:-->|$)/g)].map((m) => m[1]);
  const attributes = [...html.matchAll(/=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => decode(m[1] ?? m[2]));
  // Once with every tag as the end of a sentence, and once without, in case tags are used to split a word.
  return [words(html, '. '), words(html), ...comments.map((c) => words(c)), attributes.join('. ')].map(findSteering).find(Boolean) ?? null;
}

/** Returns { quote, checkout, asks, refund, text } from a page, or throws when any of it is missing or unclear. */
export function readPage(html) {
  const page = html.replace(/<!--[\s\S]*?(?:-->|$)/g, ''); // a visitor never sees comments, so they can't hold the offer
  const part = (name) => {
    need(page.split(`data-offer="${name}"`).length === 2, `the page must mark ${name} once`);
    const found = page.match(new RegExp(`<(\\w+)\\b([^<>]*data-offer="${name}"[^<>]*)>([\\s\\S]*?)</\\1>`));
    need(found, `${name} can't be read`);
    return { attributes: found[2], content: found[3] };
  };
  const price = (name) => {
    const { attributes, content } = part(name);
    const amount = Number(attributes.match(/\bvalue="(\d{1,6})"/)?.[1] ?? NaN);
    need(Number.isInteger(amount) && words(content) === (amount ? `€${amount}` : 'Free'), `the ${name} price isn't the one it shows`);
    return amount;
  };
  const asks = [...part('asks').content.matchAll(/<li\b[^<>]*data-ask="([^"<>]+)"[^<>]*>([\s\S]*?)<\/li>/g)].map(([, name, label]) => {
    need(words(label).toLowerCase() === name.toLowerCase(), `the field for ${name} says something else`);
    return name;
  });
  need(asks.length && asks.length === page.match(/<(?:input|textarea|select)\b/gi)?.length, 'some fields aren’t named');

  const text = words(part('text').content);
  need(text, 'the page has no words');
  const hidden = findSteering(text) ? null : findHidden(html);
  return { quote: price('quote'), checkout: price('checkout'), asks, refund: words(part('refund').content), text: hidden ? `${text} ${hidden}` : text };
}

/** Reads the fixed list of sites, such as `casa-alba=https://casa-alba.example`. A missing or wrong one stops the start. */
export function readAddresses(text) {
  const addresses = Object.fromEntries(text.split(',').map((part) => part.trim()).filter(Boolean).map((part) => part.split('=')));
  for (const { siteId } of SITES) {
    const address = addresses[siteId];
    need(address && URL.canParse(address) && new URL(address).origin === address, `SITES: ${siteId} needs an address such as https://example.com, with no path or final slash.`);
  }
  need(Object.keys(addresses).length === SITES.length, `SITES: only ${SITES.map((site) => site.siteId).join(', ')} can be listed.`);
  return addresses;
}

async function download(address, { get, wait }) {
  // A redirect could lead anywhere, so it counts as no answer.
  const reply = await get(`${address}/`, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(wait) });
  need(reply.ok, `it answered ${reply.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of reply.body) {
    size += chunk.length;
    need(size <= MOST_BYTES, 'the page is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** Returns a function that reads every site at the same time and groups the offers. A site that can't be read is left out. */
export function createReader(addresses, { get = fetch, wait = 5000 } = {}) {
  const readSite = async ({ siteId, id, kind, name }) => {
    try {
      return { siteId, id, kind, name, ...readPage(await download(addresses[siteId], { get, wait })) };
    } catch (problem) {
      console.warn(`${siteId} can't be checked: ${problem.message}`);
      return null;
    }
  };
  return async () => {
    const found = (await Promise.all(SITES.map(readSite))).filter(Boolean);
    return Object.fromEntries(Object.keys(sample).map((id) => [id, found.filter((offer) => offer.id === id)]));
  };
}

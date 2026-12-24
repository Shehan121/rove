// Gets this site's offer from the backend. No page code here, so it can be tested alone. Keep it the same in every folder.
const isPrice = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** An offer as docs/api.md describes it. Anything else is ignored, so the page never shows half an offer. */
export const isOffer = (o) => Boolean(o) && isPrice(o.quote) && isPrice(o.checkout)
  && typeof o.refund === 'string' && typeof o.text === 'string'
  && Array.isArray(o.asks) && o.asks.every((item) => typeof item === 'string');

export const formatPrice = (n) => (n ? `€${Number.isInteger(n) ? n : n.toFixed(2)}` : 'Free');

/** On this computer it is the local backend. Online it is the address in the page, or none yet. */
export const backendFor = (host, address) => address || (['localhost', '127.0.0.1'].includes(host) ? 'http://localhost:4331' : '');

/** Returns a reply as JSON, or null when the backend is missing, slow, broken or doesn't know the answer. */
export async function ask(url, { get = fetch, wait = 5000 } = {}) {
  try {
    const reply = await get(url, { credentials: 'omit', signal: AbortSignal.timeout(wait) });
    return reply.ok ? await reply.json() : null;
  } catch { return null; }
}

export async function loadOffer(site, backend, options) {
  if (!site || !backend) return null;
  const offer = await ask(`${backend}/sites/${site}/offer`, options);
  return isOffer(offer) ? offer : null;
}

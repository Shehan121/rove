// How often one visitor may ask. Nothing about a visitor is kept except a count, for a minute.
// Counting waits, so a shared count can take this one's place and every server can count together (#92).
const MINUTE = 60_000;
const MOST_VISITORS = 10_000; // keeps the memory small if someone invents addresses

/** Returns a function that counts a request from `who`. It gives 0 when that is fine, or the seconds to wait. */
export function createLimit(most, { now = Date.now } = {}) {
  let counts = new Map();
  let ends = 0;
  return async (who) => {
    const time = now();
    if (time >= ends) { counts = new Map(); ends = time + MINUTE; }
    const count = (counts.get(who) ?? 0) + 1;
    if (count > most) return Math.ceil((ends - time) / 1000);
    if (count > 1 || counts.size < MOST_VISITORS) counts.set(who, count);
    return 0;
  };
}

/**
 * The visitor's address. Behind a host's proxies every connection comes from the proxy, which adds the real address to
 * the end of X-Forwarded-For. Anything before that was written by the visitor and can be a lie, so count from the end.
 */
export function readVisitor(request, proxies) {
  const list = (request.headers['x-forwarded-for'] ?? '').split(',').map((part) => part.trim());
  return (proxies && list.at(-proxies)) || request.socket.remoteAddress;
}

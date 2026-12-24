// Reads an offer from a demo site's page, using the data-offer marks described in docs/demo-sites.md.
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export function readPage(html) {
  const inside = (name) => {
    const [, tag, content] = html.match(new RegExp(`<(\\w+)[^>]*data-offer="${name}"[^>]*>([\\s\\S]*?)</\\1>`)).slice(0, 3);
    return { tag, content };
  };
  const price = (name) => Number(html.match(new RegExp(`data-offer="${name}" value="([\\d.]+)"`))[1]);
  return {
    quote: price('quote'), checkout: price('checkout'),
    asks: [...html.matchAll(/data-ask="([^"]+)"/g)].map((m) => m[1]),
    refund: plain(inside('refund').content), text: plain(inside('text').content),
  };
}

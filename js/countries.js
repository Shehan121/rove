// Which country a place is in, and what each one is best for. No page code here, so it can be tested alone.
const WIDE = 1440;
const HIGH = 720;
const STEP = 0.25;
const names = (style) => new Intl.DisplayNames(['en'], { type: 'region', style });
const [short, long] = [names('short'), names('long')];

/** "Hong Kong" rather than "Hong Kong SAR China", but never only "US". */
export function countryName(code) {
  try { return short.of(code).length > 2 ? short.of(code) : long.of(code); } catch { return code; }
}

/** Unpacks assets/countries.txt: a grid with a country code, or null for sea, every quarter degree. */
export function readCountries(text) {
  const grid = [];
  for (const [, code, length] of text.matchAll(/([A-Z]{2}|\.)([0-9a-z]+)/g)) {
    const country = code === '.' ? null : code;
    for (let n = parseInt(length, 36); n > 0; n--) grid.push(country);
  }
  if (grid.length !== WIDE * HIGH) throw new Error('The country map is damaged');
  return grid;
}

/** The country at a place, or the closest one within `reach` degrees. Null at sea. */
export function countryAt([lat, lon], grid, reach = 0) {
  const row = Math.min(HIGH - 1, Math.max(0, Math.floor((90 - lat) / STEP)));
  const col = Math.floor((lon + 180) / STEP);
  const shrink = Math.max(0.05, Math.cos((lat * Math.PI) / 180)); // degrees of longitude get narrower towards the poles
  const rows = Math.ceil(reach / STEP), cols = Math.min(WIDE / 2, Math.ceil(reach / STEP / shrink));
  const at = (r, c) => grid[r * WIDE + ((c % WIDE) + WIDE) % WIDE];
  if (at(row, col)) return at(row, col);
  let best = null, least = reach / STEP;
  for (let r = Math.max(0, row - rows); r <= Math.min(HIGH - 1, row + rows); r++) {
    for (let c = col - cols; c <= col + cols; c++) {
      const gap = Math.hypot(r - row, (c - col) * shrink);
      if (gap <= least && at(r, c)) { least = gap; best = at(r, c); }
    }
  }
  return best;
}

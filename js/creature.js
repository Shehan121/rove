// The four creatures as dots: their colours, shapes and eyes.
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const COLOURS = {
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
  dot: (x, y) => (Math.hypot(x, y) > 1 ? 0 : 0.95), // Rove in the corner: too small for the globe's lines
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

/** How big the dot at x, y is, from 0 to 1, with the eyes cut out. `shut` below 1 closes them. */
export function dotSize(id, x, y, now, look, shut) {
  let level = BODY[id](x, y, now);
  if (level) for (const side of [-0.3, 0.3]) level *= smooth(0.8, 1.35, Math.hypot((x - side - look[0]) / 0.13, (y + 0.1 - look[1]) / (0.22 * shut)));
  return level;
}

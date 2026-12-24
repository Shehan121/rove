// Turns the artwork for tools/best-for.txt into the dot pictures in assets/best-for.json.
// Needs playwright-core, Chrome and a folder of Noto Emoji SVGs named by code point:
//   node tools/build-pictures.cjs path/to/playwright-core path/to/svgs > assets/best-for.json
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(path.resolve(process.argv[2]));
const SIZE = Number(process.env.SIZE || 30);

(async () => {
  const countries = {};
  const art = {};
  for (const line of fs.readFileSync(path.join(__dirname, 'best-for.txt'), 'utf8').trim().split('\n')) {
    const [, code, picture, text] = line.match(/^(\w\w) (\S+) (.+)$/u);
    const own = /^[a-z]+$/.test(picture);
    const name = own ? picture : [...picture].map((c) => c.codePointAt(0)).filter((c) => c !== 0xfe0f).map((c) => c.toString(16).padStart(4, '0')).join('_');
    countries[code] = [name, text];
    art[name] ??= fs.readFileSync(own ? path.join(__dirname, 'pictures', `${name}.svg`) : path.join(process.argv[3], `${name}.svg`), 'base64');
  }
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  const pictures = await page.evaluate(async ({ art, SIZE }) => {
    const BIG = SIZE * 8;
    const canvas = Object.assign(document.createElement('canvas'), { width: BIG, height: BIG });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const out = {};
    for (const [name, data] of Object.entries(art)) {
      const image = new Image();
      image.src = `data:image/svg+xml;base64,${data}`;
      await image.decode();
      ctx.clearRect(0, 0, BIG, BIG);
      ctx.drawImage(image, 0, 0, BIG, BIG);
      const px = ctx.getImageData(0, 0, BIG, BIG).data;
      const cells = [];
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        let cover = 0, light = 0;
        for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
          const at = ((y * 8 + j) * BIG + x * 8 + i) * 4;
          const a = px[at + 3] / 255;
          cover += a;
          light += a * (0.3 * px[at] + 0.59 * px[at + 1] + 0.11 * px[at + 2]) / 255;
        }
        cells.push([cover / 64, cover ? light / cover : 0]);
      }
      // Stretch each picture's own range of tones, so dark artwork still shows as light dots.
      const tones = cells.filter(([c]) => c > 0.5).map(([, l]) => l).sort((a, b) => a - b);
      const low = tones[Math.floor(tones.length * 0.04)], high = tones[Math.floor(tones.length * 0.96)];
      out[name] = cells.map(([cover, l]) => {
        if (cover < 0.3) return 0;
        const tone = high - low < 0.04 ? 1 : Math.min(1, Math.max(0, (l - low) / (high - low)));
        return Math.max(1, Math.round((0.12 + 0.88 * tone) * Math.min(1, cover * 1.2) * 7));
      }).join('');
    }
    return out;
  }, { art, SIZE });
  await browser.close();
  process.stdout.write(`${JSON.stringify({ size: SIZE, countries, pictures }).replaceAll('],"', '],\n"').replaceAll('","', '",\n"')}\n`);
})();

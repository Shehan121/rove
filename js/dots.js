// A small dot-matrix display. Dots stay in place and switch on or off when the text changes.
const GLYPHS = {
  0: '0e11111111110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202',
  5: '1f101e0101110e', 6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c',
  ':': '00000400040000', R: '1e11111e141211', O: '0e11111111110e', V: '11111111110a04', E: '1f10101e10101f',
};
const NS = 'http://www.w3.org/2000/svg';

export function createDots(host, text) {
  const cols = text.length * 6 - 1;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${cols * 10} 70`);
  svg.setAttribute('class', 'dots');
  const cells = [];
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < cols; x++) {
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('cx', x * 10 + 5);
      dot.setAttribute('cy', y * 10 + 5);
      dot.setAttribute('r', 4.1);
      dot.style.setProperty('--d', x * 14 + Math.round(Math.random() * 160));
      cells.push({ dot, x, y });
      svg.append(dot);
    }
  }
  host.replaceChildren(svg);
  const set = (value) => {
    for (const { dot, x, y } of cells) {
      const row = parseInt(GLYPHS[value[Math.floor(x / 6)]].substr(y * 2, 2), 16);
      const col = x % 6;
      dot.classList.toggle('on', col < 5 && ((row >> (4 - col)) & 1) === 1);
    }
  };
  set(text);
  return { set };
}

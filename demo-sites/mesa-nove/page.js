// Lets a visitor ask whether a table is free. It only answers: nothing is reserved and nothing is sent.
import { answer, formatTime, isFree, slots } from './tables.js';

const days = [...document.querySelectorAll('[data-day]')];
const box = document.getElementById('slots');
let day = 'tonight', time = null;

const buttons = slots.map((slot) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = formatTime(slot);
  button.addEventListener('click', () => { time = slot; update(); });
  return button;
});

function update() {
  for (const button of days) button.setAttribute('aria-pressed', button.dataset.day === day);
  buttons.forEach((button, i) => {
    const free = isFree(day, slots[i]);
    button.classList.toggle('taken', !free);
    button.setAttribute('aria-label', `${formatTime(slots[i])}, ${free ? 'free' : 'full'}`);
    button.setAttribute('aria-pressed', slots[i] === time);
  });
  document.getElementById('answer').textContent = time === null ? 'Choose a time.' : answer(day, time);
}

for (const button of days) button.addEventListener('click', () => { day = button.dataset.day; update(); });
box.append(...buttons);
update();

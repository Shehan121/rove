// A text field that suggests airports. Works with a mouse, touch, the keyboard and a screen reader.
import { findAirport, searchAirports, label } from './airports.js';

const countries = new Intl.DisplayNames(['en'], { type: 'region' });
export const countryName = (code) => { try { return countries.of(code); } catch { return code; } };

export function airportField(input, getAirports, onPick) {
  const list = document.createElement('ul');
  list.className = 'suggest';
  list.id = `${input.id}-list`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Airports');
  list.hidden = true;
  input.after(list);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');

  let found = [];
  let active = -1;
  const close = () => { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const pick = (airport) => { input.value = label(airport); close(); onPick(airport); };
  const mark = (index) => {
    active = index;
    [...list.children].forEach((item, i) => item.setAttribute('aria-selected', String(i === active)));
    if (active < 0) input.removeAttribute('aria-activedescendant');
    else input.setAttribute('aria-activedescendant', list.children[active].id);
  };
  const open = () => {
    found = searchAirports(input.value, getAirports());
    list.replaceChildren(...found.map((airport, i) => {
      const item = document.createElement('li');
      const code = document.createElement('b');
      const text = document.createElement('span');
      const place = document.createElement('small');
      code.textContent = airport.code;
      text.textContent = airport.city;
      place.textContent = countryName(airport.country);
      text.append(place);
      item.append(code, text);
      item.id = `${list.id}-${i}`;
      item.setAttribute('role', 'option');
      item.addEventListener('pointerdown', (event) => event.preventDefault()); // keeps focus in the field
      item.addEventListener('click', () => pick(airport));
      return item;
    }));
    list.hidden = !found.length;
    input.setAttribute('aria-expanded', String(!!found.length));
    mark(-1);
  };

  input.addEventListener('focus', () => input.select());
  // The field keeps focus after a pick, so clicking a finished answer selects it again, ready to be replaced.
  input.addEventListener('click', () => {
    const known = findAirport(input.value, getAirports());
    if (known && label(known) === input.value && input.selectionStart === input.selectionEnd) input.select();
  });
  input.addEventListener('input', open);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) open();
      if (found.length) mark(event.key === 'ArrowDown' ? (active + 1) % found.length : (active <= 0 ? found.length : active) - 1);
    } else if (event.key === 'Enter' && !list.hidden && active >= 0) {
      event.preventDefault();
      pick(found[active]);
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      close();
    }
  });
}

// A button that opens a small calendar. The chosen day is the button's value.
import { addDays } from './request.js';
import { addMonths, clampDay, longDay, monthName, shortDay, weekday, weeksOf } from './calendar.js';

const make = (tag, className = '', words = '') => Object.assign(document.createElement(tag), { className, textContent: words });

export function dateField(button, onPick) {
  let min = '', max = '', now = '';
  let at = ''; // the day the keyboard is on; its month is the one shown

  const box = make('div', 'calendar');
  box.hidden = true;
  box.id = `${button.id}-calendar`;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Choose the day you arrive');
  const arrow = (sign, name, step) => {
    const node = make('button', '', sign);
    node.type = 'button';
    node.setAttribute('aria-label', name);
    node.addEventListener('click', () => { at = clampDay(addMonths(at, step), min, max); draw(); });
    return node;
  };
  const back = arrow('←', 'Previous month', -1), next = arrow('→', 'Next month', 1);
  const title = make('p', 'calendar-title');
  title.setAttribute('aria-live', 'polite');
  const head = make('div', 'calendar-head');
  head.append(back, title, next);
  const table = make('table');
  table.setAttribute('role', 'grid');
  box.append(head, table);
  button.after(box);
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', box.id);

  function draw() {
    title.textContent = monthName(at);
    table.setAttribute('aria-label', monthName(at));
    // Not `disabled`: that would drop the keyboard focus when the last month is reached.
    back.setAttribute('aria-disabled', String(at.slice(0, 7) <= min.slice(0, 7)));
    next.setAttribute('aria-disabled', String(at.slice(0, 7) >= max.slice(0, 7)));
    const names = make('tr');
    for (const [short, long] of [['Mo', 'Monday'], ['Tu', 'Tuesday'], ['We', 'Wednesday'], ['Th', 'Thursday'], ['Fr', 'Friday'], ['Sa', 'Saturday'], ['Su', 'Sunday']]) {
      const cell = make('th', '', short);
      cell.scope = 'col';
      cell.abbr = long;
      names.append(cell);
    }
    const rows = weeksOf(at).map((week) => {
      const row = make('tr');
      row.append(...week.map((day) => {
        const cell = make('td');
        if (!day) return cell;
        const open = day >= min && day <= max;
        const node = make('button', open ? '' : 'off', String(Number(day.slice(8))));
        node.type = 'button';
        node.disabled = !open;
        node.dataset.day = day;
        node.tabIndex = day === at ? 0 : -1;
        node.setAttribute('aria-label', longDay(day) + (day === now ? ', today' : ''));
        if (day === now) node.setAttribute('aria-current', 'date');
        cell.setAttribute('aria-selected', String(day === button.value));
        cell.append(node);
        return cell;
      }));
      return row;
    });
    table.replaceChildren(names, ...rows);
  }
  const focusDay = () => table.querySelector(`[data-day="${at}"]`)?.focus({ preventScroll: true });

  function open() {
    at = clampDay(button.value || min, min, max);
    draw();
    box.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    box.scrollIntoView({ block: 'nearest' });
    focusDay();
  }
  function close(refocus = true) {
    if (box.hidden) return;
    box.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus({ preventScroll: true });
  }
  function set(day) {
    button.value = day;
    button.textContent = day ? shortDay(day) : 'Pick a day';
  }

  button.addEventListener('click', () => (box.hidden ? open() : close()));
  table.addEventListener('click', (event) => {
    const day = event.target.closest('button')?.dataset.day;
    if (!day) return;
    set(day);
    close();
    onPick(day);
  });
  table.addEventListener('keydown', (event) => {
    const moves = {
      ArrowLeft: () => addDays(at, -1), ArrowRight: () => addDays(at, 1), ArrowUp: () => addDays(at, -7), ArrowDown: () => addDays(at, 7),
      Home: () => addDays(at, -weekday(at)), End: () => addDays(at, 6 - weekday(at)), PageUp: () => addMonths(at, -1), PageDown: () => addMonths(at, 1),
    };
    if (!moves[event.key]) return;
    event.preventDefault();
    at = clampDay(moves[event.key](), min, max);
    draw();
    focusDay();
  });
  box.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
  // Safari doesn't focus a clicked button, so outside clicks are watched as well as focus.
  document.addEventListener('pointerdown', (event) => { if (!box.contains(event.target) && !event.target.closest(`#${button.id}, [for="${button.id}"]`)) close(false); });
  for (const node of [box, button]) node.addEventListener('focusout', ({ relatedTarget: to }) => { if (to && to !== button && !box.contains(to)) close(false); });

  return { set, range(today, first, last) { now = today; min = first; max = last; } };
}

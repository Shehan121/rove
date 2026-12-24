// Draws the itinerary as a ticket the visitor can read, print or save as a PDF.
import { createDots } from './dots.js';

const el = (tag, className, ...children) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
};
const euro = (n) => (n ? `€${n}` : 'Free');

export function showTicket(dialog, itinerary) {
  const mark = el('div', 'ticket-mark');
  mark.setAttribute('aria-hidden', 'true');
  createDots(mark, 'ROVE');
  const title = el('h2', '', `${itinerary.from} to ${itinerary.to}`);
  title.id = 'ticket-title';

  const rows = itinerary.rows.map((r) => {
    const when = el('p', 'when', el('b', '', r.time), ` ${r.day}`);
    const row = el('li', '', el('span', 'kind', r.kind), el('p', 'name', r.name), el('span', 'price', euro(r.price)), when, el('p', 'trust', r.trust));
    if (r.was) row.append(el('p', 'moved', `Moved from ${r.was.time}${r.was.day === r.day ? '' : `, ${r.was.day}`}${r.note ? `. ${r.note}` : ''}${r.extra ? `, €${r.extra} extra` : ''}`));
    return row;
  });

  const sums = el('dl', 'sums');
  const line = (name, value) => sums.append(el('div', '', el('dt', '', name), el('dd', '', value)));
  if (itinerary.extra) { line('Booked', euro(itinerary.booked)); line('Added by the delay', euro(itinerary.extra)); }
  line('Total', euro(itinerary.total));

  const print = el('button', 'main', 'Print or save as PDF');
  const close = el('button', '', 'Close');
  print.type = close.type = 'button';
  print.addEventListener('click', () => window.print());
  close.addEventListener('click', () => dialog.close());

  dialog.replaceChildren(
    el('header', '', mark, el('p', 'day', itinerary.day)), title,
    el('ol', '', ...rows), sums,
    el('p', 'fine', 'Demo itinerary with fictional companies. It isn’t valid for travel.'),
    el('div', 'actions', print, close),
  );
  dialog.showModal();
  dialog.scrollTop = 0;
}

// Calendar maths. No page code here, so it can be tested alone. Days are text such as 2027-01-07.
import { addDays } from './request.js';

const utc = (day) => new Date(`${day}T00:00:00Z`);
const text = (options) => { const format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }); return (day) => format.format(utc(day)).replace(',', ''); };

export const monthName = text({ month: 'long', year: 'numeric' });
export const shortDay = text({ weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
export const longDay = text({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Monday is 0. */
export const weekday = (day) => (utc(day).getUTCDay() + 6) % 7;
export const clampDay = (day, min, max) => (day < min ? min : day > max ? max : day);

/** Moves by whole months and stays in the month: 31 January plus one is 28 February. */
export function addMonths(day, count) {
  const [year, month, date] = day.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1 + count, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return addDays(first.toISOString().slice(0, 10), Math.min(date, last) - 1);
}

/** The weeks of a day's month, Monday first, with null where another month's days would be. */
export function weeksOf(day) {
  const month = day.slice(0, 7);
  const first = `${month}-01`;
  const cells = Array(weekday(first)).fill(null);
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

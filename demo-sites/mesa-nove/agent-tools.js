// What Mesa Nove shares with visitors' AI agents. Facts only: no page code, nothing about a visitor, and nothing is booked.
import { answer, formatTime, isFree, slots } from './tables.js';

export const RESTAURANT = {
  fictional_demo: true, name: 'Mesa Nove', booking_price_eur: 0, first_seating: formatTime(slots[0]), last_seating: formatTime(slots.at(-1)),
  refund: 'Cancel any time, no deposit', asks_for: ['name', 'phone'],
};

export function checkTable({ day, time }) {
  const [, hours, minutes] = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time) ?? [];
  if (!hours) return { ok: false, field: 'time', reason: 'Send the time as HH:MM, such as 20:30.' };
  const wanted = Number(hours) * 60 + Number(minutes);
  // Tables start every quarter of an hour, so any other time has no table of its own.
  return { ok: true, fictional_demo: true, day, time, free: isFree(day, wanted), answer: answer(day, wanted), free_times: slots.filter((slot) => isFree(day, slot)).map(formatTime) };
}

export const READS = [
  {
    name: 'check_table',
    description: 'Says whether a table is free at one time tonight or tomorrow, and lists every free time that evening. Reserves nothing.',
    effect: 'read',
    inputSchema: { type: 'object', properties: {
      day: { type: 'string', enum: ['tonight', 'tomorrow'], description: 'Which evening.' },
      time: { type: 'string', maxLength: 5, description: 'The time in Lisbon as HH:MM, such as 20:30.' },
    }, required: ['day', 'time'], additionalProperties: false },
    execute: checkTable,
  },
  {
    name: 'get_restaurant',
    description: 'Returns the first and last seating, what a booking costs, cancellation terms and the details asked for. Reserves nothing.',
    effect: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: () => ({ ok: true, ...RESTAURANT }),
  },
];

// Asks the demo sites whether a new time is free. The restaurant's own table list answers, so the site and the backend agree.
import { isFree, slots } from '../demo-sites/mesa-nove/tables.js';

const DAY = 1440;
const table = (time) => (time < DAY ? isFree('tonight', time) : isFree('tomorrow', time - DAY));

/** The wanted dinner time, or the next free table that evening or the evening after. Null when there is none. */
export function findTable(wanted, free = table) {
  const evenings = [...slots, ...slots.map((slot) => slot + DAY)];
  return [wanted, ...evenings.filter((time) => time > wanted)].find(free) ?? null;
}

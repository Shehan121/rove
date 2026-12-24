// Which tables are free. No page code here, so it can be tested alone.
// Times are minutes after midnight, as in docs/api.md.
export const OPENS = 1140; // 19:00
export const LAST_SEATING = 1320; // 22:00
export const STEP = 15;
const TAKEN = { tonight: [1170, 1185, 1275], tomorrow: [1140, 1200] };

export const formatTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const slots = Array.from({ length: (LAST_SEATING - OPENS) / STEP + 1 }, (_, i) => OPENS + i * STEP);
export const isFree = (day, time) => slots.includes(time) && day in TAKEN && !TAKEN[day].includes(time);

/** The answer in words, with the next free time when this one is taken. */
export function answer(day, time) {
  const when = `at ${formatTime(time)} ${day}`;
  if (isFree(day, time)) return `Yes, there is a table ${when}.`;
  if (time > LAST_SEATING) return 'No, the last seating is at 22:00.';
  const next = slots.find((slot) => slot > time && isFree(day, slot));
  return `No, we’re full ${when}.${next ? ` The next free table is at ${formatTime(next)}.` : ''}`;
}

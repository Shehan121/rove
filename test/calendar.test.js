import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, clampDay, monthName, shortDay, weekday, weeksOf } from '../js/calendar.js';

test('weeks start on Monday and hold every day once', () => {
  const weeks = weeksOf('2027-01-07');
  assert.deepEqual(weeks[0], [null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.equal(weeks.flat().filter(Boolean).length, 31);
  assert.equal(weeksOf('2027-02-14').length, 4, 'February 2027 fits four weeks exactly');
  assert.equal(weeksOf('2028-02-01').flat().filter(Boolean).at(-1), '2028-02-29');
  assert.equal(weeksOf('2026-12-24').flat().filter(Boolean).at(-1), '2026-12-31');
});
test('moving by months stays inside the month', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2027-01-15', -1), '2026-12-15');
  assert.equal(addMonths('2026-12-31', 2), '2027-02-28');
});
test('days are named and limited', () => {
  assert.equal(weekday('2027-01-07'), 3);
  assert.equal(shortDay('2027-01-07'), 'Thu 7 January 2027');
  assert.equal(monthName('2027-01-07'), 'January 2027');
  assert.equal(clampDay('2026-01-01', '2026-12-25', '2027-11-19'), '2026-12-25');
  assert.equal(clampDay('2028-01-01', '2026-12-25', '2027-11-19'), '2027-11-19');
});

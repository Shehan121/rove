// Turns the trip, the trust reports and an approved repair into one itinerary. No page code here.
import { formatTime, isNextDay } from './trip.js';
import { addDays, formatDay } from './request.js';

const VERDICTS = { clear: 'Clear', caution: 'Caution' };

export function buildItinerary({ request, trip, choices, plan = null }) {
  const when = (minutes) => ({ time: formatTime(minutes), day: formatDay(addDays(request.day, isNextDay(minutes) ? 1 : 0)) });
  const rows = trip.stops.map((stop) => {
    const { site, report } = choices.find((c) => c.site.id === stop.id);
    const fix = plan?.fixes.find((f) => f.id === stop.id);
    const time = stop.id === 'flight' && plan ? plan.landing : fix ? fix.time : stop.time;
    return {
      id: stop.id, kind: stop.kind, name: site.name, ...when(time),
      was: time === stop.time ? null : when(stop.time),
      price: site.quote, extra: fix?.cost ?? 0, note: fix?.note ?? '',
      trust: `${VERDICTS[report.verdict]}, ${report.passed} of ${report.checks.length} checks passed`,
    };
  });
  const booked = rows.reduce((sum, r) => sum + r.price, 0);
  const extra = rows.reduce((sum, r) => sum + r.extra, 0);
  return { from: request.from, to: request.to, day: formatDay(request.day), rows, booked, extra, total: booked + extra };
}

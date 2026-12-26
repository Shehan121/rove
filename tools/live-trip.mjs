// Makes one whole trip on a backend, the way the page does, and throws at the first step that goes wrong. tools/check-live.mjs runs it.
// Nothing real is booked, and the backend forgets the trip after a day.
import { startJourney } from '../js/journey.js';
import { addDays, today } from '../js/request.js';

const DELAY = 180;
const need = (truth, problem) => { if (!truth) throw new Error(problem); };

/** Each step gets what the earlier ones found, and returns what it adds. The name is what the message shows when it fails. */
const steps = {
  'start a trip': async (_, backend, options) => {
    const journey = await startJourney({ from: 'New York', to: 'Lisbon', day: addDays(today(), 14), budget: 600 }, backend, options);
    need(!journey.sample, 'the backend didn’t answer, so visitors get sample data');
    return { journey };
  },
  'check the sites': async ({ journey }) => {
    const checked = await journey.check();
    const silent = checked.choices.flatMap((c) => c.stopped).filter((s) => s.report.verdict === 'unchecked').map((s) => s.site.name);
    need(!silent.length, `${silent.join(', ')} couldn’t be read`);
    const empty = checked.choices.find((c) => !c.site);
    need(!empty, `every ${empty?.stopped[0]?.site.kind.toLowerCase()} was stopped`);
    const hotel = checked.choices.find((c) => c.site.id === 'hotel');
    need(hotel?.stopped.some((s) => s.site.name === 'Azul Palace' && s.report.verdict === 'stop'), 'Azul Palace wasn’t stopped');
    need(hotel.site.name === 'Casa Alba', `${hotel.site.name} was chosen, not Casa Alba`);
    return { checked };
  },
  'book it': async ({ journey, checked }) => {
    const { status, total } = await journey.book(checked);
    need(status === 'booked' && total === checked.total, `expected a booking for €${checked.total}, got ${status} for €${total}`);
  },
  'delay the flight': async ({ journey }) => {
    const { landing } = await journey.delay(DELAY);
    const planned = journey.stops.find((stop) => stop.id === 'flight').time;
    need(landing === planned + DELAY, `it lands ${landing - planned} minutes late, not ${DELAY}`);
  },
  'make a repair plan': async ({ journey }) => {
    const plan = await journey.plan();
    const fixed = plan.fixes.map((fix) => fix.id).join();
    need(fixed === 'transfer,hotel,dinner', `it changes ${fixed || 'nothing'}, not the transfer, hotel and dinner`);
    return { plan };
  },
  'approve the plan': async ({ journey, plan }) => {
    const { status } = await journey.approve(plan);
    need(status === 'repaired', `the trip is ${status}, not repaired`);
  },
};

export async function makeTrip(backend, options) {
  const found = {};
  for (const [name, step] of Object.entries(steps)) {
    try { Object.assign(found, await step(found, backend, options)); } catch (problem) {
      throw new Error(`couldn’t ${name}: ${problem.message}`, { cause: problem });
    }
  }
}

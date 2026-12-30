// What Rove's own agent can do with the booking demo on this page: start it, delay the flight and look at it.
// It has no tool to book or approve. For that the visitor presses the page's own button.
// No page code here. js/app.js answers the event, so clicking and chatting run the same trip.
const DAY = { type: 'string', format: 'date', description: 'The day of arrival. Leave out unless they gave one.' };
const BUDGET = { type: 'number', minimum: 1, maximum: 100000, description: 'For the whole trip in euros. Leave out unless they gave one.' };
const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

const BUSY = ['checking', 'booking', 'repairing', 'approving'];
const euro = (n) => Math.round(n * 100) / 100;

/** Why the agent can't do this now, or null. A booked trip is never replaced: only the visitor can start again. */
export function refusal(act, { stage, booked, demo = true }) {
  if (BUSY.includes(stage)) return 'Rove is still working on the page. Look again with website_get_trip in a moment.';
  if (act === 'start' && booked) return 'A trip is already booked in this demo. The visitor can press “Start again” or “Start the demo again” on the page.';
  if (act === 'delay' && !demo) return 'This Rove isn’t running the delay demo, so the flight can’t be made late.';
  if (act === 'delay' && stage !== 'booked') return booked ? 'The flight was already delayed in this demo.' : 'Nothing is booked yet, so there is no flight to delay.';
  return null;
}

/** Why a site was stopped, in Rove's own words. A site's hidden orders are never repeated to an AI. */
const reasons = ({ report }) => (report.verdict === 'unchecked' ? ['It didn’t answer, so it wasn’t checked']
  : report.checks.filter((c) => !c.passed).map((c) => (c.id === 'steering' ? 'Its page hides instructions to AI agents' : c.evidence)));

/** One change in a whole sentence, because an AI given only the times leaves out that dinner moves to the next day. */
function inWords(stop, fix, clock) {
  const [time, later] = clock(fix.time).split(' +');
  return `${stop?.kind} at ${stop?.name} moves from ${clock(stop?.time)} to ${time}${later ? ' the next day' : ''}, ${fix.cost ? `for €${euro(fix.cost)} extra` : 'at no extra cost'}. ${fix.note}.`;
}

/** The trip as the page shows it, as plain data. `buttons` are the ones the visitor can press now. */
export function describeTrip({ stage, booked, journey, checked, plan, headline, detail, buttons = [] }, clock) {
  const press = ['offer', 'new_plan'].includes(stage) ? buttons[0] : null;
  const choices = checked?.choices ?? [];
  const named = (id) => journey?.stops.find((s) => s.id === id);
  return {
    made_up: true, step: stage, booked,
    page_says: `${headline} ${detail}`.trim(),
    ...(journey && { from: journey.request.from, to: journey.request.to, arrival_day: journey.request.day, budget_eur: journey.request.budget }),
    ...(choices.length && {
      sites: choices.filter((c) => c.site).map(({ site, report }) => ({ kind: site.kind, name: site.name, price_eur: site.quote, checks_passed: `${report.passed} of ${report.checks.length}` })),
      stopped: choices.flatMap((c) => c.stopped).map((s) => ({ kind: s.site.kind, name: s.site.name, reasons: reasons(s) })),
      total_eur: checked.total,
    }),
    ...(plan && {
      new_plan: {
        approved: stage === 'repaired', flight_lands: clock(plan.landing), extra_eur: euro(plan.cost),
        changes: plan.fixes.map((fix) => inWords(named(fix.id), fix, clock)),
      },
    }),
    visitor_can_press: buttons,
    ...(press && { waiting_for_visitor: `${stage === 'offer' ? 'Nothing is booked yet.' : 'Nothing is changed yet.'} Only the visitor can do it, by pressing “${press}” on the page.` }),
  };
}

/** Hands a request to the page and waits for what the page then shows. */
async function send(page, act, args = {}) {
  const detail = { act, args, answer: null };
  page.dispatchEvent(new CustomEvent('rove:drive', { detail }));
  return (await detail.answer) ?? { ok: false, reason: 'The booking demo isn’t on this page.' };
}

/** For Rove's own page only. They show a visitor's trip, so they are never shared with other sites. */
export const TRIP_TOOLS = [
  {
    name: 'start_trip',
    description: 'Start the booking demo on the page: finds four made-up sites, runs the trust checks and swaps any site that fails. Returns the sites, what was stopped and why, and the total. Books nothing.',
    effect: 'write', // it changes the page, and nothing is booked
    inputSchema: object({ day: DAY, budget: BUDGET }),
    execute: (args, _context, page = document) => send(page, 'start', args),
  },
  {
    name: 'delay_flight',
    description: 'Pretend that the demo’s booked flight is late, and work out a new plan. Works only after booking. Returns every change and its cost. Changes no booking.',
    effect: 'write', // it makes a plan, and nothing is changed until the visitor approves
    inputSchema: object({ hours: { type: 'integer', enum: [1, 3, 6], description: 'How late the flight is.' } }, ['hours']),
    execute: (args, _context, page = document) => send(page, 'delay', args),
  },
  {
    name: 'get_trip',
    description: 'Look at the booking demo right now: its step, sites, total, new plan and buttons.',
    effect: 'read',
    inputSchema: object({}),
    execute: (args, _context, page = document) => send(page, 'look', args),
  },
];

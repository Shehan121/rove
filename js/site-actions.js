// The actions Rove's own agent can use on this page. agent-manifest.json names this file.
// Every tool is sent to the AI with every message, and free AI accounts allow few words a minute. So the page leaves out
// plan_trip and compare_places: show_trip and show_debate do the same and more. Other sites' agents get those two instead.
import { COMPARE_INPUT, READS, TRIP_INPUT, layOutTrip, readOptions, readPlaces, report } from './agenttools.js';
import { debate } from './huddle.js';
import { TRIP_TOOLS } from './triptools.js';

/** Decides with the same rules as compare_places, then asks the page to play it. The answer doesn't wait for the show. */
export function showDebate(args, page = document) {
  const { places, reason } = readPlaces(args.places);
  if (reason) return { ok: false, reason };
  const options = readOptions(args);
  const result = debate(places, options);
  page.getElementById('huddle')?.dispatchEvent(new CustomEvent('rove:debate', { detail: { places, options } }));
  return { ...report(result, places), playing_on_page: true };
}

/** Checks a trip like plan_trip, then draws its route on the globe. */
export async function showTrip(args, page = document, world) {
  const { answer, route } = await layOutTrip(args, world);
  if (!route) return answer;
  page.dispatchEvent(new CustomEvent('rove:trip', { detail: route }));
  return { ...answer, shown_on_globe: true };
}

export function registerActions(actions) {
  actions.register({
    name: 'show_trip',
    description: `${READS.find((r) => r.name === 'plan_trip').description} Also draws the route on the page’s globe.`,
    effect: 'write', // it only changes the picture
    inputSchema: TRIP_INPUT,
    execute: (args) => showTrip(args),
  });
  actions.register({
    name: 'show_debate',
    description: `${READS.find((r) => r.name === 'compare_places').description} Also plays the debate on the page.`,
    effect: 'write', // it only changes the picture, and the page has a button to undo it
    inputSchema: COMPARE_INPUT,
    execute: (args) => showDebate(args),
  });
  for (const tool of [...TRIP_TOOLS, ...READS.filter((r) => !['plan_trip', 'compare_places'].includes(r.name))]) actions.register(tool);
}

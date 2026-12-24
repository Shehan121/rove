// The actions Rove's own agent can use on this page. agent-manifest.json names this file.
import { COMPARE_INPUT, READS, readOptions, readPlaces, report } from './agenttools.js';
import { debate } from './huddle.js';

/** Decides with the same rules as compare_places, then asks the page to play it. The answer doesn't wait for the show. */
export function showDebate(args, page = document) {
  const { places, reason } = readPlaces(args.places);
  if (reason) return { ok: false, reason };
  const options = readOptions(args);
  const result = debate(places, options);
  page.getElementById('huddle')?.dispatchEvent(new CustomEvent('rove:debate', { detail: { places, options } }));
  return { ...report(result, places), playing_on_page: true };
}

export function registerActions(actions) {
  actions.register({
    name: 'show_debate',
    description: 'Compare one to four places exactly like website_compare_places, and also play the debate on Rove’s page, replacing the hotels shown there. Returns the same result. Books nothing.',
    effect: 'write', // it only changes the picture, and the page has a button to undo it
    inputSchema: COMPARE_INPUT,
    execute: (args) => showDebate(args),
  });
  for (const read of READS) actions.register(read);
}

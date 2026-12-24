// Shows the flight's current arrival time. The address ends in #flt_… when Rove opens it for one visitor's trip,
// and the part after # is never sent to a server. Without it, the page shows the planned time.
import { ask, backendFor } from './offer.js';
import { createWatch, describe } from './arrival.js';

const $ = (id) => document.getElementById(id);
const backend = backendFor(location.hostname, document.documentElement.dataset.backend);

function show(flight) {
  const { planned, landing, nextDay, status } = describe(flight);
  $('planned').textContent = planned;
  $('landing').textContent = landing;
  $('next-day').textContent = nextDay;
  $('flight-status').textContent = status;
}

let check = () => {};
function open() {
  const ref = location.hash.slice(1);
  check = /^flt_\w+$/.test(ref) && backend ? createWatch({ get: () => ask(`${backend}/flights/${ref}`), show }) : () => {};
  show(null);
  check();
}

const whenVisible = () => { if (!document.hidden) check(); };
addEventListener('hashchange', open);
document.addEventListener('visibilitychange', whenVisible);
setInterval(whenVisible, 30_000);
open();

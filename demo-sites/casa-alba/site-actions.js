// What this site's own agent can do. It gets the same reads as everyone else. Keep it the same in every folder.
import { READS } from './agent-tools.js';

export function registerActions(actions) {
  for (const read of READS) actions.register(read);
}

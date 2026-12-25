// What other sites' agents may use, loaded in a hidden frame on this site's address. Keep it the same in every folder.
// These only read public facts, so any site may call them.
import { READS } from '../agent-tools.js';

export function registerActions(actions) {
  for (const read of READS) actions.register({ ...read, availability: 'bridge', callerOrigins: ['*'] });
}

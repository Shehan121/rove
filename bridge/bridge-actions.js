// What other sites' agents may use, loaded in a hidden frame on Rove's address.
// These only do sums on what they are given and read nothing about a visitor, so any site may call them.
import { READS } from '../js/agenttools.js';

export function registerActions(actions) {
  for (const read of READS) actions.register({ ...read, availability: 'bridge', callerOrigins: ['*'] });
}

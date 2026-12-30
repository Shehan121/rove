// Keeps the chat going when an AI service is at its limit for the minute, or sends an empty answer.
// It repeats only the one question to the AI, never a tool, so nothing on the page happens twice. No page code here.
const LONGEST = 45; // seconds. A whole message may take 90, and a longer wait is better left to the visitor

/** The seconds an AI service asks us to wait, such as "try again in 1m2.5s". Null when it doesn't say. */
export function askedWait(text = '') {
  const [, h = 0, m = 0, s = 0, ms = 0] = text.match(/(?:try again|retry) in (?=\d)(?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?(?:([\d.]+)ms)?/i) ?? [];
  const seconds = h * 3600 + m * 60 + Number(s) + ms / 1000;
  return seconds > 0 ? seconds : null;
}

/** Waits, and gives up at once when the message is stopped or has run out of time. */
const pause = (seconds, signal) => new Promise((resolve, reject) => {
  const stop = () => { clearTimeout(timer); reject(signal.reason); };
  const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, seconds * 1000);
  if (signal?.aborted) stop();
  else signal?.addEventListener('abort', stop, { once: true });
});

/** Changes `llm.chat`, the runtime's one way to ask the AI. `waiting` hears the seconds before a wait, and 0 after it. */
export function keepSteady(llm, { waiting = () => {}, sleep = pause } = {}) {
  const chat = llm.chat.bind(llm);
  llm.chat = async (request) => {
    let left = LONGEST, empty = false;
    for (;;) {
      let result;
      try {
        result = await chat(request);
      } catch (error) {
        const asked = error.status === 429 ? askedWait(error.body) : null, seconds = Math.ceil(asked) + 1; // a little spare
        if (asked === null || seconds > left) throw error;
        left -= seconds;
        waiting(seconds);
        try { await sleep(seconds, request.signal); } finally { waiting(0); }
        continue;
      }
      if (result.content.trim() || result.toolCalls.length) return result;
      console.warn(`The AI sent an empty answer. It gave this reason for stopping: ${result.finishReason ?? 'none'}`);
      if (empty) throw new Error('The AI sent an empty answer twice. Please send your message again.');
      empty = true;
    }
  };
}

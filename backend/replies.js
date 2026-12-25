// Replies that more than one request uses, in the shapes docs/api.md describes.

/** Every error has this shape. The page acts on `code` and may show `message`. */
export const failure = (status, code, message, extra) => ({ status, body: { error: { code, message, ...extra } } });

export const noTrip = () => failure(404, 'not_found', 'This trip has ended. Please start again.');
export const wrongStep = (message) => failure(409, 'wrong_step', message);

/** A moment as text, such as 2026-12-28T14:10:00Z. */
export const moment = (ms) => new Date(ms).toISOString().replace(/\.\d+/, '');

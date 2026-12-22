// The singer's own AI choir behind a flight watched again (docs/fly-replay-plan.md, step 5): the parts they didn't sing, made in a voice like
// theirs by "Hear yourself as an AI choir" (own-choir.js), under its own terms, minutes and check. Here: which of their choirs fits a
// flight, what can be offered when none does, and the way back to the flight once one is ready. The switch is components/flight-choir.js.

import { local } from './storage.js';
import { isOpen } from './own-choir-state.js';

/** The key a choir is made in for a flight's: the same notes, in the octave nearest the written one, so one choir does for a low voice and a high. */
export const choirKey = (shift) => ((((shift + 6) % 12) + 12) % 12) - 6;

const fits = (request, template, shift) => request.templateId === template.id && request.version === template.version && (request.keyShift ?? 0) - shift === 12 * Math.round(((request.keyShift ?? 0) - shift) / 12);

/**
 * What the switch can do for a flight of `template` in the key `shift`, from what the account says (ownChoir.show's `data`):
 * `ready` (its `request`), `making` (the same, still on its way), `busy` (another song is being made, and it's one at a time), `make` (from
 * their saved voice, `minutes` of the `left` they have), or `start` (a voice to be made first, or something only the choir's own page can say).
 */
export function choirOffer(data, { template, shift, minutes, agreed = true }) {
    const requests = data?.requests ?? [];
    const ready = requests.find((request) => request.status === 'ready' && request.parts?.length && fits(request, template, shift));
    if (ready) return { state: 'ready', request: ready };
    const open = requests.find(isOpen);
    if (open) return { state: fits(open, template, shift) ? 'making' : 'busy', request: open };
    const quota = data?.quota;
    const left = Math.floor(quota?.minutesLeft ?? 0);
    if (data?.voice && agreed && !data.checkNeeded && quota?.unit === 'minutes' && quota.minutesLeft >= minutes) return { state: 'make', minutes: Math.max(1, Math.round(minutes)), left };
    return { state: 'start' };
}

/** A choir's voices behind the singer, as soundtrack() takes them (flight-replay.js): every part but `sung`, the one the singer has. */
export const behindThem = (voices, sung) => voices.filter(({ partKey }) => partKey !== sung).map(({ samples, sampleRate, offsetSeconds }) => ({ samples, sampleRate, at: offsetSeconds, choir: true }));

// Which flight a choir was asked for from, on this device: `{ [request]: the take's part }`, so its notice opens that flight.
const FLOWN = 'stackapella.flightChoirs';
const MOST = 12;
function flights() {
    try {
        return JSON.parse(local.get(FLOWN)) ?? {};
    } catch (error) {
        console.warn('The flights waiting for a choir could not be read', error);
        return {};
    }
}

export function choirAskedFrom(requestId, partId) {
    local.set(FLOWN, JSON.stringify(Object.fromEntries([...Object.entries(flights()).filter(([id]) => id !== requestId), [requestId, partId]].slice(-MOST))));
}

/** Where a ready choir (its request) is heard with the flight it was made for, or null. */
export const flightOfChoir = ({ id, templateId }) => (flights()[id] ? `/fly-the-song?flown=${encodeURIComponent(flights()[id])}&choir=${encodeURIComponent(templateId)}` : null);

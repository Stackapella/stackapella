// The singer's own AI choir behind a flight (docs/fly-replay-plan.md, step 5; docs/kite-game-plan.md, "A choir of you"): the parts they didn't sing,
// made in a voice like theirs by "Hear yourself as an AI choir" (own-choir.js), under its own terms, minutes and check. Here: which of their choirs
// fits a flight, what the end card says of one (offered, being made, ready, or not made), and the way back to the flight once one is ready. The
// screens are components/flight-choir.js; whether a flight can be the recording it's made from, and the asking, flight-voice.js.

import { local } from './storage.js';
import { isOpen } from './own-choir-state.js';

/** The key a choir is made in for a flight's: the same notes, in the octave nearest the written one, so one choir does for a low voice and a high. */
export const choirKey = (shift) => ((((shift + 6) % 12) + 12) % 12) - 6;

const fits = (request, template, shift) => request.templateId === template.id && request.version === template.version && (request.keyShift ?? 0) - shift === 12 * Math.round(((request.keyShift ?? 0) - shift) / 12);

/** The choir that fits a flight of `template` in the key `shift`, ready to be heard with it, or null. */
export const choirReady = (data, { template, shift }) => (data?.requests ?? []).find((request) => request.status === 'ready' && request.parts?.length && fits(request, template, shift)) ?? null;

/**
 * What can be offered: null, or `{ from, free, unit, minutes, left }`. `from` is 'voice' (the one they saved: Plus, any song and part) or 'flight' (`usable`:
 * this one passed flight-voice.js's check). Nothing is offered that the server would refuse: the free one is only ever the song just sung, `minutes` is
 * what it costs of the `left` they have, and `able` is false where a check it needs can't be shown or the song is too long.
 */
export function choirOffer(data, { minutes, usable = false, able = true }) {
    const quota = data?.quota;
    if (!quota || !able || quota.todayLeft === 0) return null;
    const { plus, unit } = quota;
    const left = Math.floor((plus ? (unit === 'minutes' ? quota.minutesLeft : quota.monthLeft) : quota.freeLeft) ?? 0);
    if (plus && unit === 'minutes' ? !(quota.minutesLeft >= minutes) : left < 1) return null;
    const from = plus && data.voice ? 'voice' : usable ? 'flight' : null;
    return from && { from, free: !plus, unit, minutes: Math.max(1, Math.round(minutes)), left };
}

const NOTHING = { state: 'none' };
/**
 * The end card's row for a flight: `none`; `offer` (with choirOffer's); `making` and `ready` (the `request`; `here`: it's for this flight, else for another
 * one flown on this device); or `failed`, with an `offer` when this flight can be tried. One heard already says nothing: Watch has it. A choir begun
 * elsewhere for another song is that page's to say.
 */
export function choirRow(data, flight) {
    if (!data) return NOTHING;
    const requests = data.requests ?? [];
    const asked = flights();
    const here = choirReady(data, flight);
    if (here && !here.seen) return { state: 'ready', request: here, here: true };
    const open = requests.find(isOpen);
    if (open) return asked[open.id] || fits(open, flight.template, flight.shift) ? { state: 'making', request: open } : NOTHING;
    const news = requests.find((request) => !request.seen && asked[request.id] && ['ready', 'failed'].includes(request.status));
    if (news?.status === 'ready') return { state: 'ready', request: news, here: false };
    const offer = here ? null : choirOffer(data, flight);
    if (news) return { state: 'failed', request: news, offer: news.failure === 'clip_unusable' && asked[news.id] === flight.id ? null : offer }; // the same recording would only fail again
    return offer ? { state: 'offer', offer } : NOTHING;
}

/** About how long one takes, in whole minutes, never promised short: four parts of 63 seconds took 91 s, and 40 more when the machine was cold. */
export const choirWait = (minutes) => Math.max(3, Math.ceil(((40 + minutes * 60 * 0.36) / 60) * 1.3));

/** A choir's voices behind the singer, as soundtrack() takes them (flight-replay.js): every part but `sung`, the one the singer has. */
export const behindThem = (voices, sung) => voices.filter(({ partKey }) => partKey !== sung).map(({ samples, sampleRate, offsetSeconds }) => ({ samples, sampleRate, at: offsetSeconds, choir: true }));

/** A ready choir, loaded to be heard behind a flight of `sung`: its voices and their parts' ids. */
export async function choirBehind(request, sung) {
    const { loadChoir } = await import('./own-choir-player.js');
    return { voices: behindThem(await loadChoir(request), sung), parts: request.parts.filter(({ partKey }) => partKey !== sung).map(({ id }) => id) };
}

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

/** Whether a choir was asked for from the flight of this part. */
export const askedFrom = (partId) => Object.values(flights()).includes(partId);

/** The flight a choir was asked for from (its take's part), or null. */
export const flightAskedFor = (requestId) => flights()[requestId] ?? null;

/** Where a ready choir (its request) is heard with the flight it was made for, or null. */
export const flightOfChoir = ({ id, templateId }) => (flights()[id] ? `/fly-the-song?flown=${encodeURIComponent(flights()[id])}&choir=${encodeURIComponent(templateId)}` : null);

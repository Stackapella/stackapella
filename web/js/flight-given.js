// A flight's free video, spent only when the file was given to its singer (saved, or shared), never by one that failed, was stopped or was only looked at
// (Hillel, 2026-12-23; docs/decisions.md). The rule is flightVideoAccess's (stores/plan.js) and the account remembers (flightVideos.claim). Said offline,
// or unanswered, it's kept on this device and said again at the next opening: the video itself never waits for it.

import { api } from './api.js';
import { local } from './storage.js';
import { account } from './stores/account.js';
import { flightVideoAccess } from './stores/plan.js';

const UNSAID = 'stackapella.flightVideoGiven'; // { me, take }, until the account has it

/** What's kept here for this account to be told, or null. */
function unsaid() {
    try {
        const kept = JSON.parse(local.get(UNSAID) ?? 'null');
        return kept?.take && account.me && kept.me === account.me.id ? kept : null;
    } catch (error) {
        console.info('The video given here was unreadable', error?.message ?? error);
        return null;
    }
}

/** 'owned', 'free' or 'locked', as the account has it, or as this device knows it will. */
export function filmAccess(takeId) {
    const video = account.config?.flightVideo ?? null;
    const take = video && !video.take ? unsaid()?.take : null;
    return flightVideoAccess(takeId, take ? { ...video, take } : video);
}

/** The file was saved or shared: the free one is spent on this flight, if it was free. */
export async function filmGiven(takeId) {
    if (!takeId || filmAccess(takeId) !== 'free') return;
    const take = String(takeId).toLowerCase();
    local.set(UNSAID, JSON.stringify({ me: account.me.id, take }));
    account.config = { ...account.config, flightVideo: { ...account.config.flightVideo, take } }; // here at once
    await sayFilmGiven();
}

/** Tells the account what it wasn't told yet. The first take it hears of stays, so this can be late, or twice. */
export async function sayFilmGiven() {
    const kept = unsaid();
    if (!kept) return;
    try {
        const { data } = await api.flightVideos.claim(kept.take);
        if (account.me?.id === kept.me) account.config = { ...account.config, flightVideo: data };
        local.remove(UNSAID);
    } catch (error) {
        console.info('The free video is told of at the next opening', error?.code ?? error);
        if (error?.code === 'validation_failed') local.remove(UNSAID); // never one it takes
    }
}

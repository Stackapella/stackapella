// A flight's free video, spent only when the file was given to its singer (saved, or shared), never by one that failed, was stopped or was only looked at
// (Hillel, 2026-12-23; docs/decisions.md). The rule is flightVideoAccess's (stores/plan.js) and the account remembers (flightVideos.claim). Said offline,
// or unanswered, it's kept on this device and said again at the next opening: the video itself never waits for it.
// A guest saves one too, with no account (Hillel, 2026-12-27): only this device knows, until they have an account, whose free one it then is.

import { ref } from 'vue';
import { api } from './api.js';
import { local } from './storage.js';
import { account, selfHosted } from './stores/account.js';
import { flightVideoAccess } from './stores/plan.js';

const UNSAID = 'stackapella.flightVideoGiven'; // { me, take }, until the account has it
const HERE = 'stackapella.flightVideoHere'; // { take, said }: a guest's, and whether an account has been told

const saves = ref(0); // the device's storage tells nobody it changed: Share, open as the video is saved, looks again by this
function keepHere(kept) {
    local.set(HERE, JSON.stringify(kept));
    saves.value += 1;
}

/** The flight a guest's free video on this device was made of, `{ take, said }`, or null. */
function guests() {
    if (saves.value < 0) return null; // read, so what's computed from it is computed again
    try {
        const kept = JSON.parse(local.get(HERE) ?? 'null');
        return kept?.take ? kept : null;
    } catch (error) {
        console.info('The guest\'s video given here was unreadable', error?.message ?? error);
        return null;
    }
}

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
    if (!account.me) return flightVideoAccess(takeId, { take: guests()?.take ?? null, limit: selfHosted() ? null : 1 });
    const video = account.config?.flightVideo ?? null;
    const take = video && !video.take ? unsaid()?.take : null;
    return flightVideoAccess(takeId, take ? { ...video, take } : video);
}

/** The file was saved or shared: the free one is spent on this flight, if it was free. */
export async function filmGiven(takeId) {
    if (!takeId || filmAccess(takeId) !== 'free') return;
    const take = String(takeId).toLowerCase();
    if (!account.me) return keepHere({ take, said: false });
    local.set(UNSAID, JSON.stringify({ me: account.me.id, take }));
    account.config = { ...account.config, flightVideo: { ...account.config.flightVideo, take } }; // here at once
    await sayFilmGiven();
}

/** The one they had as a guest is their account's free one, if that's still unused: the first account here, once. */
function bringGuests() {
    const kept = guests();
    const video = account.config?.flightVideo;
    if (!kept || kept.said || !account.me || !video || video.limit === null) return;
    keepHere({ ...kept, said: true });
    if (!video.take && !unsaid()) local.set(UNSAID, JSON.stringify({ me: account.me.id, take: kept.take }));
}

/** Tells the account what it wasn't told yet. The first take it hears of stays, so this can be late, or twice. */
export async function sayFilmGiven() {
    bringGuests();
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

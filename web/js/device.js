// What's kept on this device alone, and deleting it (Settings, "Delete everything on this device";
// the Storage page's course voice takes). Then and now keeps a lesson's first take here, never
// synced: `course:<id>` in `audio` (the voice) and in `learning` (its line and trace).

import * as db from './db.js';
import { neverKept } from './recorded-guides.js';
import { local } from './storage.js';

const COURSE = 'course:';
const PREFIX = 'stackapella.'; // every key the app keeps in the browser's storage
const CLEARED = 'stackapella.ownTakesCleared';

/** The course voice takes kept here: their keys and their size. */
export async function courseTakes() {
    const keys = (await db.keys('learning')).filter((key) => typeof key === 'string' && key.startsWith(COURSE));
    const voices = await Promise.all(keys.map((key) => db.get('audio', key).catch(() => null)));
    return { keys, bytes: voices.reduce((sum, voice) => sum + (voice?.byteLength ?? 0), 0) };
}

/** Deletes the course voice takes (Then and now keeps the next one sung). Stars and progress stay. */
export async function deleteCourseTakes() {
    const { keys } = await courseTakes();
    for (const key of keys) {
        await db.remove('audio', key);
        await db.remove('learning', key);
    }
    return keys.length;
}

/**
 * What the device delete takes, counted for its confirm: the songs (and those not in the account),
 * the course voice takes, the creator's drafts and beta takes not yet sent, and how many songs are
 * accounts' other than `me`'s, with something in them that's only here (js/sync.js, songsAway), and how many are from a deleted account.
 */
export async function deviceSummary(me = null) {
    const [projects, takes, drafts, beta, meta, written] = await Promise.all([db.all('projects'), courseTakes(), db.all('templateDrafts'), db.all('betaTakes'), db.keys('meta'), db.all('templates')]);
    const unsent = meta.filter((key) => String(key).startsWith('betaDraft:')); // a singer's takes recorded and not sent (js/beta-drafts.js)
    const songs = projects.filter((p) => !p.course && !p.deleted && !(p.awayFor && p.awayFor.account !== me));
    const { madeHere, songsAway, songsDeleted } = await import('./sync.js'); // not in the first load, as this file is
    const made = madeHere(written, drafts);
    const theirs = drafts.length - songsAway([], me, [], drafts); // another account's are among the songs put away, as Storage has them
    return { songs: songs.length, notBackedUp: songs.filter((p) => !(p.version > 0)).length, courseTakes: takes.keys.length, drafts: theirs, betaTakes: beta.length + unsent.length, away: songsAway(meta, me, projects, made) - songsDeleted(meta, projects, me, made), fromDeleted: songsDeleted(meta, projects, me, made) };
}

/**
 * The copies an older app kept of singers' own takes in the AI choir, never kept now (js/recorded-guides.js neverKept):
 * cleared once on this device, at the app's start (main.js).
 */
export async function clearOldTakes() {
    if (local.get(CLEARED)) return;
    for (const key of (await db.keys('guides')).filter(neverKept)) await db.remove('guides', key);
    local.set(CLEARED, '1');
}

/** Everything kept here: the database, and the app's keys in the browser's storage. */
export async function deleteEverythingHere() {
    await db.deleteEverything();
    for (const area of [globalThis.localStorage, globalThis.sessionStorage]) {
        try {
            for (const key of Object.keys(area ?? {})) if (key.startsWith(PREFIX)) area.removeItem(key);
        } catch (error) {
            console.warn('The browser storage could not be cleared', error?.message ?? error);
        }
    }
}

/**
 * A true first visit, for testing on a phone (/reset): everything here as above, and the app's
 * own files too: every Cache Storage cache and the service worker, so the next load fetches and
 * installs the app as a new visitor's would.
 */
export async function startFresh() {
    await deleteEverythingHere();
    try {
        if (globalThis.caches) await Promise.all((await caches.keys()).map((name) => caches.delete(name)));
    } catch (error) {
        console.warn('The app files were not cleared', error?.message ?? error);
    }
    try {
        const registrations = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
        await Promise.all(registrations.map((r) => r.unregister()));
    } catch (error) {
        console.warn('The service worker was not removed', error?.message ?? error);
    }
}

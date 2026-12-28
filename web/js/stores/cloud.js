// Cloud save on this device (js/sync.js, wired to the real account): the state the screens show
// (what's waiting, conflicts, offline), what the projects store calls when something changes, and
// when the sync runs: soon after a change, when back online or back in the app, every minute
// while the app is open, and on signing in (when the device's projects first move in).

import { reactive } from 'vue';
import * as db from '../db.js';
import { api, askedIn } from '../api.js';
import { mockWanted } from '../api-mode.js';
import { encodeWav } from '../wav.js';
import { inTurn } from '../request-line.js';
import { fetchFile, sendFile } from '../silence.js';
import { account, lastHere, loadAccount, signedOutHere } from './account.js';
import { syncLearning } from './learning.js';
import { templatesStore } from '../lazy-stores.js';
import { DELETED } from '../choir-take-state.js';

export const cloud = reactive({ pending: 0, conflicts: [], waiting: null, offline: false, lastSynced: null });

const listeners = new Set();

/** Hear what a pull changed on this device: [{ kind, id, projectId?, removed? }]. */
export function onCloudChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** What the sync brought down, told to whoever listens. */
export const cloudChanged = (changes) => listeners.forEach((listener) => listener(changes));

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** A take's FLAC from the account, decoded at its own rate (so frame counts stay exact). */
async function loadTake(url, sampleRate, how = {}) {
    const response = await fetchFile(url, { mode: 'cors' }, how);
    if (!response.ok) throw new Error(`The take did not download: ${response.status}`);
    const decoded = await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(await response.arrayBuffer());
    return decoded.getChannelData(0);
}

let movedAt = 0; // when a recording last moved, up or down
/** `how` of a file's request, with that noted. */
const moving = (how = {}) => ({ ...how, heard: (...said) => {
    movedAt = Date.now();
    how.heard?.(...said);
} });

let songOpen = () => false;
/** Where the sync hears whether a song is open, or has a take that isn't saved yet (stores/session.js): it's never given another id then. */
export function tellSongOpen(ask) {
    songOpen = ask;
}

const signedIn = () => !!account.me && !mockWanted();
/** A recording the account couldn't make anything of, tried a few times: said once, with where it is. */
async function sayRefused(part) {
    const [{ toast }, { t }, project] = await Promise.all([import('../components/ui.js'), import('../i18n.js'), db.get('projects', part.projectId)]);
    toast(t('cloud.takeRefused', { song: project?.title ?? '' }), { tone: 'error' });
}

let made = null;
/**
 * The sync (js/sync.js), made on first use: a guest's first visit never needs it until something of theirs changes (its
 * outbox keeps it for the account), so it isn't in the first load (2026-11-12, main.js's split).
 */
const syncer = () => (made ??= import('../sync.js').then(({ createSync }) => createSync({
    api,
    db,
    // The mock answers with fixed examples, so cloud save stays off there (tests/sync.test.js and the
    // sync flow against the local server check it).
    signedIn,
    me: () => account.me?.id ?? null,
    name: () => account.me?.name ?? null,
    uuid: () => crypto.randomUUID(),
    alone: inTurn,
    lastHere,
    signedOutHere,
    sha256: async (blob) => hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())),
    encode: (samples, sampleRate) => encodeWav([samples], sampleRate),
    upload: (url, init, how) => sendFile(url, init, moving(how)),
    askedIn,
    loadTake: (url, sampleRate, how) => loadTake(url, sampleRate, moving(how)),
    disownMine: async (...said) => (await templatesStore()).disownMine(...said),
    claimMine: async (me) => (await templatesStore()).claimMine(me).catch((error) => console.warn('Songs written here are no one\'s until the next sync', error)),
    openSong: (id) => songOpen(id),
    onState: (state) => Object.assign(cloud, state),
    onChange: cloudChanged,
    onRefused: (part) => sayRefused(part).catch((error) => console.warn('A recording that stays on this device was not told', error)),
})));
/** A sync run: nothing to load or do signed out (sync.js's run returns at once then). */
const run = () => (signedIn() ? syncer().then((sync) => sync.run()) : Promise.resolve());
/** A run nobody waits for (a timer, coming back to the app): a failure is said in the console, never left unhandled. */
const runQuietly = () => run().catch((error) => console.warn('The sync did not run', error));

let soon = null;
/** Runs the sync a moment after a change (several changes go together). */
export function syncSoon() {
    clearTimeout(soon);
    soon = setTimeout(runQuietly, 1500);
}

/** Runs the sync now (Sync now, and after a restore so it comes back down). */
export function syncNow() {
    clearTimeout(soon);
    return run();
}

/** A project or part changed on the device. */
export async function changed(kind, record) {
    await (await syncer()).enqueue(kind, record.id, kind === 'part' ? { projectId: record.projectId } : {});
    syncSoon();
}

/**
 * A scored exercise for the history (`scores.create`: numbers only, never audio), kept in the
 * outbox until it goes. Free accounts' are kept too; the history shows with Plus.
 */
export async function keepScore({ lesson, summary }) {
    if (!account.me || mockWanted()) return;
    const id = crypto.randomUUID();
    await (await syncer()).enqueue('score', id, { body: { id, lesson, templateId: null, templateVersion: null, partKey: null, recordedAt: new Date().toISOString(), summary } });
    syncSoon();
}

/** Before a song, or a part of it, is deleted: what someone else sang into this copy in a tab of theirs isn't this person's to delete (sync.js, othersOut). */
export async function othersTakesOut(projectId) {
    if (signedIn()) await (await syncer()).othersOut(account.me.id, projectId);
}

/** A project or part was deleted on the device. */
export async function deleted(kind, record) {
    await (await syncer()).enqueueDelete(kind, record);
    syncSoon();
}

/**
 * A recording deleted on the device that goes from the account too, wherever it is there (to Recently deleted), with the shared
 * flights sung with it. Kept in the outbox, so one deleted offline goes when there's a connection; one never sent is nothing there.
 */
export async function takeDeleted(takeId) {
    await (await syncer()).enqueue('deleteTake', takeId);
    syncSoon();
}

export async function undoDeleted(project) {
    await (await syncer()).undoDelete(project);
    syncSoon();
}

/** Settles "Changed on another device": 'mine' or 'theirs'. */
export async function settle(conflict, choice) {
    await (await syncer()).resolve(conflict, choice);
    syncSoon();
}

/** An account's deletion that broke off (the page closed, no room) goes on as the app starts, with no one signed in too: the songs that are the device's own show again. */
export async function finishDeletions() {
    if (mockWanted() || !(await db.get('meta', 'gone'))?.length) return;
    for (const id of await (await syncer()).finishGone(account.me?.id ?? null)) cloudChanged([{ kind: 'account', id }]);
}

/** No one is signed in (any more): a deleted account's songs that wait here show again (js/sync.js, showDeleted). */
export async function showDeleted() {
    if (mockWanted() || account.me || lastHere()) return;
    const [keys, songs] = await Promise.all([db.keys('meta'), db.all('projects')]);
    if (!keys.some((key) => String(key).startsWith(`away:${DELETED}:`)) && !songs.some(({ awayFor }) => awayFor?.account === DELETED)) return;
    const back = await (await syncer()).showDeleted();
    if (back.length) cloudChanged(back.map((id) => ({ kind: 'project', id })));
}

let started = false;
/** Starts the sync's rhythm (once, at start). */
export function startSync() {
    if (started) return;
    started = true;
    finishDeletions().catch((error) => console.warn('The songs of a deleted account are not all free yet', error));
    // Opened offline, the account couldn't be checked (it lives in memory only), so the app knows no one
    // and nothing syncs: back online, or back in view, it's checked again first, then the outbox goes.
    const resume = async () => {
        if (!account.me && navigator.onLine) await loadAccount({ fresh: true });
        runQuietly();
        syncLearning().catch((error) => console.warn('Course progress did not sync', error));
    };
    window.addEventListener('online', () => resume().catch((error) => console.warn('Sync did not resume', error)));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        resume().catch((error) => console.warn('Sync did not resume', error));
    });
    setInterval(() => document.visibilityState === 'visible' && runQuietly(), 60_000);
}

let movedIn = Promise.resolve();
/** Once the device's songs are those of whoever is signed in. */
export const movedInNow = () => movedIn;
const MOVED_WITHIN = 8_000; // how long a deletion, or the songs you wrote, wait for songs that are changing hands
/** The same, for what goes on without them when that takes long or fails. */
export function movedInSoon() {
    const moved = movedIn.catch((error) => console.info('The songs did not all move', error?.message ?? error));
    return Promise.race([moved, new Promise((resolve) => setTimeout(resolve, MOVED_WITHIN))]);
}
let here = null; // who was signed in last in this tab
/**
 * The device is `me`'s from here on: the last account's songs leave it first, what's left on it without an account's moves into theirs, and their own that
 * were put away while someone else was here are back.
 */
async function moveIn(me, kept) {
    let others = true;
    try {
        others = await (await syncer()).moveIn(me, async (was) => (await templatesStore()).forgetMine(was, signedOutHere(was)), kept);
    } finally {
        if (others) listeners.forEach((listener) => listener([{ kind: 'project', id: null, removed: true }])); // however far it got
    }
}

/**
 * Signed in: the device's projects move into the account (once per account), then the sync runs.
 * Another account than last time: the last one's synced projects leave the device first.
 */
export async function signedInSync() {
    if (!account.me || mockWanted()) return;
    const last = here;
    here = account.me.id;
    const me = here;
    const kept = lastHere(); // another's, or no one's, only where there's no room to write this one down (stores/account.js)
    const claims = syncer().then((sync) => sync.claimHere(me)).catch((error) => console.warn('What was no one\'s here is not theirs yet', error));
    const next = () => claims.then(() => moveIn(me, kept));
    movedIn = movedIn.then(next, next); // one after another: two of them at once would each undo what the other does
    await movedIn;
    // The last one's songs left in another tab, where someone else signed in: they're still in this one's lists.
    if (last && last !== here) listeners.forEach((listener) => listener([{ kind: 'project', id: null, removed: true }]));
    await Promise.all([run(), syncLearning(), templatesStore().then((store) => store.loadMine())]);
}

const STILL_FOR = 60_000; // a deletion waits for songs as long as they come down, however long: with no recording moving for this long, what isn't here is said
/**
 * Before this account is deleted, whose recordings the server deletes with it: those that aren't on this device come down first. Resolves to the songs that
 * aren't all here even so (js/sync.js, notHere). Not known again at the end, as the line went, they're those of the first look.
 */
export async function bringAllHere() {
    if (!account.me || mockWanted()) return [];
    const sync = await syncer();
    const left = async () => sync.notHere((await friendsSongs()).filter(({ project }) => !project.binnedAt));
    const missing = await left();
    if (!missing.length) return missing;
    const come = async () => {
        await movedInSoon(); // another account's may still be on their way out
        await sync.lookAgain(missing.filter(({ shared }) => !shared).map(({ id }) => id));
        await syncNow();
        if (missing.some(({ shared }) => shared)) await loadShared();
    };
    const coming = come().catch((error) => console.warn('Not every song came down', error));
    movedAt = Date.now();
    let timer;
    const still = new Promise((resolve) => {
        const look = () => {
            const left = movedAt + STILL_FOR - Date.now();
            if (left > 0) timer = setTimeout(look, left);
            else resolve();
        };
        look();
    });
    await Promise.race([coming, still]);
    clearTimeout(timer);
    return left().catch((error) => {
        if (['unauthenticated', 'another_account'].includes(error?.code)) throw error;
        console.warn('What came down could not be checked', error);
        return missing;
    });
}

/** This account was deleted (Settings, the age question): its songs are the device's own again, or wait here (js/sync.js, waitHere). */
export async function accountDeleted(id) {
    if (id && !mockWanted()) {
        const { disown } = await syncer();
        await disown(id); // at once: the page may be closed any moment
        // The songs may still be coming back after someone else's visit: what came since is seen to as well, unless that takes long (sync.js, claim, goes on with it).
        await movedInSoon();
        await disown(id);
    }
    if (id) cloudChanged([{ kind: 'account', id }]);
}

// ---- Friends' projects (contract/api.md, "Collaboration: friends on a project") -----------------

/** A friend's project keeps its whole template (in its settings); when it came without, it's fetched. */
async function ensureTemplate(id) {
    const project = await db.get('projects', id);
    const ref = project?.template;
    if (!ref || Array.isArray(ref.parts)) return;
    const { loadTemplate } = await import('../templates.js');
    let template = await loadTemplate(ref.id).catch(() => null);
    if (!template || template.version !== ref.version) {
        // A shared private arrangement without this person's own Plus (plus_private): it comes once Plus is on.
        const shown = await api.templates.show(ref.id, { version: ref.version }).catch((error) => {
            if (error?.code === 'plus_required') return null;
            throw error;
        });
        if (!shown) return;
        template = shown.data.template;
    }
    await db.together(['projects'], async (at) => {
        const now = await at.get('projects', id); // as it is by now
        if (now?.template?.id === ref.id && !Array.isArray(now.template.parts)) await at.put('projects', { ...now, template });
    });
}

/** A friend's song kept on the device (sync.js), once the device is this account's. */
async function keepShared(shown, shared) {
    await movedIn.catch((error) => console.info('The last account\'s songs did not leave', error?.message ?? error));
    return (await syncer()).keepShared(shown, shared);
}

async function markRemoved(project, reason) {
    const marked = await db.together(['projects'], async (at) => {
        const now = await at.get('projects', project.id); // as it is by now: put away meanwhile, there's nothing to mark
        if (!now?.shared) return false;
        await at.put('projects', { ...now, shared: { ...now.shared, removed: reason } });
        return true;
    });
    if (!marked) return;
    listeners.forEach((listener) => listener([{ kind: 'project', id: project.id }]));
}

/** The projects friends share with this person, as projects.shared gives them: every page. */
async function friendsSongs() {
    const items = [];
    let cursor = null;
    do {
        const page = await api.projects.shared({ cursor: cursor ?? undefined });
        items.push(...page.data);
        cursor = page.meta?.nextCursor ?? null;
    } while (cursor);
    return items;
}

/**
 * The projects friends share with this person (projects.shared), kept on the device. One no longer
 * shared (they left, were removed, or the owner binned it) stays here to listen to, marked.
 */
export async function loadShared() {
    if (!account.me || mockWanted()) return;
    const items = await friendsSongs();
    for (const item of items) {
        await keepShared(item, { role: item.role, owner: item.owner });
        await ensureTemplate(item.project.id).catch((error) => console.warn('A shared project\'s song did not load', error));
    }
    const listed = new Set(items.map((item) => item.project.id));
    for (const project of await db.all('projects')) {
        if (project.shared && !project.awayFor && !project.shared.removed && !listed.has(project.id)) await markRemoved(project, 'gone');
    }
}

/** Brings a friend's project up to date (when it's opened, and when the app comes back). */
export async function refreshShared(id) {
    await loadAccount(); // opened straight from a link, the account may not be known yet
    const project = await db.get('projects', id);
    if (!project?.shared || project.shared.removed || !account.me || mockWanted()) return;
    try {
        const { data } = await api.projects.show(id);
        await keepShared(data, project.shared);
        await ensureTemplate(id);
    } catch (error) {
        if (error?.code === 'removed_from_project') await markRemoved(project, 'removed');
        else if (error?.code === 'not_found' || error?.code === 'binned') await markRemoved(project, 'gone');
        else if (error?.code !== 'offline') console.warn('The shared project did not refresh', error);
    }
}

/** Joined a friend's project by an invite: it comes to this device (`shown` is invites.accept's answer). */
export async function joinedProject(shown, owner) {
    const local = await db.get('projects', shown.project.id);
    if (local && !local.shared) return; // your own project's link: it's yours already
    await keepShared(shown, { role: 'singer', owner });
    await ensureTemplate(shown.project.id);
}

/** Left a friend's project: it stays on this device to listen to, no longer synced. */
export async function leftProject(id) {
    const project = await db.get('projects', id);
    if (project?.shared) await markRemoved(project, 'left');
}

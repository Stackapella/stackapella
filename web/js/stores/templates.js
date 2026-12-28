// The person's own templates and the creator's drafts (docs/template-creator-plan.md, "Storage";
// contract/api.md, "Your own templates"). Kept on the device first (IndexedDB version 5), so making
// one never needs an account; signed in, each save goes to the account as a new version
// (`templates.save`, private unless chosen), and the account's come down to a new device. Past the
// free limit a template stays on the device, marked, as projects do. Projects keep their own copy
// of the template they started from, so a new version never changes them.

import { reactive, watch } from 'vue';
import * as db from '../db.js';
import { api, ApiError, askedIn } from '../api.js';
import { oneRun } from '../one-run.js';
import { mockWanted } from '../api-mode.js';
import { repairTemplate, validateTemplate } from '../templates.js';
import { DELETED, notTheirs } from '../choir-take-state.js';
import { account, lastHere } from './account.js';
import { movedInSoon } from './cloud.js';

/**
 * `list`: the person's templates, newest first, each `{ id, template, visibility, libraryOptIn,
 * savedVersion, state }`; `state` is `saved`, `device` (signed out, or not sent yet), `limit`
 * (past the free plan's one), `readOnly` (after a downgrade), `unverified` (the email isn't
 * confirmed) or `offline`. `accountId`: the account it's in, or was when it was taken from it (none: it never reached one). Another
 * account's isn't among them while someone else is signed in (docs/architecture.md, "Whose a take is"). `drafts`: unfinished ones, newest first.
 */
export const mine = reactive({ list: [], drafts: [], loaded: false, syncing: false });

const signedIn = () => !!account.me && !mockWanted();
const byNewest = (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
// What a refusal leaves the template as, on the device.
const STATES = { template_limit: 'limit', template_read_only: 'readOnly', email_unverified: 'unverified', imported_private: 'importedPrivate' };
/** What a refusal of the template itself (422) said: every message (each names the part and note), shown, never resent as it is. */
const problemsIn = (error) => Object.values(error.errors ?? {}).flat().filter((m) => typeof m === 'string');

/** One of the listed songs by its id, or by one it had before it came back as a new song (`was`): what a project or a page may still say. */
export const ownRecord = (id) => (id ? mine.list.find((r) => r.id === id) ?? mine.list.find((r) => r.was?.includes(id)) : null) ?? null;

/** Whether it's a song from sheet music, which only the person who confirmed the right to use it may have in their account. */
export const isImport = (record) => !!record && (record.source === 'sheet-music' || !!record.imported);
/** An import the account doesn't have, whose confirmation isn't here, or is another person's (`confirmedBy`): it's never sent, nor called an ordinary song. */
const unconfirmed = (record, who = account.me?.id) =>
    isImport(record) && !(record.savedVersion > 0) && !record.copiedFrom && !(record.source && (!record.confirmedBy || record.confirmedBy === who));

/** A song that says no one's, as `me`'s, whose device it is (deviceIs): from their first sync, or change, as a project is, whether it can go up yet or not. */
const claimed = (record, me) => (!me || record.accountId || record.restored || unconfirmed(record, me)
    ? record
    : { ...record, accountId: me, ...(record.source && !(record.savedVersion > 0) ? { confirmedBy: record.confirmedBy ?? me } : {}) });

let loading = null;

/**
 * Loads the device's templates and drafts, then (signed in) brings them level with the account.
 * The device's read is kept; the account is asked again whenever this is called signed in and no
 * sync is running (the home calls it before the account has loaded; signing in calls it again).
 */
export function loadMine() {
    loading ??= readDevice().then(() => {
        mine.loaded = true;
    });
    return loading.then(async () => {
        // Screens ask as soon as someone signs in: not before the last one's songs are out of the way (js/sync.js, moveIn; signedInSync loads them after it).
        if (signedIn()) await movedInSoon();
        if (signedIn() && (await deviceIs(account.me.id))) await syncMine(account.me.id).catch((error) => console.warn('Templates not synced', error));
        return mine;
    });
}

/** Whether the device is `who`'s by now: until then a song that doesn't say whose it is may be the last one's. */
const deviceIs = async (who) => [null, who].includes((await db.get('meta', 'owner')) ?? null);
/** Who is signed in, where the device is theirs: whose a song without an account is, as they change it (claimed). Null: nobody's. */
async function hereNow() {
    const me = signedIn() ? account.me.id : null;
    return me && (await deviceIs(me)) && account.me?.id === me ? me : null;
}

/**
 * Another account signed in on this device: the templates the last one (`was`) had on its account go
 * (they're on its account still), where the person signed out here themselves (`safeThere`: js/sync.js, signedOutHere). Else, and with anything that waits to go, one is put away: it stays, says whose it is, and is seen
 * again when that account is back. One that nobody was signed in to have (claimed) stays as it is. An import among them stays on this device
 * only: the right to use it was confirmed by whoever was here, not by who is next.
 */
export async function forgetMine(was = null, safeThere = true) {
    const all = await db.all('templates');
    const sheets = sheetSongs(all);
    for (const { id } of all) {
        await write(id, (now) => {
            if (!now || now.restored) return undefined; // (one put back from a backup is whoever's signs in next: restoredSong)
            if (now.savedVersion > 0 && !onlyHere(now) && safeThere) return null;
            if (now.savedVersion > 0) return now.accountId || !was ? undefined : { ...now, accountId: was };
            return now.accountId || !sheets(now) ? undefined : passedOn(now, true);
        });
    }
    // A draft from before drafts said whose they are, of a song of theirs, goes by that song's account.
    const its = new Set(all.filter((r) => was && !r.restored && (r.accountId ? r.accountId === was : r.savedVersion > 0)).flatMap((r) => [r.id, ...(r.was ?? [])]));
    for (const { id } of (await db.all('templateDrafts')).filter((draft) => !draft.accountId && its.has(draft.editing))) await writeDraft(id, (now) => (now && !now.accountId ? { ...now, accountId: was } : now));
    await readDevice();
}

/**
 * An account was deleted (js/sync.js, disown): its songs with something that never went up are no one's again, as projects
 * are: the first account that signs in has them. One the account had is a new song there: a taken id is never free again.
 * Those that were all saved, whose last copy is now the one here, wait as projects do (js/sync.js, waitHere): shown while no
 * one is signed in, put away while someone is. `goOn` (its SAVED_GO_ON): they're no one's too, and so are those that wait.
 * `its`: whether the device was that account's, so that one saved before songs said whose they are is too.
 */
export async function disownMine(was, its = false, goOn = false) {
    if (was === DELETED && !goOn) return;
    disowned.add(was);
    const all = await db.all('templates');
    const sheets = sheetSongs(all);
    for (const { id } of all) {
        await renew(id, (now) => {
            if (!now || (now.accountId ? now.accountId !== was : !(its && now.savedVersion > 0))) return undefined;
            if (now.deleted) return null;
            const free = passedOn(now, sheets(now));
            return goOn || onlyHere(now) ? free : { ...free, accountId: DELETED };
        });
    }
    for (const { id } of (await db.all('templateDrafts')).filter((draft) => draft.accountId === was)) {
        await writeDraft(id, (now) => now && { ...now, accountId: null });
    }
    await readDevice();
}

/**
 * What was made here with no one signed in is `who`'s from now on, whether it can go up yet or not (no line, no room in their account): as the device becomes
 * theirs (js/sync.js, moveIn), so also if they sign out again at once, and with each sync.
 */
export async function claimMine(who) {
    // Asked at each write: they may have signed out by then, or their account be gone. A browser that keeps nothing (lastHere) says who's here by this tab alone.
    const stillHere = () => !disowned.has(who) && (lastHere() ?? account.me?.id) === who;
    for (const list of ['gone', 'wereGone']) if (((await db.get('meta', list)) ?? []).includes(who)) return; // deleted in a tab that was closed before the browser was told (js/sync.js, isGone)
    const theirs = (now) => now && stillHere() && !notTheirs(now, who);
    // Put back from a backup with no one signed in: that of whoever is here now.
    for (const { id } of (await db.all('templates')).filter((r) => r.restored)) await renew(id, (now) => (now?.restored && stillHere() ? restoredTo(now, who) : undefined));
    for (const { id } of (await db.all('templates')).filter((r) => claimed(r, who) !== r)) await write(id, (now) => (theirs(now) ? claimed(now, who) : undefined));
    for (const { id } of (await db.all('templateDrafts')).filter((draft) => !draft.accountId)) await writeDraft(id, (now) => (theirs(now) && !now.accountId ? { ...now, accountId: who } : now));
}

const disowned = new Set(); // accounts deleted in this tab: an Undo still on screen never gives a song back to one

/** Whether a song is from sheet music, itself or by what it copied, as far as the songs here (`all`) say. */
function sheetSongs(all) {
    const ids = new Set(all.filter(isImport).map((r) => r.id));
    return (record) => isImport(record) || ids.has(record.copiedFrom);
}

const DELETE_AFTER_MS = 12000; // the account hears of a delete after its Undo (10 s) has gone

/** Whether something of it may be nowhere but on this device: a song or a change that never went up, a deletion, or a song the account may have deleted. */
const onlyHere = (record) => !(record.savedVersion > 0) || !!(record.pending || record.deleted || record.askedToGo);

/**
 * The one way a record already here is changed: read and written in one transaction, so nothing saved meanwhile, here or in another tab,
 * is ever written over from an older copy. `change(now)` gets it as it is by now (null: it isn't here) and answers with the
 * record to keep, null to take it off the device, or undefined to leave it. Resolves to what's here afterwards.
 */
const write = (id, change) => db.together(['templates'], async (at) => {
    const now = (await at.get('templates', id)) ?? null;
    const next = change(now);
    if (next === undefined) return now;
    if (next) await at.put('templates', next);
    if (now && next?.id !== id) await at.remove('templates', id); // gone, or under a new id
    return next;
});

/** `write`, for a song that may get a new id: its hum (kept by its id, Hear it in your voice) goes with it. */
async function renew(id, change) {
    const next = await write(id, change);
    // Not waited for: its code may have to come over the line first.
    if (next && next.id !== id) import('../own-choir.js').then((m) => m.moveHum(id, next.id)).catch((error) => console.warn('The hum was not kept with the song', error));
    return next;
}

/**
 * A person's own change to one of their songs: `write` under the id it has by now (recordOf), and the list read again. `change` gets null
 * where there's none of theirs.
 */
async function onOwn(id, change, find = recordOf) {
    for (;;) {
        const found = await find(id);
        let renamed = false;
        const record = await write(found?.id ?? id, (now) => {
            renamed = !!found && !now;
            return renamed ? undefined : change(now);
        });
        if (renamed) continue; // it got a new id just now
        await readDevice();
        return record;
    }
}
/** As its own person leaves it: what a deleted account had saved and wrote is no one's again once it's changed (disownMine). */
const changed = ({ accountId, ...song }) => ({ ...song, ...(accountId && accountId !== DELETED ? { accountId } : {}), pending: true, deleted: false, updatedAt: Date.now() });

async function readDevice() {
    const [records, drafts] = [await db.all('templates'), await db.all('templateDrafts')];
    mine.list = records.filter((r) => !r.deleted && !notTheirs(r, account.me?.id)).sort(byNewest);
    mine.drafts = drafts.filter((d) => !notTheirs(d, account.me?.id)).sort(byNewest);
}

// Someone signed in or out, here or in another tab: another account's songs are out of the list at once, and their own are back.
watch(() => account.me?.id, (me) => {
    if (!mine.loaded) return;
    for (const kind of ['list', 'drafts']) if (mine[kind].some((r) => notTheirs(r, me))) mine[kind] = mine[kind].filter((r) => !notTheirs(r, me));
    readDevice().catch((error) => console.warn('The songs on the device were not read again', error));
}, { flush: 'sync' });

/** The same, whoever's it is. */
const anyRecord = async (id) => (await db.get('templates', id)) ?? (await db.all('templates')).find((r) => !r.deleted && r.was?.includes(id)) ?? null;

/**
 * The record under `id`, or the one that came back as a new song since (`was`: the ids it had), for a link, a page or a draft
 * that still says the old one. Never another account's.
 */
async function recordOf(id) {
    const record = await anyRecord(id);
    return record && !notTheirs(record, account.me?.id) ? record : null;
}

/** A template of the person's own, from the device (null when it isn't theirs here). Its `id` may be a newer one (recordOf). */
export async function ownTemplate(id) {
    const record = await recordOf(id);
    return record && !record.deleted ? record.template : null;
}

/**
 * Saves a template: on the device at once, then to the account. A change to one already on the
 * account is a new version. Returns the record. A song made from sheet music says so (`source`,
 * with the singer's confirmation of their right to use it), and a copy names what it copied
 * (`copiedFrom`): both go with its first save, so the account keeps an import private
 * (docs/sheet-music-patent-notes.md, section 4).
 *
 * It's the song of whoever is signed in as it's written, from the start, and of no one else: `whose` says who that was where
 * an editor or a draft was begun before (loadDraft). Saved with somebody else here, it's put away for them, as the rest of
 * theirs is. `editing`: it changes a song that was here. When that has left the device by now, or was deleted on another one,
 * the next sync looks (`askedToGo`): still there, it's the next version; gone, a new song. `sheet`: whether the song it
 * changes or copies is from sheet music, as the editor knew when it opened (null: not known; if it's gone it stays here only).
 */
export async function saveTemplate(template, { visibility = null, libraryOptIn = null, source = null, copiedFrom = null, rights = null, editing = false, sheet = null, whose = null } = {}) {
    validateTemplate(template);
    const plain = JSON.parse(JSON.stringify(template)); // plain: the screens pass Vue's reactive copies
    if (whose === DELETED || disowned.has(whose)) whose = null; // that account is gone: no one's, so whoever's is here
    const who = whose ?? account.me?.id ?? null;
    const there = await anyRecord(plain.id);
    // Another account's song: a file with its id, or an editor of `whose` song that went to somebody else meanwhile. This is one of its own.
    const apart = !!there && (editing ? !!whose && !!there.accountId && there.accountId !== whose : notTheirs(there, account.me?.id));
    if (apart) plain.id = crypto.randomUUID();
    const original = copiedFrom ? await anyRecord(copiedFrom) : null;
    const origin = source ? { source, ...(rights ? { rights } : {}), ...(who ? { confirmedBy: who } : {}) } : copiedFrom ? copyOrigin(copiedFrom, original && !notTheirs(original, who) ? original : null, { sheet, who }) : {};
    const me = await hereNow();
    const apartFrom = whose && notTheirs({ accountId: whose }, account.me?.id) ? whose : null;
    let same = false;
    const record = await onOwn(plain.id, (before) => {
        const next = { ...plain, id: before?.id ?? plain.id };
        if (!before) {
            const made = { id: next.id, template: next, visibility: visibility ?? 'private', libraryOptIn: libraryOptIn ?? false, savedVersion: 0, state: 'device', ...origin, ...(who ? { accountId: who } : {}), pending: true, deleted: false, createdAt: Date.now(), updatedAt: Date.now() };
            if (!editing || apart) return made;
            const known = { ...made, ...(sheet === false ? {} : { imported: true }) };
            return who ? { ...known, savedVersion: plain.version, template: { ...next, version: plain.version + 1 }, askedToGo: true } : asNew(known);
        }
        const unchanged = JSON.stringify(before.template) === JSON.stringify(next);
        same = unchanged && visibility === null && libraryOptIn === null;
        if (same) return undefined;
        // A version the account has is never changed: the change is the next one. One not sent yet is
        // simply replaced.
        if (!unchanged) next.version = (before.savedVersion ?? 0) >= before.template.version ? before.template.version + 1 : before.template.version;
        // Something to send: a version, or who may open it. It stays whose it was; no one's, it's theirs who began it, once somebody else is here.
        const song = changed(before);
        return { ...(apartFrom && !before.accountId ? { ...song, accountId: apartFrom } : claimed(song, me)), ...origin, template: next, visibility: visibility ?? before.visibility, libraryOptIn: libraryOptIn ?? before.libraryOptIn };
    }, anyRecord);
    if (!same && signedIn() && !notTheirs(record, account.me.id)) {
        const underWay = mine.syncing; // that sync began without this song
        await (record.askedToGo ? loadMine() : send(record.id));
        if (record.askedToGo && underWay) await loadMine();
    }
    return (await recordOf(record.id)) ?? record;
}

/** Whether a song or a draft isn't shown here, as it's another account's. */
export const putAway = (record) => notTheirs(record, account.me?.id);

/**
 * Where a copy comes from (`from`, as it is here, if it is): the account keeps a copy of an import as one, under the same confirmation, once it has
 * the original. `ordinary`: it's known not to be one, so the copy goes without its original if that's gone (send).
 */
function copyOrigin(copiedFrom, from, { sheet, who }) {
    if (!(from ? isImport(from) : sheet)) return { copiedFrom, ...(from ? { ordinary: true } : {}) };
    if (from?.savedVersion > 0) return { copiedFrom, imported: true, ...(who ? { confirmedBy: who } : {}) };
    const { source, rights, confirmedBy } = from ?? {};
    return { imported: true, ...(from && !unconfirmed(from, who) ? { source, rights, confirmedBy } : { state: 'importedPrivate' }) };
}

/** Outside a sync too a save ends after its time (js/silence.js): the song is on the device, and the next sync sends it again. */
const byItself = (what) => askedIn({ signal: null, heard: () => {} }, what);

/** What only a template's first save carries: where it came from (an import, a copy). */
function firstSave(record) {
    if (record.savedVersion) return {};
    return { ...(record.source ? { source: record.source, rightsConfirmed: true, ...(record.rights ? { rights: record.rights } : {}) } : {}), ...(record.copiedFrom ? { copiedFrom: record.copiedFrom } : {}) };
}

/**
 * Sends one template's latest version (and who may open it) to the account.
 * Of the record it changes only what the account answered about (its version, state, account, and whether anything still waits),
 * on the record as it is by then: a save made while this was on its way stays, and is still to send.
 */
async function send(id, { retried = false, ask = byItself } = {}) {
    // Put right first (a note without a pitch, chords past the end), and kept that way.
    const record = await write(id, (now) => {
        const repaired = now && !now.deleted ? repairTemplate(now.template) : null;
        return repaired?.changed ? { ...now, template: repaired.template } : undefined;
    });
    const who = account.me?.id;
    if (!record || record.deleted || notTheirs(record, who)) return record; // another account's waits here for its own
    if (unconfirmed(record)) return record;
    if (!record.accountId && (await hereNow()) !== who) return record;
    const answered = (change) => kept(id, (now) => (now ? change(now) : undefined));
    try {
        const saved = record.savedVersion ?? 0;
        const { data } = record.template.version > saved
            ? await ask(() => api.templates.save(id, { changeId: crypto.randomUUID(), template: record.template, visibility: record.visibility, libraryOptIn: record.libraryOptIn, ...firstSave(record) }))
            : await ask(() => api.templates.update(id, { visibility: record.visibility, libraryOptIn: record.libraryOptIn }));
        return await kept(id, (now) => {
            // One the account didn't have yet, deleted here while it was on its way: the account hears of that too, once its Undo is over.
            if (!now && record.savedVersion > 0) return undefined;
            const base = now ?? { ...record, deleted: true, undoUntil: Date.now() + DELETE_AFTER_MS };
            const edited = JSON.stringify(base.template) !== JSON.stringify(record.template);
            const newer = edited || base.visibility !== record.visibility || base.libraryOptIn !== record.libraryOptIn;
            return {
                ...base,
                // The account has that version now, so the change is the next one: under the same number it would never go.
                ...(edited && base.template.version <= data.version ? { template: { ...base.template, version: data.version + 1 } } : {}),
                savedVersion: data.version,
                accountId: who,
                state: data.readOnly ? 'readOnly' : 'saved',
                pending: newer,
                plusNeeded: data.plusNeeded === true,
                given: data.given === true,
                plusRefused: record.plusRefused === true && data.visibility === 'private',
                ...(data.imported ? { imported: true } : {}),
                ...(newer ? {} : { visibility: data.visibility, libraryOptIn: data.libraryOptIn }),
            };
        });
    } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (error.code === 'version_exists' && !retried) {
            // Another device saved this version number first: this change is the next one.
            await answered((now) => (now.template.version > record.template.version ? undefined : { ...now, template: { ...now.template, version: Math.max(now.template.version, now.savedVersion ?? 0) + 1 } }));
            return send(id, { retried: true, ask });
        }
        if (error.code === 'not_found' && record.copiedFrom && record.ordinary && !retried) {
            // The song it copied is gone, or isn't theirs to open. It's an ordinary one, so the account needn't know of it.
            await answered(({ copiedFrom, ...now }) => now);
            return send(id, { retried: true, ask });
        }
        if (error.code === 'validation_failed') {
            // The account refused this version: said once, with its reason, and not sent again
            // until the template changes (a 422 used to be resent on every sync).
            console.warn('The account refused the template', error.errors);
            return answered((now) => ({ ...now, state: 'invalid', invalid: { reasons: problemsIn(error), for: JSON.stringify(record.template), round: REFUSAL_ROUND } }));
        }
        if (error.code === 'plus_required') {
            // Shared private arrangements need everyone's own Plus (plus_private, Hillel 2026-11-17). Turning its link on
            // without Plus: kept as Only me, and sent again that way (plusRefused, for the screen's Plus sheet). A shared
            // song of yours while you have no Plus: read-only, kept here as it is, and sent once Plus is on.
            if (!record.plusNeeded && record.visibility === 'unlisted' && !retried) {
                await answered((now) => ({ ...now, visibility: 'private', plusRefused: true }));
                return send(id, { retried: true, ask });
            }
            return answered((now) => ({ ...now, plusNeeded: true, state: 'plusNeeded', refusedFor: refusalKey(record) }));
        }
        if (error.code === 'imported_private') {
            // Someone else's song from sheet music (a choir group's), or an import asked to be shared: it
            // stays on this device, and isn't sent again until it or who may open it changes.
            return answered((now) => ({ ...now, state: 'importedPrivate', refusedFor: refusalKey(record) }));
        }
        if (!STATES[error.code] && error.status !== 0 && error.code !== 'offline') console.warn('The template was not saved to the account', error);
        return answered((now) => ({ ...now, state: STATES[error.code] ?? (error.status === 0 || error.code === 'offline' ? 'offline' : now.state === 'saved' ? 'offline' : 'device') }));
    }
}

/**
 * Each time a server fix should let past refusals through, this goes up by one: every refusal from
 * an earlier round is tried once more at the next signed-in sync, and a fresh one waits as before.
 * 1 (2026-10-30): the account refused "" as the description or credits (fixed on the server).
 */
export const REFUSAL_ROUND = 1;

/** Refused by the account (422) in this round and not changed since: waits for an edit instead of going again. */
export function refusedAsItIs(record) {
    if (record.state === 'importedPrivate') return record.refusedFor === refusalKey(record);
    // Waiting for Plus (plus_private): tried again once the account says it's open (templates.mine's plusNeeded false).
    if (record.state === 'plusNeeded') return record.plusNeeded === true && record.refusedFor === refusalKey(record);
    return record.state === 'invalid' && record.invalid?.round === REFUSAL_ROUND && record.invalid?.for === JSON.stringify(repairTemplate(record.template).template);
}

/** What an imported_private refusal was about: the song, who may open it, and the library opt-in (exported for the tests). */
export const refusalKey = (record) => JSON.stringify([repairTemplate(record.template).template, record.visibility, record.libraryOptIn]);

/** `write`, and the list read again. */
async function kept(id, change) {
    const record = await write(id, change);
    await readDevice();
    return record;
}

/** Who may open it: `private` or `unlisted` (anyone with the link). */
export async function setVisibility(id, visibility) {
    const me = await hereNow();
    let found = false;
    const record = await onOwn(id, (now) => {
        found = !!now && !now.deleted && !notTheirs(now, account.me?.id);
        return found ? { ...claimed(changed(now), me), visibility } : undefined;
    });
    if (!found) return null;
    if (signedIn()) await send(record.id);
    return recordOf(record.id);
}

/**
 * Deletes a template of your own, here and on the account (it goes from groups it was shared with; projects keep their
 * copy); returns an Undo (null when there was nothing to delete). It's marked deleted here at once, and the account
 * hears only once the Undo's time is over (`undoUntil`: a sync before then leaves it alone): a deletion there takes the
 * song from its groups for good. Undone after the account heard all the same, it comes back as a new song (`backAgain`).
 * The Undo resolves to the id the song is under; to null once another account is here: it's put back for its own.
 */
export async function deleteTemplate(asked) {
    const me = await hereNow();
    let record = null;
    await onOwn(asked, (now) => {
        record = now && !notTheirs(now, account.me?.id) ? claimed(now, me) : null;
        if (!record) return undefined;
        return record.savedVersion > 0 ? { ...record, deleted: true, undoUntil: Date.now() + DELETE_AFTER_MS, updatedAt: Date.now() } : null;
    });
    if (!record) return null;
    const { id } = record;
    const accountId = record.accountId ?? account.me?.id ?? null;
    const whose = accountId ? { accountId } : {};
    const later = record.savedVersion > 0 ? setTimeout(() => sendDelete(id), DELETE_AFTER_MS) : null;
    return async () => {
        clearTimeout(later);
        const shown = (one) => (one && !notTheirs(one, account.me?.id) ? one.id : null);
        const back = await kept(id, (now) => {
            if (!now) return record.savedVersion > 0 || disowned.has(accountId) ? undefined : record;
            if (!now.deleted) return undefined;
            const { undoUntil, ...song } = now;
            // The account may have deleted it all the same (another device did, or it heard and the answer was lost): the next sync looks (`askedToGo`).
            return { ...song, ...whose, ...(now.accountId ? { accountId: now.accountId } : {}), deleted: false, updatedAt: record.updatedAt, askedToGo: true };
        });
        if (back) return shown(back);
        // Its account was deleted since: it's no one's, as the rest of its songs are.
        if (disowned.has(accountId)) return shown(await renew(id, (now) => now ?? passedOn(record)).finally(readDevice));
        await backAgain(id, { accountId, from: record }); // the account has deleted it, and so has this device
        return shown(await anyRecord(id));
    };
}

/** Whether a deletion's Undo may still show, here or in another tab. (Never longer than it lasts, if the clock was set back.) */
const undoOpen = (record) => record.undoUntil > Date.now() && record.undoUntil - Date.now() <= DELETE_AFTER_MS;

/**
 * A song its account has deleted, as a new one: the account never takes a deleted id again (404). An import goes with its
 * confirmed rights; one whose confirmation isn't on this device (made on another) is never sent as an ordinary song, and
 * stays here only.
 */
function asNew(record) {
    const { copiedFrom, askedToGo, undoUntil, ...rest } = record;
    const alone = isImport(record) && !record.source && !copiedFrom;
    const id = alone ? record.id : crypto.randomUUID();
    return {
        ...rest,
        ...(isImport(record) && copiedFrom ? { copiedFrom } : {}),
        ...(alone ? {} : { was: [...(record.was ?? []), record.id] }),
        id,
        template: { ...record.template, id },
        visibility: record.visibility === 'unlisted' ? 'unlisted' : 'private',
        savedVersion: 0,
        state: 'device',
        pending: !alone,
        deleted: false,
        updatedAt: Date.now(),
    };
}

/**
 * An account's song that's no one's from here on, as a new one: its account was deleted, it's restored from that one's backup, or
 * somebody else is here before it was ever sent. One from sheet music (`sheet`) stays on this device only, to sing: the right
 * to use it was confirmed by that person, and is never said in another's name.
 */
function passedOn({ accountId, source, rights, confirmedBy, copiedFrom, restored, ...song }, sheet = isImport({ source, ...song })) {
    return { ...asNew({ ...song, ...(sheet ? { imported: true } : {}) }), ...(sheet ? { state: 'importedPrivate' } : {}), updatedAt: song.updatedAt };
}

/**
 * One of a backup's songs as it's put back: that of whoever is signed in (`me`), or signs in next (`restored` until then, syncMine).
 * The account may have deleted it since (`askedToGo`): the next sync looks. An import's confirmation counts only where the
 * file says it's theirs.
 */
export function restoredSong({ restored, ...record }, me = account.me?.id) {
    const song = record.savedVersion > 0 ? { ...record, askedToGo: true } : record;
    if (!me) return { ...song, restored: true };
    if (record.accountId ? record.accountId !== me : isImport(record) && !(record.savedVersion > 0) && record.confirmedBy !== me) return passedOn(record);
    if (record.accountId || record.confirmedBy === me || !isImport(record)) return song;
    const { source, rights, confirmedBy, copiedFrom, ...rest } = song; // from before songs said whose they are
    return { ...rest, imported: true };
}

/** One that was put back with no one signed in, now that `who` is: deleted since, it's never brought back, and only its own account hears of it. */
function restoredTo(record, who) {
    const { restored, ...song } = record;
    if (!record.deleted) return restoredSong(record, who);
    return record.accountId && record.accountId !== who ? null : song;
}

/**
 * A song put back after its account deleted it: a new one there (asNew), saved now or at the next sync. It's still that
 * account's (`accountId`): send() never puts it in another. `from`: what an Undo puts back when it's gone from here too.
 * Resolves to its id; null when it was deleted here meanwhile.
 */
async function backAgain(id, { accountId, from = null, ask = byItself }) {
    const again = (song) => asNew({ ...song, accountId: song.accountId ?? accountId });
    const back = await renew(id, (now) => (now?.deleted || !(now ?? from) ? undefined : again(now ?? from)));
    await readDevice();
    if (!back || back.deleted) return null;
    if (signedIn() && back.pending) await send(back.id, { ask });
    return back.id;
}

/** The account has deleted `id`: it leaves the device too, unless it was put back meanwhile. */
async function deletedThere(id, who, ask = byItself) {
    if (await kept(id, (now) => (now?.deleted ? null : undefined))) await backAgain(id, { accountId: who, ask });
}

/** A template marked deleted here: the account told (it stays marked if that fails, for the next sync). */
async function sendDelete(id) {
    try {
        const record = await db.get('templates', id);
        if (!record?.deleted || !signedIn()) return;
        const who = account.me.id;
        if (notTheirs(record, who)) return; // another account is here now
        await byItself(() => api.templates.delete(id));
        await deletedThere(id, who);
    } catch (error) {
        console.warn('The template will be deleted from the account later', error);
    }
}

/**
 * Brings the device level with the account: deletions and unsent versions go up; templates made
 * on another device, and newer versions, come down (`templates.show` has the JSON). One at a time, and one that
 * stands still is ended (js/one-run.js): a request without an answer held up every later sync, and the pages that
 * wait for it (a song's, the AI choir's), until the app was opened again.
 * People go on writing while it runs: what it read before its requests only says what to look at. Each song is judged, and
 * written (`write`), as it is by then.
 */
const syncMine = oneRun(async (run, who) => {
    const ask = async (what) => {
        if (account.me?.id !== who) run.end(); // someone else is here now
        return run.outside(() => askedIn(run, what));
    };
    mine.syncing = true;
    try {
        await claimMine(who);
        const local = new Map((await db.all('templates')).filter((r) => !notTheirs(r, who)).map((r) => [r.id, r]));
        for (const { id } of [...local.values()].filter((r) => r.deleted && !undoOpen(r))) {
            if (!(await db.get('templates', id))?.deleted) continue; // put back since
            await ask(() => api.templates.delete(id));
            await deletedThere(id, who, ask);
        }
        const server = [];
        let cursor;
        do {
            const page = await ask(() => api.templates.mine({ cursor }));
            server.push(...page.data);
            cursor = page.meta?.nextCursor ?? null;
        } while (cursor);
        const here = [...local.values()].filter((r) => !r.deleted);
        const wasHere = new Set(here.map((r) => r.id));
        for (const item of server) {
            // Shared while this account has no Plus (plus_private), and a song we gave them: as the account says.
            const flags = { plusNeeded: item.plusNeeded === true, given: item.given === true };
            let comes = false;
            await write(item.id, (now) => {
                comes = !now && !local.has(item.id); // else it was deleted here meanwhile
                // Deleted here with its Undo still showing, or put back by it since this sync began: as this device has it.
                if (!now || now.deleted || !wasHere.has(item.id)) return undefined;
                comes = !now.pending && item.version > now.savedVersion;
                const settled = !comes && !now.pending && now.state !== 'saved';
                const marked = !comes && (item.imported ? !isImport(now) : !!now.imported && !now.source); // as the account has it: a copy of an import is one
                const flagged = !comes && (now.plusNeeded !== flags.plusNeeded || now.given !== flags.given);
                if (!now.askedToGo && now.accountId === who && !settled && !marked && !flagged) return undefined;
                const { askedToGo, ...song } = now; // still there: a deletion that was asked for never came
                return { ...song, accountId: who, ...(comes ? {} : flags), ...(settled ? { state: item.readOnly ? 'readOnly' : 'saved' } : {}), ...(marked ? { imported: item.imported === true } : {}) };
            });
            if (!comes) continue;
            const { data } = await ask(() => api.templates.show(item.id));
            const template = validateTemplate(data.template);
            await write(item.id, (now) => {
                // Changed or deleted here while it came: as this device has it, and a change goes up as the next version.
                if (now ? now.deleted || now.pending || now.savedVersion >= item.version : local.has(item.id)) return undefined;
                return {
                    id: item.id,
                    template,
                    visibility: item.visibility,
                    libraryOptIn: item.libraryOptIn,
                    ...(item.imported ? { imported: true } : {}),
                    ...(now?.was ? { was: now.was } : {}),
                    ...flags,
                    savedVersion: item.version,
                    accountId: who,
                    state: item.readOnly ? 'readOnly' : 'saved',
                    pending: false,
                    deleted: false,
                    createdAt: Date.parse(item.createdAt) || Date.now(),
                    updatedAt: Date.parse(item.updatedAt) || Date.now(),
                };
            });
        }
        // Saved before (as this sync began: one saved since may not be in its list) but gone from the account: deleted on
        // another device, unless it was changed here since.
        const onServer = new Set(server.map((s) => s.id));
        for (const { id, savedVersion } of here) {
            const gone = savedVersion > 0 && !onServer.has(id);
            const now = await write(id, (record) => (gone && record && !record.deleted && !notTheirs(record, who) && !record.pending && !record.askedToGo ? null : undefined));
            if (!now || now.deleted || notTheirs(now, who)) continue; // (another account's is put away: forgetMine)
            const waits = now.pending && !refusedAsItIs(now);
            // Changed here since (or put back by an Undo), it comes back as a new song: the account never takes a deleted id again.
            if (gone && (now.askedToGo || waits)) await backAgain(id, { accountId: who, ask });
            else if (waits) await send(id, { ask });
        }
    } finally {
        mine.syncing = false;
        await readDevice();
    }
});

/**
 * Saves a draft (the creator autosaves); returns its time. Whose it is (`accountId`: who was signed in as it was begun) stays as the
 * device has it: once that account is deleted it's no one's (disownMine), and one begun with no one signed in is whose it is
 * from their first sync (syncMine). Another account's is put away, as its songs are: not listed, nor opened (loadDraft).
 */
export async function saveDraft(draft) {
    const record = await writeDraft(draft.id, (now) => ({ ...JSON.parse(JSON.stringify(draft)), ...(now ? { accountId: now.accountId ?? null } : {}), updatedAt: Date.now() }));
    const i = mine.drafts.findIndex((d) => d.id === record.id);
    if (i >= 0) mine.drafts.splice(i, 1);
    if (!putAway(record)) mine.drafts.unshift(record);
    return record.updatedAt;
}

/** A draft changed in one transaction, as a song is (write). `change(now)`: the draft to keep, or nothing to leave it. */
const writeDraft = (id, change) => db.together(['templateDrafts'], async (at) => {
    const next = change((await at.get('templateDrafts', id)) ?? null);
    if (next) await at.put('templateDrafts', next);
    return next;
});

/** Whose a draft is, for saveTemplate's `whose` (null: no one's, or begun before drafts said). */
export const draftOwner = async (id) => (await db.get('templateDrafts', id))?.accountId ?? null;

/** A draft, put right as a template is (a note without a pitch, chords past the end). Null for another account's. */
export async function loadDraft(id) {
    const draft = await db.get('templateDrafts', id);
    if (draft && putAway(draft)) return null;
    if (!draft?.template?.parts) return draft;
    const repaired = repairTemplate(draft.template);
    if (!repaired.changed) return draft;
    const fixed = { ...draft, template: repaired.template };
    await db.put('templateDrafts', fixed);
    return fixed;
}

/**
 * A draft discarded. Hands back an undo that puts it back exactly as it was (the same record, its
 * sung lines and its place among the drafts), or null when there was nothing to discard.
 */
export async function discardDraft(id) {
    // A hummed draft's humming goes with it (js/own-choir.js keepHum); a saved song's moved to the song first.
    await db.remove('audio', `hum:${id}`).catch((error) => console.warn('A kept hum was not removed', error));
    const kept = await db.get('templateDrafts', id);
    await db.remove('templateDrafts', id);
    mine.drafts = mine.drafts.filter((d) => d.id !== id);
    if (!kept) return null;
    return async () => {
        await db.put('templateDrafts', kept);
        if (putAway(kept)) return;
        mine.drafts = [...mine.drafts.filter((d) => d.id !== id), kept].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    };
}

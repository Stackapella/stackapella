// Cloud save (docs/backend-plan.md C5; contract/api.md "Projects and cloud save"). The device stays
// the working copy: every change goes into the outbox, and while signed in it's sent to the account
// in order (a project before its parts, a part before its takes, a take before the part that points
// at it); `sync.pull` brings back what other devices changed. A stale save is a conflict the person
// settles ("Changed on another device: keep mine or use theirs"). Beta singers' recording projects
// and the course's own lesson songs never sync (decided: they'd count toward the plan's projects).
//
// The device keeps each part's current take inline (its samples by part id, as before M4); the
// account keeps takes as their own immutable records. A new recording gets a take id (`takeId`)
// here, and `syncedTakeId` says which one the account has.
//
// `ownVersion` is the version this device's own save (or choice) gave a record. A screen still holding
// an older copy saves on top of that freely; but over a version that came from another device it
// saves at the version it read, so the account asks (js/stores/projects.js, keepSync).
//
// createSync() takes its dependencies, so tests/sync.test.js runs it against a fake account.

import { isSaved } from './api.js';
import { DELETED, isChoirTake, keptTake, notTheirs } from './choir-take-state.js';
import { keptFrom, keptKey } from './kept-takes.js';
import { oneRun } from './one-run.js';
import { uploadTime } from './silence.js';

export const ORDER = { restoreProject: -1, score: 0, project: 0, part: 1, deleteTake: 2, deletePart: 2, deleteProject: 3 };
const PROJECT_FIELDS = ['id', 'title', 'bpm', 'key', 'timeSignature', 'createdAt', 'updatedAt', 'version', 'ownVersion', 'binnedAt', 'readOnly', 'notSaved', 'bytes', 'shared', 'accountId', 'restored', 'awayFor'];
const PART_TAKE_FIELDS = ['offsetSeconds', 'sampleRate', 'frames', 'peaks', 'framesPerPeak'];
const PART_OWN_FIELDS = ['id', 'projectId', 'name', 'color', 'order', 'volume', 'pan', 'muted', 'solo', 'templatePartKey', 'createdAt', 'updatedAt', 'version', 'ownVersion', 'takeId', 'syncedTakeId', 'nudgeSeconds', 'takeWaiting', 'scoring', 'createdBy'];
// What the person sees and sets: a conflict on anything else (the practice state in `settings`) is
// merged without asking (contract/api.md, "Projects and cloud save").
const PROJECT_CORE = ['title', 'bpm', 'key', 'timeSignature'];
const PART_CORE = ['name', 'color', 'order', 'volume', 'pan', 'muted', 'solo', 'nudgeFrames', 'trimStartFrames', 'trimEndFrames', 'currentTakeId'];
// Worked out again on the device (the guide's outline), never sent.
const PART_DERIVED = ['guidePeaks', 'guidePeaksRate', 'guideSeconds'];
// How a flight of Fly the Song was flown, the pitch they sang moment by moment (js/flight-take.js, keepFlight): it stays on the device. The account has it
// only with a flight they share, as the privacy notice says; a long song's is also more than a part's settings may hold.
// Nor the earlier takes kept here (projects.js, keptTakes): each has its whole waveform, far more than settings may hold, so a part sung again was refused
// and the account went on playing its first take (2026-12-23). The account has every take anyway, in its own history.
// Nor who sang the take that plays (`sungBy`, js/stores/projects.js), nor that the account's take is still to come down to a part (`comes`, below).
const PART_DEVICE_ONLY = ['flight', 'keptTakes', 'takeWas', 'takeRefused', 'backFor', 'sungBy', 'comes'];

const SCORING_WAIT_MS = 120_000;
const TAKE_TRIES = 3; // how often a take the account can't make anything of is sent before it stays on the device
const iso = (ms) => new Date(ms ?? Date.now()).toISOString();
const ms = (text) => (text ? Date.parse(text) : Date.now());
const omit = (record, fields) => Object.fromEntries(Object.entries(record).filter(([key]) => !fields.includes(key)));

/**
 * A project never sent to the account: a beta singer's recording, a lesson's own song, or a
 * friend's project this person was removed from (kept here to listen to), or an AI choir's take not yet sent
 * (js/choir-take-state.js).
 */
export const staysOnDevice = (project) => !!(project?.beta || project?.course || project?.shared?.removed || keptTake(project));

/**
 * In a friend's project (contract/api.md, "Collaboration"), a singer changes only the parts they
 * made: the project and everyone else's parts are the owner's and theirs.
 */
export const mayChangePart = (project, part, me) => !project?.shared || (!!me && part?.createdBy?.id === me);

/** What projects.save sends for a project on the device. */
export function projectBody(project, changeId) {
    return {
        changeId,
        version: project.version ?? 0,
        title: project.title ?? '',
        bpm: project.bpm ?? 90,
        key: project.key ?? null,
        timeSignature: project.timeSignature ?? '4/4',
        template: project.template ? { id: project.template.id, version: project.template.version } : null,
        settings: omit(project, PROJECT_FIELDS),
        createdAt: iso(project.createdAt),
    };
}

/** What parts.save sends for a part on the device, pointing at `currentTakeId`. */
export function partBody(part, changeId, currentTakeId) {
    return {
        changeId,
        projectId: part.projectId,
        version: part.version ?? 0,
        order: part.order ?? 0,
        name: (part.name?.trim() || String((part.order ?? 0) + 1)).slice(0, 60), // never blank on the account
        color: (part.color ?? '#4ccfb0').toLowerCase(),
        volume: part.volume ?? 1,
        pan: part.pan ?? 0,
        muted: !!part.muted,
        solo: !!part.solo,
        nudgeFrames: part.sampleRate ? Math.round((part.nudgeSeconds ?? 0) * part.sampleRate) : 0,
        trimStartFrames: part.trimStartFrames ?? 0,
        trimEndFrames: part.trimEndFrames ?? 0,
        templatePartKey: part.templatePartKey ?? null,
        ...(part.kind ? { kind: part.kind } : {}), // an instrument's credits say played by (left out, the stored one stays)
        currentTakeId,
        settings: omit(part, [...PART_OWN_FIELDS, ...PART_TAKE_FIELDS, ...PART_DERIVED, ...PART_DEVICE_ONLY, 'trimStartFrames', 'trimEndFrames']),
        createdAt: iso(part.createdAt),
    };
}

/** The account's project as the device keeps it (its settings spread back in). */
export function projectFromServer(server, local = null) {
    return {
        ...(local ?? {}),
        ...(server.settings ?? {}),
        id: server.id,
        title: server.title ?? '',
        bpm: server.bpm,
        key: server.key,
        timeSignature: server.timeSignature,
        createdAt: ms(server.createdAt),
        updatedAt: ms(server.updatedAt),
        version: server.version,
        ownVersion: null,
        readOnly: server.readOnly ?? null,
        notSaved: null,
        bytes: server.bytes ?? local?.bytes ?? null,
    };
}

/** A recording made here that the account doesn't have yet: never replaced by a pull. */
const unsent = (part) => part.frames > 0 && !!part.takeId && part.takeId !== part.syncedTakeId;

/** The account's part (and its current take, when there is one) as the device keeps it. */
export function partFromServer(server, take, local = null) {
    const sampleRate = take?.sampleRate ?? local?.sampleRate ?? null;
    return {
        ...(local ? omit(local, PART_TAKE_FIELDS) : {}),
        ...omit(server.settings ?? {}, PART_DEVICE_ONLY),
        id: server.id,
        projectId: server.projectId,
        name: server.name,
        color: server.color,
        order: server.order,
        volume: server.volume,
        pan: server.pan,
        muted: server.muted,
        solo: server.solo,
        templatePartKey: server.templatePartKey ?? null,
        createdBy: server.createdBy ?? null, // a friend's part: who sang it
        trimStartFrames: server.trimStartFrames ?? 0,
        trimEndFrames: server.trimEndFrames ?? 0,
        createdAt: ms(server.createdAt),
        version: server.version,
        ownVersion: null,
        takeId: server.currentTakeId ?? null,
        takeWas: local && local.takeId === server.currentTakeId ? local.takeWas ?? null : null,
        sungBy: local && local.takeId === server.currentTakeId ? local.sungBy ?? null : null,
        comes: null,
        syncedTakeId: server.currentTakeId ?? null,
        sampleRate,
        frames: take ? take.frames : 0,
        offsetSeconds: take ? take.offsetFrames / take.sampleRate : 0,
        nudgeSeconds: take && sampleRate ? server.nudgeFrames / sampleRate : 0,
        peaks: take?.peaks ?? null,
        framesPerPeak: take?.framesPerPeak ?? 512,
    };
}

/**
 * The sync, over its dependencies:
 * - `api`: the contract's functions (api.js's `api`);
 * - `db`: db.js's get, put, remove, all, allBy, keys, getAudio, putAudio, together, toInt16, toFloat32;
 * - `upload(url, { method, headers, body }, { heard, signal })`: the presigned PUT (js/silence.js sendFile);
 * - `askedIn(run, ask)`: `ask()`, its requests the run's (api.js askedIn);
 * - `loadTake(url, sampleRate, { heard, signal })`: a take's FLAC, decoded at its own rate, as a Float32Array;
 * - `signedIn()`: whether to send at all; `name()`: what the one signed in is called; `uuid()`; `sha256(blob)`; `encode(samples, rate)`: a WAV Blob.
 * - `disownMine(was, its, goOn)`, `claimMine(me)`: what `disown` and `moveIn` do for songs, done for those written here (stores/templates.js);
 * - `signedOutHere(id)`: whether that account's last sign-out on this device was the person's own, answered by the account. Else nothing here knows that the
 *   account still has their songs (it may have been deleted on another device), and they're put away, not taken off;
 * - `openSong(id)`: whether that song is open, or has a take that isn't saved yet: it's never given another id meanwhile.
 * - `onRefused(part)`: a recording that will stay on this device, told once for each.
 * `onChange(kind, ids)` hears what a pull changed; `onState(state)` the state for the screen.
 */
export function createSync(deps) {
    const { db } = deps;
    let mendedFor; // whose takes let go of were looked for already (mend)

    const state = { pending: 0, conflicts: [], waiting: null, offline: false, lastSynced: null };
    const shared = { state, again: false, restUntil: 0, conflicts, setConflicts, enqueue, lookAgain, othersOut };
    const report = () => deps.onState?.({ ...state });
    const whose = () => deps.me?.() ?? null;

    async function conflicts() {
        return (await db.get('meta', 'conflicts')) ?? [];
    }
    async function setConflicts(list, together = db.together) {
        await together(['meta'], (at) => at.put('meta', list, 'conflicts'));
        state.conflicts = list;
        report();
    }

    /** The songs to look at again on the next pull: `ids` put there, those in `done` taken away. */
    function lookAgain(ids, done = [], together = db.together) {
        return together(['meta'], async (at) => {
            const now = ((await at.get('meta', 'recheck')) ?? []).filter((id) => !done.includes(id));
            await at.put('meta', [...new Set([...now, ...ids])], 'recheck');
        });
    }

    /** A record changed on the device: it goes to the account (with a fresh changeId). */
    async function enqueue(kind, targetId, extra = {}) {
        const entry = entryOf(deps, kind, targetId, extra);
        const store = { part: 'parts', project: 'projects' }[kind];
        if (!store) return void (await db.put('outbox', entry));
        await db.together(['outbox', store, 'meta'], async (at) => {
            // Deleted since it was saved, here or in another tab: there's nothing to send, and its delete still goes.
            const record = await at.get(store, targetId);
            if (!record) return;
            if (kind === 'project') await claimed(at, record, whose()); // a tab of the last account's too: what it saves is theirs
            // Saved again before its delete went (an Undo): the delete never goes.
            await at.remove('outbox', `${kind === 'part' ? 'deletePart' : 'deleteProject'}:${targetId}`);
            await at.put('outbox', entry);
        });
    }

    /** Whether that account was deleted here. The browser may still say they're who's here: the page was closed before it was told, and opens as theirs until the server answers. */
    const isGone = async (at, who) => {
        for (const list of ['gone', 'wereGone']) if (((await at.get('meta', list)) ?? []).includes(who)) return true;
        return false;
    };

    /** A song says whose it is from the first time it's to go up, so that it goes to no one else however long that takes. One put back from a backup, once restoredFor is done with it. */
    async function claimed(at, project, me) {
        if (me && unclaimed(project) && !project.restored && !(await isGone(at, me))) await at.put('projects', { ...project, accountId: me, restored: null });
    }
    /**
     * A song put back from a backup (backup.js), now that it's known whose it is to be. A friend's song: what no one is said to have sung is `me`'s, whoever's name
     * is on the part. One of someone's own: back in the account it was in (`restored` says which), it's all as it was; in another's, what a friend sang in it
     * isn't the next one's (as in disown), and waits here for the friend. A file from before songs said whose they are says nothing: it's taken for their own.
     * One there's no room for yet comes with a later run, and stops none of the others.
     */
    async function restoredFor(me, songStep, songs = null) {
        const back = (songs ?? (await db.all('projects'))).filter((project) => project.restored && !project.awayFor);
        const ids = (of) => back.filter(of).map(({ id }) => id);
        const own = (project) => unsettled(project) && !anothers(project, me);
        const settle = async (id) => {
            const friendsOwn = (song, part) => (typeof song.restored === 'string' && song.restored !== me && own(song) ? friendIn(song, part, me) : null);
            while (await songStep((at) => partOut(at, id, friendsOwn, null, friendsShare)));
            await songStep(async (at) => {
                const project = await at.get('projects', id);
                if (!own(project)) return;
                for (const part of await at.allBy('parts', 'projectId', id)) await at.put('parts', sungHere(part, null)); // from here on it's as any song of theirs
                await at.put('projects', { ...project, restored: null });
            });
            mendedFor = undefined; // what of it was held back is looked for once more in this visit
        };
        await each(ids(own), async (id) => {
            try {
                await settle(id);
            } catch (error) {
                // It's to be `me`'s all the same: it leaves with what they sing in it since, should someone else sign in before there's room (forget).
                await songStep(async (at) => {
                    const project = await at.get('projects', id);
                    if (unsettled(project) && !project.accountId) await at.put('projects', { ...project, accountId: me });
                });
                throw error;
            }
        });
        await each(ids((project) => project.shared), async (id) => {
            await songStep(async (at) => {
                const project = await at.get('projects', id);
                if (!project?.restored || !project.shared || project.awayFor) return;
                // Only what says no one was signed in: a take that names its singer is that one's still, however long ago the song was put back. A guest's part
                // gets its name as it goes up (guests).
                for (const part of (await at.allBy('parts', 'projectId', id)).filter((one) => waits(one) && !guests(project, one))) {
                    const keptTakes = part.keptTakes?.map((kept) => (!kept.synced && kept.by === null ? { ...kept, by: me } : kept));
                    await at.put('parts', { ...part, sungBy: unsent(part) && part.sungBy === null ? me : part.sungBy, keptTakes });
                }
                await at.put('projects', { ...project, restored: null });
            });
        });
    }
    /** The songs from before songs said it, and those made while no one knew. Another's that are still here go on out, and `me`'s that aren't all back come. */
    async function claim(me) {
        if (me) await finishGone(me);
        const songs = me ? await db.all('projects') : [];
        // Someone else may move in from another tab meanwhile, or sign in here: from then on the songs are where that puts them, a step of this halfway or not.
        const notMine = async (at) => whose() !== me || ((await at.get('meta', 'owner')) ?? me) !== me;
        const songStep = (work) => db.together(PLACES, async (at) => {
            if (await notMine(at)) throw Object.assign(new Error('Another account is signed in now'), { code: 'another_account' });
            return work(at);
        });
        // One noted for another account after its songs were put away: a tab of theirs was still open. Or there was no room for it then.
        const out = songs.filter((project) => (project.awayFor ? project.awayFor.account !== me : anothers(project, me) && !project.shared)).map((project) => project.id);
        if (out.length) {
            const waiting = await db.all('outbox');
            const marked = [];
            await each(out, (id) => songStep(async (at) => {
                const now = await at.get('projects', id);
                if (!now || !(now.awayFor ? now.awayFor.account !== me : anothers(now, me))) return;
                if (!now.awayFor) marked.push(id);
                await mark(at, now, now.accountId, waiting);
            }));
            await each(out, (id) => carryAway(id, songStep));
            if (marked.length) deps.onChange?.(marked.map((id) => ({ kind: 'project', id, removed: true })));
        }
        if (me && !(await isGone(db, me))) await restoredFor(me, songStep, songs);
        const back = me ? await takeBack(me, songStep, songs) : [];
        if (back.length) deps.onChange?.(back.map((id) => ({ kind: 'project', id })));
        const ids = songs.filter(unclaimed).map((project) => project.id);
        if (!ids.length) return;
        await db.together(['projects', 'meta'], async (at) => {
            if (await notMine(at)) return;
            for (const id of ids) {
                const project = await at.get('projects', id);
                if (project) await claimed(at, project, me);
            }
        });
    }

    /** Deleted accounts whose songs aren't all free yet: that broke off, or there was no room. Gone on with, whoever is here or no one. Resolves to those there were. */
    async function finishGone(me = null) {
        const ids = ((await db.get('meta', 'gone')) ?? []).filter((id) => id !== me);
        for (const id of ids) await disown(id);
        return ids;
    }

    /**
     * No one is signed in: the songs of deleted accounts that were put away as someone signed in (waitHere) show again. It stops, wherever it is, once someone
     * signs in, in this tab or another: they go out again then. Resolves to those that are back.
     */
    async function showDeleted() {
        const none = () => whose() === null && (deps.lastHere?.() ?? null) === null;
        const step = (work, stores = PLACES) => db.together(stores, async (at) => {
            if (!none()) throw Object.assign(new Error('Someone is signed in now'), { code: 'another_account' });
            return work(at);
        });
        const show = async () => {
            if (!none()) return [];
            const away = `${AWAY}${DELETED}:`;
            for (const key of (await db.keys('meta')).map(String).filter((one) => one.startsWith(away))) {
                const id = key.slice(away.length);
                const [here, row] = [await db.get('projects', id), await db.get('meta', key)];
                if (row?.freed || (here && (here.awayFor?.account ?? here.accountId) !== DELETED)) await each([id], () => free(DELETED, id, step)); // someone's own copy of it is there, or was as this broke off: a song of its own
            }
            return takeBack(DELETED, step);
        };
        try {
            return await (deps.alone ?? ((work) => work()))(show);
        } catch (error) {
            if (error?.code !== 'another_account') throw error;
            return [];
        }
    }

    /** A project or part was deleted on the device: its saves go, and the account is told if it knows it. */
    async function enqueueDelete(kind, record) {
        const entries = await db.all('outbox');
        for (const e of entries) {
            if (e.targetId === record.id || (kind === 'project' && e.projectId === record.id)) await db.remove('outbox', e.key);
        }
        if (record.version > 0) await enqueue(kind === 'project' ? 'deleteProject' : 'deletePart', record.id, { version: record.version });
    }

    /**
     * An Undo of a project's delete. It may be on its way, sent with its answer still to come, so the account is always asked to bring the song back from the
     * bin: one that isn't there stays as it is.
     */
    async function undoDelete(project) {
        await db.remove('outbox', `deleteProject:${project.id}`);
        if (project.version > 0) {
            await enqueue('restoreProject', project.id);
            await lookAgain([project.id]); // what another device did to it meanwhile was passed over
        }
        await enqueue('project', project.id);
        for (const part of await db.allBy('parts', 'projectId', project.id)) {
            // Asked for by hand: its takes bring it back whatever they did before.
            if (part.backFor) await db.together(['parts'], async (at) => {
                const now = await at.get('parts', part.id);
                if (now) await at.put('parts', { ...now, backFor: null });
            });
            await enqueue('part', part.id, { projectId: project.id });
        }
    }

    /** `work` for each of these songs: one that fails (no room for it, say) stops none of the others. Resolves to those that did. */
    async function each(ids, work) {
        const failed = [];
        for (const id of ids) {
            try {
                await work(id);
            } catch (error) {
                if (['another_account', 'another_move'].includes(error?.code)) throw error; // someone else moves the songs now
                console.warn('A song could not be moved out of the way, or back, yet', id, error);
                failed.push(id);
            }
        }
        return failed;
    }

    /**
     * The device is `me`'s from here on: the last account's songs leave it first (`more`: whatever else of theirs does), those of `me`'s that were put away
     * while someone else was here come back, and what's no one's is theirs. Whether it was another's before.
     *
     * One tab at a time (deps.alone, a lock across tabs): two at once would carry the same song in and out without end. A phone may have frozen the tab that
     * has the lock, so the next one goes on without it after a while. Awake again, the frozen one finds at its next step that the songs are another's to move
     * (meta's `moving` and `owner`), and stops: it waits, and starts again if `me` is still who signed in last in this browser. `kept`: who that was said to be
     * as `me` signed in: someone else, or no one, only where there was no room to write `me` down, and then it says nothing.
     */
    async function moveIn(me, more = null, kept = me) {
        const alone = deps.alone ?? ((work) => work());
        for (;;) {
            try {
                return await alone(() => moveOnce(me, more, kept));
            } catch (error) {
                if (error?.code !== 'another_move') throw error;
                await (deps.pause ?? pause)();
            }
        }
    }

    /**
     * Whether `me` still is who's here. Signed out while this waited for its turn, in another tab or as their account was deleted, what's no one's stays so. Not
     * where a browser keeps nothing (localStorage off, or full): it can't say who is here, so nothing is given to anyone but by their own sync (claim).
     */
    const isHere = (me) => !deps.lastHere || deps.lastHere() === me;
    /** What's no one's is `me`'s with the device, not only once it's to go up: signed out again a moment later, they'd have left it to whoever signs in next. */
    const claimNoOnes = async (me, step) => each((await db.all('projects')).filter(unclaimed).map(({ id }) => id), (id) => step(async (at) => {
        const project = await at.get('projects', id);
        if (project && isHere(me)) await claimed(at, project, me);
    }));

    /** `me` signed in, and the device is theirs already: what's no one's is theirs without waiting for the tabs that move songs. They may be gone again before it's their turn. */
    const claimHere = (me) => claimNoOnes(me, (work) => db.together(PLACES, async (at) => ((await at.get('meta', 'owner')) === me ? work(at) : undefined)));

    async function moveOnce(me, more, kept) {
        // Someone else has signed in since, in another tab: the device is theirs, and that tab's to see to.
        const past = () => ![null, me, kept].includes(deps.lastHere?.() ?? null);
        if (past()) return true;
        const mine = deps.uuid();
        const begin = (say) => db.together(['meta'], async (at) => {
            const was = (await at.get('meta', 'owner')) ?? null;
            if (say && was && was !== me) await at.put('meta', mine, 'moving');
            return was;
        });
        // With no room even for that it goes on: whose the device is says at each step whether another tab went past.
        let said = true;
        const owner = await begin(true).catch((error) => {
            console.warn('No room to say which tab moves the songs', error);
            said = false;
            return begin(false);
        });
        const others = !!owner && owner !== me;
        let may = others ? [owner, LEAVING + owner.replace(LEAVING, '')] : [null, me]; // whose it is while this tab moves them
        if (past()) return true; // looked at once more: a phone can freeze a tab for as long as it likes, right here too
        const step = (work, stores = PLACES) => db.together(stores, async (at) => {
            if (past() || (others && said && (await at.get('meta', 'moving')) !== mine) || !may.includes((await at.get('meta', 'owner')) ?? null)) throw Object.assign(new Error('Another tab moves the songs now'), { code: 'another_move' });
            return work(at);
        });
        const adopted = `adopted:${me}`;
        if (others) {
            // Theirs were leaving, or on their way back, when that broke off: none of it is done over. They only come back.
            if (owner !== LEAVING + me) {
                await forget(owner, step);
                await step(() => {}, ['meta']);
                await more?.(owner.replace(LEAVING, ''));
            }
            mendedFor = undefined;
            shared.restUntil = 0;
            await step(async (at) => {
                await at.remove('meta', adopted);
                // Those of `me`'s that are safe in the account may have been deleted here: all of it comes down again.
                await at.remove('meta', 'cursor');
                await at.remove('meta', 'recheck');
                // Broken off from here on, with someone else signing in next: what's back of `me`'s by then leaves again as theirs.
                await at.put('meta', LEAVING + me, 'owner');
            }, ['meta']);
            may = [LEAVING + me];
            await setConflicts([]);
        }
        if (SAVED_GO_ON) await disown(DELETED); // those put away before that
        if (!(await isGone(db, me))) await restoredFor(me, step);
        await takeBack(me, step); // before it's said to be theirs: no run of theirs has brought the same song down by then
        await claimNoOnes(me, step);
        await step(async (at) => {
            await at.put('meta', me, 'owner');
            await at.remove('meta', 'moving');
        }, ['meta']);
        if (isHere(me) && !(await isGone(db, me))) await deps.claimMine?.(me); // and the songs written here (stores/templates.js)
        if ((isHere(me) || (kept !== me && whose() === me)) && !(await db.get('meta', adopted))) { // `kept`: a browser that keeps nothing
            await adopt();
            await db.put('meta', true, adopted);
        }
        return others;
    }

    /**
     * Another account signed in on this device: the last account's projects leave the device (they're
     * safe in that account, where the person signed out here themselves; else they're put away until it's back: mark, carryAway), with the sync's own state; a guest's
     * stay, to move into this account as on a first sign-in. `was`: whose the device was (meta's `owner`). That it's no longer theirs is written first: a run of theirs
     * still under way in another tab then writes nothing more (workFor), and one cut short here is done again.
     */
    async function forget(was = null, songStep = anyStep) {
        was = was?.replace(LEAVING, '') ?? null;
        const leaving = async () => void (was && (await songStep((at) => at.put('meta', LEAVING + was, 'owner'), ['meta'])));
        await leaving().catch((error) => {
            if (error?.code === 'another_move') throw error;
            console.warn('No room to say whose songs are leaving, until some have left', error);
        });
        mendedFor = undefined;
        shared.restUntil = 0;
        const waiting = await db.all('outbox');
        const safeThere = deps.signedOutHere?.(was) ?? false;
        const away = new Set();
        const tried = new Set();
        // What someone else sang into it goes to them first, whatever becomes of the rest. With no room for that, it leaves with the song.
        const leave = async (id) => {
            const again = tried.has(id);
            tried.add(id);
            const step = (others) => songStep(async (at) => (others && (await otherOut(at, was, id))) || (await leaveNow(at, id), false));
            try {
                while (await step(true));
            } catch (error) {
                if (!again || error?.code === 'another_move') throw error;
                console.warn('What someone else sang in a song leaves with it', id, error);
                await step(false);
            }
        };
        const leaveNow = async (at, id) => {
            const project = await at.get('projects', id);
            if (!project || (project.restored && !project.accountId)) return; // put back from a backup with no one signed in: theirs who signs in next
            const parts = await at.allBy('parts', 'projectId', id);
            const account = project.awayFor?.account ?? project.accountId ?? (project.version > 0 ? was : null);
            const still = [];
            for (const entry of waiting) if (ofSong(entry, id) && (await at.get('outbox', entry.key))) still.push(entry); // one for what someone else sang has gone with it
            if (project.awayFor || (account && !apart(project) && (!safeThere || !(project.version > 0) || project.restored || (was && account !== was) || onlyHere(project, parts, still) || lastOf(project, parts)))) {
                away.add(id);
                return mark(at, project, account, waiting);
            }
            if (!(project.version > 0)) {
                // An AI choir's take from before takes said whose they are, never saved: it's the last account's, not this one's.
                if (was && isChoirTake(project) && project.choir.whose === undefined) await at.put('projects', { ...project, choir: { ...project.choir, whose: was } });
                return;
            }
            for (const part of parts) {
                for (const [, key] of soundsOf(part)) await at.remove('audio', key);
                await at.remove('parts', part.id);
            }
            await at.remove('projects', id);
        };
        // Those that are safe in the account go first: the room they leave is what the others may need.
        const stuck = await each(await each((await db.all('projects')).map(({ id }) => id), leave), leave);
        await leaving();
        stuck.push(...(await each([...away], (id) => carryAway(id, songStep))));
        await songStep(async (at) => {
            for (const entry of waiting) if (!stuck.some((id) => ofSong(entry, id))) await at.remove('outbox', entry.key);
            await at.remove('meta', 'cursor');
            await at.remove('meta', 'recheck');
        });
        await setConflicts([]);
    }

    // A song of an account's with something in it that hasn't gone up, while someone else is signed in here: out of where songs are, whole, with what waits to
    // go, so that nothing of the app's finds it, to show it, play it, count it, export it or send it. It goes in steps, as a phone that's nearly full has no
    // room for all of it twice: it's marked (`awayFor`: whose it is, and what of it waited to go), which hides it (choir-take-state.js, notTheirs); its sounds
    // go one by one; then its rows. Coming back, the same the other way. Broken off anywhere it stays hidden, and either way goes on from there.

    const anyStep = (work, stores = PLACES) => db.together(stores, work);

    /**
     * Who is signed in on this device, once it's theirs or is becoming theirs (moveIn): what the deleted account `was` leaves to no one is theirs in the same
     * step. Left without a name until their next run, it would be whoever's signs in after them, had they signed out by then.
     */
    async function whoIsHere(at, was) {
        const owner = (await at.get('meta', 'owner'))?.replace(LEAVING, '') ?? null;
        return owner && owner !== was && deps.lastHere?.() === owner && !(await isGone(at, owner)) ? owner : null;
    }

    /** The first step out. Marked already, what was noted of it since goes with it too. */
    async function mark(at, project, account, waiting) {
        const outbox = new Map((project.awayFor?.outbox ?? []).map((entry) => [entry.key, entry]));
        for (const { key } of waiting.filter((entry) => ofSong(entry, project.id))) {
            const entry = await at.get('outbox', key);
            if (!entry) continue;
            outbox.set(key, entry);
            await at.remove('outbox', key);
        }
        const whose = project.awayFor?.account ?? account;
        await at.put('projects', { ...project, accountId: project.shared ? project.accountId ?? null : whose, awayFor: { account: whose, outbox: [...outbox.values()] } });
    }

    /** The rest of the way out of a song that's marked. Put away before (a tab of theirs was still open, and saved it again), it's both: nothing is lost. */
    async function carryAway(id, songStep = anyStep) {
        const step = () => songStep(async (at) => {
            const project = await at.get('projects', id);
            if (!project?.awayFor) return false;
            if (await otherOut(at, null, id)) return true;
            const { awayFor: { account, outbox }, ...rest } = project;
            const parts = await at.allBy('parts', 'projectId', id);
            if (await soundOut(at, account, id, parts)) return true;
            await rowsOut(at, account, { project: rest, parts, outbox });
            await at.remove('projects', id);
            return false;
        });
        while (await step());
    }

    /** One sound of these parts', in a song of `account`'s, out of where sounds are. Whether there was one left. */
    async function soundOut(at, account, id, parts) {
        for (const part of parts) {
            for (const [take, key] of soundsOf(part)) {
                const sound = await at.get('audio', key);
                if (!sound) continue;
                const kept = key !== part.id ? part.keptTakes.find(({ takeId }) => takeId === take) : part.frames > 0 ? { ...keptFrom(part), takeId: take } : null;
                await at.put('meta', { part: part.id, kept, sound }, soundAway(account, id, take));
                await at.remove('audio', key);
                return true;
            }
        }
        return false;
    }

    /** Then its rows, with what was put away of it before. `here`: they're where songs are, and go from there; `saved`: see bothOf. */
    async function rowsOut(at, account, now, { here = true, saved = false } = {}) {
        const { id } = now.project;
        const key = `${AWAY}${account}:${id}`;
        const was = await at.get('meta', key);
        const heard = new Set();
        for (const take of was ? [...now.parts, ...was.parts].map(takeOf) : []) if (await at.get('meta', soundAway(account, id, take))) heard.add(take);
        await at.put('meta', was ? { ...bothOf(now, was, heard, saved), ...(was.freed ? { freed: was.freed } : {}) } : now, key);
        if (here) for (const part of now.parts) await at.remove('parts', part.id);
        // Saved in a tab of theirs that hadn't heard their account is deleted, after that was all seen to: it's to be freed as well (claim).
        if (((await at.get('meta', 'wereGone')) ?? []).includes(account)) await at.put('meta', [...new Set([...((await at.get('meta', 'gone')) ?? []), account])], 'gone');
    }

    /**
     * What someone else sang into a copy of a song that's `me`'s (or whose it's marked to be), in a tab of theirs that was still open: it's put away as
     * theirs, never sent from here, joined to this copy's own or taken from the device with it. One at a time; whether there was any.
     */
    const otherOut = (at, me, id) => partOut(at, id, (project, part) => anotherSinger(project, part, project.awayFor?.account ?? project.accountId ?? me), me);
    /** All of it. */
    async function othersOut(me, id, songStep = anyStep) {
        while (await songStep((at) => otherOut(at, me, id)));
    }

    /**
     * A part of a song that `whose(project, part)` names an account for, out to where that one's songs are put away: a sound of it, or then its row. Whether
     * there was any. The song may be put away itself, as `me`'s, with only such parts here. `share`: what of the part goes, and what stays.
     */
    async function partOut(at, id, whose, me = null, share = divided) {
        const away = me && (await at.get('meta', `${AWAY}${me}:${id}`));
        const project = (await at.get('projects', id)) ?? (away && !away.freed ? away.project : null);
        if (!project || apart(project)) return false;
        for (const part of await at.allBy('parts', 'projectId', id)) {
            const account = whose(project, part);
            if (!account) continue;
            const [theirs, rest] = share(project, part, account);
            if (await soundOut(at, account, id, [theirs])) return true;
            // Their own row of the song, if there's one; else as they'd have it, without what's only the other's to know of it.
            const row = (await at.get('meta', `${AWAY}${account}:${id}`))?.project ?? asSeenBy(account, project, part);
            await rowsOut(at, account, { project: row, parts: [theirs], outbox: [] }, { saved: share === friendsShare });
            if (rest) await at.put('parts', rest);
            if (!rest || toCome(rest)) await at.remove('outbox', `part:${part.id}`); // it was for what they sang
            if (!project.shared) await at.put('meta', [...new Set([...((await at.get('meta', 'recheck')) ?? []), id])], 'recheck'); // the account's own comes down there again
            return true;
        }
        return false;
    }

    /** The songs put away while `me` wasn't signed in here are theirs to see again, and go on up. Those there's no room for yet come with a later run. Resolves to those that are back. */
    async function takeBack(me, songStep = anyStep, songs = null) {
        const mine = `${AWAY}${me}:`;
        const ids = new Set((await db.keys('meta')).filter((key) => String(key).startsWith(mine)).map((key) => key.slice(mine.length)));
        for (const project of songs ?? (await db.all('projects'))) if (project.awayFor?.account === me) ids.add(project.id);
        const failed = await each(ids, (id) => bringHome(me, id, songStep));
        return [...ids].filter((id) => !failed.includes(id));
    }

    async function bringHome(me, id, songStep) {
        const key = `${AWAY}${me}:${id}`;
        // Saved here again since it was put away, by a tab of theirs that was still open: that goes with the rest first, and both come back as one.
        if ((await db.get('projects', id)) && (await db.get('meta', key))) {
            const waiting = await db.all('outbox');
            await songStep(async (at) => {
                const project = await at.get('projects', id);
                if (project) await mark(at, project, me, waiting);
            });
            await carryAway(id, songStep);
        }
        await othersOut(me, id, songStep); // one saved alone, with no row of the song after it, too
        await songStep(async (at) => {
            const away = await at.get('meta', key);
            if (!away || away.freed) return; // `freed`: its account was deleted (disown)
            // A take sung meanwhile in a tab of theirs that was still open, whose song's row never followed (the page closed, or there was no room): it's here
            // with its part alone. It plays, as the later one, and the one that was put away is among the earlier ones.
            const here = await at.allBy('parts', 'projectId', id);
            const heard = new Set();
            for (const part of here) if (await at.get('audio', part.id)) heard.add(takeOf(part));
            for (const part of here.length ? away.parts : []) if (await at.get('meta', soundAway(me, id, takeOf(part)))) heard.add(takeOf(part));
            const parts = here.length ? bothOf({ project: away.project, parts: here, outbox: [] }, away, heard).parts : away.parts;
            await at.put('projects', { ...away.project, awayFor: { account: me, outbox: away.outbox } });
            for (const part of parts) await at.put('parts', part);
            await at.remove('meta', key);
        });
        // A take its part no longer names, as one was sung over it while it was on its way out: among the earlier ones. Its sound is read only for that: a song
        // there's no room for is tried again with every run.
        const sounds = soundAway(me, id, '');
        const named = new Set((await db.allBy('parts', 'projectId', id)).flatMap(soundsOf).map(([take]) => sounds + take));
        for (const one of (await db.keys('meta')).filter((name) => String(name).startsWith(sounds) && !named.has(name))) {
            await songStep(async (at) => {
                const { part: partId, kept } = (await at.get('meta', one)) ?? {};
                const part = partId && (await at.get('parts', partId));
                // Its part was deleted meanwhile, in a tab of theirs that was still open. Only with the song itself here: gone out again, it has its parts with it.
                const here = (await at.get('projects', id))?.awayFor?.account === me && !(await at.get('meta', key));
                if (partId && !part && here) await at.remove('meta', one);
                if (part && kept && !soundsOf(part).some(([take]) => take === kept.takeId)) await at.put('parts', { ...part, keptTakes: [...(part.keptTakes ?? []), kept] });
            });
        }
        const step = () => songStep(async (at) => {
            const project = await at.get('projects', id);
            if (project?.awayFor?.account !== me) return false;
            for (const part of await at.allBy('parts', 'projectId', id)) {
                for (const [take, place] of soundsOf(part)) {
                    const from = soundAway(me, id, take);
                    const there = await at.get('meta', from);
                    if (!there) continue;
                    await at.put('audio', there.sound, place);
                    await at.remove('meta', from);
                    return true;
                }
            }
            const { awayFor, ...rest } = project;
            await at.put('projects', rest);
            for (const entry of awayFor.outbox) await at.put('outbox', entry);
            return false;
        });
        while (await step());
    }

    /**
     * An account was deleted, and all it had with it: what's here is the last of it. Its songs with something in them that never went up are no one's again, and
     * move into the next one that signs in; those that were all saved wait here (waitHere). As in forget, that the device is no longer theirs comes first:
     * another tab's next run would say they're theirs again. Wherever such a song is: where songs are, put away or on its way, or a friend's that they sang
     * in. It deletes nothing. Broken off, or with no room for all of it, it's gone on with later (claim). So it is while this browser still says they're who's
     * here (accountGone comes after it, and not at all if the page is closed first): whatever a tab still takes for theirs until then is freed again.
     */
    async function disown(was) {
        let its = false; // whether the copies here of friends' songs are theirs
        await db.together(['meta'], async (at) => {
            its = [was, LEAVING + was].includes(await at.get('meta', 'owner'));
            if ((await at.get('meta', 'owner')) === was) await at.put('meta', LEAVING + was, 'owner');
            await at.put('meta', [...new Set([...((await at.get('meta', 'gone')) ?? []), was])], 'gone');
        }).catch((error) => console.warn('No room to say whose account is gone', error));
        const failed = await each(['made here'], async () => { // the songs they wrote (stores/templates.js)
            await deps.disownMine?.(was, its, SAVED_GO_ON);
            const next = await whoIsHere(db, was);
            if (next) await deps.claimMine?.(next);
        });
        failed.push(...(await each((await db.all('projects')).map(({ id }) => id), async (id) => {
            const project = await db.get('projects', id);
            if (project?.awayFor?.account === was) return carryAway(id); // on its way: all of it out first, and then as the others there
            if (!project || project.awayFor || (!project.accountId && !project.shared)) return;
            // Theirs alone, in a song that's a friend's: what they sang there went with the account too.
            if (project.accountId !== was) {
                while (await anyStep((at) => partOut(at, id, (song, part) => (sungIn(song, part, was, its) ? was : null))));
                return;
            }
            await othersOut(was, id); // a friend's take isn't the next one's
            const goesOn = async (at) => {
                const now = await at.get('projects', id);
                const parts = await at.allBy('parts', 'projectId', id);
                return now && !now.awayFor ? { now, parts, stay: waitHere(was, now, parts) } : null;
            };
            // Nor what a friend sang that the account had: the account's gone, so this may be the last of it. It waits here for the friend.
            while (await anyStep(async (at) => (await goesOn(at))?.stay === false && partOut(at, id, (song, part) => friendIn(song, part, was), null, friendsShare)));
            const waiting = await db.all('outbox');
            const twice = (await db.keys('meta')).map(String).some((key) => key.startsWith(AWAY) && key.endsWith(`:${id}`));
            await anyStep(async (at) => {
                const its = await goesOn(at);
                if (!its) return;
                const { now, parts, stay } = its;
                // Someone has the same song put away here: this one goes on under new ids (free), so the two never meet.
                if (twice) return void (await mark(at, now, was, waiting));
                await at.put('projects', { ...now, ...NO_ONES, accountId: stay ? DELETED : await whoIsHere(at, was) }); // what that account's plan said of it too
                for (const part of parts) await at.put('parts', stay ? stayed(part, was) : noOnes(part));
            });
            await carryAway(id); // if it's marked
        })));
        const away = `${AWAY}${was}:`;
        failed.push(...(await each((await db.keys('meta')).map(String).filter((key) => key.startsWith(away)).map((key) => key.slice(away.length)), (id) => free(was, id))));
        // Their songs as friends have them, here or put away: gone for good, whatever was sung in them (lastOf).
        const over = (project) => project?.shared && !project.awayFor && project.shared.owner?.id === was && project.shared.removed !== 'gone';
        const ended = (project) => ({ ...project, shared: { ...project.shared, removed: 'gone' } });
        failed.push(...(await each((await db.all('projects')).filter(over).map(({ id }) => id), (id) => anyStep(async (at) => {
            const project = await at.get('projects', id);
            if (over(project)) await at.put('projects', ended(project));
        }, ['projects']))));
        failed.push(...(await each((await db.keys('meta')).map(String).filter((key) => key.startsWith(AWAY)), (key) => anyStep(async (at) => {
            const row = await at.get('meta', key);
            if (over(row?.project)) await at.put('meta', { ...row, project: ended(row.project) }, key);
        }, ['meta']))));
        mendedFor = undefined; // someone may be signed in by now: what's theirs from here on goes up
        if (failed.length || deps.lastHere?.() === was) return;
        await db.together(['meta'], async (at) => {
            await at.put('meta', ((await at.get('meta', 'gone')) ?? []).filter((one) => one !== was), 'gone');
            if (was !== DELETED) await at.put('meta', [...new Set([...((await at.get('meta', 'wereGone')) ?? []), was])], 'wereGone'); // another tab may have them still (isGone, rowsOut)
        });
    }

    /**
     * A song of a deleted account's that's put away, back where songs are as no one's (or to wait here: waitHere), under new ids: whoever is here may have the
     * same song. Of a friend's song, only what that account sang in it. Its sounds first, one by one, then its rows, so that it's seen once it's whole.
     */
    async function free(was, id, songStep = anyStep) {
        const key = `${AWAY}${was}:${id}`;
        // One they sang while it was put away, whose song's row never followed.
        const alone = () => songStep(async (at) => {
            const row = await at.get('meta', key);
            const parts = row && !(await at.get('projects', id)) ? await at.allBy('parts', 'projectId', id) : [];
            if (!parts.length) return false;
            if (await soundOut(at, was, id, parts)) return true;
            await rowsOut(at, was, { project: row.project, parts, outbox: [] });
            return false;
        });
        while (await alone());
        // What a friend sang in a song of theirs waits for the friend, as in disown.
        const friendsOut = () => songStep(async (at) => {
            const row = await at.get('meta', key);
            if (!row || waitHere(was, row.project, row.parts)) return false;
            for (const part of row.parts) {
                const friend = friendIn(row.project, part, was);
                if (!friend) continue;
                const [theirs, rest] = friendsShare(row.project, part, friend);
                for (const [take] of soundsOf(theirs)) {
                    const there = await at.get('meta', soundAway(was, id, take));
                    if (!there) continue;
                    await at.put('meta', there, soundAway(friend, id, take));
                    await at.remove('meta', soundAway(was, id, take));
                    return true;
                }
                const project = (await at.get('meta', `${AWAY}${friend}:${id}`))?.project ?? asSeenBy(friend, { ...row.project, accountId: was }, theirs);
                await rowsOut(at, friend, { project, parts: [theirs], outbox: [] }, { here: false, saved: true });
                await at.put('meta', { ...row, parts: row.parts.flatMap((one) => (one !== part ? [one] : rest ? [rest] : [])) }, key);
                return true;
            }
            return false;
        });
        while (await friendsOut());
        const step = () => songStep(async (at) => {
            const row = await at.get('meta', key);
            // Of a friend's song, what never went up first, and what was saved there as a song of its own.
            const sung = (row?.parts ?? []).filter((part) => !row.project.shared || sungIn(row.project, part, was, true));
            const theirs = row?.project.shared && sung.some(waits) ? sung.filter(waits) : sung;
            if (!row || (row.project.shared && !theirs.length)) return false; // nothing of it but what's in a friend's
            const stay = waitHere(was, row.project, theirs);
            const ids = new Map(row.freed);
            for (const one of [id, ...theirs.map((part) => part.id)]) if (!ids.has(one)) ids.set(one, deps.uuid());
            if (ids.size > (row.freed?.length ?? 0)) await at.put('meta', { ...row, freed: [...ids] }, key); // the same ones if this is broken off
            for (const part of theirs) {
                for (const [take, place] of soundsOf(part)) {
                    const there = await at.get('meta', soundAway(was, id, take));
                    if (!there) continue;
                    await at.put('audio', there.sound, place === part.id ? ids.get(part.id) : place);
                    await at.remove('meta', soundAway(was, id, take));
                    return true;
                }
            }
            const { shared: _friend, ...project } = row.project;
            await at.put('projects', { ...renamed(project, ids), ...NO_ONES, accountId: stay ? DELETED : await whoIsHere(at, was) });
            for (const part of theirs) await at.put('parts', stay ? stayed(renamed(part, ids), was) : noOnes(renamed(part, ids)));
            const rest = row.parts.filter((part) => !theirs.includes(part));
            if (rest.length) await at.put('meta', { project: row.project, parts: rest, outbox: [] }, key);
            else await at.remove('meta', key);
            return theirs.length < sung.length;
        });
        while (await step());
    }

    /**
     * What's on the device goes to the account (the first sign-in, or a project that wasn't saved). Not what the account has already: a song of theirs that was
     * put away may have changed on another device meanwhile. Nor what waits to go already: sent once, its answer lost, it's known there by its changeId.
     */
    async function adopt() {
        const me = whose();
        const waiting = new Set((await db.all('outbox')).map(({ key }) => key));
        for (const project of await db.all('projects')) {
            if (project.awayFor || staysOnDevice(project) || anothers(project, me)) continue;
            if (((await db.get('meta', 'owner')) ?? me) !== me) return; // someone else has moved in meanwhile
            const theirs = !!project.shared || (!!me && project.accountId === me);
            if (!project.shared && !(theirs && project.version > 0) && !waiting.has(`project:${project.id}`)) await enqueue('project', project.id);
            for (const part of await db.allBy('parts', 'projectId', project.id)) {
                if ((mayChangePart(project, part, me) || guests(project, part)) && !(theirs && part.version > 0 && !unsent(part)) && !waiting.has(`part:${part.id}`)) await enqueue('part', part.id, { projectId: project.id });
            }
        }
    }

    /**
     * A take the account has a song for but was never told to play: its save was refused and let go (a part sung again, until 2026-12-23), or never noted.
     * Looked for once each time the app opens, and sent again.
     */
    async function mend() {
        const waiting = new Set((await db.all('outbox')).map((entry) => entry.targetId));
        for (const { id } of await conflicts()) waiting.add(id);
        const songs = new Map((await db.all('projects')).map((project) => [project.id, project]));
        for (const part of await db.all('parts')) {
            const project = songs.get(part.projectId);
            if (project?.awayFor) continue;
            // The account couldn't make anything of it the last time the app was open: once more, unless it's what no try can change.
            if (stays(part) && part.takeRefused.why !== 'too_long') {
                await db.together(['parts'], async (at) => {
                    const now = await at.get('parts', part.id);
                    if (now && stays(now)) await at.put('parts', { ...now, ...anotherId(deps, now), takeRefused: null });
                });
            }
            if (!unsent(part) || waiting.has(part.id)) continue;
            // Brought back from the account's bin when there was no room for it: there may be now.
            if (project?.notSaved && project.version > 0 && !anothers(project, whose()) && !waiting.has(project.id)) await enqueue('project', project.id);
            const theirs = project?.version > 0 || (!!project?.accountId && project.accountId === whose());
            if (theirs && !anothers(project, whose()) && !staysOnDevice(project) && !project.notSaved && (mayChangePart(project, part, deps.me?.()) || guests(project, part))) await enqueue('part', part.id, { projectId: project.id });
        }
    }

    /** Sends what's waiting, then brings back what changed elsewhere. One run at a time; a call during a run runs again after. */
    function run() {
        if (!deps.signedIn()) return Promise.resolve();
        if (Date.now() < shared.restUntil) return Promise.resolve(); // the server asked us to wait (429)
        return goRun(whose());
    }

    // One that stands still is ended, and the next begins once it's over (js/one-run.js). Another account's run still under way writes and asks nothing more
    // (workFor), so this one doesn't wait for it.
    const goRun = oneRun(runFor, { still: deps.still, joined: () => (shared.again = true) });

    async function runFor(run, me) {
        const work = workFor(deps, shared, me, run);
        try {
            do {
                run.check();
                // Another tab signed in as someone else, or this one did a moment ago and the last one's songs haven't left yet (forget): nothing goes up or
                // comes down until who's signed in here is who the songs are.
                if (((await db.get('meta', 'owner')) ?? me) !== me) return;
                await claim(me);
                shared.again = false;
                state.offline = false;
                state.waiting = null; // set again by a refusal that still holds
                if (mendedFor !== me) await mend();
                mendedFor = me;
                if (await work.push()) await work.pull();
                run.check();
                state.pending = (await db.all('outbox')).length;
                state.conflicts = await conflicts();
                report();
            } while (shared.again && whose() === me);
        } catch (error) {
            if (error?.code === 'run_ended') throw error;
            if (error?.code === 'another_account') return;
            if (error?.code !== 'offline') console.warn('The sync stopped', error);
            state.offline = error?.code === 'offline';
            // Storage itself may be what failed (Sentry JAVASCRIPT-F): the count stays as it was, never a second error.
            state.pending = await db.all('outbox').then((entries) => entries.length, () => state.pending);
            report();
        }
    }

    const asNow = (name) => (...args) => workFor(deps, shared, whose())[name](...args);

    return { enqueue, enqueueDelete, undoDelete, adopt, claimHere, moveIn, forget, takeBack, othersOut, disown, finishGone, showDeleted, push: asNow('push'), pull: asNow('pull'), run, resolve: asNow('resolve'), keepShared: asNow('keepShared'), notHere: asNow('notHere'), lookAgain, state };
}

/** Before the last account's id in meta's `owner`, while its songs leave the device (forget), and before the next one's while its own come back (moveIn). */
const LEAVING = 'leaving:';
/** Before the account's id and the song's, in meta: the rows of what's put away while someone else is signed in (carryAway). */
const AWAY = 'away:';
/** Where a sound of such a song is, in meta, by the take it's of: `{ part, kept, sound }`, with what an earlier take's part says of it. */
const soundAway = (account, id, take) => `awaySound:${account}:${id}:${take}`;
/** Before a tab that was gone past while it moved the songs looks again (moveIn): whoever went past has gone on by then. No sound waits for it. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 10_000));
const PLACES = ['projects', 'parts', 'audio', 'outbox', 'meta']; // everywhere a song is

/**
 * How many songs on this device are those of accounts other than `me`'s: of meta's `keys`, of the device's `songs` those still on their way out, and of the
 * songs written here (`made`: madeHere) those that wait for theirs.
 */
export const songsAway = (keys, me, songs = [], made = []) => new Set([
    ...keys.map(String).filter((key) => key.startsWith(AWAY) && !key.startsWith(`${AWAY}${me}:`)).map((key) => key.slice(AWAY.length)),
    ...songs.filter(({ awayFor }) => awayFor && awayFor.account !== me).map(({ id, awayFor }) => `${awayFor.account}:${id}`),
    ...made.filter((song) => !song.deleted && notTheirs(song, me)).map(({ id }) => `made:${id}`),
]).size;

/** The songs written on this device and the drafts of songs (stores/templates.js), as songsAway counts them: a draft of a song that's here is that one song. */
export const madeHere = (written, drafts) => [...written, ...drafts.map(({ id, editing, accountId }) => ({ id: editing ?? id, accountId }))];

/** How many of those (songsAway) are deleted accounts', and wait until no one is signed in. (Those `made` here are away only from someone, `me`.) */
export const songsDeleted = (keys, songs = [], me = null, made = []) => new Set([
    ...keys.map(String).filter((key) => key.startsWith(`${AWAY}${DELETED}:`)).map((key) => key.slice(AWAY.length)),
    ...songs.filter(({ awayFor }) => awayFor?.account === DELETED).map(({ id }) => `${DELETED}:${id}`),
    ...made.filter((song) => !song.deleted && song.accountId === DELETED && notTheirs(song, me)).map(({ id }) => `made:${id}`),
]).size;

/** How many songs of `me`'s are here and not all back from where they were put away: there was no room. */
export const songsWaiting = (keys, me, songs = []) => new Set([
    ...keys.map(String).filter((key) => key.startsWith(`${AWAY}${me}:`)).map((key) => key.slice(`${AWAY}${me}:`.length)),
    ...songs.filter(({ awayFor }) => awayFor?.account === me).map(({ id }) => id),
]).size;

/** What a part's take is known by: a take from before takes had ids, by its part. */
const takeOf = (part) => part.takeId ?? part.id;
/** The sounds a part can have here, its take's and the earlier ones': `[take, its key in audio]`. */
const soundsOf = (part) => [...(toCome(part) ? [] : [[takeOf(part), part.id]]), ...(part.keptTakes ?? []).map(({ takeId }) => [takeId, keptKey(takeId)])];

/** Whether a part has a take that's nowhere but here: the one that plays, or an earlier one. */
const waits = (part) => unsent(part) || !!part.keptTakes?.some(({ synced }) => !synced);

/** A part put back from a backup: what's only here of it is `me`'s, who put it back. */
export const sungHere = (part, me) => ({ ...part, sungBy: unsent(part) ? me : null, ...(part.keptTakes ? { keptTakes: part.keptTakes.map((kept) => ({ ...kept, by: kept.synced ? null : me })) } : {}) });

/** Who sang what's only here of a part, as far as it says: noted with the take (js/stores/projects.js, writePart), or in a friend's song whoever the part is of: the owner, where the account has it with no name on it. */
const singerOf = (project, part) => (unsent(part) ? part.sungBy : part.keptTakes?.find(({ synced }) => !synced)?.by) ?? (project.shared ? part.createdBy?.id ?? (part.version > 0 ? project.shared.owner?.id : null) : null) ?? null;

/**
 * Sung in a friend's song with no one signed in, a part of its own with no name on it: it's theirs whose copy of the song it is, once they sign in. The take
 * says that no one was (`sungBy` is null). One that says nothing at all is from before takes did, and may be the owner's: it stays here, unsent.
 */
const guests = (project, part) => !!project?.shared && unsent(part) && !(part.version > 0) && !part.createdBy && part.sungBy === null;

/**
 * A part put back from a backup into a friend's song by `me` (`{ id, name }`, or null with no one signed in). A guest's own part is named as theirs, so that it
 * goes up; one from before takes said who sang them stays as it is (guests).
 */
export function putBackIn(project, part, me) {
    if (unsent(part) && !(part.version > 0) && !part.createdBy && part.sungBy === undefined) return part;
    return { ...sungHere(part, me?.id ?? null), ...(me && guests(project, part) ? { createdBy: { id: me.id, name: me.name ?? null } } : {}) };
}

/** Whether a part has none of its takes to play here yet: the account's own is still to come down (`comes`). One sung since is one, whatever an older tab left. */
const toCome = (part) => !!part.comes && !(part.frames > 0);

/**
 * Put back from a backup, and what's a friend's in it isn't seen to yet (restoredFor). With no one signed in it's all theirs who signs in next; in the account it
 * was in, or from a file that doesn't say which that was, all of it is that account's own, whatever its parts say.
 */
const asOneMade = (project, me) => !!project.restored && (!project.accountId || project.restored === true || project.restored === me);

/**
 * Whether what's only here of a part is someone else's than `me`'s, in `me`'s copy of a song: whose, or null. In their own song they may sing over a friend's
 * part, which goes on saying it's the friend's: there it's the friend's only where the take says so itself.
 */
function anotherSinger(project, part, me) {
    if (!me || !waits(part) || asOneMade(project, me)) return null;
    const friend = part.createdBy?.id;
    if (!project.shared) return friend && friend !== me && ((unsent(part) && part.sungBy === friend) || part.keptTakes?.some((kept) => !kept.synced && kept.by === friend)) ? friend : null;
    const singer = singerOf(project, part);
    return singer !== me ? singer : null;
}

/** A part as it goes on in a copy without its take: the account's own is to come down to it (`comes`). */
const NO_TAKE = { takeId: null, takeWas: null, frames: 0, peaks: null, score: null, scoring: null, sungBy: null, comes: true };

/** A part with what `account` sang in it, and what's left of it for the copy it's in, or null. In a friend's song a part is one person's, and goes whole. */
function divided(project, part, account) {
    if (project.shared) return [part, null];
    const kept = part.keptTakes ?? [];
    const plays = unsent(part) && part.sungBy === account;
    const theirs = kept.filter((one) => (one.synced ? plays : one.by === account));
    const rest = kept.filter((one) => !theirs.includes(one));
    if (plays) return [{ ...part, keptTakes: theirs }, rest.length ? { ...part, ...NO_TAKE, keptTakes: rest } : null];
    return [{ ...part, ...NO_TAKE, keptTakes: theirs }, { ...part, keptTakes: rest }];
}

/**
 * Whose of a part in `was`'s own song is a friend's, once that account is deleted: what the friend sang in it, that account's to keep until then, isn't the
 * next one's. Whose, or null. A take that says nothing is the friend's where the account had it, else the owner's (anotherSinger).
 */
const friends = (part, friend) => ({
    plays: part.frames > 0 && (part.sungBy ? part.sungBy === friend : !unsent(part)),
    kept: (part.keptTakes ?? []).filter(({ by, synced }) => (by ? by === friend : synced)),
});
function friendIn(project, part, was) {
    const friend = part.createdBy?.id;
    if (project.shared || !friend || friend === was) return null;
    const { plays, kept } = friends(part, friend);
    return plays || kept.length ? friend : null;
}
/** As `divided`, with all that the friend sang in it. */
function friendsShare(project, part, friend) {
    const { plays, kept } = friends(part, friend);
    const rest = (part.keptTakes ?? []).filter((one) => !kept.includes(one));
    if (plays) return [{ ...part, keptTakes: kept }, rest.length ? { ...part, ...NO_TAKE, keptTakes: rest } : null];
    return [{ ...part, ...NO_TAKE, keptTakes: kept }, { ...part, keptTakes: rest }];
}

/** A part of someone's own song put back from a backup: a take that a friend sang says so, as it may go into another account than it was in (restoredFor). */
export function friendNamed(part) {
    const friend = part.createdBy?.id;
    return { ...part, sungBy: friend && friends(part, friend).plays ? friend : null }; // its earlier takes say so themselves
}

/** The row of a song in someone's copy, as it is in `account`'s, who sang `part` of it: the owner's own, or a friend's. */
function asSeenBy(account, { shared, awayFor, ...project }, part) {
    const from = typeof project.restored === 'string' ? project.restored : project.accountId ?? null; // put back from a backup, it says whose it was
    const owner = shared ? { ...shared.owner } : { id: from, name: null }; // their name comes with the song (keepShared)
    if (!owner.id && !part.createdBy) owner.id = account; // just joined, it doesn't say yet whose it is (stores/cloud.js, joinedProject); a part with no name on it is the owner's
    const row = { ...project, ownVersion: null, readOnly: null, notSaved: null, restored: null };
    return owner.id === account ? { ...row, accountId: account } : { ...row, accountId: null, shared: { role: 'singer', owner } };
}

/** What a song says once its account is deleted, and its parts. */
const NO_ONES = { accountId: null, version: 0, ownVersion: null, readOnly: null, notSaved: null };
const noOnes = (part) => ({ ...part, createdBy: null, version: 0, ownVersion: null, syncedTakeId: null, sungBy: null, comes: null, keptTakes: part.keptTakes?.map((kept) => ({ ...kept, by: null, synced: false })) }); // no account has the earlier ones now either

/**
 * A deleted account's songs that were all saved, whose last recordings are now the ones here, stay put away on the device (Hillel, 2026-12-27): they show
 * while no one is signed in, and are put away, whole, while someone is. The songs they wrote go by it too (stores/templates.js, disownMine). True would
 * have them go to the next one who signs in, as those do with something in them that never went up, and the ones that wait by then with them.
 */
const SAVED_GO_ON = false;
/** Whether a song of the deleted account `was` waits so. */
const waitHere = (was, project, parts) => !SAVED_GO_ON && (was === DELETED || ((!!project.shared || project.version > 0) && !parts.some(waits)));
/** A part of one: it says of its takes what it did, but for the account that's gone. */
const stayed = (part, was) => {
    const now = (by) => (by === was ? DELETED : by);
    return { ...part, createdBy: part.createdBy?.id === was ? null : part.createdBy, sungBy: now(part.sungBy), ...(part.keptTakes ? { keptTakes: part.keptTakes.map((kept) => ({ ...kept, by: now(kept.by) })) } : {}) };
};
/** Whether `was` sang a part of a song that's someone else's: in a friend's, also what was saved. `its`: whether the copy is theirs. */
const sungIn = (project, part, was, its) => (waits(part) || (!!project.shared && part.frames > 0)) && (singerOf(project, part) === was || (its && guests(project, part)));

/** Whether what the outbox has is of this song. */
const ofSong = (entry, id) => entry.targetId === id || entry.projectId === id;

/** Never the account's to have at all, and with rules of its own for whose it is. Unlike staysOnDevice, not a friend's song they were taken out of: what they sang in it is only here. */
const apart = (project) => !!(project.beta || project.course || keptTake(project));

/** A friend's song that its owner has no more, or that isn't shared with them any more (stores/cloud.js, loadShared, can't tell which): what was sung in it may be nowhere but here. */
const lastOf = (project, parts) => project.shared?.removed === 'gone' && parts.some((part) => part.frames > 0 || part.keptTakes?.length);

/** Whether a song has something that's nowhere but here: a take that hasn't gone up, the one that plays or an earlier one, or a change `waiting` to. */
const onlyHere = (project, parts, waiting) => waiting.some((entry) => ['project', 'part'].includes(entry.kind) && ofSong(entry, project.id))
    || parts.some(waits); // whoever sang it: what's someone else's has gone to them by then, if there was room (othersOut)

/**
 * The same song twice (its rows, and what of it waits to go): as it is `now`, with every take of what it `was`. Another take of a part is among that part's
 * earlier ones. `heard`: the takes that have a sound. `saved`: what's `now` was in an account, or in a backup, so a take that waits to go plays on over it.
 */
function bothOf(now, was, heard, saved = false) {
    const later = (one, other) => ((other.version ?? 0) > (one.version ?? 0) ? { ...one, version: other.version, ownVersion: other.ownVersion ?? null } : one);
    const parts = new Map(was.parts.map((part) => [part.id, part]));
    for (const one of now.parts) {
        const there = parts.get(one.id);
        if (!there) {
            parts.set(one.id, one);
            continue;
        }
        const [part, old] = saved && unsent(there) && heard.has(takeOf(there)) ? [there, one] : [one, there];
        const same = takeOf(part) === takeOf(old);
        const had = heard.has(takeOf(old));
        // Without a sound of its own now, it keeps the one it had.
        const next = same || heard.has(takeOf(part)) || !had ? { ...later(part, old), syncedTakeId: part.syncedTakeId ?? old.syncedTakeId ?? null } : old;
        const kept = [...(part.keptTakes ?? [])];
        if (next !== old && !same && had && old.frames > 0) kept.push({ ...keptFrom(old), takeId: takeOf(old) });
        kept.push(...(old.keptTakes ?? []));
        const ids = new Set([takeOf(next)]);
        parts.set(part.id, { ...next, keptTakes: kept.filter(({ takeId }) => !ids.has(takeId) && ids.add(takeId)) });
    }
    const outbox = new Map([...was.outbox, ...now.outbox].map((entry) => [entry.key, entry]));
    // The owner's own copy and a friend's are two things: one that a tab of the other's saved here again never becomes this one's.
    const project = !now.project.shared === !was.project.shared ? later(now.project, was.project) : was.project;
    return { project, parts: [...parts.values()], outbox: [...outbox.values()] };
}

/**
 * A part whose take is the same under another id, wherever the part names it: its score, how it was flown. What it was called before is noted: a screen
 * still has it so (projects.js, sameTake).
 */
function anotherId(deps, part) {
    const takeId = deps.uuid();
    return { ...(part.takeId ? renamed(part, new Map([[part.takeId, takeId]])) : part), takeId, takeWas: [...(part.takeWas ?? []), part.takeId ?? null], takeRefused: null };
}

/** Whether a part's take was refused for good, and stays on this device. */
const stays = (part) => unsent(part) && part.takeRefused?.id === part.takeId;

/**
 * Whether a take brings its song (or part) back when that's deleted elsewhere: not one the account can't make anything of, and each only once, for as long as
 * it's kept from going up (no room, no plan) every delete would be undone. `backFor`: the take it did that for, or isn't to.
 */
const bringsBack = (part) => unsent(part) && !stays(part) && part.backFor !== part.takeId;

/** A song that was in another account than `me`'s: it never goes up into this one. */
const anothers = (project, me) => !!project?.accountId && project.accountId !== me;

/** A song of the device's that doesn't say whose it is yet, and that an account has or is to have. */
const unclaimed = (project) => !project.accountId && !project.shared && !staysOnDevice(project);

/** One of someone's own put back from a backup that restoredFor isn't done with: what a friend sang may still be in it. */
const unsettled = (project) => !!project?.restored && !project.shared && !staysOnDevice(project);

/** What the outbox keeps of a change: sent under the same `changeId` until it's in. */
const entryOf = (deps, kind, targetId, extra = {}) => ({ key: `${kind}:${targetId}`, kind, targetId, changeId: deps.uuid(), at: Date.now(), ...extra });

/** `target` as it is, but every function in it says `check()` first. */
const checked = (target, check) => new Proxy(target, {
    get(of, key) {
        const value = of[key];
        if (typeof value === 'function') return (...args) => (check(), value.apply(of, args));
        return value && typeof value === 'object' ? checked(value, check) : value;
    },
});

/** What ends a run where it is, whatever it was at. */
const STOPS = ['offline', 'another_account', 'run_ended'];

/** `target`, whose functions are asked through `ask`. */
const askedThrough = (target, ask) => new Proxy(target, {
    get(of, key) {
        const value = of[key];
        if (typeof value === 'function') return (...args) => ask(() => value.apply(of, args));
        return value && typeof value === 'object' ? askedThrough(value, ask) : value;
    },
});

/** `deps` for one run (js/one-run.js): what it waits for outside the device ends with it, and is then not heard, so nothing of it is written. */
const forRun = (deps, run) => ({
    ...deps,
    api: askedThrough(deps.api, (ask) => run.outside(() => (deps.askedIn ? deps.askedIn(run, ask) : ask()))),
    upload: (url, init) => {
        run.heard(uploadTime(init.body?.size ?? init.body?.byteLength));
        return run.outside(() => deps.upload(url, init, run));
    },
    loadTake: (url, sampleRate) => run.outside(() => deps.loadTake(url, sampleRate, run)),
});

/** `value` with every id in it that `ids` has another for, as a value or as a key. A waveform stays as it is. */
function renamed(value, ids) {
    if (typeof value === 'string') return ids.get(value) ?? value;
    if (Array.isArray(value)) return typeof value[0] === 'number' ? value : value.map((one) => renamed(one, ids));
    if (Object.getPrototypeOf(value ?? 0) !== Object.prototype) return value;
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [ids.get(key) ?? key, renamed(one, ids)]));
}

/**
 * What goes up and comes down, for account `me` alone. Another one can sign in on this device while a run waits for an answer (forget takes the last one's
 * songs away then): from that moment this asks nothing more, and writes nothing. The same for a `run` that was ended.
 */
function workFor(given, shared, me, run = null) {
    const another = () => Object.assign(new Error('Another account is signed in now'), { code: 'another_account' });
    const check = () => {
        if ((given.me?.() ?? null) !== me) throw another();
        run?.check();
    };
    const deps = checked(run ? forRun(given, run) : given, check);
    const { api, db } = deps;
    const { state } = shared;
    const { conflicts, enqueue } = checked({ conflicts: shared.conflicts, enqueue: shared.enqueue }, check);

    /** db.together, unless the device is another account's by now: signed in in another tab, which this one's own account doesn't say. */
    const together = (stores, work) => db.together([...new Set([...stores, 'meta'])], async (at) => {
        if (me !== null && ((await at.get('meta', 'owner')) ?? me) !== me) throw another();
        return work(at);
    });
    const setConflicts = (list) => shared.setConflicts(list, together);
    const lookAgain = (ids, done) => shared.lookAgain(ids, done, together);

    /** Whether a song of theirs isn't all back from where it was put away (takeBack): nothing goes up from it or comes down to it until it is. */
    const onItsWay = async (at, id) => !!(await at.get('projects', id))?.awayFor || !!(await at.get('meta', `${AWAY}${me}:${id}`));
    const notBack = () => Object.assign(new Error('The song is not all back yet'), { code: 'not_back' });

    /** What the account answered for a record, written into it as it is by now. Resolves to it, or null when it's deleted here. */
    const answered = (store, id, fields) => together([store], async (at) => {
        const now = await at.get(store, id);
        if (!now) return null;
        const next = { ...now, ...fields(now) };
        await at.put(store, next);
        return next;
    });

    const HELD = ['projects', 'parts', 'audio', 'outbox'];
    /** Whether something of a part made here isn't on the account yet: a change on its way, its delete, a recording. Nothing from the account goes over it. */
    async function waitsToGo(at, id, now, projectId) {
        if (now && unsent(now)) return true;
        for (const key of [`part:${id}`, `deletePart:${id}`, `deleteProject:${projectId}`]) if (await at.get('outbox', key)) return true;
        return false;
    }

    /** A take of a part the account hasn't got is kept among its earlier ones, before the account's own plays there (Use theirs). */
    async function shelve(at, part) {
        const sound = unsent(part) ? await at.get('audio', part.id) : null;
        if (!sound || part.keptTakes?.some((kept) => kept.takeId === part.takeId)) return;
        await at.put('audio', sound, keptKey(part.takeId));
        part.keptTakes = [keptFrom(part), ...(part.keptTakes ?? [])];
        await at.put('parts', part);
    }

    /**
     * What the account has of a song, written unless it was changed or deleted here since `local` was read, or something of it waits to go: false then.
     */
    const bringProject = (server, local) => together(['projects', 'outbox'], async (at) => {
        const now = await at.get('projects', server.id);
        if (!now !== !local || now?.version !== local?.version || (await onItsWay(at, server.id))) return false;
        for (const kind of ['project', 'deleteProject', 'restoreProject']) if (await at.get('outbox', `${kind}:${server.id}`)) return false;
        await at.put('projects', { ...projectFromServer(server, now), ...(now?.shared ? {} : { accountId: me }) });
        return true;
    });

    /**
     * What the account has of a part, its row and its take's sound (`samples`, downloaded before this), written in one step. False, with nothing written, when
     * the device's copy is another by now than `local`, read before the download: sung again meanwhile, say. `chosen`: over what waits here too (Use theirs).
     */
    async function bring(server, take, local, samples, { chosen = false } = {}) {
        const sound = samples ? db.toInt16(samples) : null;
        return together(HELD, async (at) => {
            const now = await at.get('parts', server.id);
            const song = await at.get('projects', server.projectId);
            if (!song || song.awayFor) return false; // deleted meanwhile, or put away
            if (now?.takeId !== local?.takeId || now?.version !== local?.version) return false;
            if (!chosen && (await waitsToGo(at, server.id, now, server.projectId))) return false;
            if (now && (sound || !server.currentTakeId)) await shelve(at, now);
            if (sound) await at.put('audio', sound, server.id);
            if (!server.currentTakeId) await at.remove('audio', server.id);
            await at.put('parts', partFromServer(server, take, now));
            return true;
        });
    }

    /** Whether a part says it has a saved take here, and its sound is missing: the row is no reason to leave the account's where it is. */
    const soundless = (part, sounds) => !!part?.takeId && !unsent(part) && !toCome(part) && !sounds.has(part.id);
    /** Which sounds are here, by their keys alone: a song's recordings are some hundred MB, and this is asked whenever Home opens. */
    const soundsHere = async () => new Set(await db.keys('audio'));

    /** A part gone from the account goes from here too, unless something of it made here isn't there yet. */
    const dropPart = (id) => together(HELD, async (at) => {
        const now = await at.get('parts', id);
        if (!now || (await at.get('projects', now.projectId))?.awayFor || (await waitsToGo(at, id, now, now.projectId))) return false;
        await at.remove('audio', id);
        await at.remove('parts', id);
        return true;
    });

    /** A project gone from the account goes from here too, unless there's a recording in it the account never had. */
    const dropProject = (id) => together(['projects', 'parts', 'audio'], async (at) => {
        const parts = await at.allBy('parts', 'projectId', id);
        if (parts.some(unsent) || (await at.get('projects', id))?.awayFor) return false;
        for (const part of parts) {
            await at.remove('audio', part.id);
            await at.remove('parts', part.id);
        }
        await at.remove('projects', id);
        return true;
    });

    /** Whether a recording among `parts` brings back what was deleted elsewhere: that delete never knew of it (2026-12-26). If none does, none will later either. */
    async function brings(at, parts) {
        if (parts.some(bringsBack)) return true;
        await done(at, parts);
        return false;
    }
    /** They've brought it back, or aren't to: from here on the song may be deleted, and stays on this device alone. */
    async function done(at, parts) {
        for (const part of parts) if (unsent(part) && part.backFor !== part.takeId) await at.put('parts', { ...part, backFor: part.takeId });
    }
    const theirs = (project) => !!project && !project.awayFor && !project.shared && !staysOnDevice(project);

    /** A song in the account's bin with such a recording: it's brought back from there, and what the account hasn't got goes up. False when there's none. */
    async function bringBack(id) {
        return together(HELD, async (at) => {
            if (await at.get('outbox', `restoreProject:${id}`)) return true; // it's to come back already
            const parts = await at.allBy('parts', 'projectId', id);
            if (!theirs(await at.get('projects', id)) || !(await brings(at, parts))) return false;
            for (const part of parts) {
                if ((unsent(part) || !(part.version > 0)) && !(await at.get('outbox', `part:${part.id}`))) await at.put('outbox', entryOf(given, 'part', part.id, { projectId: id }));
            }
            await at.put('outbox', entryOf(given, 'restoreProject', id));
            shared.again = true;
            return true;
        });
    }

    /** Asks for a song out of the account's bin. Once it's out, and only then, the recordings in it have brought it back. */
    async function sendRestore(id) {
        await api.projects.restore(id);
        await together(['projects', 'parts'], async (at) => {
            const project = await at.get('projects', id);
            if (project?.notSaved) await at.put('projects', { ...project, notSaved: null });
            await done(at, await at.allBy('parts', 'projectId', id));
        });
    }

    /** A part as one the account has never had, under the ids in `ids`: its row, its take and its earlier ones. Written in the transaction `at`; gives the row. */
    async function asNew(at, part, ids) {
        const next = { ...renamed(part, ids), version: 0, ownVersion: null, syncedTakeId: null, takeWas: null, takeRefused: null, takeWaiting: null };
        next.backFor = next.takeId ?? null; // once for each take, under whatever id
        if (part.keptTakes) next.keptTakes = next.keptTakes.map((kept) => ({ ...kept, synced: false }));
        for (const [from, to] of [[part.id, next.id], ...(part.keptTakes ?? []).map((kept) => [keptKey(kept.takeId), keptKey(ids.get(kept.takeId))])]) {
            const sound = await at.get('audio', from);
            if (!sound) continue;
            await at.put('audio', sound, to);
            await at.remove('audio', from);
        }
        await at.put('parts', next);
        await at.remove('parts', part.id);
        return next;
    }
    /** New ids for a part, its take and its earlier ones. */
    const newIds = (part) => [part.id, part.takeId, ...(part.keptTakes ?? []).map((kept) => kept.takeId)].filter(Boolean).map((id) => [id, deps.uuid()]);

    /**
     * Such a song, gone from the account for good: it goes up again as a new one. 'done', 'later' (it's open: it keeps its id until it's closed), or null when
     * there's no such recording, or the song isn't this account's (`known`: this account said it's gone).
     */
    async function remakeProject(id, { known = false } = {}) {
        const made = await together(HELD, async (at) => {
            const project = await at.get('projects', id);
            const parts = await at.allBy('parts', 'projectId', id);
            if (!theirs(project) || (!known && anothers(project, me)) || !(await brings(at, parts))) return null;
            if (deps.openSong?.(id)) return 'later';
            const ids = new Map([[id, deps.uuid()], ...parts.flatMap(newIds)]);
            const next = { ...renamed(project, ids), accountId: me, version: 0, ownVersion: null, readOnly: null, notSaved: null };
            await at.put('projects', next);
            await at.remove('projects', id);
            for (const kind of ['project', 'restoreProject', 'deleteProject']) await at.remove('outbox', `${kind}:${id}`);
            await at.put('outbox', entryOf(given, 'project', next.id));
            for (const part of parts) {
                await at.remove('outbox', `part:${part.id}`);
                await at.put('outbox', entryOf(given, 'part', (await asNew(at, part, ids)).id, { projectId: next.id }));
            }
            return next.id;
        });
        if (!made || made === 'later') return made;
        shared.again = true;
        deps.onChange?.([{ kind: 'project', id, removed: true }, { kind: 'project', id: made }]);
        return 'done';
    }

    /** A song the account no longer has: gone from here too, or, with a recording it never had, there again. Whether it's to be looked at again. */
    async function goneFor(id, changed, known) {
        const project = await db.get('projects', id);
        if (project?.shared) return false; // a friend's: marked so, and kept to listen to (stores/cloud.js)
        if (unsettled(project)) return true; // it keeps its id until what a friend sang in it is out, beside the friend's own copy (restoredFor)
        if (await dropProject(id)) changed.push({ kind: 'project', id, removed: true });
        else return (await remakeProject(id, { known })) === 'later';
        return false;
    }

    /** A friend took them out of their song: it's marked so, and nothing more goes up. */
    async function removedFrom(projectId) {
        await answered('projects', projectId, ({ shared }) => (shared ? { shared: { ...shared, removed: true } } : {}));
        return 'drop';
    }

    /** The account doesn't have a part, or its song, that it had: 'drop' once it's to go up as a new one, 'keep' while it can't yet. */
    async function lost(part) {
        let shown = null;
        try {
            shown = (await api.projects.show(part.projectId)).data;
        } catch (error) {
            if (error?.code === 'another_account' || error?.code === 'run_ended') throw error;
            if (error?.code === 'removed_from_project') return removedFrom(part.projectId);
            if (error?.code !== 'not_found') return 'keep';
        }
        if (!shown) return (await remakeProject(part.projectId)) === 'later' ? 'keep' : 'drop';
        if (shown.project.binnedAt) return (await bringBack(part.projectId)) ? 'keep' : 'drop';
        if (shown.parts.some((one) => one.id === part.id)) return 'keep';
        await remake(part.id);
        return 'drop';
    }

    /** A song of theirs that's gone from the account, with nothing in it to bring back: the next pull takes it from here too. */
    async function lookAgainAtOwn(id) {
        const project = await db.get('projects', id);
        if (theirs(project)) await lookAgain([id]);
    }

    const finished = (entry) => together(['outbox'], async (at) => {
        const now = await at.get('outbox', entry.key);
        if (now?.changeId === entry.changeId) await at.remove('outbox', entry.key);
    });

    /** Something to know of an entry on its next try; one called off or changed again meanwhile stays as it is. */
    const note = (entry, what) => together(['outbox'], async (at) => {
        const same = (await at.get('outbox', entry.key))?.changeId === entry.changeId;
        Object.assign(entry, what);
        if (same) await at.put('outbox', entry);
    });

    async function sendProject(entry) {
        const project = await db.get('projects', entry.targetId);
        if (project?.awayFor || unsettled(project)) throw notBack();
        if (!project || staysOnDevice(project) || project.shared || anothers(project, me)) return; // a friend's project is theirs to change
        const { data } = await api.projects.save(project.id, projectBody(project, entry.changeId));
        if (!(await answered('projects', project.id, () => ({ version: data.version, ownVersion: data.version, notSaved: null, accountId: me })))) {
            // Deleted here while it was on its way: the account is told, at the version it now has.
            await enqueue('deleteProject', project.id, { version: data.version });
            return;
        }
        // Saved at last (past the plan's limit before): its parts follow.
        if (project.notSaved) {
            for (const part of await db.allBy('parts', 'projectId', project.id)) await enqueue('part', part.id, { projectId: project.id });
            shared.again = true;
        }
    }

    /** A take, as the contract has it: create, upload the 16-bit WAV, complete. Returns its status, or 'replaced' when it was sung again before it was read. */
    async function sendTake(part) {
        const samples = await together(['parts', 'audio'], async (at) => ((await at.get('parts', part.id))?.takeId === part.takeId ? { sound: await at.get('audio', part.id) } : null));
        if (!samples) return 'replaced'; // never another take's sound under this one's id
        if (!samples.sound) return null;
        return uploadTake(part, samples.sound instanceof Int16Array ? db.toFloat32(samples.sound) : samples.sound);
    }

    async function uploadTake(part, samples) {
        const wav = deps.encode(samples, part.sampleRate);
        const body = {
            id: part.takeId,
            partId: part.id,
            sampleRate: part.sampleRate,
            frames: samples.length,
            offsetFrames: Math.round((part.offsetSeconds ?? 0) * part.sampleRate),
            bytes: wav.size,
            sha256: await deps.sha256(wav),
            // How it went, numbers only, kept with the take for the history (once it's worked out).
            ...(part.score && part.score.takeId === part.takeId && !part.playedTakes?.includes(part.takeId) ? { scores: omit(part.score, ['takeId']) } : {}),
            // Played and sung (Play along): marked, and no scores (the server keeps none for it).
            ...(part.playedTakes?.includes(part.takeId) ? { played: true } : {}),
            // Flown in Fly the Song (docs/kite-game-plan.md), and over how many flights of their own (contract/api.md, `layer`).
            ...(part.flownTakes?.includes(part.takeId) ? { source: 'flight', ...(part.flight?.takeId === part.takeId && part.flight.over?.length ? { layer: part.flight.over.length + 1 } : {}) } : {}),
        };
        let made;
        try {
            made = await api.takes.create(body);
        } catch (error) {
            if (error?.code !== 'validation_failed') throw error;
            return hasAlready(part, samples.length);
        }
        const { data: take, upload } = made;
        if (take.status === 'uploading' && upload) {
            const response = await deps.upload(upload.url, { method: upload.method ?? 'PUT', headers: upload.headers ?? {}, body: wav });
            if (!response.ok) throw Object.assign(new Error(`The upload failed: ${response.status}`), { code: 'upload_failed', retry: true });
        }
        const { data: done } = take.status === 'uploading' ? await api.takes.complete(take.id) : { data: take };
        return done.status;
    }

    /**
     * The account won't have a take under its id. It has one of that id already, with a sound that's not the same to the byte: this device had it from there
     * once (a take brought down and sent again, from a backup, is one 32768th off where it's loud). Then it's in. Anything else goes under another id.
     */
    async function hasAlready({ id, takeId }, frames) {
        const there = await api.takes.show(takeId).then(({ data }) => data, (error) => {
            if (['not_found', 'validation_failed'].includes(error?.code)) return null;
            throw error;
        });
        return there?.partId === id && there.frames === frames && isSaved('take', there) ? there.status : 'failed';
    }

    const takeStays = () => Object.assign(new Error('The account can\'t make anything of the take'), { code: 'take_refused' });

    /**
     * A take that failed on the account, which is final: it goes again under a new id, a few times, and then stays on this device, which is said once.
     * One sung again meanwhile keeps its own id. Resolves to the part's row.
     */
    async function failed(id, takeId, why) {
        let tell = false;
        const now = await answered('parts', id, (now) => {
            if (now.takeId !== takeId) return {};
            const times = (now.takeWas ?? []).filter(Boolean).length + 1;
            const syncedTakeId = now.syncedTakeId === takeId ? null : now.syncedTakeId ?? null;
            if (times < TAKE_TRIES && why !== 'too_long') return { ...anotherId(given, now), syncedTakeId };
            tell = now.takeRefused?.id !== takeId && times <= TAKE_TRIES;
            return { takeRefused: { id: takeId, why }, syncedTakeId };
        });
        if (tell) deps.onRefused?.(now);
        return now;
    }

    const sungAgain = () => Object.assign(new Error('The part was sung again meanwhile'), { code: 'sung_again' });

    async function sendPart(entry) {
        let part = await db.get('parts', entry.targetId);
        if (!part) return;
        const project = await db.get('projects', part.projectId);
        if (project?.awayFor || unsettled(project)) throw notBack();
        if (!project || staysOnDevice(project) || project.notSaved || anothers(project, me)) return;
        // Someone else sang it, in a tab of theirs that was still open: it's put away for them, and never goes up as `me`'s.
        if (anotherSinger(project, part, me)) {
            await shared.othersOut(me, project.id, (work) => together(PLACES, work));
            part = await db.get('parts', part.id);
            deps.onChange?.([{ kind: 'part', id: entry.targetId, projectId: project.id, removed: !part }]);
            shared.again = true;
            if (!part) return;
        }
        if (toCome(part) && part.version > 0) return; // the account's own take comes down first
        // Sung with no one signed in: it's theirs whose copy of the song it is.
        if (guests(project, part)) {
            part = (await answered('parts', part.id, (now) => (guests(project, now) ? { createdBy: { id: me, name: deps.name?.() ?? null }, sungBy: me } : {}))) ?? part;
            deps.onChange?.([{ kind: 'part', id: part.id, projectId: project.id }]);
        }
        if (!mayChangePart(project, part, deps.me?.())) return; // someone else's part in a friend's project: changed here only
        if (part.frames > 0 && !part.takeId) {
            part = await answered('parts', part.id, (now) => (now.takeId ? {} : anotherId(given, now))); // a take recorded before cloud save: it gets its id now
            if (!part) return;
        }
        if (stays(part)) {
            // What else changed in the part still goes, with the take the account has: once, however long the entry is kept.
            if (!entry.saved) {
                const { data } = await api.parts.save(part.id, partBody(part, entry.changeId, part.syncedTakeId ?? null));
                if (!(await answered('parts', part.id, () => ({ version: data.version, ownVersion: data.version })))) {
                    await enqueue('deletePart', part.id, { version: data.version });
                    return;
                }
                await note(entry, { saved: true, changeId: deps.uuid() }); // a change of its own when the take goes after all
            }
            throw takeStays();
        }
        // A new take whose How it went is still being worked out waits for it (two minutes at most),
        // so its report goes up with it: takes are immutable once sent.
        if (part.frames > 0 && part.takeId !== part.syncedTakeId && part.scoring && Date.now() - part.scoring < SCORING_WAIT_MS) {
            throw Object.assign(new Error('The take is being scored'), { code: 'scoring' });
        }
        if (part.frames > 0 && part.takeId !== part.syncedTakeId) {
            if (!part.version) {
                // The account needs the part before its take: made pointing at what it already has,
                // under a change id kept with the entry, so a retry after a lost answer is a replay.
                if (!entry.createChangeId) await note(entry, { createChangeId: deps.uuid() });
                const { data } = await api.parts.save(part.id, partBody(part, entry.createChangeId, part.syncedTakeId ?? null));
                part = { ...part, version: data.version };
                if (!(await answered('parts', part.id, () => ({ version: data.version, ownVersion: data.version })))) {
                    await enqueue('deletePart', part.id, { version: data.version });
                    return;
                }
            }
            const takeId = part.takeId;
            const status = await sendTake(part);
            if (status === 'replaced') throw sungAgain(); // the next run sends that one
            // Another complete for this take is still checking it: try again on the next run.
            if (status === 'uploading') throw Object.assign(new Error('The take is still being checked'), { code: 'upload_pending', retry: true });
            if (status === 'failed') {
                const now = await failed(part.id, takeId, null);
                if (now && stays(now)) throw takeStays();
                throw Object.assign(new Error('The take failed on the server'), { code: 'take_failed', retry: true });
            }
            // Null: no sound of it here to send. Anything else the server says of it isn't that it has it.
            if (status !== null && !isSaved('take', { status })) throw Object.assign(new Error('The account does not say it has the take'), { code: 'upload_pending', retry: true });
            const fresh = await db.get('parts', part.id);
            if (!fresh) return;
            if (fresh.takeId !== takeId) throw sungAgain();
            part = fresh;
        }
        const current = part.frames > 0 ? part.takeId : null;
        const { data } = await api.parts.save(part.id, partBody(part, entry.changeId, current));
        const saved = await answered('parts', part.id, (now) => ({ version: data.version, ownVersion: data.version, syncedTakeId: current ?? now.syncedTakeId ?? null, takeWaiting: null }));
        if (!saved) await enqueue('deletePart', part.id, { version: data.version });
    }

    /**
     * A part the account deleted (part_gone: deleted elsewhere, or an Undo after the delete went
     * up) that's still wanted here comes back as a new part: a new id, its take a new take. One with a take that can't go up stays on this device alone.
     */
    async function remake(id) {
        const fresh = await together(HELD, async (at) => {
            const part = await at.get('parts', id);
            if (!part || (unsent(part) && !(await brings(at, [part])))) return null;
            const again = await asNew(at, part, new Map(newIds(part)));
            await at.remove('outbox', `part:${id}`);
            await at.put('outbox', entryOf(given, 'part', again.id, { projectId: again.projectId }));
            return again;
        });
        if (!fresh) return;
        const { projectId } = fresh;
        shared.again = true;
        deps.onChange?.([{ kind: 'part', id, projectId, removed: true }, { kind: 'part', id: fresh.id, projectId }]);
    }

    async function send(entry) {
        if (entry.kind === 'project') return sendProject(entry);
        if (entry.kind === 'part') return sendPart(entry);
        if (entry.kind === 'restoreProject') return sendRestore(entry.targetId);
        if (entry.kind === 'score') return api.scores.create(entry.body);
        if (entry.kind === 'deleteTake') return api.takes.delete(entry.targetId, { everywhere: true });
        if (entry.kind === 'deleteProject') return api.projects.delete(entry.targetId, { version: entry.version, changeId: entry.changeId });
        if (entry.kind === 'deletePart') return api.parts.delete(entry.targetId, { version: entry.version, changeId: entry.changeId });
        return null;
    }

    /** What to do when the account says no. Returns 'stop' to end this run, 'keep' to leave the entry, or 'drop'. */
    async function refused(entry, error) {
        const code = error?.code;
        // Not reachable (offline, a network or CORS failure on the upload), or busy: try again later.
        if (code === 'offline' || code === 'server_error' || error instanceof TypeError || error?.status === 423 || error?.status === 429 || error?.retry) {
            state.offline = code === 'offline';
            // Limited (the day's upload cap can be hours away): kept, and not tried again until then.
            if (error?.status === 429) shared.restUntil = Date.now() + Math.max(30, error.retryAfter ?? 60) * 1000;
            return 'stop';
        }
        if (code === 'unauthenticated' || code === 'another_account' || code === 'run_ended') return 'stop';
        // Undone, or changed again, while it was on its way: what the account says of it is about something that's no longer wanted.
        const now = await db.get('outbox', entry.key);
        if (now?.changeId !== entry.changeId) {
            shared.again ||= !!now;
            return 'keep';
        }
        if (code === 'version_conflict') {
            if ((entry.kind === 'project' || entry.kind === 'part') && (await mergedQuietly(entry, error.current))) return 'drop';
            const list = (await conflicts()).filter((c) => c.id !== entry.targetId);
            await setConflicts([...list, { kind: entry.kind, id: entry.targetId, projectId: entry.projectId ?? null, theirs: error.current }]);
            return 'drop';
        }
        if (code === 'project_missing') {
            const part = await db.get('parts', entry.targetId);
            if (!part) return 'drop';
            if ((await db.get('projects', part.projectId))?.version > 0) return lost(part); // it had it
            await enqueue('project', part.projectId);
            return 'keep';
        }
        if (code === 'part_missing') {
            const part = await db.get('parts', entry.targetId);
            return part?.version > 0 ? lost(part) : part ? 'keep' : 'drop'; // the part goes first on the next run
        }
        if (code === 'project_limit') {
            await answered('projects', entry.targetId, () => ({ notSaved: 'limit' }));
            return 'drop';
        }
        // Waiting on the person (an email to confirm, room to make, a plan): kept, and sent again on
        // every run until it goes, so a recording is never dropped.
        // shared_paused: a friend's song whose owner's Plus ended (docs/pricing-plan.md, teaming up); it goes once it's back.
        // plus_required: a shared private arrangement without the singer's own Plus (plus_private); it goes once Plus is on.
        // Its reason part_limit (a third part on an own song, Plus lapsed while offline, say) is kept as `part_limit`, so
        // the part says it's on this device only, with the Plus sheet on tap (docs/plus-value-plan.md, feature 1).
        if (code === 'storage_limit' || code === 'email_unverified' || code === 'project_read_only' || code === 'shared_paused' || code === 'plus_required') {
            const waiting = code === 'plus_required' && error?.body?.reason === 'part_limit' ? 'part_limit' : code;
            await answered('parts', entry.targetId, () => ({ takeWaiting: waiting }));
            state.waiting = waiting;
            return 'keep';
        }
        if (code === 'take_refused') {
            state.waiting = code;
            return 'keep';
        }
        if (code === 'sung_again') shared.again = true;
        if (code === 'scoring' || code === 'sung_again' || code === 'not_back') return 'keep';
        // The upload didn't arrive whole: sent again from the start on the next run.
        if (code === 'upload_incomplete' || code === 'upload_mismatch') return 'keep';
        if (code === 'part_gone') {
            await remake(entry.targetId);
            return 'drop';
        }
        if (code === 'binned' && ['project', 'part'].includes(entry.kind)) {
            const id = entry.projectId ?? entry.targetId;
            if (await bringBack(id)) return 'keep';
            await lookAgainAtOwn(id);
            return 'drop';
        }
        if (code === 'not_found' && ['project', 'restoreProject'].includes(entry.kind)) {
            const made = await remakeProject(entry.targetId);
            if (made === 'later') return 'keep';
            if (!made) await lookAgainAtOwn(entry.targetId);
            return 'drop';
        }
        if (code === 'not_found' && entry.kind === 'part') {
            const part = await db.get('parts', entry.targetId);
            // Of a song from a backup, say, that was in another account: the song's version tells, for a part that never went up too.
            return part && (await db.get('projects', part.projectId))?.version > 0 ? lost(part) : 'drop';
        }
        if (code === 'binned' || code === 'not_found') return 'drop';
        // A friend's project: the owner's settings or another singer's part (the app doesn't offer
        // those changes; one made on the device stays there).
        if (code === 'owner_only' || code === 'not_your_part') return 'drop';
        if (code === 'removed_from_project') {
            const part = await db.get('parts', entry.targetId);
            return part ? removedFrom(part.projectId) : 'drop';
        }
        console.error('Not saved to the account', entry, error);
        return 'drop';
    }

    /**
     * A stale save where only the practice state differs (the title, tempo, key, name, levels and take
     * are the same on both): merged without asking, this device's settings over theirs, and sent again.
     */
    async function mergedQuietly(entry, theirs) {
        if (!theirs) return false;
        const project = entry.kind === 'project';
        const store = project ? 'projects' : 'parts';
        const local = await together([store], async (at) => {
            const now = await at.get(store, entry.targetId);
            const merged = now && merge(now);
            if (merged) await at.put(store, merged);
            return merged;
        });
        if (!local) return false;
        await enqueue(entry.kind, entry.targetId, project ? {} : { projectId: local.projectId });
        shared.again = true;
        return true;

        function merge(local) {
            const mine = project ? projectBody(local, '') : partBody(local, '', local.frames > 0 ? local.takeId : null);
            if (!(project ? PROJECT_CORE : PART_CORE).every((field) => JSON.stringify(mine[field] ?? null) === JSON.stringify(theirs[field] ?? null))) return null;
            return { ...(project ? projectFromServer(theirs, local) : local), ...mine.settings, version: theirs.version, ownVersion: theirs.version };
        }
    }

    async function push() {
        const entries = (await db.all('outbox')).sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.at - b.at);
        for (const entry of entries) {
            const now = await db.get('outbox', entry.key);
            if (now?.changeId !== entry.changeId) { // called off since (an Undo), or changed again
                shared.again ||= !!now;
                continue;
            }
            try {
                await send(entry);
                await finished(entry);
            } catch (error) {
                const action = await refused(entry, error);
                if (action === 'stop') return false;
                if (action === 'drop') await finished(entry);
            }
        }
        return true;
    }

    /** Pulls every page since the cursor, then applies it (a part can come before its project across pages). */
    async function pull() {
        let cursor = (await db.get('meta', 'cursor')) ?? null;
        let full = !cursor;
        const changes = { projects: [], parts: [], takes: [], removed: [] };
        for (;;) {
            let answer;
            try {
                answer = await api.sync.pull({ cursor: cursor ?? undefined });
            } catch (error) {
                // Too old, or not a cursor the account knows any more: pull everything again.
                if (error?.code === 'cursor_expired' || (cursor && error?.code === 'validation_failed')) {
                    cursor = null;
                    full = true;
                    Object.values(changes).forEach((list) => (list.length = 0));
                    continue;
                }
                throw error;
            }
            for (const key of Object.keys(changes)) changes[key].push(...(answer.data[key] ?? []));
            cursor = answer.meta?.cursor ?? cursor;
            if (!answer.meta?.more) break;
        }
        // Songs to look at again: a take that was still on its way, a download that failed, something done here meanwhile. Each is off the list once it's been
        // looked at and what it had is written.
        const looked = [];
        const gone = [];
        for (const id of (await db.get('meta', 'recheck')) ?? []) {
            if (await db.get('outbox', `restoreProject:${id}`)) continue; // not until it's out of the bin
            try {
                const shown = (await api.projects.show(id)).data;
                if (!changes.projects.some((p) => p.id === id)) changes.projects.push(shown.project);
                changes.parts.push(...shown.parts.filter((p) => !changes.parts.some((c) => c.id === p.id)));
                changes.takes.push(...shown.takes);
            } catch (error) {
                if (error?.code === 'not_found') gone.push(id);
                else if (error?.status !== 410) {
                    if (STOPS.includes(error?.code)) throw error;
                    if (error?.status !== 429) continue;
                    shared.restUntil = Date.now() + Math.max(30, error.retryAfter ?? 60) * 1000;
                    break;
                }
            }
            looked.push(id);
        }
        changes.removed.push(...gone.filter((id) => !changes.removed.some((one) => one.id === id)).map((id) => ({ kind: 'project', id, asked: true })));
        const { changed, recheck } = await apply(changes, full);
        await lookAgain([...recheck], looked);
        await together(['meta'], (at) => at.put('meta', cursor, 'cursor'));
        state.lastSynced = Date.now();
        if (changed.length) deps.onChange?.(changed);
    }

    async function apply({ projects, parts, takes, removed }, full) {
        // Waiting to go up, a recording the account doesn't have yet, or waiting on Keep mine or Use
        // theirs: the device's copy stays as it is.
        const pending = new Set([...(await db.all('outbox')).map((e) => e.targetId), ...(await conflicts()).map((c) => c.id), ...(await db.all('parts')).filter(unsent).map((p) => p.id)]);
        const recheck = new Set();
        // The same song of another account's still on its way out, or theirs not all back: this one comes once that's done.
        const onWay = new Set((projects.length || parts.length ? await db.all('projects') : []).filter((project) => project.awayFor).map((project) => project.id));
        const takesById = new Map(takes.map((t) => [t.id, t]));
        const sounds = await soundsHere();
        const changed = [];
        for (const server of projects) {
            if (onWay.has(server.id)) recheck.add(server.id);
            if (onWay.has(server.id) || pending.has(server.id)) continue;
            const local = await db.get('projects', server.id);
            if (server.binnedAt) {
                if (local) {
                    if (await dropProject(server.id)) changed.push({ kind: 'project', id: server.id, removed: true });
                    else await bringBack(server.id); // or it stays, on this device alone
                }
                continue;
            }
            if (local && local.version === server.version) continue;
            if (!(await bringProject(server, local))) {
                recheck.add(server.id);
                continue;
            }
            changed.push({ kind: 'project', id: server.id });
            // New to this device since the last pull (restored from the bin, say): its parts may
            // not have changed, so they come with the project, from projects.show.
            if (!local && !full) {
                try {
                    const shown = (await api.projects.show(server.id)).data;
                    parts = [...parts.filter((p) => p.projectId !== server.id), ...shown.parts];
                    for (const take of shown.takes) takesById.set(take.id, take);
                } catch (error) {
                    if (STOPS.includes(error?.code)) throw error;
                    recheck.add(server.id);
                }
            }
        }
        for (const server of parts) {
            if (onWay.has(server.projectId)) recheck.add(server.projectId);
            if (onWay.has(server.projectId) || pending.has(server.id)) continue;
            // One part that can't come down (a take still on its way, a download that failed) is
            // looked at again next time; the rest of the pull goes on.
            try {
                if (!(await db.get('projects', server.projectId))) continue; // in the bin, or deleted here: it comes with its song, if that comes back
                const local = await db.get('parts', server.id);
                const silent = soundless(local, sounds);
                if (local && local.version === server.version && local.takeId === server.currentTakeId && !toCome(local) && !silent) continue;
                let take = server.currentTakeId ? takesById.get(server.currentTakeId) : null;
                if (server.currentTakeId && !take) take = (await api.takes.show(server.currentTakeId)).data;
                const newTake = server.currentTakeId && (silent || server.currentTakeId !== local?.takeId);
                if (newTake && take?.status !== 'ready') {
                    if (take?.status !== 'failed') recheck.add(server.projectId);
                    continue;
                }
                const samples = newTake ? await deps.loadTake(take.url ?? (await api.takes.show(take.id)).data.url, take.sampleRate) : null;
                if (!(await bring(server, take, local, samples))) {
                    recheck.add(server.projectId);
                    continue;
                }
                changed.push({ kind: 'part', id: server.id, projectId: server.projectId });
            } catch (error) {
                if (STOPS.includes(error?.code)) throw error;
                // A friend's take on a shared private arrangement, while this account has no Plus (plus_private): what
                // plays here stays, and it comes down once Plus is on (the project's next change brings it).
                if (error?.code === 'plus_required') continue;
                console.warn('A part did not come down; trying again next time', server.id, error);
                recheck.add(server.projectId);
            }
        }
        // A take that arrived whole and that the account then couldn't make anything of: it never plays anywhere else, so it goes again from here.
        for (const take of takesById.values()) {
            if (take.status !== 'failed' || !take.partId) continue;
            const part = await db.get('parts', take.partId);
            if (part?.takeId !== take.id || part.syncedTakeId !== take.id || !(await db.get('audio', part.id))) continue;
            await failed(part.id, take.id, take.failure ?? null);
            await enqueue('part', part.id, { projectId: part.projectId });
            shared.again = true;
        }
        for (const gone of removed) {
            if (pending.has(gone.id)) continue;
            const goingPart = gone.kind === 'part' ? await db.get('parts', gone.id) : null;
            if (goingPart) {
                if (await dropPart(gone.id)) changed.push({ kind: 'part', id: gone.id, projectId: goingPart.projectId, removed: true });
                else if ((await db.get('parts', gone.id)) && !(await db.get('outbox', `part:${gone.id}`))) {
                    await enqueue('part', gone.id, { projectId: goingPart.projectId }); // sung again here meanwhile: it goes up as a new part (remake)
                    shared.again = true;
                }
            }
            if (gone.kind === 'project' && (await db.get('projects', gone.id))) {
                if (await goneFor(gone.id, changed, !gone.asked)) recheck.add(gone.id);
            }
        }
        if (full) {
            // Pulled from the start: anything the account had (version > 0) but no longer lists is gone.
            const listed = new Set([...projects.map((p) => p.id), ...parts.map((p) => p.id)]);
            for (const project of await db.all('projects')) {
                if (project.version > 0 && !listed.has(project.id) && !pending.has(project.id) && !staysOnDevice(project) && !project.shared && !anothers(project, me)) {
                    if (await goneFor(project.id, changed, false)) recheck.add(project.id);
                }
            }
        }
        return { changed, recheck };
    }

    /**
     * A conflict settled: 'mine' saves the device's copy (or its delete) over the account's, based on
     * the account's version; 'theirs' takes the account's copy as it is now (fetched fresh: the pulls
     * left this record alone while the person was asked), and a delete made here is undone.
     */
    async function resolve(conflict, choice) {
        const deleting = conflict.kind === 'deleteProject' || conflict.kind === 'deletePart';
        const isProject = conflict.kind === 'project' || conflict.kind === 'deleteProject';
        const projectId = isProject ? conflict.id : conflict.projectId ?? conflict.theirs?.projectId;
        const local = await db.get(isProject ? 'projects' : 'parts', conflict.id);
        let changes = [{ kind: isProject ? 'project' : 'part', id: conflict.id, projectId }];
        if (choice === 'mine' && deleting) {
            await enqueue(conflict.kind, conflict.id, { version: conflict.theirs.version });
        } else if (choice === 'mine' && local) {
            // Only the version: whatever was done to it while they were asked stays.
            await answered(isProject ? 'projects' : 'parts', conflict.id, () => ({ version: conflict.theirs.version, ownVersion: conflict.theirs.version }));
            await enqueue(conflict.kind, conflict.id, isProject ? {} : { projectId: local.projectId });
        } else {
            let shown = null;
            try {
                shown = (await api.projects.show(projectId)).data;
            } catch (error) {
                if (error?.code !== 'not_found' && error?.status !== 410) throw error;
            }
            const project = await db.get('projects', projectId);
            if (!shown || (shown.project.binnedAt && !project?.shared)) {
                // Gone from the account meanwhile, or in its bin: gone from here too, but for a recording it never had.
                // A friend's stays, to listen to.
                changes = [];
                if (project?.shared) changes.push({ kind: 'project', id: projectId });
                else if (await dropProject(projectId)) changes.push({ kind: 'project', id: projectId, removed: true });
                else if (shown) await bringBack(projectId);
                else if ((await remakeProject(projectId, { known: true })) === 'later') await lookAgain([projectId]);
            } else {
                if (isProject || !project) {
                    await together(['projects'], async (at) => {
                        const now = await at.get('projects', projectId);
                        const own = project?.shared ? { shared: project.shared } : { accountId: me };
                        if (now || !project) await at.put('projects', { ...projectFromServer(shown.project, now), ...own }); // deleted here just now: it stays so
                    });
                }
                const takes = new Map(shown.takes.map((t) => [t.id, t]));
                const wanted = isProject ? shown.parts : shown.parts.filter((p) => p.id === conflict.id);
                // Theirs was chosen for this record alone: a part of the song with something of its own waiting here stays as it is, and goes up.
                const chosen = !isProject;
                for (const server of wanted) {
                    const had = await db.get('parts', server.id);
                    const take = server.currentTakeId ? takes.get(server.currentTakeId) ?? null : null;
                    const ready = take?.status === 'ready';
                    const samples = ready && take.id !== had?.takeId ? await deps.loadTake(take.url ?? (await api.takes.show(take.id)).data.url, take.sampleRate) : null;
                    // A take still on its way keeps what plays here until it arrives (looked at again on the next pull).
                    if (take && !ready) {
                        await together(HELD, async (at) => {
                            const now = await at.get('parts', server.id);
                            if (now?.takeId !== had?.takeId || (!chosen && (await waitsToGo(at, server.id, now, projectId)))) return; // sung again just now, or its own
                            if (now) await shelve(at, now);
                            await at.put('parts', { ...partFromServer(server, null, now), ...Object.fromEntries(PART_TAKE_FIELDS.map((f) => [f, now?.[f] ?? null])), takeId: now?.takeId ?? null, takeWas: now?.takeWas ?? null, syncedTakeId: now?.takeId ?? null });
                        });
                        await lookAgain([projectId]);
                    } else {
                        await bring(server, take, had, samples, { chosen }); // sung again while it came: that one stays, and goes up
                    }
                }
                changes = [{ kind: 'project', id: projectId }, ...wanted.map((p) => ({ kind: 'part', id: p.id, projectId }))];
            }
        }
        await setConflicts((await conflicts()).filter((c) => c.id !== conflict.id));
        deps.onChange?.(changes);
    }

    /**
     * A friend's project as projects.shared or projects.show gives it (`{ project, parts, takes }`),
     * kept on the device with `shared` ({ role, owner }): the project, each part and its current take
     * (downloaded when it's new). This device's own unsent parts and changes stay as they are; parts
     * gone from the project go. Returns what changed, as onChange hears it.
     */
    async function keepShared(shown, shared) {
        const id = shown.project.id;
        if (await onItsWay(db, id)) return [];
        const local = await db.get('projects', id);
        const pending = new Set([...(await db.all('outbox')).map((e) => e.targetId), ...(await db.all('parts')).filter(unsent).map((p) => p.id)]);
        const changed = [];
        if (!local || local.version !== shown.project.version || JSON.stringify(local.shared) !== JSON.stringify(shared)) {
            await together(['projects'], async (at) => at.put('projects', { ...projectFromServer(shown.project, await at.get('projects', id)), shared }));
            changed.push({ kind: 'project', id });
        }
        // A shared private arrangement without this person's own Plus (plus_private): the song and every take already
        // here stay, untouched, until Plus is on (the others' new takes would be refused).
        if (shown.project.readOnly === 'plus_needed') {
            if (changed.length) deps.onChange?.(changed);
            return changed;
        }
        const takes = new Map(shown.takes.map((t) => [t.id, t]));
        const listed = new Set(shown.parts.map((p) => p.id));
        const sounds = await soundsHere();
        for (const server of shown.parts) {
            if (pending.has(server.id)) continue;
            try {
                const had = await db.get('parts', server.id);
                const silent = soundless(had, sounds);
                if (had && had.version === server.version && had.takeId === server.currentTakeId && !toCome(had) && !silent) continue;
                let take = server.currentTakeId ? takes.get(server.currentTakeId) ?? (await api.takes.show(server.currentTakeId)).data : null;
                const newTake = server.currentTakeId && (silent || server.currentTakeId !== had?.takeId);
                if (newTake && take?.status !== 'ready') continue; // still on its way: next time
                const samples = newTake ? await deps.loadTake(take.url ?? (await api.takes.show(take.id)).data.url, take.sampleRate) : null;
                if (await bring(server, server.currentTakeId ? take : null, had, samples)) changed.push({ kind: 'part', id: server.id, projectId: id });
            } catch (error) {
                if (STOPS.includes(error?.code)) throw error;
                console.warn('A part of a shared project did not come down; trying again next time', server.id, error);
            }
        }
        for (const part of await db.allBy('parts', 'projectId', id)) {
            if (listed.has(part.id) || pending.has(part.id) || !(part.version > 0)) continue;
            if (await dropPart(part.id)) changed.push({ kind: 'part', id: part.id, projectId: id, removed: true });
        }
        if (changed.length) deps.onChange?.(changed);
        return changed;
    }

    /**
     * The songs the account has a recording of that isn't on this device (`{ id, title }`): asked before the account is deleted, as what's here is the last of
     * it then. A recording is here with its sound, where songs are or put away, and so is one that was sung over here since; not one that another device sang
     * meanwhile. `friends`: friends' songs as
     * projects.shared gives them, of which only what `me` sang goes with the account. What's in the bin is being deleted already.
     */
    async function notHere(friends = []) {
        const [songs, parts, takes] = [new Map(), new Map(), new Map()];
        const add = (shown, mine) => {
            for (const project of shown.projects) songs.set(project.id, project);
            for (const one of shown.parts) if (one.currentTakeId && mine(one)) parts.set(one.id, one);
                else parts.delete(one.id); // changed on a later page
            for (const take of shown.takes) takes.set(take.id, take);
        };
        for (const { project, parts: theirs, takes: sung } of friends) add({ projects: [project], parts: theirs, takes: sung }, ({ createdBy }) => createdBy?.id === me);
        for (let cursor; ;) {
            const { data, meta } = await api.sync.pull({ cursor });
            add({ projects: data.projects ?? [], parts: data.parts ?? [], takes: data.takes ?? [] }, () => true);
            if (!meta?.more) break;
            cursor = meta.cursor;
        }
        const [out, sounds] = [new Map(), await soundsHere()];
        for (const { id, projectId, currentTakeId: take } of parts.values()) {
            const song = songs.get(projectId);
            if (!song || song.binnedAt || out.has(projectId) || takes.get(take)?.status === 'failed') continue; // the account can't make anything of it: it has no sound there
            const now = await db.get('parts', id);
            const plays = now && (now.takeId === take || (unsent(now) && now.syncedTakeId === take)) && sounds.has(id); // or another was sung over it here
            const kept = !plays && now?.keptTakes?.some(({ takeId }) => takeId === take) && sounds.has(keptKey(take));
            if (!plays && !kept && !(await db.get('meta', soundAway(me, projectId, take)))) out.set(projectId, { id: projectId, title: song.title ?? '', shared: friends.some(({ project }) => project.id === projectId) });
        }
        return [...out.values()];
    }

    return { push, pull, resolve, keepShared, notHere };
}

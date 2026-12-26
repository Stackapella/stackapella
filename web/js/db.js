// IndexedDB, the app's storage on the device. Only the stores use it, so the API can sit behind
// them later. The versions are assigned in docs/architecture.md ("IndexedDB"), and each is claimed
// in contract/log.md before it's used; a version is never reused.
//
// Version 1:
//   projects  { id, title, bpm, key, timeSignature, countInBars, metronome, createdAt, updatedAt }
//   parts     { id, projectId, name, color, order, volume, pan, muted, solo, offsetSeconds,
//               sampleRate, frames, peaks, createdAt }  (index: projectId)
//   audio     a part's samples, keyed by part id
// Version 2 (M1):
//   audio     stored as 16-bit (Int16Array), half the space on phones. Converted here, at the edge:
//             the app only ever sees Float32Array (putAudio, getAudio). Version 1's takes are
//             converted in the upgrade.
//   guides    recorded guide audio (M2), keyed by `templateId@version:partKey`
//   betaTakes takes waiting to be sent by beta singers (M2), { id, ... }
//   learning  the course's progress (M3), one record per key ('progress', 'goal', ...)
// Version 3 (M4, cloud save; contract/api.md "Projects and cloud save"):
//   outbox    what's waiting to go to the account, one entry per record: { key: 'kind:id', kind,
//             targetId, changeId, at } (a newer change to the same record replaces its entry)
//   meta      the sync's own state, by key: 'cursor', 'conflicts', ...
//   Projects and parts gain `version` (the account's, 0 before the first save); a part gains
//   `takeId` (its current take's id, made when it's recorded) and `syncedTakeId`. No migration:
//   records without them are treated as never sent.
// Version 4 was set aside for a warm-ups log (docs/architecture.md); the workout keeps its own in
//   `learning`, so it was never used.
// Version 5 (M7, the template creator; docs/template-creator-plan.md, "Storage"):
//   templates       the person's own templates: { id, template (the latest version's JSON),
//                   visibility, libraryOptIn, savedVersion (the account's, 0 before the first
//                   save), state, deleted, updatedAt }
//   templateDrafts  the creator's drafts, autosaved: { id, step, template, lines, ..., updatedAt }
// Version 6 (Practise the set; docs/practice-playlist-plan.md, slice 4):
//   sets      a choir's practice set as made on this device, so it opens at once next time: { key ('<group>:<sound>'),
//             sig (what it was made from), blob (the MP3), songs ([{ seconds, beatZero, ai }]), savedAt, bytes }. At most
//             one per group and sound; cleared after 14 days or when the set changes. Never moved or synced.

const VERSION = 6;
let name = 'stackapella';
let opening = null;
let deleted = false; // the whole database deleted (deleteDatabase): nothing opens it again until a reload
let newer = false; // a newer version of the app has this device's data (it upgraded it): this page must reload first
let toldNewer = false; // the person told so once a page (storageEvents.replaced)

/**
 * This page's build is older than the data on this device: a newer version of the app opened it (in another tab, or
 * before this old tab or a stale build came back; Sentry JAVASCRIPT-E). Expected, never a fault: the person is asked to
 * reload once, and errors.js leaves it out of the reports.
 */
export class NewerVersion extends Error {
    constructor() {
        super('A newer version of the app has this device\'s data: reload'); // i18n-ignore: never shown, the toast says it
        this.name = 'NewerVersion';
    }
}

/** A newer version has the data: no more opening it at this version (that would throw VersionError), and Reload, once. */
function stepAside() {
    newer = true;
    opening = null;
    if (toldNewer) return;
    toldNewer = true;
    storageEvents.replaced?.();
}

/**
 * What the app shows when storage needs the person: `blocked` when another tab still has an older
 * version open (this one waits until it closes), `replaced` when a newer version opened in
 * another tab (this one must reload before it saves again).
 */
export const storageEvents = { blocked: null, replaced: null };

/** Tests only: use another database, so they never touch the person's projects. */
export function useDatabase(other) {
    name = other;
    opening = null;
    newer = false;
    toldNewer = false;
}

function open() {
    if (deleted) return Promise.reject(new Error('Storage on this device was deleted: reload'));
    if (newer) return Promise.reject(new NewerVersion());
    opening ??= new Promise((resolve, reject) => {
        const request = indexedDB.open(name, VERSION);
        request.onupgradeneeded = (event) => upgrade(request.result, request.transaction, event.oldVersion);
        request.onsuccess = () => {
            const db = request.result;
            // A newer version opening in another tab: step aside, and ask for a reload.
            db.onversionchange = () => {
                db.close();
                stepAside();
            };
            // Safari can drop the connection while the app is in the background: open again.
            db.onclose = () => {
                opening = null;
            };
            resolve(db);
        };
        request.onerror = () => {
            opening = null; // try again next time, rather than failing for the whole session
            // Stored at a higher version than this build knows: a newer app has the data. Ask for the reload, and say so
            // plainly to the caller, never as a fault.
            if (request.error?.name === 'VersionError') {
                stepAside();
                reject(new NewerVersion());
            } else reject(request.error);
        };
        // Another tab still has an older version open: this open waits until it closes.
        request.onblocked = () => storageEvents.blocked?.();
    });
    freeTheOpening(opening);
    return opening;
}

/**
 * Chrome keeps a page that was left, for Back, even half way through making this storage, and the next page's opening waited for it: 2 seconds or more
 * (30 on a busy computer), with no error and no `blocked`, and a reload only waited again. It drops a kept page that holds a lock another page asks for. So
 * a page holds this one until its storage is open, and asking for it is what frees the opening. Nothing ever waits for the lock: two tabs open as before.
 */
function freeTheOpening(opened) {
    const over = opened.catch(() => {}); // told by whoever reads
    navigator.locks?.request('stackapella.opening', () => over).catch((error) => console.info('No lock while the storage opens', error?.name));
}

function upgrade(db, transaction, from) {
    if (from < 1) {
        db.createObjectStore('projects', { keyPath: 'id' });
        db.createObjectStore('parts', { keyPath: 'id' }).createIndex('projectId', 'projectId');
        db.createObjectStore('audio');
    }
    if (from < 2) {
        db.createObjectStore('guides');
        db.createObjectStore('betaTakes', { keyPath: 'id' });
        db.createObjectStore('learning');
        // Version 1 kept takes as 32-bit floats.
        transaction.objectStore('audio').openCursor().onsuccess = (event) => {
            const cursor = event.target.result;
            if (!cursor) return;
            if (cursor.value instanceof Float32Array) {
                cursor.update(toInt16(cursor.value));
            }
            cursor.continue();
        };
    }
    if (from < 3) {
        db.createObjectStore('outbox', { keyPath: 'key' });
        db.createObjectStore('meta');
    }
    if (from < 5) {
        db.createObjectStore('templates', { keyPath: 'id' });
        db.createObjectStore('templateDrafts', { keyPath: 'id' });
    }
    if (from < 6) db.createObjectStore('sets', { keyPath: 'key' });
}

function done(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * A transaction over one store or several. iOS Safari can leave the connection closing when the app comes back from the
 * background, before onclose fires or without it (Sentry JAVASCRIPT-F: "The database connection is closing"): the
 * cached connection is let go, and it's opened again and tried once more. A second failure rejects, as before.
 */
async function begin(stores, mode) {
    const db = await open();
    try {
        return db.transaction(stores, mode);
    } catch (error) {
        if (error?.name !== 'InvalidStateError') throw error;
        if (opening && (await opening.catch(() => null)) === db) opening = null;
        try {
            db.close();
        } catch (closing) {
            console.info('The closing connection would not close', closing?.name);
        }
        return (await open()).transaction(stores, mode);
    }
}

/** A store, in a transaction of its own. */
const store = async (storeName, mode = 'readonly') => (await begin(storeName, mode)).objectStore(storeName);

/**
 * Reads and writes of several stores as one: all of it lands or none does, and nothing else's comes in between, another tab's
 * neither. `work(at)` waits for nothing but `at`'s own answers (the transaction is over as soon as none is asked for). Audio is
 * as it's stored here, 16-bit. Resolves to what `work` answers, once it's all written.
 */
export async function together(stores, work) {
    const transaction = await begin(stores, 'readwrite');
    const over = new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error ?? new DOMException('The save did not finish', 'AbortError'));
    });
    const on = (name) => transaction.objectStore(name);
    const working = work({
        get: (name, key) => done(on(name).get(key)),
        allBy: (name, index, key) => done(on(name).index(index).getAll(key)),
        put: (name, value, key) => done(on(name).put(value, key)),
        remove: (name, key) => done(on(name).delete(key)),
    }).catch((error) => {
        try {
            transaction.abort();
        } catch (ended) {
            console.info('The save had ended by itself', ended?.name); // the failed request's own abort
        }
        throw error;
    });
    const [answer] = await Promise.all([working, over]);
    return answer;
}

export async function all(storeName) {
    return done((await store(storeName)).getAll());
}

export async function allBy(storeName, index, key) {
    return done((await store(storeName)).index(index).getAll(key));
}

export async function keys(storeName) {
    return done((await store(storeName)).getAllKeys());
}

export async function get(storeName, key) {
    return done((await store(storeName)).get(key));
}

/**
 * A write's promise, kept until its transaction has committed, not just until the request succeeded: a take saved and the
 * page closed at once could otherwise be lost, and a commit that fails (a full disk, Safari's quota) would look saved.
 * Rejects when the request fails or the transaction aborts.
 */
function committed(request) {
    return new Promise((resolve, reject) => {
        const transaction = request.transaction;
        request.onerror = () => reject(request.error);
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error ?? request.error ?? new DOMException('The save did not finish', 'AbortError'));
    });
}

export async function put(storeName, value, key) {
    return committed((await store(storeName, 'readwrite')).put(value, key));
}

export async function remove(storeName, key) {
    return committed((await store(storeName, 'readwrite')).delete(key));
}

/** Deletes the records `gone(key, value)` picks, in one transaction, read one at a time. */
export async function removeWhere(storeName, gone) {
    const request = (await store(storeName, 'readwrite')).openCursor();
    return new Promise((resolve, reject) => {
        const transaction = request.transaction;
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) return;
            if (gone(cursor.key, cursor.value)) cursor.delete();
            cursor.continue();
        };
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error ?? request.error ?? new DOMException('The delete did not finish', 'AbortError'));
    });
}

/**
 * Deletes everything kept on this device, every store (Settings, "Delete everything on this
 * device"). Another tab with it open steps aside (onversionchange), and the delete waits for that.
 */
export async function deleteEverything() {
    deleted = true;
    const db = await opening?.catch(() => null);
    db?.close();
    opening = null;
    await new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

/** Saves a take for `key`, as 16-bit. Only for stores with keys of their own: `audio`, `guides`. */
export async function putAudio(key, samples, storeName = 'audio') {
    return put(storeName, toInt16(samples), key);
}

/** The audio saved for `key`, as a Float32Array, or undefined. */
export async function getAudio(key, storeName = 'audio') {
    const stored = await get(storeName, key);
    return stored instanceof Int16Array ? toFloat32(stored) : stored;
}

/** -1 to 1 as 16-bit, rounded and clipped, on the same scale as a 16-bit WAV (wav.js). */
export function toInt16(samples) {
    const out = new Int16Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
        const v = Math.max(-1, Math.min(1, samples[i]));
        out[i] = Math.round(v < 0 ? v * 0x8000 : v * 0x7fff);
    }
    return out;
}

export function toFloat32(samples) {
    const out = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
        const v = samples[i];
        out[i] = v < 0 ? v / 0x8000 : v / 0x7fff;
    }
    return out;
}

/**
 * Asks the browser not to clear our storage when the device is short of room. In a Safari tab the answer is no, and Safari
 * can clear a site's storage after 7 days without a visit. An app added from Safari is spared that, but its storage is its
 * own: it has nothing that was made in Safari (docs/operations-plan.md, "Keeping songs safe").
 */
export async function persist() {
    try {
        return (await navigator.storage?.persist?.()) ?? false;
    } catch {
        return false;
    }
}

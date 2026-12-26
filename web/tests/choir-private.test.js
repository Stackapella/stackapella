// A singer's own takes in the AI choir (js/recorded-guides.js neverKept): their recording, their whole-song take and an
// invite's songs are never kept on the device; the parts made from their singing go with the song, with everything
// deleted, on signing out, when their session ends and when someone else signs in. Copies an older app left go once.
import { nextTick } from 'vue';
import { api } from '/js/api.js';
import * as db from '/js/db.js';
import { loadChoir } from '/js/own-choir-player.js';
import { deleteEverything, deleteSong, dropHum, forgetGone, humFor, keepHum, moveHum, ownChoir } from '/js/own-choir.js';
import { clearOldTakes } from '/js/device.js';
import { guideKey } from '/js/recorded-guides.js';
import { account, loadAccount, signOut } from '/js/stores/account.js';
import { local } from '/js/storage.js';
import { OwnChoirView } from '/js/views/own-choir.js';
import { assert, test } from './harness.js';

const FILE = '/tests/fixtures/guide-48000.m4a';
const part = (id, partKey, url = `${FILE}?X-Amz-Signature=${id}`) => ({ id, partKey, url, sampleRate: 48000, frames: 144000, offsetFrames: 0 });
const song = (id, templateId, parts, more = {}) => ({ id, templateId, version: 3, status: 'ready', parts, ...more });
const mine = () => song('rq1', 'silent-night', [part('p1', 'soprano'), part('p2', 'alto')], { leadTake: part('lead-rq1', 'soprano'), readyAt: '2026-12-01T10:03:00Z' });
// The same song made as written: their recording plays in it (recordingFits; with a whole take it's You + choir instead).
const written = () => ({ ...mine(), leadTake: null });
const voice = (take) => ({ savedAt: '2026-12-01T10:00:00Z', clipListen: clip(take) });
const friends = () => song('rq9', 'silent-night', [part('p9', 'tenor')]);
const clip = (take) => ({ url: `${FILE}?X-Amz-Signature=clip-${take}`, templateId: 'silent-night', sampleRate: 48000, frames: 144000, offsetFrames: 0 });
const LIBRARY = guideKey('silent-night', 3, 'bass', 'lib1');

/** Everything this device keeps in `guides`. */
const keptKeys = async () => (await db.keys('guides')).sort();

/** The choir page, as far as the voices it plays: You + choir, and their recording mixed in. */
const page = (request) => ({ ...OwnChoirView.methods, request, listenTo: 'withChoir', youSource: request.leadTake ? 'lead' : 'clip', on: ['you', ...request.parts.map((p) => p.partKey)] });

/** `body` on a device of its own, signed in as u1 with one choir song, a friend's song and a library voice kept. */
async function onDevice(body) {
    const real = { fetch: globalThis.fetch, ownChoir: api.ownChoir, account: api.account, auth: api.auth };
    const asked = [];
    db.useDatabase('stackapella-test-choir-private');
    try {
        for (const store of ['guides', 'projects', 'parts', 'audio']) for (const key of await db.keys(store)) await db.remove(store, key);
        globalThis.fetch = (url, options) => (asked.push(String(url)), real.fetch.call(globalThis, url, options));
        api.account = { ...real.account, show: async () => ({ data: { id: 'u1' } }), update: async () => ({ data: { ...account.me } }) };
        account.me = { id: 'u1' };
        account.loaded = true;
        await nextTick();
        ownChoir.data = { voice: voice('one'), requests: [mine()], joined: [{ song: friends() }] };
        api.ownChoir = { show: async () => ({ data: { requests: [], joined: [] } }), delete: async () => ({}), requests: { delete: async () => ({}) } };
        api.auth = { ...real.auth, signout: Object.assign(async () => ({}), { everywhere: async () => ({}) }) };
        await db.put('guides', { url: 'https://cdn.example.com/lib1.m4a', bytes: new ArrayBuffer(4) }, LIBRARY);
        await body({ asked });
    } finally {
        Object.assign(globalThis, { fetch: real.fetch });
        Object.assign(api, { ownChoir: real.ownChoir, account: real.account, auth: real.auth });
        ownChoir.data = null;
        account.me = null;
        await nextTick();
        await settled();
        db.useDatabase('stackapella-test');
    }
}

/** Plays it all once: their song with each of their own takes, and the friend's. */
async function playAll() {
    const request = ownChoir.data.requests[0];
    const base = await loadChoir(request);
    const { voices: around } = await page(request).version(base, { recordingLevel: -6, leadBlend: 0.5 });
    const { voices: under } = await page(written()).version(base, { recordingLevel: -6 });
    await loadChoir(ownChoir.data.joined[0].song);
    return [...around, ...under].map((v) => v.partKey);
}

/** Once the device keeps nothing but the library's voice (cleared in the background), or after two seconds whatever it keeps. */
async function settled() {
    for (let i = 0; i < 100; i++) {
        const keys = await keptKeys();
        if (keys.every((key) => key === LIBRARY)) return keys;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return keptKeys();
}

const onlyLibrary = (keys, what) => assert(JSON.stringify(keys) === JSON.stringify([LIBRARY]), `${what}: ${keys.join(', ')}`);

test('choir privacy: their recording and whole-song take play, and are never kept on the device', () => onDevice(async () => {
    const played = await playAll();
    assert(played.includes('your-recording') && played.includes('lead-take'), `played ${played}`);
    const keys = await keptKeys();
    assert(!keys.some((key) => /your-recording|lead-/.test(key)), `kept: ${keys.join(', ')}`);
    assert(keys.includes(guideKey('silent-night', 3, 'alto', 'p2')) && keys.includes(guideKey('silent-night', 3, 'tenor', 'p9')), 'the parts made still play offline');
}));

test('choir privacy: an invite’s song, and You + choir’s project, keep no one’s take', () => onDevice(async () => {
    await loadChoir({ templateId: 'silent-night', version: 'listen', parts: [part('p9', 'tenor')] });
    await loadChoir({ ...mine(), parts: [mine().leadTake] }); // as a project made from You + choir carries it
    onlyLibrary(await keptKeys(), 'kept');
}));

test('choir privacy: a new recording of the same song is the one that plays', () => onDevice(async ({ asked }) => {
    await playAll();
    ownChoir.data.voice = voice('two');
    await playAll();
    assert(asked.some((url) => url.endsWith('clip-one')) && asked.some((url) => url.endsWith('clip-two')), `asked for ${asked.filter((url) => url.includes('clip'))}`);
}));

test('choir privacy: their takes are fetched once while the page is open', () => onDevice(async ({ asked }) => {
    const request = written();
    const open = page(request);
    const base = await loadChoir(request);
    for (const recordingLevel of [-6, -12]) await open.version(base, { recordingLevel });
    assert(asked.filter((url) => url.endsWith('clip-one')).length === 1, `fetched ${asked.filter((url) => url.endsWith('clip-one')).length} times`);
}));

test('choir privacy: one song deleted takes its parts, and leaves the rest', () => onDevice(async () => {
    await playAll();
    await deleteSong(ownChoir.data.requests[0]);
    const keys = await keptKeys();
    assert(JSON.stringify(keys) === JSON.stringify([LIBRARY, guideKey('silent-night', 3, 'tenor', 'p9')].sort()), keys.join(', '));
}));

test('choir privacy: a friend gone from a song takes their part, though no project kept it', () => onDevice(async () => {
    await playAll();
    ownChoir.data.joined = [];
    await forgetGone();
    const keys = await keptKeys();
    assert(!keys.includes(guideKey('silent-night', 3, 'tenor', 'p9')), keys.join(', '));
    assert(keys.includes(guideKey('silent-night', 3, 'alto', 'p2')), 'their own song stays');
}));

test('choir privacy: everything deleted leaves none of it', () => onDevice(async () => {
    await playAll();
    await deleteEverything();
    onlyLibrary(await keptKeys(), 'kept');
}));

test('choir privacy: signing out leaves none of it, loaded here or not', () => onDevice(async () => {
    await playAll();
    ownChoir.data = null; // the choir not loaded on this visit: what's on the device goes all the same
    await signOut();
    onlyLibrary(await keptKeys(), 'kept');
    assert(account.me === null, 'signed out');
}));

test('choir privacy: a session that ended leaves none of it', () => onDevice(async () => {
    await playAll();
    const { ApiError } = await import('/js/api.js');
    api.account = { ...api.account, show: async () => { throw new ApiError({ status: 401, code: 'unauthenticated', operation: 'account.show' }); } };
    await loadAccount({ fresh: true });
    onlyLibrary(await settled(), 'kept');
    assert(ownChoir.data === null, 'nor in memory');
}));

test('choir privacy: someone else signing in finds none of it', () => onDevice(async () => {
    await playAll();
    api.account = { ...api.account, show: async () => ({ data: { id: 'u2' } }) };
    await loadAccount({ fresh: true });
    onlyLibrary(await settled(), 'kept');
    assert(!ownChoir.data?.requests?.some((r) => r.id === 'rq1'), 'the first person’s songs are still in memory');
}));

test('choir privacy: copies an older app left are cleared once, and nothing else', () => onDevice(async () => {
    const flag = local.get('stackapella.ownTakesCleared');
    try {
        local.remove('stackapella.ownTakesCleared');
        const old = [guideKey('silent-night', 3, 'your-recording', 'clip'), guideKey('silent-night', 3, 'lead-take', 'lead-rq1'), guideKey('silent-night', 3, 'soprano', 'lead-rq1'), guideKey('silent-night', 'listen', 'tenor', 'p9')];
        const stays = [guideKey('silent-night', 3, 'alto', 'p2'), guideKey('silent-night', 3, 'lead', 'lib2'), LIBRARY].sort();
        for (const key of [...old, ...stays]) await db.put('guides', { url: 'x', bytes: new ArrayBuffer(4) }, key);
        await clearOldTakes();
        assert(JSON.stringify(await keptKeys()) === JSON.stringify(stays), (await keptKeys()).join(', '));
        // Once: a second start doesn't look again.
        await db.put('guides', { url: 'x', bytes: new ArrayBuffer(4) }, old[0]);
        await clearOldTakes();
        assert((await keptKeys()).includes(old[0]), 'looked again');
    } finally {
        if (flag) local.set('stackapella.ownTakesCleared', flag);
    }
}));

test('choir privacy: a copy an older app left is never played, even before it’s cleared', () => onDevice(async ({ asked }) => {
    await db.put('guides', { url: 'x', bytes: new ArrayBuffer(4) }, guideKey('silent-night', 3, 'your-recording', 'clip'));
    await playAll();
    assert(asked.some((url) => url.endsWith('clip-one')), 'the old copy played');
}));

test('choir privacy: humming kept for a song is its singer’s alone, and goes with everything', () => onDevice(async () => {
    const take = { samples: new Float32Array(48), sampleRate: 48000 };
    const hums = async () => (await db.keys('audio')).filter((key) => String(key).startsWith('hum:')).sort().join();
    await keepHum('d1', take);
    await moveHum('d1', 's1');
    assert((await humFor('s1'))?.samples.length === 48, 'theirs, moved with its song');
    account.me = null;
    await nextTick();
    await keepHum('o1', { ...take, whose: 'u1' }); // signed out in another tab as they hummed
    await keepHum('g1', take); // hummed before signing in
    account.me = { id: 'u2' };
    await nextTick();
    assert((await humFor('s1')) === null, 'another account got someone’s humming');
    assert((await humFor('o1')) === null, 'nor what was hummed as they were signed out');
    await dropHum('o1');
    assert((await humFor('g1'))?.samples.length === 48, 'a guest’s is theirs once they sign in');
    // Kept before hums said whose: only with a song saved to this account.
    await db.put('audio', { samples: new Int16Array(48), sampleRate: 48000 }, 'hum:old');
    assert((await humFor('old')) === null, 'not known to be theirs');
    await db.put('templates', { id: 'old', savedVersion: 2 });
    assert((await humFor('old'))?.samples.length === 48, 'their own saved song’s');
    await db.remove('templates', 'old');
    // Everything deleted: theirs goes, and another account's unsent work stays.
    await deleteEverything();
    assert((await hums()) === 'hum:s1', await hums());
    account.me = { id: 'u1' };
    await nextTick();
    assert((await humFor('s1'))?.samples.length === 48, 'and is there for them again');
    await deleteEverything();
    assert((await hums()) === '', await hums());
}));

test('choir privacy: a take deleted as its song closes never comes back, and one put back is saved again', () => onDevice(async () => {
    const { deleteProject, saveProject } = await import('/js/stores/projects.js');
    const take = { id: 'take-going', title: 'Amazing Grace', choir: { requestId: null, forTemplateId: 'amazing-grace', whose: 'u1' }, createdAt: 1, updatedAt: 1 };
    const kept = async () => !!(await db.get('projects', take.id));
    await saveProject(take);
    assert(await kept(), 'saved');
    // Make my choir: the take goes as Sing closes and saves it, whichever lands last.
    const [undo] = await Promise.all([deleteProject(take.id), saveProject(take), saveProject(take)]);
    await saveProject(take);
    assert(!(await kept()), 'gone for good');
    await undo();
    await saveProject({ ...take, title: 'Mine' });
    assert((await db.get('projects', take.id))?.title === 'Mine', 'Undo, and it saves again');
    await deleteProject(take.id);
    await db.put('projects', take); // as Recently deleted brings one back
    await saveProject({ ...take, title: 'Back' });
    assert((await db.get('projects', take.id))?.title === 'Back', 'back from Recently deleted');
    await deleteProject(take.id);
}));

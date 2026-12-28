// Cloud save (js/sync.js) against a fake account that keeps the contract's rules ("Projects and
// cloud save"): versions and conflicts, a project before its parts and a part before its takes,
// replays by changeId, the take's create, upload and complete, the plan's project limit, and the
// pull's cursor.
import { DELETED, notTheirs } from '/js/choir-take-state.js';
import { createSync, songsAway, songsDeleted, songsWaiting, partBody, partFromServer, projectBody, sungHere, friendNamed, putBackIn } from '/js/sync.js';
import { assert, test } from './harness.js';

class Refusal extends Error {
    constructor(status, code, current = null) {
        super(code);
        Object.assign(this, { status, code, current });
    }
}

/** An account: what the server keeps, and its API. */
function fakeAccount({ projectLimit = 3 } = {}) {
    const projects = new Map();
    const parts = new Map();
    const takes = new Map();
    const uploads = new Map();
    const log = [];
    const deletedParts = new Set();
    const scores = new Map();
    const takeScores = new Map();
    const limits = { full: false, failDownloads: false, capped: false };
    let changeNo = 0;
    const changed = (kind, record) => {
        record.change = ++changeNo;
        log.push({ kind, id: record.id, change: changeNo });
    };
    const inBin = (id) => {
        if (projects.get(id)?.binnedAt) throw new Refusal(409, 'binned');
    };
    /** Thirty days in the bin, or Delete now there: only that the song is gone is still known. */
    const purge = (id) => {
        for (const p of [...parts.values()].filter((p) => p.projectId === id)) {
            for (const take of [...takes.values()].filter((take) => take.partId === p.id)) takes.delete(take.id);
            parts.delete(p.id);
        }
        projects.delete(id);
        log.push({ kind: 'removedProject', id, change: ++changeNo });
    };
    const save = (map, id, body, extra) => {
        const had = map.get(id);
        inBin(map === projects ? id : body.projectId);
        if (!had && map === projects && body.version) throw new Refusal(404, 'not_found');
        if (had && had.changeId === body.changeId) return { data: had };
        if ((had?.version ?? 0) !== body.version) throw new Refusal(409, 'version_conflict', had);
        const record = { ...had, ...body, ...extra, id, version: (had?.version ?? 0) + 1, updatedAt: new Date().toISOString() };
        map.set(id, record);
        changed(map === projects ? 'project' : 'part', record);
        return { data: record };
    };
    const api = {
        projects: {
            save: async (id, body) => {
                if (!projects.has(id) && [...projects.values()].filter((p) => !p.binnedAt).length >= projectLimit) throw new Refusal(403, 'project_limit');
                return save(projects, id, body, { binnedAt: null });
            },
            delete: async (id, { version }) => {
                const p = projects.get(id);
                if (p && p.version !== version) throw new Refusal(409, 'version_conflict', p);
                if (p) {
                    p.binnedAt = new Date().toISOString();
                    changed('project', p);
                }
            },
            restore: async (id) => {
                const p = projects.get(id);
                if (!p) throw new Refusal(404, 'not_found');
                if (!p.binnedAt) return { data: p };
                if (limits.noRoom) throw new Refusal(403, 'project_limit');
                p.binnedAt = null;
                changed('project', p);
                return { data: p };
            },
            show: async (id) => {
                if (!projects.has(id)) throw new Refusal(404, 'not_found');
                const own = [...parts.values()].filter((part) => part.projectId === id);
                return { data: { project: projects.get(id), parts: own, takes: own.map((part) => takes.get(part.currentTakeId)).filter(Boolean) } };
            },
        },
        parts: {
            save: async (id, body) => {
                if (limits.offline) throw new Refusal(0, 'offline');
                if (deletedParts.has(id)) throw new Refusal(409, 'part_gone');
                if (!projects.has(body.projectId)) throw new Refusal(409, 'project_missing');
                if (body.currentTakeId && takes.get(body.currentTakeId)?.partId !== id) throw new Refusal(422, 'validation_failed');
                if (JSON.stringify(body.settings).length > 16 * 1024) throw new Refusal(422, 'validation_failed'); // SavePartRequest's own limit
                return save(parts, id, body);
            },
            delete: async (id, { version } = {}) => {
                const p = parts.get(id);
                if (p && version !== undefined && p.version !== version) throw new Refusal(409, 'version_conflict', p);
                parts.delete(id);
                deletedParts.add(id);
                log.push({ kind: 'removed', id, change: ++changeNo });
            },
        },
        takes: {
            create: async (body) => {
                if (body.scores) takeScores.set(body.id, body.scores);
                if (limits.full) throw new Refusal(403, 'storage_limit');
                if (limits.paused) throw new Refusal(403, 'shared_paused');
                if (limits.capped) throw Object.assign(new Refusal(429, 'rate_limited'), { retryAfter: 3600 });
                if (deletedParts.has(body.partId)) throw new Refusal(409, 'part_gone');
                if (!parts.has(body.partId)) throw new Refusal(409, 'part_missing');
                inBin(parts.get(body.partId).projectId);
                const had = takes.get(body.id);
                if (had && had.sha256 !== body.sha256) throw new Refusal(422, 'validation_failed'); // StartTake: one id, one sound
                const take = had ?? { ...body, status: 'uploading', peaks: null, framesPerPeak: 512 };
                takes.set(body.id, take);
                return { data: take, upload: take.status === 'uploading' ? { url: `upload://${body.id}`, method: 'PUT', headers: {} } : null };
            },
            complete: async (id) => {
                const take = takes.get(id);
                if (!uploads.has(id)) throw new Refusal(409, 'upload_incomplete');
                take.status = 'ready';
                take.url = `take://${id}`;
                changed('take', take);
                return { data: take };
            },
            show: async (id) => ({ data: takes.get(id) }),
            delete: async (id, { everywhere = false } = {}) => {
                const take = takes.get(id);
                if (!take) throw new Refusal(404, 'not_found');
                if (parts.get(take.partId)?.currentTakeId === id) throw new Refusal(409, 'take_current'); // its part is saved first
                take.binned = everywhere;
            },
        },
        sync: {
            pull: async ({ cursor } = {}) => {
                const since = Number(cursor ?? 0);
                const newer = (map) => [...map.values()].filter((r) => r.change > since);
                return {
                    data: {
                        projects: newer(projects),
                        parts: newer(parts),
                        takes: newer(takes),
                        removed: log.filter((l) => l.kind.startsWith('removed') && l.change > since).map((l) => ({ kind: l.kind === 'removed' ? 'part' : 'project', id: l.id })),
                    },
                    meta: { cursor: String(changeNo), more: false },
                };
            },
        },
    };
    api.scores = { create: async (body) => (scores.set(body.id, body), { data: body }) };
    return { api, projects, parts, takes, uploads, limits, scores, takeScores, purge };
}

/** A device: an in-memory IndexedDB with the stores sync.js uses. */
function fakeDevice() {
    const stores = { projects: new Map(), parts: new Map(), audio: new Map(), outbox: new Map(), meta: new Map() };
    const keyOf = (store, value, key) => key ?? (store === 'outbox' ? value.key : value.id);
    const db = {
        get: async (store, key) => structuredClone(stores[store].get(key)),
        put: async (store, value, key) => {
            if (db.refuses?.(store, String(keyOf(store, value, key)), value)) throw new DOMException('No room', 'QuotaExceededError');
            stores[store].set(keyOf(store, value, key), structuredClone(value));
        },
        remove: async (store, key) => void stores[store].delete(key),
        all: async (store) => [...stores[store].values()].map((v) => structuredClone(v)),
        keys: async (store) => [...stores[store].keys()],
        allBy: async (store, index, value) => [...stores[store].values()].filter((v) => v[index] === value).map((v) => structuredClone(v)),
        getAudio: async (key) => stores.audio.get(key),
        putAudio: async (key, samples) => void stores.audio.set(key, samples),
    };
    // Nothing else runs in between here. All of it or nothing.
    db.together = async (names, work) => {
        const before = names.map((name) => [name, new Map(stores[name])]);
        try {
            return await work(db);
        } catch (error) {
            for (const [name, had] of before) {
                stores[name].clear();
                for (const [key, value] of had) stores[name].set(key, value);
            }
            throw error;
        }
    };
    db.toInt16 = (samples) => samples; // kept as given
    return { db, stores };
}

function sync(account, device, extra = {}) {
    let n = 0;
    return createSync({
        api: account.api,
        db: device.db,
        signedIn: () => true,
        signedOutHere: () => true, // whoever left signed out themselves
        uuid: () => `id-${++n}-${Math.random().toString(36).slice(2, 8)}`,
        sha256: async () => 'f'.repeat(64),
        encode: (samples) => ({ size: 44 + samples.length * 2, samples }),
        upload: async (url, { body }) => {
            account.uploads.set(url.replace('upload://', ''), body);
            return { ok: true, status: 200 };
        },
        loadTake: async (url) => {
            if (account.limits.failDownloads) throw new Error('The download failed');
            return account.uploads.get(url.replace('take://', ''))?.samples ?? new Float32Array(0);
        },
        ...extra,
    });
}

const project = (id, fields = {}) => ({ id, title: 'Amazing Grace', bpm: 80, key: 'G', timeSignature: '3/4', createdAt: 1, updatedAt: 1, practice: { focus: null }, ...fields });
const part = (id, projectId, fields = {}) => ({ id, projectId, name: 'Alto', color: '#C9B456', order: 1, volume: 1, pan: 0, muted: false, solo: false, offsetSeconds: 0.5, nudgeSeconds: 0, sampleRate: 48000, frames: 4800, peaks: [0.2], createdAt: 1, ...fields });

test('sync: a project with a recorded part goes up in order: the project, the part, its take, then the part pointing at it', async () => {
    const account = fakeAccount();
    const device = fakeDevice();
    const s = sync(account, device);
    await device.db.put('projects', project('p1'));
    await device.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
    await device.db.putAudio('a1', new Float32Array(4800).fill(0.1));
    await s.enqueue('part', 'a1', { projectId: 'p1' }); // the part first, before its project
    await s.enqueue('project', 'p1');
    await s.run();
    const server = account.parts.get('a1');
    assert(account.projects.get('p1')?.version === 1, 'the project');
    assert(server?.currentTakeId === 't1' && account.takes.get('t1').status === 'ready', `the take: ${JSON.stringify(server)}`);
    assert(account.takes.get('t1').offsetFrames === 24000, 'offsetFrames at the take\'s rate');
    const local = await device.db.get('parts', 'a1');
    assert(local.version === server.version && local.syncedTakeId === 't1', `kept: ${JSON.stringify(local)}`);
    assert((await device.db.all('outbox')).length === 0, 'nothing waiting');
});

test('sync: a stale save is a conflict to settle; keep mine saves over theirs, use theirs takes it', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await phone.db.put('projects', project('p1'));
    await s.enqueue('project', 'p1');
    await s.run();
    // Another device renames it.
    await account.api.projects.save('p1', { ...projectBody({ ...project('p1'), version: 1 }, 'other-change'), title: 'Grace (choir)' });
    // This one changes it too, based on version 1 (the pull hasn't run).
    await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), title: 'Grace for Mum', version: 1 });
    await s.enqueue('project', 'p1');
    await s.run(); // the pull after it leaves this device's copy alone until the person chooses
    assert(s.state.conflicts.length === 1 && s.state.conflicts[0].theirs.title === 'Grace (choir)', JSON.stringify(s.state.conflicts));
    assert((await phone.db.get('projects', 'p1')).title === 'Grace for Mum', 'mine still here while asked');
    await s.resolve(s.state.conflicts[0], 'mine');
    await s.run();
    assert(account.projects.get('p1').title === 'Grace for Mum' && s.state.conflicts.length === 0, 'mine kept');
    // And the other way.
    await account.api.projects.save('p1', { ...projectBody(await phone.db.get('projects', 'p1'), 'x'), title: 'Theirs' });
    await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), title: 'Mine', version: 2 });
    await s.enqueue('project', 'p1');
    await s.push();
    await s.resolve(s.state.conflicts[0], 'theirs');
    assert((await phone.db.get('projects', 'p1')).title === 'Theirs', 'theirs taken');
});

test('sync: a replay of the same change answers as it is, never a conflict', async () => {
    const account = fakeAccount();
    const body = projectBody(project('p1'), 'change-1');
    await account.api.projects.save('p1', body);
    const again = await account.api.projects.save('p1', body);
    assert(again.data.version === 1, 'the record as it is');
});

test('sync: another device\'s new take comes down; a change still waiting here isn\'t overwritten', async () => {
    const account = fakeAccount();
    const mac = fakeDevice();
    const phone = fakeDevice();
    const fromPhone = sync(account, phone);
    await phone.db.put('projects', project('p1'));
    await phone.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
    await phone.db.putAudio('a1', new Float32Array(4800).fill(0.25));
    await fromPhone.adopt();
    await fromPhone.run();
    const onMac = sync(account, mac);
    await onMac.run();
    const local = await mac.db.get('parts', 'a1');
    assert(local?.takeId === 't1' && local.frames === 4800 && Math.abs(local.offsetSeconds - 0.5) < 1e-9, JSON.stringify(local));
    assert((await mac.db.getAudio('a1'))?.[0] === 0.25, 'the audio');
    assert((await mac.db.get('projects', 'p1')).practice !== undefined, 'the project\'s settings came back');
    // The Mac renames the part but hasn't sent it; the phone's change to it arrives: the Mac's stays.
    await mac.db.put('parts', { ...local, name: 'Alto (Mac)' });
    await onMac.enqueue('part', 'a1', { projectId: 'p1' });
    await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), volume: 0.5 });
    await fromPhone.enqueue('part', 'a1', { projectId: 'p1' });
    await fromPhone.run();
    await onMac.pull();
    assert((await mac.db.get('parts', 'a1')).name === 'Alto (Mac)', 'the waiting change stays');
});

test('sync: a project restored from the bin comes back whole, its parts and takes with it', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await phone.db.put('projects', project('p1'));
    await phone.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
    await phone.db.putAudio('a1', new Float32Array(4800).fill(0.1));
    await s.enqueue('project', 'p1');
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    await s.run();
    await s.enqueueDelete('project', await phone.db.get('projects', 'p1'));
    await phone.db.remove('parts', 'a1'); // as deleteProject does
    await phone.db.remove('audio', 'a1');
    await phone.db.remove('projects', 'p1');
    await s.run();
    // Restored on another device: only the project changed, so the pull carries only the project.
    await account.api.projects.restore('p1');
    await s.run();
    const back = await phone.db.get('parts', 'a1');
    assert((await phone.db.get('projects', 'p1')) && back?.frames === 4800, `the part came back: ${JSON.stringify(back)}`);
    assert((await phone.db.getAudio('a1'))?.length === 4800, 'with its take');
});

test('sync: the fourth project past the plan stays on the device, marked not saved', async () => {
    const account = fakeAccount({ projectLimit: 3 });
    const device = fakeDevice();
    const s = sync(account, device);
    for (const id of ['p1', 'p2', 'p3', 'p4']) {
        await device.db.put('projects', project(id, { createdAt: Number(id.slice(1)) }));
        await s.enqueue('project', id);
    }
    await s.run();
    assert(account.projects.size === 3 && (await device.db.get('projects', 'p4')).notSaved === 'limit', 'p4 not saved');
});

test('sync: a delete is sent only for what the account has; lesson songs and beta takes never go', async () => {
    const account = fakeAccount();
    const device = fakeDevice();
    const s = sync(account, device);
    await device.db.put('projects', project('kept'));
    await device.db.put('projects', project('lesson', { course: { lessonId: '4-words' } }));
    await device.db.put('projects', project('beta', { beta: { partKey: 'alto' } }));
    await device.db.put('projects', project('take', { choir: { requestId: null, forTemplateId: 'amazing-grace', whose: 'u1' } }));
    await device.db.put('projects', project('choir', { choir: { requestId: 'rq1' } }));
    await s.adopt();
    await s.run();
    assert(account.projects.has('kept') && !account.projects.has('lesson') && !account.projects.has('beta'), [...account.projects.keys()].join());
    assert(account.projects.has('choir') && !account.projects.has('take'), "an AI choir's take goes only by Make my choir");
    await s.enqueueDelete('project', { id: 'never-sent', version: 0 });
    assert(!(await device.db.get('outbox', 'deleteProject:never-sent')), 'nothing to tell');
    await s.enqueueDelete('project', await device.db.get('projects', 'kept'));
    await s.run();
    assert(account.projects.get('kept').binnedAt, 'binned on the account');
});

test('sync: the device keeps its own fields out of what it sends, and back on the way in', () => {
    const body = partBody({ ...part('a1', 'p1'), guidePeaks: [1, 2], nudgeSeconds: 0.01, useGuide: true }, 'c', 't1');
    assert(body.nudgeFrames === 480 && body.settings.useGuide === true && !('guidePeaks' in body.settings) && !('frames' in body.settings), JSON.stringify(body.settings));
    const back = partFromServer({ ...body, id: 'a1', version: 2, createdAt: new Date(1).toISOString() }, { id: 't1', sampleRate: 48000, frames: 9600, offsetFrames: 24000, peaks: [0.3], framesPerPeak: 512 });
    assert(back.offsetSeconds === 0.5 && Math.abs(back.nudgeSeconds - 0.01) < 1e-9 && back.useGuide === true && back.takeId === 't1', JSON.stringify(back));
});

test('sync: how a flight was flown stays on the device, and a pull never takes it away or brings one in', () => {
    const flight = { v: 2, line: 'A'.repeat(20_000), rings: 'ccm', takeId: 't1' };
    const flown = part('a1', 'p1', { takeId: 't1', flight, flownTakes: ['t1'] });
    const body = partBody(flown, 'c', 't1');
    assert(!('flight' in body.settings) && JSON.stringify(body).length < 2000, 'the pitch they sang is not sent');
    const server = { ...body, id: 'a1', version: 2, createdAt: new Date(1).toISOString() };
    const take = { id: 't1', sampleRate: 48000, frames: 9600, offsetFrames: 0 };
    assert(partFromServer(server, take, flown).flight === flight, 'kept here');
    const sentBefore = { ...server, settings: { ...server.settings, flight: { v: 2, line: 'old' } } };
    assert(partFromServer(sentBefore, take, flown).flight === flight && !('flight' in partFromServer(sentBefore, take)), 'one sent before this rule is left where it is');
});

test('sync: a flight sung over their own says which voice it is, and one sung alone, or in Sing, says nothing', async () => {
    for (const [more, wants] of [
        [{ flownTakes: ['t1'], flight: { takeId: 't1', over: [{ part: 'x', take: 'y' }, { part: 'z', take: 'w' }] } }, 'flight 3'],
        [{ flownTakes: ['t1'], flight: { takeId: 't1', over: [] } }, 'flight undefined'],
        [{ flownTakes: ['t1'], flight: { takeId: 'an earlier take', over: [{ part: 'x', take: 'y' }] } }, 'flight undefined'],
        [{}, 'undefined undefined'],
    ]) {
        const account = fakeAccount();
        const phone = fakeDevice();
        const s = sync(account, phone);
        await phone.db.put('projects', project('p1'));
        await phone.db.put('parts', part('a1', 'p1', { takeId: 't1', ...more }));
        await phone.db.putAudio('a1', new Float32Array(4800).fill(0.1));
        await s.enqueue('project', 'p1');
        await s.enqueue('part', 'a1', { projectId: 'p1' });
        await s.run();
        const { source, layer } = account.takes.get('t1');
        assert(`${source} ${layer}` === wants, `${source} ${layer}, not ${wants}`);
    }
});

// ---- From the M4 review --------------------------------------------------------------------------

/** A project with one recorded part, saved to the account from `device`. */
async function recorded(account, device, s, { take = 't1', fill = 0.1 } = {}) {
    await device.db.put('projects', project('p1'));
    await device.db.put('parts', part('a1', 'p1', { takeId: take }));
    await device.db.putAudio('a1', new Float32Array(4800).fill(fill));
    await s.enqueue('project', 'p1');
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    await s.run();
}

test('sync: a part sung again plays its new take on the account, the earlier ones with their waveforms kept here', async () => {
    const account = fakeAccount();
    const device = fakeDevice();
    const s = sync(account, device);
    await recorded(account, device, s);
    const kept = { takeId: 't1', frames: 1_765_984, peaks: Float32Array.from({ length: 3450 }, (_, i) => i / 3450) };
    await device.db.put('parts', { ...(await device.db.get('parts', 'a1')), takeId: 't2', keptTakes: [kept] });
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    await s.run();
    const local = await device.db.get('parts', 'a1');
    assert(account.parts.get('a1').currentTakeId === 't2' && local.syncedTakeId === 't2', 'the account plays the new one');
    assert(!('keptTakes' in account.parts.get('a1').settings) && local.keptTakes[0].peaks.length === 3450, 'the earlier one stays here, whole');
});

test('sync: a take the account was never told to play is sent again when the app opens, once, and nothing else is', async () => {
    const account = fakeAccount();
    const device = fakeDevice();
    await recorded(account, device, sync(account, device));
    const was = account.parts.get('a1').version;
    await sync(account, device).run();
    assert(account.parts.get('a1').version === was, 'nothing to mend: nothing sent');
    await device.db.put('parts', { ...(await device.db.get('parts', 'a1')), takeId: 't2' }); // refused and let go, as before 2026-12-23
    const opened = sync(account, device);
    await opened.run();
    assert(account.parts.get('a1').currentTakeId === 't2' && (await device.db.all('outbox')).length === 0, 'mended');
    const mended = account.parts.get('a1').version;
    await opened.run();
    assert(account.parts.get('a1').version === mended, 'and left alone after');
});

test('sync: a take refused for a full account waits, and a pull never replaces it', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const mac = fakeDevice();
    const p = sync(account, phone);
    await recorded(account, phone, p);
    const m = sync(account, mac);
    await m.run();
    account.limits.full = true;
    // The phone records again; the account is full.
    await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), takeId: 't2' });
    await phone.db.putAudio('a1', new Float32Array(4800).fill(0.7));
    await p.enqueue('part', 'a1', { projectId: 'p1' });
    await p.run();
    assert(p.state.waiting === 'storage_limit' && (await phone.db.get('outbox', 'part:a1')), 'kept, waiting');
    // The Mac changes the part meanwhile; the phone's pull leaves the new recording alone.
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), volume: 0.5 });
    await m.enqueue('part', 'a1', { projectId: 'p1' });
    await m.run();
    await p.run();
    assert((await phone.db.getAudio('a1'))[0] > 0.6, 'the new recording is still here');
    // Room again: the take goes up, and as the Mac changed the part meanwhile, the phone is asked.
    account.limits.full = false;
    await p.run();
    assert(account.takes.get('t2')?.status === 'ready' && p.state.conflicts[0]?.kind === 'part', 'sent once there was room, then asked');
    await p.resolve(p.state.conflicts[0], 'mine');
    await p.run();
    assert(account.parts.get('a1').currentTakeId === 't2' && !p.state.waiting, 'the new recording is the part\'s');
});

test("sync: a take refused on a friend's paused song waits on this device, and goes up once the song is back", async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const p = sync(account, phone);
    await recorded(account, phone, p);
    account.limits.paused = true; // the song's owner's Plus ended (docs/pricing-plan.md, teaming up)
    await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), takeId: 't2' });
    await phone.db.putAudio('a1', new Float32Array(4800).fill(0.7));
    await p.enqueue('part', 'a1', { projectId: 'p1' });
    await p.run();
    assert(p.state.waiting === 'shared_paused' && (await phone.db.get('outbox', 'part:a1')), 'kept, waiting, never dropped');
    assert((await phone.db.get('parts', 'a1')).takeWaiting === 'shared_paused', 'the part says why');
    assert(!account.takes.has('t2') || account.takes.get('t2').status !== 'ready', 'not in the account yet');
    account.limits.paused = false; // Plus is back
    await p.run();
    assert(account.takes.get('t2')?.status === 'ready' && account.parts.get('a1').currentTakeId === 't2', 'sent once the song was back');
});

test('sync: a delete that meets a change elsewhere asks; Delete it deletes, Keep their version brings it back', async () => {
    for (const choice of ['mine', 'theirs']) {
        const account = fakeAccount();
        const phone = fakeDevice();
        const mac = fakeDevice();
        const p = sync(account, phone);
        await recorded(account, phone, p);
        const m = sync(account, mac);
        await m.run();
        await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), name: 'Alto (Mac)' });
        await m.enqueue('part', 'a1', { projectId: 'p1' });
        await m.run();
        const gone = await phone.db.get('parts', 'a1');
        await phone.db.remove('parts', 'a1');
        await p.enqueueDelete('part', gone);
        await p.run();
        const conflict = p.state.conflicts[0];
        assert(conflict?.kind === 'deletePart', `asked: ${JSON.stringify(p.state.conflicts)}`);
        await p.resolve(conflict, choice);
        await p.run();
        if (choice === 'mine') assert(!account.parts.has('a1'), 'deleted');
        else assert((await phone.db.get('parts', 'a1'))?.name === 'Alto (Mac)' && account.parts.has('a1'), 'back, as the Mac has it');
    }
});

test("sync: a guest's flight goes into the account they make, as the same part, with how it was flown still on the device", async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const flight = { takeId: 't1', land: 77, line: [60, 60.2] };
    await phone.db.put('projects', project('p1'));
    await phone.db.put('parts', part('a1', 'p1', { takeId: 't1', flight, flownTakes: ['t1'] }));
    await phone.db.putAudio('a1', new Float32Array(4800).fill(0.1));
    const s = sync(account, phone);
    await s.adopt();
    await s.run();
    const kept = await phone.db.get('parts', 'a1'); // what /fly-the-song?flown=a1 opens
    assert(kept.syncedTakeId === 't1' && JSON.stringify(kept.flight) === JSON.stringify(flight), `the flight here: ${JSON.stringify(kept)}`);
    assert((await phone.db.getAudio('a1')).length === 4800, 'and its sound');
    assert(account.takes.get('t1')?.status === 'ready' && account.takes.get('t1').source === 'flight' && account.parts.get('a1').currentTakeId === 't1', 'in the account');
    assert(!JSON.stringify([...account.parts.values()]).includes('"line"'), 'its path is not');
});

test('sync: a flight deleted goes from the account after its part is saved without it, also one still on its way up', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    const cleared = async () => phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), frames: 0, takeId: null });
    await recorded(account, phone, s);
    await cleared();
    await s.enqueue('deleteTake', 't1'); // first, whatever order they were asked in
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    account.limits.offline = true;
    await s.run();
    assert((await phone.db.all('outbox')).length === 2 && !account.takes.get('t1').binned, 'offline: it waits');
    account.limits.offline = false;
    await s.run();
    assert(account.takes.get('t1').binned === true, 'in Recently deleted, from everywhere');
    assert(account.parts.get('a1').currentTakeId === null && !(await phone.db.all('outbox')).length, 'the part as it was, and nothing left to send');

    // Deleted before it ever went up: the account says it has none, and nothing waits.
    await s.enqueue('deleteTake', 'never-sent');
    await s.run();
    assert(!(await phone.db.all('outbox')).length, 'dropped');
});

test('sync: an Undo after the delete went up brings the part back as a new part', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await recorded(account, phone, s);
    const had = await phone.db.get('parts', 'a1');
    await phone.db.remove('parts', 'a1');
    await s.enqueueDelete('part', had);
    await s.run();
    // Undo: the part is saved again as it was.
    await phone.db.put('parts', had);
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    await s.run();
    const parts = await phone.db.all('parts');
    assert(parts.length === 1 && parts[0].id !== 'a1' && account.parts.has(parts[0].id), `a new part: ${JSON.stringify(parts.map((x) => x.id))}`);
    assert((await phone.db.getAudio(parts[0].id))?.length === 4800 && account.takes.get(parts[0].takeId)?.status === 'ready', 'with its take, sent again');
});

test('sync: an Undo before the delete went up just cancels the delete', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await recorded(account, phone, s);
    const had = await phone.db.get('parts', 'a1');
    await phone.db.remove('parts', 'a1');
    await s.enqueueDelete('part', had);
    await phone.db.put('parts', had);
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    await s.run();
    assert(account.parts.has('a1') && !s.state.conflicts.length, 'never deleted, no question');
});

test('sync: a project saved after being past the limit takes its parts with it', async () => {
    const account = fakeAccount({ projectLimit: 0 });
    const phone = fakeDevice();
    const s = sync(account, phone);
    await recorded(account, phone, s);
    assert((await phone.db.get('projects', 'p1')).notSaved === 'limit' && !account.parts.size, 'not saved');
    account.limits.projectLimit = 3;
    // The limit isn't the fake's to lift: a new account would be; here the project is just saved again.
    const fresh = fakeAccount();
    const t = sync(fresh, phone);
    await t.enqueue('project', 'p1');
    await t.run();
    assert(fresh.parts.get('a1')?.currentTakeId === 't1', 'its part and take followed');
});

test('sync: a conflict over practice state only is merged without asking', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await recorded(account, phone, s);
    const server = account.projects.get('p1');
    await account.api.projects.save('p1', { ...projectBody({ ...project('p1'), version: server.version }, 'elsewhere'), settings: { practice: { focus: 'b' } } });
    await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), practice: { focus: 'a1' } });
    await s.enqueue('project', 'p1');
    await s.run();
    assert(!s.state.conflicts.length && account.projects.get('p1').settings.practice.focus === 'a1', 'merged, this device\'s practice kept');
});

test("sync: a part that can't come down is looked at again; the rest of the pull goes on", async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const p = sync(account, phone);
    await recorded(account, phone, p);
    await phone.db.put('projects', project('p2'));
    await phone.db.put('parts', part('b1', 'p2', { takeId: 't9' }));
    await phone.db.putAudio('b1', new Float32Array(4800).fill(0.2));
    await p.enqueue('project', 'p2');
    await p.enqueue('part', 'b1', { projectId: 'p2' });
    await p.run();
    const mac = fakeDevice();
    const m = sync(account, mac);
    account.limits.failDownloads = true;
    await m.run();
    assert((await mac.db.get('projects', 'p1')) && (await mac.db.get('projects', 'p2')), 'the projects came anyway');
    assert(!(await mac.db.get('parts', 'a1')), 'the part without its audio waits');
    account.limits.failDownloads = false;
    await m.run();
    assert((await mac.db.getAudio('a1'))?.length === 4800 && (await mac.db.getAudio('b1'))?.length === 4800, 'and comes next time');
});

test("sync: another account signing in clears the last one's synced projects, and keeps unsaved ones", async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await recorded(account, phone, s);
    await phone.db.put('projects', project('local'));
    await phone.db.put('projects', project('take', { choir: { requestId: null, whose: 'u1' } }));
    await phone.db.put('projects', project('old-take', { choir: { requestId: null } }));
    await s.forget('u1');
    assert(!(await phone.db.get('projects', 'p1')) && !(await phone.db.get('parts', 'a1')) && (await phone.db.get('projects', 'local')), 'synced gone, unsaved kept');
    assert((await phone.db.get('projects', 'take')) && (await phone.db.get('projects', 'old-take'))?.choir.whose === 'u1', "an AI choir's take waits for whoever sang it; one that doesn't say whose is the last account's");
    assert(!(await phone.db.get('meta', 'cursor')) && !(await phone.db.all('outbox')).length, 'the sync starts afresh');
});

test("sync: a take's score goes with its take, and an exercise's score on its own", async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await phone.db.put('projects', project('p1'));
    await phone.db.put('parts', part('a1', 'p1', { takeId: 't1', score: { pitchPercent: 82, takeId: 't1' } }));
    await phone.db.putAudio('a1', new Float32Array(4800).fill(0.1));
    await s.enqueue('project', 'p1');
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    await s.enqueue('score', 's1', { body: { id: 's1', lesson: '1-match.2', summary: { pitchPercent: 70 } } });
    await s.run();
    assert(account.takeScores.get('t1')?.pitchPercent === 82 && !('takeId' in account.takeScores.get('t1')), 'the take report, without the device\'s own field');
    assert(account.scores.get('s1')?.lesson === '1-match.2', 'the exercise');
    assert(!(await phone.db.all('outbox')).length, 'nothing waiting');
});

test('sync: in a friend\'s project, only the singer\'s own parts go up; the owner\'s settings and parts stay as they are, and a pull keeps the project', async () => {
    const account = fakeAccount();
    // The owner's project, with their alto recorded.
    const owner = fakeDevice();
    const o = sync(account, owner);
    await owner.db.put('projects', project('p1'));
    await owner.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
    await owner.db.putAudio('a1', new Float32Array(4800).fill(0.1));
    await o.enqueue('project', 'p1');
    await o.enqueue('part', 'a1', { projectId: 'p1' });
    await o.run();
    // Sam joins: the project comes to Sam's device from projects.show. Sam's own pulls list none of it.
    const sam = fakeDevice();
    const api = { ...account.api, sync: { pull: async () => ({ data: { projects: [], parts: [], takes: [], removed: [] }, meta: { cursor: '9', more: false } }) } };
    const s = sync(account, sam, { api, me: () => 'sam' });
    const changed = await s.keepShared((await account.api.projects.show('p1')).data, { role: 'singer', owner: { id: 'ana', name: 'Ana' } });
    assert(changed.some((c) => c.kind === 'part' && c.id === 'a1'), JSON.stringify(changed));
    const kept = await sam.db.get('projects', 'p1');
    assert(kept.shared?.owner.name === 'Ana' && (await sam.db.get('parts', 'a1')).frames === 4800, 'the project and the owner\'s take are here');
    // Sam renames the song and turns the alto down (here only), and records a tenor of their own.
    await sam.db.put('projects', { ...kept, title: 'Sam\'s title' });
    await sam.db.put('parts', { ...(await sam.db.get('parts', 'a1')), volume: 0.3 });
    await sam.db.put('parts', part('s1', 'p1', { name: 'Tenor', takeId: 't2', createdBy: { id: 'sam', name: 'Sam' } }));
    await sam.db.putAudio('s1', new Float32Array(4800).fill(0.2));
    await s.adopt();
    await s.enqueue('project', 'p1');
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    await s.run();
    assert(account.projects.get('p1').title === 'Amazing Grace' && account.projects.get('p1').version === 1, 'the owner\'s settings are untouched');
    assert(account.parts.get('a1').volume === 1, 'the owner\'s part is untouched');
    assert(account.parts.get('s1')?.currentTakeId === 't2', 'Sam\'s own part and take went up');
    assert(await sam.db.get('projects', 'p1'), 'a full pull of Sam\'s own projects leaves the friend\'s project here');
    assert((await sam.db.all('outbox')).length === 0, 'nothing left waiting');
});

test("sync: a take over the day's upload cap stays waiting, and isn't tried again until it may", async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const p = sync(account, phone);
    await recorded(account, phone, p);
    account.limits.capped = true;
    await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), takeId: 't2' });
    await phone.db.putAudio('a1', new Float32Array(4800).fill(0.7));
    await p.enqueue('part', 'a1', { projectId: 'p1' });
    await p.run();
    assert(await phone.db.get('outbox', 'part:a1'), 'kept in the outbox');
    // The cap lifts on the server, but the hour asked for hasn't passed: nothing is sent yet.
    account.limits.capped = false;
    await p.run();
    assert(!account.takes.get('t2'), 'tried again before the time asked');
});

// Sentry JAVASCRIPT-F: storage failing mid-sync (a connection closing on iOS) stops the run calmly: its own count of
// what's waiting doesn't touch storage again and throw, so no one is left with an unhandled rejection.
test('sync: storage failing stops the run calmly, the waiting count kept as it was', async () => {
    const account = fakeAccount();
    const device = fakeDevice();
    const closing = async () => {
        throw new DOMException('The database connection is closing.', 'InvalidStateError');
    };
    const states = [];
    const s = sync(account, device, { db: { ...device.db, get: closing, all: closing, allBy: closing }, onState: (state) => states.push({ ...state }) });
    const warn = console.warn;
    console.warn = () => {};
    try {
        await s.run();
    } finally {
        console.warn = warn;
    }
    assert(states.length > 0 && !states.at(-1).offline, `reported, not offline (${JSON.stringify(states.at(-1))})`);
});

test("sync: an AI choir's take stays on the device until the singer sends it; a choir already made is saved as any song is", async () => {
    const account = fakeAccount({ projectLimit: 9 });
    const phone = fakeDevice();
    const s = sync(account, phone);
    // As the choir's page, and a friend's invite (views/choir-together.js), make them, sung; and a song of theirs beside them.
    const made = { own: { choir: { requestId: null, forTemplateId: 'amazing-grace', noHeadphones: false, whole: false, whose: 'u1' } }, invite: { choir: { requestId: null, noHeadphones: true, whose: 'u1' } }, old: { choir: { requestId: null, forTemplateId: 'amazing-grace' } }, choir: { choir: { requestId: 'rq1', parts: [] } }, song: {} };
    for (const [id, fields] of Object.entries(made)) {
        await phone.db.put('projects', project(id, fields));
        await phone.db.put('parts', part(`${id}-part`, id, { takeId: `${id}-take` }));
        await phone.db.putAudio(`${id}-part`, new Float32Array(4800).fill(0.1));
    }
    const kept = () => [account.projects, account.parts, account.uploads].map((map) => [...map.keys()].sort().join()).join(' | ');
    await s.adopt(); // signing in
    await s.run();
    for (const id of Object.keys(made)) await s.enqueue('project', id).then(() => s.enqueue('part', `${id}-part`, { projectId: id })); // and as it's sung
    await s.run();
    assert(kept() === 'choir,old,song | choir-part,old-part,song-part | choir-take,old-take,song-take', `on the account, with one from before takes said whose they are, as it always was: ${kept()}`);
    assert(!(await phone.db.all('outbox')).length, 'nothing left waiting to go');
});

// ---- Something done here while the sync is under way ---------------------------------------------

/** Two devices with p1's part a1 the same on both, and what a change on the phone brings the Mac; `during()` runs in the middle of the Mac's next download. */
async function twoDevices() {
    const account = fakeAccount();
    const [phone, mac] = [fakeDevice(), fakeDevice()];
    let during = null;
    const onPhone = sync(account, phone);
    const onMac = sync(account, mac, {
        loadTake: async (url) => {
            const then = during;
            during = null;
            await then?.();
            return account.uploads.get(url.replace('take://', '')).samples;
        },
    });
    await recorded(account, phone, onPhone);
    await onMac.run();
    assert((await mac.db.get('parts', 'a1'))?.takeId === 't1', 'the same on both');
    const singOn = async (device, s, id, takeId, fill) => {
        await device.db.putAudio(id, new Float32Array(4800).fill(fill));
        await device.db.put('parts', { ...((await device.db.get('parts', id)) ?? part(id, 'p1')), takeId, frames: 4800 });
        await s.enqueue('part', id, { projectId: 'p1' });
    };
    return { account, phone, mac, onPhone, onMac, singOn, meanwhile: (then) => (during = then) };
}

test('sync: a part sung again here while another device\'s take of it comes down keeps the one sung here, and asks', async () => {
    const { account, phone, mac, onPhone, onMac, singOn, meanwhile } = await twoDevices();
    await singOn(phone, onPhone, 'a1', 't2', 0.25);
    await onPhone.run();
    meanwhile(() => singOn(mac, onMac, 'a1', 't3', 0.375));
    await onMac.pull();
    const now = await mac.db.get('parts', 'a1');
    assert(now.takeId === 't3' && (await mac.db.getAudio('a1'))[0] === 0.375, `${now.takeId}, ${(await mac.db.getAudio('a1'))[0]}`);
    assert(String(await mac.db.get('meta', 'recheck')) === 'p1', `looked at again: ${await mac.db.get('meta', 'recheck')}`);
    await onMac.run();
    assert(onMac.state.conflicts.length === 1 && account.takes.get('t3')?.status === 'ready' && (await mac.db.getAudio('a1'))[0] === 0.375, `${onMac.state.conflicts.length} questions, sent: ${account.takes.get('t3')?.status}`);
});

test('sync: a take not noted for the account yet, a changed name and a delete here stand too, whatever comes down meanwhile', async () => {
    for (const [what, act, stands] of [
        ['a take', async (mac) => { await mac.db.putAudio('a1', new Float32Array(4800).fill(0.375)); await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), takeId: 't3' }); }, (now) => now?.takeId === 't3'],
        ['a name', async (mac, s) => { await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), name: 'Mine' }); await s.enqueue('part', 'a1', { projectId: 'p1' }); }, (now) => now?.name === 'Mine'],
        ['a delete', async (mac, s) => { const had = await mac.db.get('parts', 'a1'); await mac.db.remove('parts', 'a1'); await mac.db.remove('audio', 'a1'); await s.enqueueDelete('part', had); }, (now) => !now],
    ]) {
        const { phone, mac, onPhone, onMac, singOn, meanwhile } = await twoDevices();
        await singOn(phone, onPhone, 'a1', 't2', 0.25);
        await onPhone.run();
        meanwhile(() => act(mac, onMac));
        await onMac.pull();
        const [now, sound] = [await mac.db.get('parts', 'a1'), (await mac.db.getAudio('a1'))?.[0]];
        assert(stands(now) && sound !== 0.25, `${what}: ${JSON.stringify([now?.takeId, now?.name])}, ${sound}`);
    }
});

test('sync: a part or song deleted on another device stays here with a take sung in it as that comes down; with none, it goes', async () => {
    for (const whole of [false, true]) {
        for (const sung of [true, false]) {
            const { phone, mac, onPhone, onMac, singOn, meanwhile } = await twoDevices();
            await singOn(phone, onPhone, 'b1', 't5', 0.5); // something to come down first
            await onPhone.run();
            await phone.db.put('projects', project('p2'));
            await phone.db.put('parts', part('c1', 'p2', { takeId: 't6' }));
            await phone.db.putAudio('c1', new Float32Array(4800).fill(0.625));
            await onPhone.enqueue('project', 'p2');
            await onPhone.enqueue('part', 'c1', { projectId: 'p2' });
            await onPhone.run();
            const had = whole ? await phone.db.get('projects', 'p1') : await phone.db.get('parts', 'a1');
            await phone.db.remove(whole ? 'projects' : 'parts', had.id);
            await onPhone.enqueueDelete(whole ? 'project' : 'part', had);
            await onPhone.run();
            const sing = async () => {
                await mac.db.putAudio('a1', new Float32Array(4800).fill(0.375));
                await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), takeId: 't3' });
            };
            if (whole && sung) await sing(); // a song goes before anything is downloaded
            else if (sung) meanwhile(sing);
            await onMac.pull();
            const [now, sound, song] = [await mac.db.get('parts', 'a1'), (await mac.db.getAudio('a1'))?.[0], await mac.db.get('projects', 'p1')];
            assert(sung ? now?.takeId === 't3' && sound === 0.375 && song : !now && !sound && !!song === !whole, `${whole ? 'the song' : 'the part'}, ${sung ? 'sung in' : 'not'}: ${now?.takeId}, ${sound}, ${!!song}`);
        }
    }
});

test('sync: a take sung while the one before it is refused as broken keeps its own id; a part deleted then isn\'t made again', async () => {
    for (const away of [false, true]) {
        const account = fakeAccount();
        const phone = fakeDevice();
        const s = sync(account, phone);
        await phone.db.put('projects', project('p1'));
        await phone.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
        await phone.db.putAudio('a1', new Float32Array(4800).fill(0.125));
        await s.enqueue('project', 'p1');
        await s.enqueue('part', 'a1', { projectId: 'p1' });
        const complete = account.api.takes.complete;
        account.api.takes.complete = async (id) => {
            account.api.takes.complete = complete;
            const had = await phone.db.get('parts', 'a1');
            if (away) await phone.db.remove('parts', 'a1');
            else await phone.db.put('parts', { ...had, takeId: 't2' });
            return { data: { ...account.takes.get(id), status: 'failed' } };
        };
        await s.push();
        const now = await phone.db.get('parts', 'a1');
        assert(away ? !now : now.takeId === 't2', `${away ? 'deleted' : 'sung again'}: ${now?.takeId}`);
    }
});

test('sync: a delete undone while the run it was to go with is under way is never sent', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await recorded(account, phone, s);
    const had = await phone.db.get('parts', 'a1');
    await phone.db.remove('parts', 'a1');
    await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), title: 'Changed' });
    await s.enqueue('project', 'p1'); // goes first
    await s.enqueueDelete('part', had);
    const save = account.api.projects.save;
    account.api.projects.save = async (...args) => {
        account.api.projects.save = save;
        await phone.db.put('parts', had); // Undo
        await phone.db.remove('outbox', 'deletePart:a1');
        return save(...args);
    };
    await s.run();
    assert(account.parts.has('a1') && (await phone.db.get('parts', 'a1')), 'deleted on the account');
});

test('sync: sung again just as the take before it is read to go up: never the new sound under the old one\'s id, and the new one follows', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await recorded(account, phone, s);
    const sing = async (takeId, fill) => {
        await phone.db.putAudio('a1', new Float32Array(4800).fill(fill));
        await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), takeId });
        await s.enqueue('part', 'a1', { projectId: 'p1' });
    };
    await sing('t2', 0.25);
    const get = phone.db.get;
    phone.db.get = async (store, id) => {
        const row = await get(store, id);
        if (store === 'parts' && row?.takeId === 't2') {
            phone.db.get = get;
            await sing('t3', 0.375);
        }
        return row;
    };
    await s.run();
    await s.run();
    assert(account.uploads.get('t2')?.samples?.[0] !== 0.375, 't3 sent as t2');
    assert(account.parts.get('a1').currentTakeId === 't3' && account.uploads.get('t3')?.samples?.[0] === 0.375, `on the account: ${account.parts.get('a1').currentTakeId}`);
});

test('sync: a take given another id says what it was called before, on this device only, until another take is there', async () => {
    const account = fakeAccount();
    const phone = fakeDevice();
    const s = sync(account, phone);
    await phone.db.put('projects', project('p1'));
    await phone.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
    await phone.db.putAudio('a1', new Float32Array(4800).fill(0.125));
    await s.enqueue('project', 'p1');
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    const { complete } = account.api.takes;
    let fails = 2;
    account.api.takes.complete = async (id) => (fails-- > 0 ? { data: { ...account.takes.get(id), status: 'failed' } } : complete(id));
    for (let i = 0; i < 3; i++) await s.run();
    const now = await phone.db.get('parts', 'a1');
    assert(now.takeWas?.length === 2 && now.takeWas[0] === 't1' && !now.takeWas.includes(now.takeId) && now.syncedTakeId === now.takeId, JSON.stringify([now.takeId, now.takeWas, now.syncedTakeId]));
    const server = account.parts.get('a1');
    assert(!('takeWas' in server.settings), 'sent to the account');
    assert(partFromServer(server, account.takes.get(now.takeId), now).takeWas?.length === 2, 'the same take pulled');
    assert(partFromServer({ ...server, currentTakeId: 't9' }, { sampleRate: 48000, frames: 10, offsetFrames: 0 }, now).takeWas === null, 'another take pulled');
});

// ---- A song deleted elsewhere with a recording here that the account never had --------------------

/** The song p1 deleted on the phone; the Mac, not yet told, sings a1 again (t3) and a new part (n1, t4). */
async function deletedElsewhere({ purged = false, noted = true } = {}) {
    const two = await twoDevices();
    const { account, phone, mac, onPhone, onMac, singOn } = two;
    const had = await phone.db.get('projects', 'p1');
    for (const id of ['a1']) (await phone.db.remove('parts', id), await phone.db.remove('audio', id));
    await phone.db.remove('projects', 'p1');
    await onPhone.enqueueDelete('project', had);
    await onPhone.run();
    if (purged) account.purge('p1');
    await singOn(mac, onMac, 'a1', 't3', 0.375);
    await singOn(mac, onMac, 'n1', 't4', 0.625);
    if (!noted) for (const id of ['a1', 'n1']) await mac.db.remove('outbox', `part:${id}`);
    return two;
}
const quiet = async (device) => !(await device.db.all('outbox')).length && !((await device.db.get('meta', 'recheck')) ?? []).length;

test('sync: a song put in the bin elsewhere comes back from it for a take and a part it never knew of, on both devices', async () => {
    for (const noted of [true, false]) {
        const { account, phone, mac, onPhone, onMac } = await deletedElsewhere({ noted });
        await onMac.run();
        await onMac.run();
        assert(!account.projects.get('p1').binnedAt && account.parts.get('a1').currentTakeId === 't3' && account.parts.get('n1')?.currentTakeId === 't4', `on the account (noted: ${noted}): ${JSON.stringify([account.projects.get('p1').binnedAt, account.parts.get('a1').currentTakeId, account.parts.get('n1')?.currentTakeId])}`);
        assert(await quiet(mac), 'nothing left waiting');
        await onPhone.run();
        assert((await phone.db.get('projects', 'p1')) && (await phone.db.getAudio('a1'))[0] === 0.375 && (await phone.db.getAudio('n1'))[0] === 0.625, 'back on the phone, both sung parts with it');
    }
});

test('sync: a song gone from the account for good goes up again as a new one, for a take it never knew of; an earlier take comes along', async () => {
    for (const noted of [true, false]) {
        const { account, phone, mac, onPhone, onMac } = await deletedElsewhere({ purged: true, noted });
        await mac.db.putAudio('take:t1', new Float32Array(4800).fill(0.125));
        await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), keptTakes: [{ takeId: 't1', synced: true, frames: 4800, sampleRate: 48000 }] });
        await onMac.run();
        await onMac.run();
        const songs = await mac.db.all('projects');
        assert(songs.length === 1 && songs[0].id !== 'p1' && account.projects.has(songs[0].id), `songs: ${songs.map((p) => p.id)}`);
        const parts = await mac.db.allBy('parts', 'projectId', songs[0].id);
        assert(parts.length === 2 && (await mac.db.all('parts')).length === 2 && parts.every((p) => account.parts.get(p.id)?.currentTakeId === p.takeId && !['a1', 'n1', 't3', 't4'].includes(p.id) && !['t3', 't4'].includes(p.takeId)), JSON.stringify(parts.map((p) => [p.id, p.takeId])));
        const again = parts.find((p) => p.keptTakes);
        assert((await mac.db.getAudio(again.id))[0] === 0.375 && (await mac.db.getAudio(`take:${again.keptTakes[0].takeId}`))[0] === 0.125, 'its sounds');
        assert(await quiet(mac), 'nothing left waiting');
        await onPhone.run();
        assert((await phone.db.allBy('parts', 'projectId', songs[0].id)).length === 2, 'on the phone too');
    }
});

test('sync: a song that\'s open keeps its id until it\'s closed, and one deleted elsewhere with nothing new in it goes', async () => {
    const { account, mac, onMac } = await deletedElsewhere({ purged: true });
    let open = 'p1';
    const s = sync(account, mac, { openSong: (id) => id === open });
    await s.run();
    assert((await mac.db.get('projects', 'p1')) && (await mac.db.getAudio('a1'))[0] === 0.375, 'the open song was given another id');
    open = null;
    await s.run();
    assert(!(await mac.db.get('projects', 'p1')) && account.projects.size === 1 && (await quiet(mac)), 'closed, it goes up');
    // Only renamed here: a delete wins over that.
    for (const purged of [true, false]) {
        const two = await twoDevices();
        await two.onPhone.enqueueDelete('project', await two.phone.db.get('projects', 'p1'));
        await two.phone.db.remove('projects', 'p1');
        await two.phone.db.remove('parts', 'a1');
        await two.onPhone.run();
        if (purged) two.account.purge('p1');
        await two.mac.db.put('projects', { ...(await two.mac.db.get('projects', 'p1')), title: 'Renamed' });
        await two.onMac.enqueue('project', 'p1');
        await two.onMac.run();
        await two.onMac.run();
        assert(!(await two.mac.db.get('projects', 'p1')) && !(await two.mac.db.get('parts', 'a1')) && (await quiet(two.mac)), `renamed, then deleted elsewhere (for good: ${purged})`);
    }
    void onMac;
});

test('sync: an Undo while a song\'s delete is on its way brings it back from the bin', async () => {
    for (const refusedLate of [false, true]) {
        const { account, phone, onPhone: s } = await twoDevices();
        const had = await phone.db.get('projects', 'p1');
        const row = await phone.db.get('parts', 'a1');
        const sound = await phone.db.getAudio('a1');
        await phone.db.remove('projects', 'p1');
        await phone.db.remove('parts', 'a1');
        await s.enqueueDelete('project', had);
        const { delete: send } = account.api.projects;
        account.api.projects.delete = async (id, body) => {
            account.api.projects.delete = send;
            if (refusedLate) account.projects.get('p1').version = 9; // changed elsewhere: the delete is refused, but no one wants it any more
            const answer = await send(id, body).catch((error) => error);
            await phone.db.put('projects', had); // Undo, before the answer is here
            await phone.db.put('parts', row);
            await phone.db.putAudio('a1', sound);
            await s.undoDelete(had);
            if (answer) throw answer;
        };
        await s.run();
        await s.run(); // the app's own, a moment after the Undo
        assert(!account.projects.get('p1').binnedAt, 'in the bin');
        assert(!s.state.conflicts.some((c) => c.kind === 'deleteProject') && (await phone.db.get('projects', 'p1')) && (await phone.db.get('parts', 'a1')), `asked: ${JSON.stringify(s.state.conflicts.map((c) => c.kind))}`);
    }
});

test('sync: Use theirs for a title leaves a take waiting in the song alone, and it goes up; one chosen for a part keeps the take among the earlier ones', async () => {
    const { account, phone, mac, onPhone, onMac, singOn } = await twoDevices();
    await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), title: 'Phone' });
    await onPhone.enqueue('project', 'p1');
    await singOn(phone, onPhone, 'a1', 't2', 0.25);
    await onPhone.run();
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), title: 'Mac' });
    await onMac.enqueue('project', 'p1');
    account.limits.offline = true; // the part's save doesn't get through yet
    await singOn(mac, onMac, 'a1', 't3', 0.375);
    await onMac.run();
    account.limits.offline = false;
    const title = onMac.state.conflicts.find((c) => c.kind === 'project');
    await onMac.resolve(title, 'theirs');
    let now = await mac.db.get('parts', 'a1');
    assert((await mac.db.get('projects', 'p1')).title === 'Phone' && now.takeId === 't3' && now.syncedTakeId !== 't3' && (await mac.db.getAudio('a1'))[0] === 0.375, `the title theirs, the take mine: ${JSON.stringify([now.takeId, now.syncedTakeId])}`);
    await onMac.run();
    const part = onMac.state.conflicts.find((c) => c.kind === 'part');
    assert(part, 'the part asks for itself');
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), takeId: 't4' }); // sung once more, not on the account
    await mac.db.putAudio('a1', new Float32Array(4800).fill(0.75));
    await onMac.resolve(part, 'theirs');
    now = await mac.db.get('parts', 'a1');
    assert(now.takeId === 't2' && (await mac.db.getAudio('a1'))[0] === 0.25, `theirs plays: ${now.takeId}`);
    assert(now.keptTakes?.[0].takeId === 't4' && (await mac.db.getAudio('take:t4'))[0] === 0.75, 'mine is among the earlier ones');
});

test('sync: a title with Use theirs, gone from the account meanwhile, takes no unsent take with it', async () => {
    for (const purged of [true, false]) {
        const { account, mac, onMac } = await deletedElsewhere({ purged });
        await onMac.resolve({ kind: 'project', id: 'p1', projectId: null, theirs: {} }, 'theirs');
        await onMac.run();
        await onMac.run();
        const song = (await mac.db.all('projects'))[0];
        assert(song && (await mac.db.allBy('parts', 'projectId', song.id)).length === 2 && [...account.parts.values()].filter((p) => p.projectId === song.id && p.currentTakeId).length === 2, `for good: ${purged}`);
    }
});

test('sync: a song to be looked at again stays so while the account can\'t be asked, and until it\'s written', async () => {
    for (const status of [500, 429, 0]) {
        const { account, mac, onMac } = await twoDevices();
        await mac.db.put('meta', ['p1', 'p1b'], 'recheck');
        const { show } = account.api.projects;
        account.api.projects.show = async () => { throw new Refusal(status, status === 0 ? 'offline' : status === 429 ? 'rate_limited' : 'server_error'); };
        await onMac.pull().catch(() => null);
        assert(String(await mac.db.get('meta', 'recheck')) === 'p1,p1b', `after ${status}: ${await mac.db.get('meta', 'recheck')}`);
        account.api.projects.show = show;
        await onMac.pull();
        assert(!(await mac.db.get('meta', 'recheck')).length, 'looked at');
    }
});

test('sync: a song renamed or deleted here while the account is asked for it stays so', async () => {
    for (const gone of [false, true]) {
        const { account, phone, mac, onPhone, onMac } = await twoDevices();
        await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), title: 'Phone' });
        await onPhone.enqueue('project', 'p1');
        await onPhone.run();
        await mac.db.put('meta', ['p1'], 'recheck');
        const { show } = account.api.projects;
        const { put, together } = mac.db;
        const here = async () => {
            mac.db.together = together;
            const had = await mac.db.get('projects', 'p1');
            if (gone) {
                await mac.db.remove('projects', 'p1');
                await onMac.enqueueDelete('project', had);
            } else {
                await put('projects', { ...had, title: 'Mac' });
                await onMac.enqueue('project', 'p1');
            }
        };
        // Just before the song's row would be written: everything the pull read is old by now.
        mac.db.together = async (names, work) => {
            if (String(names).startsWith('projects,outbox')) await here();
            return together(names, work);
        };
        account.api.projects.show = show;
        await onMac.pull();
        const now = await mac.db.get('projects', 'p1');
        assert(gone ? !now : now.title === 'Mac', `${gone ? 'deleted' : 'renamed'}: ${now?.title}`);
        assert((await mac.db.get('meta', 'recheck')).includes('p1'), 'looked at again');
    }
});

test('sync: another account signed in while a run waits: the first one\'s songs and cursor are not written, and nothing more is asked', async () => {
    const { account, phone, onPhone, singOn, mac } = await twoDevices();
    await singOn(phone, onPhone, 'a1', 't2', 0.25);
    await onPhone.run();
    const others = fakeAccount();
    let me = 'ann';
    let asked = 0;
    const api = Object.fromEntries(Object.entries(account.api).map(([group, calls]) => [group, Object.fromEntries(Object.entries(calls).map(([name, call]) => [name, (...args) => {
        asked += me === 'ann' ? 0 : name === 'pull' ? 0 : 1;
        return (me === 'ann' ? call : others.api[group][name])(...args);
    }]))]));
    let s;
    let switched = null;
    s = sync(account, mac, {
        api,
        me: () => me,
        loadTake: async () => {
            me = 'ben';
            await s.forget('ann');
            await mac.db.put('meta', 'ben', 'owner');
            switched = s.run(); // Ben's own run doesn't wait for hers
            await switched;
            return new Float32Array(4800).fill(0.25);
        },
    });
    await mac.db.put('meta', 'ann', 'owner');
    await s.run();
    assert(switched, 'it never got to the download');
    assert(!(await mac.db.all('projects')).length && !(await mac.db.all('parts')).length && !(await mac.db.all('audio')).length, 'hers on his device');
    assert((await mac.db.get('meta', 'cursor')) === '0' && !((await mac.db.get('meta', 'recheck')) ?? []).length && asked === 0, `cursor ${await mac.db.get('meta', 'cursor')}, asked ${asked}`);
});

test('sync: a song that was in one account never goes up into another\'s, and nothing goes while who is signed in isn\'t who the songs are', async () => {
    const { account, mac, singOn, onMac } = await twoDevices();
    await singOn(mac, onMac, 'a1', 't3', 0.375);
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), accountId: 'ann' });
    await mac.db.put('meta', 'ann', 'owner');
    const others = fakeAccount();
    const ben = sync(others, mac, { me: () => 'ben' });
    await ben.run(); // before her songs left the device (forget)
    assert(!others.projects.size && !(await mac.db.get('projects', 'p1')).notSaved && (await mac.db.all('outbox')).length === 1, 'sent, or asked for');
    await mac.db.put('meta', 'ben', 'owner'); // written by another tab after they left
    await ben.adopt();
    await ben.run();
    assert(!others.projects.size && !others.parts.size && !(await mac.db.all('projects')).length && !(await mac.db.all('audio')).length, `in his account, or among his songs: ${[...others.projects.keys()]}`);
    await ben.takeBack('ann');
    assert((await mac.db.getAudio('a1'))[0] === 0.375, 'kept for her');
    assert(account.projects.size === 1, 'hers is hers');
});

test('sync: a part sung again just as its save is answered stays waiting, and goes up in the same run', async () => {
    const { account, phone, onPhone: s, singOn } = await twoDevices();
    await singOn(phone, s, 'a1', 't2', 0.25);
    const { complete } = account.api.takes;
    account.api.takes.complete = async (id) => {
        account.api.takes.complete = complete;
        // Its row is written, its place in the outbox not yet.
        await phone.db.putAudio('a1', new Float32Array(4800).fill(0.375));
        await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), takeId: 't3' });
        return complete(id);
    };
    await s.run();
    assert(account.parts.get('a1').currentTakeId === 't3' && account.uploads.get('t3').samples[0] === 0.375 && (await quiet(phone)), account.parts.get('a1').currentTakeId);
});

test('sync: a take that arrives and then fails on the account goes again under a new id, three times, and then stays here, said once, holding nothing up', async () => {
    for (const why of ['processing_error', 'too_long']) {
        const { account, phone } = await twoDevices();
        const told = [];
        const s = sync(account, phone, { onRefused: (part) => told.push(part.takeId) });
        const { create, complete } = account.api.takes;
        const sent = [];
        account.api.takes.create = async (body) => (sent.push(body.id), create(body));
        let broken = true;
        account.api.takes.complete = async (id) => {
            const { data } = await complete(id);
            const answer = { data: { ...data, status: 'processing' } };
            if (broken) Object.assign(account.takes.get(id), { status: 'failed', failure: why }); // a moment later, on the queue
            return answer;
        };
        await phone.db.putAudio('a1', new Float32Array(4800).fill(0.25));
        await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), takeId: 't2', takeWas: null });
        await s.enqueue('part', 'a1', { projectId: 'p1' });
        await s.run();
        await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), title: 'Renamed' });
        await s.enqueue('project', 'p1');
        for (let i = 0; i < 3; i++) await s.run();
        const now = await phone.db.get('parts', 'a1');
        assert(sent.length === (why === 'too_long' ? 1 : 3) && new Set(sent).size === sent.length && sent[0] === 't2', `${why}, sent: ${sent}`);
        assert(told.length === 1 && s.state.waiting === 'take_refused' && now.syncedTakeId !== now.takeId && (await phone.db.getAudio('a1'))[0] === 0.25, `${why}, told ${told.length}, ${s.state.waiting}`);
        assert(account.projects.get('p1').title === 'Renamed' && (await phone.db.all('outbox')).length === 1, 'the rest goes on');
        assert(!('takeRefused' in account.parts.get('a1').settings), 'sent to the account');
        // The app opened again, the account well again: once more, but not what can't change.
        broken = false;
        const later = sync(account, phone, { onRefused: (part) => told.push(part.takeId) });
        await later.run();
        const [row, there] = [await phone.db.get('parts', 'a1'), account.parts.get('a1')];
        assert(told.length === 1 && (why === 'too_long' ? sent.length === 1 : there.currentTakeId === row.takeId && row.syncedTakeId === row.takeId && !row.takeRefused), `${why}, opened again: ${sent}`);
        // And one sung anew goes up whatever happened to the last.
        await phone.db.put('parts', { ...row, takeId: 't9', takeWas: null });
        await later.enqueue('part', 'a1', { projectId: 'p1' });
        await later.run();
        assert(account.parts.get('a1').currentTakeId === 't9' && !(await phone.db.all('outbox')).length, 'a new take');
    }
});

test('sync: a take refused as broken every time stops nothing after three tries', async () => {
    const { account, phone, onPhone, singOn } = await twoDevices();
    const told = [];
    const s = sync(account, phone, { onRefused: () => told.push(1) });
    const { complete } = account.api.takes;
    account.api.takes.complete = async (id) => ({ data: { ...(await complete(id)).data, status: 'failed' } });
    await singOn(phone, onPhone, 'a1', 't2', 0.25);
    await s.enqueue('deleteTake', 'gone-already'); // after it, every time
    for (let i = 0; i < 2; i++) await s.run();
    assert(await phone.db.get('outbox', 'deleteTake:gone-already'), 'two tries');
    for (let i = 0; i < 3; i++) await s.run();
    assert(!(await phone.db.get('outbox', 'deleteTake:gone-already')) && (await phone.db.get('outbox', 'part:a1')) && told.length === 1, `told ${told.length}`);
    assert((await phone.db.get('parts', 'a1')).takeWas.length === 2 && (await phone.db.getAudio('a1'))[0] === 0.25, 'its take');
});

// ---- Two tabs of one browser, one account each ----------------------------------------------------

/** Ann's tab and Ben's on one device: `ann` still knows no one but her, `signsIn` is what the tab of whoever signs in does (stores/cloud.js). */
async function twoTabs() {
    const two = await twoDevices();
    const bens = fakeAccount();
    let cookie = 'ann';
    const server = (who, account) => Object.fromEntries(Object.entries(account.api).map(([group, calls]) => [group, Object.fromEntries(Object.entries(calls).map(([name, call]) => [name, async (...args) => {
        if (cookie !== who) throw new Refusal(409, 'another_account');
        return call(...args);
    }]))]));
    const ann = (extra = {}) => sync({ ...two.account, api: server('ann', two.account) }, two.mac, { me: () => 'ann', ...extra });
    const ben = sync({ ...bens, api: server('ben', bens) }, two.mac, { me: () => 'ben' });
    await two.mac.db.put('meta', 'ann', 'owner');
    await two.mac.db.put('meta', true, 'adopted:ann');
    const signsIn = async (who, s) => {
        cookie = who;
        await s.moveIn(who);
    };
    return { ...two, bens, ann, ben, signsIn, cookie: (who) => (cookie = who) };
}

test('sync: another account signed in in another tab while a run waits: this tab writes nothing more, its cursor either, and all of theirs comes down', async () => {
    const { account, bens, phone, mac, onPhone, singOn, ann, ben, signsIn } = await twoTabs();
    const bensPhone = fakeDevice();
    const his = sync(bens, bensPhone);
    await bensPhone.db.put('projects', project('b1', { title: 'His' }));
    await his.enqueue('project', 'b1');
    await his.run();
    await singOn(phone, onPhone, 'a1', 't2', 0.25);
    await onPhone.run();
    const first = ann({
        loadTake: async (url) => {
            await signsIn('ben', ben);
            return account.uploads.get(url.replace('take://', '')).samples;
        },
    });
    await first.run();
    assert((await mac.db.get('meta', 'owner')) === 'ben', 'it never got to the download');
    assert(!(await mac.db.all('projects')).length && !(await mac.db.all('audio')).length && !(await mac.db.get('meta', 'cursor')) && !(await mac.db.get('meta', 'recheck')), 'hers written on his device');
    await ben.run();
    await first.run();
    const songs = await mac.db.all('projects');
    assert(songs.length === 1 && songs[0].id === 'b1' && songs[0].accountId === 'ben', JSON.stringify(songs.map((one) => [one.id, one.accountId])));
    assert(bens.projects.size === 1 && !bens.parts.size, 'hers in his account');
});

test('sync: a song made while one account is signed in is that one\'s before it has gone up: it never goes into another\'s, and goes up once they\'re back', async () => {
    const { account, bens, mac, ann, ben, signsIn, cookie } = await twoTabs();
    const first = ann();
    await mac.db.put('projects', project('new', { title: 'Hers' }));
    await mac.db.put('parts', part('n1', 'new', { takeId: 'nt' }));
    await mac.db.putAudio('n1', new Float32Array(4800).fill(0.5));
    await first.enqueue('project', 'new');
    await first.enqueue('part', 'n1', { projectId: 'new' });
    cookie('ben'); // signed in in the other tab, which has got no further yet
    await first.run();
    assert(!bens.projects.size && (await mac.db.get('projects', 'new')), 'sent to him');
    await signsIn('ben', ben);
    await mac.db.put('projects', project('late')); // her tab goes on: made and noted there after that
    await first.enqueue('project', 'late');
    await ben.run();
    await first.run();
    assert(!bens.projects.size && !bens.parts.size, `his account has ${[...bens.projects.keys()]}`);
    assert(!(await mac.db.all('projects')).length && !(await mac.db.all('parts')).length && !(await mac.db.all('audio')).length && !(await mac.db.all('outbox')).length, `among his: ${(await mac.db.all('projects')).map((one) => one.id)}`);
    await signsIn('ann', first);
    await first.run();
    assert(account.projects.has('late'), 'the one noted after that too');
    assert(account.projects.has('new') && account.parts.get('n1')?.currentTakeId === 'nt' && !(await mac.db.all('outbox')).length, 'hers, in hers');
});

test('sync: a song with a take that hasn\'t gone up is put away whole while another account is here, and is as it was once its own is back', async () => {
    const { account, bens, mac, ann, ben, singOn, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    await singOn(mac, first, 'b1', 't5', 0.5);
    await first.run();
    account.limits.offline = true;
    await singOn(mac, first, 'a1', 't3', 0.375);
    await mac.db.putAudio('take:t1', new Float32Array(4800).fill(0.125));
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), keptTakes: [{ takeId: 't1', synced: true, frames: 4800, sampleRate: 48000 }] });
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), title: 'Hers now' });
    await first.enqueue('project', 'p1');
    const stores = async () => JSON.stringify(await Promise.all(['projects', 'parts', 'outbox'].map(async (store) => (await mac.db.all(store)).sort((a, b) => ((a.id ?? a.key) < (b.id ?? b.key) ? -1 : 1)))));
    const before = await stores();
    await signsIn('ben', ben);
    for (let i = 0; i < 2; i++) await ben.run();
    for (const store of ['projects', 'parts', 'audio', 'outbox']) assert(!(await mac.db.all(store)).length, `still among his ${store}`);
    assert(!bens.projects.size && !bens.parts.size && !ben.state.pending, 'in his account, or waiting for it');
    await signsIn('ann', first);
    assert((await stores()) === before, `not as it was: ${await stores()}`);
    assert((await mac.db.getAudio('a1'))[0] === 0.375 && (await mac.db.getAudio('take:t1'))[0] === 0.125 && (await mac.db.getAudio('b1'))[0] === 0.5, 'its sounds');
    account.limits.offline = false;
    for (let i = 0; i < 2; i++) await first.run();
    assert(account.projects.get('p1').title === 'Hers now' && account.parts.get('a1').currentTakeId === 't3' && account.uploads.get('t3').samples[0] === 0.375, 'gone up');
    assert((await quiet(mac)) && !(await mac.db.keys('meta')).some((key) => key.startsWith('away:')), 'nothing left waiting, or put away');
});

test('sync: a song put away and then saved again by a tab of its account\'s that was still open is both: no take of either is lost', async () => {
    const { account, mac, ann, ben, singOn, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    account.limits.offline = true;
    await singOn(mac, first, 'b1', 't5', 0.5);
    await singOn(mac, first, 'a1', 't3', 0.375);
    const [song, alto, bass] = [await mac.db.get('projects', 'p1'), await mac.db.get('parts', 'a1'), await mac.db.get('parts', 'b1')];
    await signsIn('ben', ben);
    // Her studio, still open: the title, another take of the alto, and the bass's level with no sound of it.
    await mac.db.put('projects', { ...song, title: 'Hers again' });
    await mac.db.put('parts', { ...alto, takeId: 't4' });
    await mac.db.putAudio('a1', new Float32Array(4800).fill(0.75));
    await mac.db.put('parts', { ...bass, volume: 0.25 });
    for (let i = 0; i < 2; i++) await ben.run();
    assert(!(await mac.db.all('projects')).length && !(await mac.db.all('audio')).length, 'among his');
    // And once more, as she signs in.
    await mac.db.put('projects', { ...song, title: 'Hers at last' });
    await signsIn('ann', first);
    const [now, low] = [await mac.db.get('parts', 'a1'), await mac.db.get('parts', 'b1')];
    assert((await mac.db.get('projects', 'p1')).title === 'Hers at last', 'its title');
    assert(now.takeId === 't4' && (await mac.db.getAudio('a1'))[0] === 0.75, 'the take sung last');
    assert(String(now.keptTakes.map((kept) => kept.takeId)).includes('t3') && (await mac.db.getAudio('take:t3'))?.[0] === 0.375, 'the one before it');
    assert(low.takeId === 't5' && low.volume === 0.25 && (await mac.db.getAudio('b1'))?.[0] === 0.5, 'the sound of a part saved without it');
    account.limits.offline = false;
    for (let i = 0; i < 2; i++) await first.run();
    assert(account.parts.get('a1').currentTakeId === 't4' && account.parts.get('b1').currentTakeId === 't5', 'gone up');
});

test('sync: a song\'s take that is sung just as another account\'s songs come leaves with it, never deleted', async () => {
    const { mac, ann, ben, signsIn } = await twoTabs();
    await ann().run();
    const { together } = mac.db;
    mac.db.together = async (names, work) => {
        mac.db.together = together;
        await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), takeId: 't9' }); // in her tab, between the look and the leaving
        await mac.db.putAudio('a1', new Float32Array(4800).fill(0.75));
        return together(names, work);
    };
    await signsIn('ben', ben);
    assert(!(await mac.db.all('projects')).length, 'still here');
    await ben.takeBack('ann');
    assert((await mac.db.getAudio('a1'))?.[0] === 0.75, 'deleted');
});

test('sync: a guest\'s song still goes into the account they sign in to, and one with a version says whose it is once a run starts', async () => {
    const { account, bens, mac, ann, ben, signsIn } = await twoTabs();
    await ann().run();
    assert((await mac.db.get('projects', 'p1')).accountId === 'ann', 'hers, from before songs said so');
    await mac.db.put('projects', project('guest'));
    await mac.db.put('projects', project('lesson', { course: true }));
    await signsIn('ben', ben);
    await ben.run();
    assert(bens.projects.has('guest') && (await mac.db.get('projects', 'guest')).accountId === 'ben' && !(await mac.db.get('projects', 'lesson')).accountId, `${[...bens.projects.keys()]}`);
    assert(account.projects.size === 1 && !(await mac.db.get('projects', 'p1')), 'hers left the device');
});

test('sync: a deleted account\'s song that never went up moves into the next one', async () => {
    const { bens, mac, ann, ben, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    await mac.db.put('projects', project('new'));
    await first.enqueue('project', 'new');
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), takeId: 't3' });
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), id: 'p2' });
    await first.disown('ann');
    await signsIn('ben', ben);
    for (let i = 0; i < 2; i++) await ben.run();
    assert(String([...bens.projects.keys()].sort()) === 'new,p1' && bens.parts.get('a1')?.currentTakeId === 't3', `${[...bens.projects.keys()]}`);
    assert(!(await mac.db.get('projects', 'p2')) && (await mac.db.get('meta', `away:${DELETED}:p2`)), 'one that was all in the deleted account is put away');
});

test('sync: a deleted account\'s song that never went up is whose who signs in next also if they sign out at once: it never goes into the account of whoever comes after', async () => {
    for (const guest of [false, true]) { // `guest`: made with no one signed in, the same
        const { bens, mac, ann, ben, signsIn } = await twoTabs();
        await ann().run();
        await mac.db.put('projects', project('new', guest ? {} : { accountId: 'ann' }));
        await mac.db.put('parts', part('n1', 'new', { takeId: 'n-1' }));
        await mac.db.putAudio('n1', new Float32Array(4800).fill(0.625));
        if (!guest) await ann().disown('ann');
        // The device was his before, and still is: Ann's tab was only waiting for its turn to move hers in (account_gone_integration, 2).
        await mac.db.put('meta', 'ben', 'owner');
        await mac.db.put('meta', true, 'adopted:ben');
        await signsIn('ben', ben); // and signs out before a run of his has begun
        assert((await mac.db.get('projects', 'new')).accountId === 'ben', `guest ${guest}: his: ${(await mac.db.get('projects', 'new')).accountId}`);
        const cats = fakeAccount();
        const cat = sync(cats, mac, { me: () => 'cat' });
        await cat.moveIn('cat');
        for (let i = 0; i < 2; i++) await cat.run();
        assert(!cats.projects.size && !(await mac.db.get('projects', 'new')) && (await mac.db.get('meta', 'away:ben:new')), `guest ${guest}: in Cat's account: ${[...cats.projects.keys()]}`);
        await signsIn('ben', ben);
        for (let i = 0; i < 2; i++) await ben.run();
        assert(bens.projects.has('new') && bens.uploads.get('n-1')?.samples[0] === 0.625, `guest ${guest}: in his, with its sound`);
    }
});

test('sync: someone who has signed out by the time their songs may move in, their account deleted, say, gets nothing of what is no one\'s', async () => {
    for (const adopted of [true, false]) { // `adopted`: they were here before
        const { bens, mac, ann, signsIn } = await twoTabs();
        await ann().run();
        await mac.db.put('meta', 'cat', 'owner');
        if (adopted) await mac.db.put('meta', true, 'adopted:ann');
        else await mac.db.remove('meta', 'adopted:ann');
        await mac.db.put('projects', project('new'));
        await mac.db.put('parts', part('n1', 'new', { takeId: 'n-1' }));
        await mac.db.putAudio('n1', new Float32Array(4800).fill(0.625));
        let claims = 0;
        await ann({ lastHere: () => null, claimMine: () => (claims += 1) }).moveIn('ann'); // a tab that waited for its turn, and doesn't know yet
        assert((await mac.db.get('projects', 'new')).accountId == null && !claims && !(await mac.db.all('outbox')).length, `adopted ${adopted}: hers: ${(await mac.db.get('projects', 'new')).accountId}, ${claims}`);
        const his = sync({ ...bens }, mac, { me: () => 'ben', signedOutHere: () => false });
        await signsIn('ben', his);
        for (let i = 0; i < 2; i++) await his.run();
        assert(bens.projects.has('new') && bens.uploads.get('n-1')?.samples[0] === 0.625, `adopted ${adopted}: in the next one's account, with its sound`);
    }
});

test('sync: what a deleted account leaves to no one while someone else is signed in is theirs in that moment, not who\'s next if they sign out before their next run', async () => {
    for (const [owner, wants] of [['ben', 'ben'], ['leaving:ben', 'ben'], ['ann', null]]) { // `owner`: the device is his, is becoming his, or was still hers
        for (const away of [false, true]) { // `away`: hers was put away
            const { mac, ann } = await twoTabs();
            const claims = [];
            await mac.db.put('projects', project('new', { accountId: 'ann' }));
            await mac.db.put('parts', part('n1', 'new', { takeId: 'n-1' }));
            await mac.db.putAudio('n1', new Float32Array(4800).fill(0.625));
            const tab = ann({ lastHere: () => 'ben', claimMine: (id) => claims.push(id) });
            if (away) await tab.forget('ann');
            await mac.db.put('meta', owner, 'owner');
            await tab.disown('ann');
            const [left, more] = (await mac.db.all('projects')).filter((one) => !one.version && one.accountId !== 'ann');
            assert(left && !more && (left.accountId ?? null) === wants && String(claims) === (wants ?? ''), `${owner}, away ${away}: ${left?.accountId}, ${claims}`);
            const [sung] = await mac.db.allBy('parts', 'projectId', left.id);
            assert((await mac.db.getAudio(sung.id))?.[0] === 0.625, `${owner}, away ${away}: with its sound`);
        }
    }
});

test('sync: the page closed as an account is deleted, the browser still says she\'s here: opened again, nothing goes back to her before the server says she isn\'t, and it\'s the next one\'s', async () => {
    for (const how of ['put away', 'here', 'claimed by a tab that was late']) {
        const { bens, mac, ann, signsIn } = await twoTabs();
        let here = 'ann';
        const refused = Object.fromEntries(Object.keys(bens.api).map((group) => [group, new Proxy({}, { get: () => async () => { throw new Refusal(401, 'unauthenticated'); } })]));
        const hers = (extra) => ann({ api: refused, lastHere: () => here, ...extra });
        await mac.db.put('projects', project('new', { accountId: 'ann' }));
        await mac.db.put('parts', part('n1', 'new', { takeId: 'n-1' }));
        await mac.db.putAudio('n1', new Float32Array(4800).fill(0.625));
        if (how === 'put away') await hers().forget('ann');
        await mac.db.put('meta', 'cat', 'owner'); // someone else was here before her
        await mac.db.remove('meta', 'adopted:ann');
        await hers().disown('ann'); // and the page is closed: accountGone never comes
        const [free] = (await mac.db.all('projects')).filter((one) => !one.version);
        assert(free && !free.accountId, `${how}: no one's: ${free?.accountId}`);
        if (how.startsWith('claimed')) await mac.db.put('projects', { ...free, accountId: 'ann' });
        let written = 0;
        const again = hers({ claimMine: () => (written += 1) });
        await again.claimHere('ann');
        await again.moveIn('ann');
        await again.run();
        await again.enqueue('project', free.id); // her tab saves it once more
        assert(how.startsWith('claimed') || !(await mac.db.get('projects', free.id)).accountId, `${how}: hers again`);
        assert(!written, `${how}: the songs written here too`);
        here = 'ben';
        const his = sync(bens, mac, { me: () => 'ben', lastHere: () => here });
        await signsIn('ben', his);
        for (let i = 0; i < 2; i++) await his.run();
        const [sent] = [...bens.uploads.values()];
        assert(bens.projects.size === 1 && sent?.samples[0] === 0.625, `${how}: in the next one's account, with its sound: ${await mac.db.keys('meta')}`);
        assert(!(await mac.db.keys('meta')).some((key) => /^away(Sound)?:ann:/.test(String(key))) && !(await mac.db.get('meta', 'gone')).length, `${how}: nothing left behind: ${await mac.db.keys('meta')}`);
    }
});

test('sync: a take saved in an old tab of a deleted account\'s, once someone else is signed in and all of it was seen to: it\'s theirs who is here, never put away for good', async () => {
    for (const how of ['by the sync', 'by the screen', 'by the screen, and the next one signs in']) { // whose the tab says it is: as it goes to the account, or in the song's row already (stores/session.js)
        const next = how.endsWith('signs in');
        const { bens, mac, ann, signsIn } = await twoTabs();
        const his = sync(bens, mac, { me: () => 'ben', lastHere: () => 'ben' });
        await ann({ lastHere: () => null }).disown('ann');
        await signsIn('ben', his);
        for (let i = 0; i < 2; i++) await his.run();
        assert(!(await mac.db.get('meta', 'gone'))?.length, `${how}: all seen to`);
        await mac.db.put('projects', project('new', how === 'by the sync' ? {} : { accountId: 'ann' }));
        await mac.db.put('parts', part('n1', 'new', { takeId: 'n-1' }));
        await mac.db.putAudio('n1', new Float32Array(4800).fill(0.625));
        const old = ann({ lastHere: () => 'ben' });
        await old.enqueue('project', 'new');
        await old.enqueue('part', 'n1', { projectId: 'new' });
        const cats = fakeAccount();
        const who = next ? sync(cats, mac, { me: () => 'cat', lastHere: () => 'cat' }) : his;
        if (next) await who.moveIn('cat');
        for (let i = 0; i < 3; i++) await who.run();
        assert([...(next ? cats : bens).uploads.values()].some(({ samples }) => samples?.[0] === 0.625), `${how}: in the account of who's here, with its sound: ${await mac.db.keys('meta')}`);
        assert(!(await mac.db.keys('meta')).some((key) => /^away(Sound)?:ann:/.test(String(key))) && !(await mac.db.get('meta', 'gone')).length, `${how}: nothing left behind: ${await mac.db.keys('meta')}`);
    }
});

test('sync: on a device that is theirs already, what is no one\'s is whose who signs in without waiting for the tabs that move songs', async () => {
    const { mac, ann } = await twoTabs();
    await mac.db.put('projects', project('new'));
    let free;
    const held = new Promise((resolve) => (free = resolve));
    const turn = async (owner) => {
        await mac.db.put('meta', owner, 'owner');
        const tab = ann({ lastHere: () => 'ann', alone: async (work) => (await held, work()) });
        await tab.claimHere('ann');
        return { moving: tab.moveIn('ann'), whose: (await mac.db.get('projects', 'new')).accountId ?? null };
    };
    const [others, hers] = [await turn('ben'), await turn('ann')];
    assert(others.whose === null && hers.whose === 'ann', `someone else's device: ${others.whose}, hers: ${hers.whose}`);
    free();
    await Promise.all([others.moving, hers.moving]);
});

test('sync: after a sign-out nobody asked for (the account may be gone), saved songs are put away whole as someone else signs in, a friend\'s too, and her account sorts them out once she\'s back', async () => {
    for (const asked of [false, true]) { // `asked`: she signed out here herself
        const { account, bens, mac, onMac, phone, onPhone, ann, signsIn } = await twoTabs();
        const kept = (await mac.db.getAudio('a1'))[0];
        await phone.db.put('projects', project('p5', { title: 'Another' }));
        await onPhone.enqueue('project', 'p5');
        await onPhone.run();
        await ann().run();
        await mac.db.put('projects', project('x1', { version: 1, accountId: null, shared: { role: 'member', owner: BEN } }));
        await mac.db.put('parts', part('xa', 'x1', { version: 1, createdBy: ANN, takeId: 'xa-1', syncedTakeId: 'xa-1' }));
        await mac.db.putAudio('xa', new Float32Array(4800).fill(0.75));
        assert(kept && !(await mac.db.all('outbox')).length, 'all of it saved');
        const his = sync({ ...bens, api: bens.api }, mac, { me: () => 'ben', signedOutHere: (id) => asked && id === 'ann' });
        await signsIn('ben', his);
        for (let i = 0; i < 2; i++) await his.run();
        assert(!(await mac.db.get('projects', 'p1')) && !(await mac.db.get('parts', 'a1')) && !(await mac.db.getAudio('a1')) && !(await mac.db.get('projects', 'x1')), `asked ${asked}: out of his lists`);
        assert(!bens.projects.size, `asked ${asked}: never in his account`);
        const away = (await mac.db.keys('meta')).filter((key) => /^away(Sound)?:ann:/.test(String(key))).sort().join();
        assert(away === (asked ? '' : 'away:ann:p1,away:ann:p5,away:ann:x1,awaySound:ann:p1:t1,awaySound:ann:x1:xa-1'), `asked ${asked}: put away ${away}`);
        // Meanwhile she deletes one of them on her phone. Here again, her account says what's still hers.
        await phone.db.remove('projects', 'p5');
        await onPhone.enqueueDelete('project', { ...project('p5'), version: account.projects.get('p5').version });
        await onPhone.run();
        const hers = ann();
        await signsIn('ann', hers);
        for (let i = 0; i < 2; i++) await hers.run();
        assert((await mac.db.getAudio('a1'))?.[0] === kept && !(await mac.db.get('projects', 'p1')).awayFor, `asked ${asked}: back, with its sound`);
        assert(!(await mac.db.get('projects', 'p5')), `asked ${asked}: deleted there, so here`);
        if (!asked) assert((await mac.db.getAudio('xa'))?.[0] === 0.75, 'a friend\'s, with what she sang');
        assert(!(await mac.db.keys('meta')).some((key) => /^away/.test(String(key))) && !(await mac.db.all('outbox')).length, `asked ${asked}: nothing left behind, nothing sent again`);
    }
});

test('sync: before an account is deleted, its songs with a recording that isn\'t on this device are named: not come down yet, or without its sound; those that are here, put away or sung over are not', async () => {
    const { account, phone, onPhone, mac, ann } = await twoTabs();
    const tab = ann();
    await tab.run();
    const named = async (friends) => (await tab.notHere(friends)).map(({ id }) => id).sort().join();
    assert((await named()) === '', `all here: ${await named()}`);
    // Two sung on the phone, one of them in the bin.
    for (const [id, one] of [['p5', 'e1'], ['p6', 'f1'], ['p7', null]]) {
        await phone.db.put('projects', project(id, { title: `Song ${id}` }));
        await onPhone.enqueue('project', id);
        if (!one) continue; // no recording in it: nothing to lose
        await phone.db.put('parts', part(one, id, { takeId: `${one}-1` }));
        await phone.db.putAudio(one, new Float32Array(4800).fill(0.5));
        await onPhone.enqueue('part', one, { projectId: id });
    }
    await onPhone.run();
    account.projects.get('p6').binnedAt = new Date().toISOString();
    assert((await named()) === 'p5' && (await tab.notHere())[0].title === 'Song p5', `not come down yet: ${await named()}`);
    account.limits.failDownloads = true;
    await tab.run();
    assert((await mac.db.get('projects', 'p5')) && (await named()) === 'p5', `its row is here, not its sound: ${await named()}`);
    account.limits.failDownloads = false;
    await tab.run();
    assert((await named()) === '', `come down: ${await named()}`);
    // Sung again here, over the one the account has; and one whose sound is gone.
    const e1 = await mac.db.get('parts', 'e1');
    await mac.db.put('parts', { ...e1, takeId: 'e1-2' });
    assert((await named()) === '', 'sung over');
    await mac.db.put('parts', e1);
    const sound = await mac.db.getAudio('e1');
    await mac.db.remove('audio', 'e1');
    assert((await named()) === 'p5', 'a row that says it is here, with no sound');
    await mac.db.put('meta', { part: 'e1', sound }, 'awaySound:ann:p5:e1-1');
    assert((await named()) === '', 'put away: it is here');
    await mac.db.remove('meta', 'awaySound:ann:p5:e1-1');
    // A sound that's missing under a row that's up to date comes down again as it's looked at again.
    await tab.lookAgain(['p5']);
    await tab.run();
    assert((await named()) === '' && (await mac.db.getAudio('e1'))?.[0] === 0.5 && !(await mac.db.get('parts', 'e1')).keptTakes?.length, `the sound is back: ${await named()}`);
    // Sung on the phone too, over the one that was sung over here: that one isn't here.
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'e1')), takeId: 'e1-3' });
    account.parts.get('e1').currentTakeId = 'e1-4';
    assert((await named()) === 'p5', `sung on another device meanwhile: ${await named()}`);
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'e1')), keptTakes: [{ takeId: 'e1-4', synced: true }] });
    await mac.db.put('audio', sound, 'take:e1-4');
    assert((await named()) === '', 'among the earlier ones here');
    // What she sang in a friend's song goes with her account too; what others did there doesn't.
    const friends = [{ project: { id: 'x1', title: 'Theirs' }, parts: [{ id: 'xa', projectId: 'x1', createdBy: ANN, currentTakeId: 'xa-1' }], takes: [] }, { project: { id: 'x2' }, parts: [{ id: 'xb', projectId: 'x2', createdBy: BEN, currentTakeId: 'xb-1' }], takes: [] }];
    assert((await named(friends)) === 'x1' && (await tab.notHere(friends))[0].shared, `in friends' songs: ${await named(friends)}`);
    // None of it reads a recording: only whether it's there.
    const { get } = mac.db;
    let read = 0;
    mac.db.get = (store, key) => ((read += store === 'audio' ? 1 : 0), get(store, key));
    await tab.notHere(friends);
    await mac.db.remove('meta', 'cursor');
    await tab.pull();
    mac.db.get = get;
    assert(!read, `${read} recordings read to see that they're here`);
});

// ---- What brings a deleted song back, and what doesn't --------------------------------------------

async function deleteOnPhone({ phone, onPhone }) {
    const had = await phone.db.get('projects', 'p1');
    await phone.db.remove('projects', 'p1');
    for (const one of await phone.db.allBy('parts', 'projectId', 'p1')) await phone.db.remove('parts', one.id);
    await onPhone.enqueueDelete('project', had);
    await onPhone.run();
}

test('sync: a song deleted elsewhere stays deleted there when its only new take is one the account can\'t make anything of, also once the app is opened again', async () => {
    for (const purged of [false, true]) {
        const two = await twoDevices();
        const { account, mac, onMac, singOn } = two;
        const { complete } = account.api.takes;
        account.api.takes.complete = async (id) => ({ data: { ...(await complete(id)).data, status: 'failed' } });
        await singOn(mac, onMac, 'a1', 't3', 0.375);
        for (let i = 0; i < 4; i++) await onMac.run();
        assert(onMac.state.waiting === 'take_refused', 'refused');
        await deleteOnPhone(two);
        if (purged) account.purge('p1');
        for (const s of [onMac, sync(account, mac), sync(account, mac)]) for (let i = 0; i < 3; i++) await s.run();
        assert(purged ? !account.projects.size : account.projects.get('p1').binnedAt, `for good ${purged}: ${[...account.projects.keys()]}`);
        assert((await mac.db.get('projects', 'p1')) && (await mac.db.getAudio('a1'))[0] === 0.375, 'its take, on the device it was sung on');
        assert(await quiet(mac), 'nothing left to go or to look at');
        // Another one sung into it does bring it back.
        account.api.takes.complete = complete;
        await singOn(mac, onMac, 'a1', 't4', 0.5);
        for (let i = 0; i < 3; i++) await onMac.run();
        const song = [...account.projects.values()].find((one) => !one.binnedAt);
        assert(song && [...account.parts.values()].some((one) => one.projectId === song.id && one.currentTakeId), `sung again: ${JSON.stringify(song)}`);
    }
});

test('sync: a take waiting for room brings its deleted song back once; deleted again, it stays so', async () => {
    const two = await twoDevices();
    const { account, phone, mac, onPhone, onMac, singOn } = two;
    account.limits.full = true;
    await singOn(mac, onMac, 'a1', 't3', 0.375);
    await singOn(mac, onMac, 'n1', 't4', 0.625); // two at once, one bringing back
    await onMac.run();
    await deleteOnPhone(two);
    for (let i = 0; i < 3; i++) await onMac.run();
    assert(!account.projects.get('p1').binnedAt, 'back the first time');
    await onPhone.run();
    assert(await phone.db.get('projects', 'p1'), 'on the phone too');
    await deleteOnPhone(two);
    for (const s of [onMac, sync(account, mac)]) for (let i = 0; i < 3; i++) await s.run();
    account.limits.full = false; // room again: they go no further than the bin
    for (let i = 0; i < 2; i++) await onMac.run();
    assert(account.projects.get('p1').binnedAt && (await quiet(mac)), `deleted, the second time: ${account.projects.get('p1').binnedAt}, ${JSON.stringify(await mac.db.all('outbox'))}`);
    assert((await mac.db.getAudio('a1'))[0] === 0.375 && (await mac.db.getAudio('n1'))[0] === 0.625, 'its takes, on that device');
});

test('sync: a song from a backup, in another account or gone from there, is a new one once anything in it changes; the account it was in just has it', async () => {
    const back = (one) => ({ ...one, syncedTakeId: null, takeRefused: null, takeWaiting: null, backFor: null }); // backup.js, restoreBackup
    for (const change of ['project', 'part']) {
        const { account, phone } = await twoDevices();
        const [song, sung] = [await phone.db.get('projects', 'p1'), back(await phone.db.get('parts', 'a1'))];
        for (const own of [false, true]) {
            const there = own ? account : fakeAccount();
            // As the server says it of a part in someone else's song.
            const { save } = there.api.parts;
            if (!own) there.api.parts.save = async (id, body) => (body.projectId === 'p1' ? Promise.reject(new Refusal(404, 'not_found')) : save(id, body));
            const device = fakeDevice();
            const s = sync(there, device, { me: () => 'ben' });
            await device.db.put('meta', 'ben', 'owner');
            await s.run();
            await device.db.put('projects', { ...song, title: change === 'project' ? 'Renamed' : song.title });
            await device.db.put('parts', { ...sung, name: change === 'part' ? 'Renamed' : sung.name });
            await device.db.putAudio('a1', new Float32Array(4800).fill(0.1));
            await s.enqueue(change, change === 'part' ? 'a1' : 'p1', change === 'part' ? { projectId: 'p1' } : {});
            for (let i = 0; i < 4; i++) await s.run();
            const [songs, parts] = [await device.db.all('projects'), await device.db.all('parts')];
            assert(songs.length === 1 && (songs[0].id === 'p1') === own && parts.length === 1, `${change}, its own account ${own}: ${songs.map((one) => one.id)}`);
            assert(there.projects.size === 1 && there.parts.get(parts[0].id)?.currentTakeId === parts[0].takeId && (await device.db.getAudio(parts[0].id))?.length === 4800 && (await quiet(device)), `${change}, its own account ${own}: on the account`);
        }
    }
});

// ---- Smaller things a take or a song keeps --------------------------------------------------------

test('sync: a take sung after Keep mine was asked, and before it\'s answered, isn\'t written over', async () => {
    const { account, phone, mac, onPhone, onMac, singOn } = await twoDevices();
    await singOn(phone, onPhone, 'a1', 't2', 0.25);
    await onPhone.run();
    await singOn(mac, onMac, 'a1', 't3', 0.375);
    await onMac.run();
    const { together } = mac.db;
    mac.db.together = async (names, work) => {
        mac.db.together = together;
        await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), takeId: 't4' });
        await mac.db.putAudio('a1', new Float32Array(4800).fill(0.75));
        return together(names, work);
    };
    await onMac.resolve(onMac.state.conflicts[0], 'mine');
    await onMac.run();
    assert((await mac.db.get('parts', 'a1')).takeId === 't4' && account.parts.get('a1').currentTakeId === 't4' && account.uploads.get('t4').samples[0] === 0.75, `${account.parts.get('a1').currentTakeId}`);
});

test('sync: a part\'s name goes up though its take can\'t, once for each change', async () => {
    const { account, mac, onMac, singOn } = await twoDevices();
    const { complete } = account.api.takes;
    account.api.takes.complete = async (id) => ({ data: { ...(await complete(id)).data, status: 'failed' } });
    await singOn(mac, onMac, 'a1', 't3', 0.375);
    for (let i = 0; i < 4; i++) await onMac.run();
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), name: 'Tenor', volume: 0.5 });
    await onMac.enqueue('part', 'a1', { projectId: 'p1' });
    await onMac.run();
    const there = account.parts.get('a1');
    assert(there.name === 'Tenor' && there.volume === 0.5 && there.currentTakeId === 't1', JSON.stringify([there.name, there.volume, there.currentTakeId]));
    const { version } = there;
    for (let i = 0; i < 3; i++) await onMac.run();
    assert(account.parts.get('a1').version === version && onMac.state.waiting === 'take_refused' && !onMac.state.conflicts.length, 'sent again and again');
    // The account well again, the app opened: the take goes, with the same entry.
    account.api.takes.complete = complete;
    await sync(account, mac).run();
    const now = await mac.db.get('parts', 'a1');
    assert(now.syncedTakeId === now.takeId && account.parts.get('a1').currentTakeId === now.takeId && (await quiet(mac)), 'the take after it');
});

test('sync: a friend\'s song that\'s gone from the account when it\'s looked at again stays to listen to', async () => {
    const { account, mac, onMac } = await twoDevices();
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), shared: { role: 'singer', owner: { name: 'Ann' } } });
    await mac.db.put('meta', ['p1'], 'recheck');
    account.purge('p1');
    await onMac.run();
    assert((await mac.db.get('projects', 'p1')) && (await mac.db.getAudio('a1')) && (await quiet(mac)), 'gone from here');
    await onMac.resolve({ kind: 'part', id: 'a1', projectId: 'p1', theirs: {} }, 'theirs');
    assert(await mac.db.getAudio('a1'), 'gone with Use theirs');
});

test('sync: a take given another id keeps its score and how it was flown', async () => {
    const { account, phone, onPhone, singOn } = await twoDevices();
    const { complete } = account.api.takes;
    let tries = 0;
    account.api.takes.complete = async (id) => ({ data: { ...(await complete(id)).data, status: ++tries === 1 ? 'failed' : 'ready' } });
    await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), score: { takeId: 't2', pitchPercent: 82 }, flownTakes: ['t1', 't2'], flight: { takeId: 't2', over: ['x'] } });
    await singOn(phone, onPhone, 'a1', 't2', 0.25);
    for (let i = 0; i < 2; i++) await onPhone.run();
    const now = await phone.db.get('parts', 'a1');
    assert(now.takeId !== 't2' && now.syncedTakeId === now.takeId && String(now.takeWas) === 't2', JSON.stringify([now.takeId, now.syncedTakeId, now.takeWas]));
    assert(now.score.takeId === now.takeId && now.flight.takeId === now.takeId && String(now.flownTakes) === `t1,${now.takeId}`, JSON.stringify([now.score, now.flight, now.flownTakes]));
    const sent = account.takes.get(now.takeId);
    assert(sent.scores?.pitchPercent === 82 && sent.source === 'flight' && sent.layer === 2, JSON.stringify([sent.scores, sent.source, sent.layer]));
});

// ---- The third reading (2026-12-26) ---------------------------------------------------------------

test('sync: a backup of a device that had a take from the account, put back into that account, ends in sync: the take is the account\'s, and later changes come', async () => {
    const { account, phone, mac, onPhone } = await twoDevices();
    // As restoreBackup leaves it (backup.js): one that hasn't gone up, its sound a shade off what was sent.
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), syncedTakeId: null });
    const again = sync(account, mac, { sha256: async () => 'e'.repeat(64) });
    await again.enqueue('part', 'a1', { projectId: 'p1' });
    for (let i = 0; i < 2; i++) await again.run();
    const now = await mac.db.get('parts', 'a1');
    assert(now.takeId === 't1' && now.syncedTakeId === 't1' && account.takes.size === 1 && !(await mac.db.all('outbox')).length, `${now.takeId}, ${now.syncedTakeId}, ${account.takes.size} takes`);
    await onPhone.run();
    await phone.db.put('parts', { ...(await phone.db.get('parts', 'a1')), name: 'Second alto' });
    await onPhone.enqueue('part', 'a1', { projectId: 'p1' });
    await onPhone.run();
    await again.run();
    assert((await mac.db.get('parts', 'a1')).name === 'Second alto', 'the other device\'s change never came');
});

test('sync: a take the account won\'t have under its id, and that isn\'t the one it has, goes up under another', async () => {
    for (const there of [null, { partId: 'other' }, { frames: 9 }]) {
        const { account, mac, onMac, singOn } = await twoDevices();
        const { create, show } = account.api.takes;
        account.api.takes.create = async (body) => {
            if (body.id === 't3') throw new Refusal(422, 'validation_failed');
            return create(body);
        };
        account.api.takes.show = async (id) => {
            if (id !== 't3') return show(id);
            if (!there) throw new Refusal(404, 'not_found');
            return { data: { id, partId: 'a1', frames: 4800, status: 'ready', ...there } };
        };
        await singOn(mac, onMac, 'a1', 't3', 0.375);
        for (let i = 0; i < 3; i++) await onMac.run();
        const now = await mac.db.get('parts', 'a1');
        assert(now.takeId !== 't3' && now.syncedTakeId === now.takeId && account.uploads.get(now.takeId).samples[0] === 0.375, `${JSON.stringify(there)}: ${now.takeId}, ${now.syncedTakeId}`);
    }
});

test('sync: a take whose song couldn\'t come out of the bin still brings it back: gone from there by then, or once there\'s room', async () => {
    for (const purged of [true, false]) {
        const two = await twoDevices();
        const { account, mac, onMac, singOn } = two;
        await deleteOnPhone(two);
        await singOn(mac, onMac, 'a1', 't3', 0.375);
        account.limits.noRoom = !purged;
        const { restore } = account.api.projects;
        account.api.projects.restore = async (id) => {
            if (purged) account.purge(id); // just as it's asked for
            return restore(id);
        };
        for (let i = 0; i < 3; i++) await onMac.run();
        if (!purged) {
            assert((await mac.db.get('projects', 'p1')).notSaved === 'limit' && account.projects.get('p1').binnedAt, 'not said to be here only');
            account.limits.noRoom = false;
        }
        const next = sync(account, mac); // the app opened again
        for (let i = 0; i < 3; i++) await next.run();
        const [song] = await mac.db.all('projects');
        const [alto] = await mac.db.all('parts');
        const there = account.projects.get(song.id);
        assert(there && !there.binnedAt && !song.notSaved && alto.syncedTakeId === alto.takeId && account.uploads.get(alto.takeId).samples[0] === 0.375, `${purged ? 'gone' : 'no room'}: ${JSON.stringify([song.id, song.notSaved, alto.takeId, alto.syncedTakeId])}`);
        assert(!(await mac.db.all('outbox')).length, 'still something waiting');
    }
});

test('sync: a song\'s delete undone brings it back for a take that did so before', async () => {
    const two = await twoDevices();
    const { account, mac, onMac, singOn } = two;
    account.limits.full = true;
    await singOn(mac, onMac, 'a1', 't3', 0.375);
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), backFor: 't3' });
    account.limits.full = false;
    account.purge('p1');
    await onMac.undoDelete(await mac.db.get('projects', 'p1'));
    for (let i = 0; i < 3; i++) await onMac.run();
    assert(account.projects.size === 1 && [...account.uploads.values()].some(({ samples }) => samples[0] === 0.375), `${account.projects.size} songs on the account`);
});

test('sync: a friend\'s song you were taken out of is marked so, and nothing of it is tried again', async () => {
    const { account, mac, onMac } = await twoDevices();
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), shared: { role: 'singer', owner: { id: 'cat', name: 'Cat' } } });
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), createdBy: { id: 'me', name: 'Me' } });
    const mine = sync(account, mac, { me: () => 'me' });
    account.api.parts.save = async () => { throw new Refusal(404, 'not_found'); };
    account.api.projects.show = async () => { throw new Refusal(410, 'removed_from_project'); };
    await mine.enqueue('part', 'a1', { projectId: 'p1' });
    await mine.push();
    assert((await mac.db.get('projects', 'p1')).shared.removed === true && !(await mac.db.all('outbox')).length, JSON.stringify([(await mac.db.get('projects', 'p1')).shared, await mac.db.all('outbox')]));
});

test('sync: a part that never went up, in a song from another account\'s backup, comes along in the new song', async () => {
    const { bens, mac } = await twoTabs();
    const ben = sync(bens, mac, { me: () => 'ben' });
    await mac.db.put('meta', 'ben', 'owner');
    for (const one of await mac.db.all('projects')) await mac.db.remove('projects', one.id);
    for (const one of await mac.db.all('parts')) await mac.db.remove('parts', one.id);
    await mac.db.put('projects', project('old', { version: 3 }));
    await mac.db.put('parts', part('new', 'old', { takeId: 't7' }));
    await mac.db.putAudio('new', new Float32Array(4800).fill(0.625));
    bens.api.parts.save = ((save) => async (id, body) => {
        if (!bens.projects.has(body.projectId)) throw new Refusal(404, 'not_found'); // another account's song
        return save(id, body);
    })(bens.api.parts.save);
    await ben.enqueue('part', 'new', { projectId: 'old' });
    for (let i = 0; i < 3; i++) await ben.run();
    assert(bens.projects.size === 1 && [...bens.uploads.values()].some(({ samples }) => samples[0] === 0.625), `${bens.projects.size} songs, ${bens.uploads.size} takes`);
});

test('sync: a deleted account\'s song isn\'t said to be theirs again by a tab of theirs that\'s still open', async () => {
    const { bens, mac, ann, ben, signsIn } = await twoTabs();
    const [first, second] = [ann(), ann()];
    await mac.db.put('projects', project('new'));
    await first.enqueue('project', 'new');
    await first.disown('ann');
    await second.run();
    assert((await mac.db.get('projects', 'new')).accountId === null, 'hers again');
    await signsIn('ben', ben);
    await ben.run();
    assert(bens.projects.has('new'), 'it never went to the next one');
});

test('sync: a song with a version that doesn\'t say whose it is, saved from a tab of the last account\'s, is the last account\'s', async () => {
    const { bens, mac, ann, ben, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    const { accountId, ...song } = await mac.db.get('projects', 'p1');
    await signsIn('ben', ben);
    await mac.db.put('projects', song);
    await first.enqueue('project', 'p1');
    for (let i = 0; i < 2; i++) await ben.run();
    assert(accountId === 'ann' && (await mac.db.get('meta', 'away:ann:p1'))?.project.accountId === 'ann' && !(await mac.db.get('projects', 'p1')) && !bens.projects.size, `${await mac.db.keys('meta')}, ${bens.projects.size} songs in his`);
});

test('sync: a backup put back with no one signed in goes into the account of whoever signs in, the last one on the device or not', async () => {
    const { bens, mac, ben, signsIn } = await twoTabs();
    await mac.db.put('projects', project('old', { version: 3, restored: true }));
    await mac.db.put('parts', part('one', 'old', { version: 2, takeId: 't7', syncedTakeId: null }));
    await mac.db.putAudio('one', new Float32Array(4800).fill(0.625));
    await signsIn('ben', ben);
    for (let i = 0; i < 3; i++) await ben.run();
    const [song] = await mac.db.all('projects');
    assert(song?.accountId === 'ben' && !song.restored && bens.projects.has(song.id) && [...bens.uploads.values()].some(({ samples }) => samples[0] === 0.625), JSON.stringify([song?.id, song?.accountId, song?.restored, bens.projects.size]));
    assert(songsAway(await mac.db.keys('meta'), 'ben') === 0, 'put away as the last one\'s');
});

// ---- Little room, and a leaving or a coming back that's cut short ---------------------------------

const tone = (level) => new Float32Array(4800).fill(level);
/** Every sound on the device, wherever it is, by its level. */
const levels = (device) => [...[...device.stores.audio.values()].map((sound) => sound[0]), ...[...device.stores.meta].filter(([key]) => String(key).startsWith('awaySound:')).map(([, { sound }]) => sound[0])].sort();
const listed = async (device, me) => (await device.db.all('projects')).filter((song) => !notTheirs(song, me)).map((song) => song.id).sort();

/** Ann's device with three songs of hers: `p1` with a take that hasn't gone up over an earlier one (a1), `p2` the same (c1), `p3` all in her account. */
async function threeSongs() {
    const two = await twoTabs();
    const { account, mac, ann } = two;
    account.limits.offline = false;
    const first = ann();
    for (const [song, one, take, level] of [['p2', 'c1', 'c-1', 0.0625], ['p3', 'd1', 'd-1', 0.875]]) {
        await mac.db.put('projects', project(song));
        await mac.db.put('parts', part(one, song, { takeId: take }));
        await mac.db.putAudio(one, tone(level));
        await first.enqueue('project', song);
        await first.enqueue('part', one, { projectId: song });
    }
    await first.run();
    account.limits.offline = true;
    for (const [one, take, level] of [['a1', 't3', 0.375], ['c1', 'c-2', 0.625]]) {
        const had = await mac.db.get('parts', one);
        await mac.db.putAudio(`take:${had.takeId}`, await mac.db.getAudio(one));
        await mac.db.putAudio(one, tone(level));
        await mac.db.put('parts', { ...had, takeId: take, keptTakes: [{ takeId: had.takeId, synced: true, frames: 4800, sampleRate: 48000 }] });
        await first.enqueue('part', one, { projectId: had.projectId });
    }
    return { ...two, first };
}

test('sync: a song there\'s no room to put away stops nothing: the others leave, the next one\'s save works, nothing of it is seen, and it leaves once there\'s room', async () => {
    const { account, bens, mac, first, ben, signsIn } = await threeSongs();
    await bens.api.projects.save('b9', projectBody(project('b9', { title: 'His' }), 'x'));
    const before = levels(mac);
    mac.db.refuses = (store, key) => key.startsWith('awaySound:ann:p1:');
    await signsIn('ben', ben);
    await ben.run();
    assert((await mac.db.get('meta', 'owner')) === 'ben' && String(await listed(mac, 'ben')) === 'b9', `his: ${await listed(mac, 'ben')}, the device ${await mac.db.get('meta', 'owner')}`);
    assert(!(await listed(mac, 'ann')).includes('p1') && !(await listed(mac, null)).includes('p1'), 'seen while it\'s on its way');
    assert(bens.projects.size === 1 && !bens.parts.size && !ben.state.pending, 'hers in his account, or waiting for it');
    assert(!(await mac.db.get('projects', 'p2')) && !(await mac.db.get('projects', 'p3')), 'the others');
    assert(songsAway(await mac.db.keys('meta'), 'ben', await mac.db.all('projects')) === 2, 'how many are here');
    assert(String(levels(mac)) === String(before.filter((level) => level !== 0.875)), `sounds: ${levels(mac)}`);
    // He makes one of his own, and hers waits with what it had to say.
    await mac.db.put('projects', project('b1'));
    await ben.enqueue('project', 'b1');
    await ben.run();
    assert(bens.projects.has('b1') && (await mac.db.get('projects', 'p1')), 'his cloud save');
    mac.db.refuses = null;
    await ben.run();
    assert(!(await mac.db.get('projects', 'p1')) && !(await mac.db.all('parts')).some((one) => one.projectId === 'p1'), 'gone once there\'s room');
    assert(songsAway(await mac.db.keys('meta'), 'ben', await mac.db.all('projects')) === 2, 'still two');
    await signsIn('ann', first);
    account.limits.offline = false;
    for (let i = 0; i < 2; i++) await first.run();
    assert(account.parts.get('a1').currentTakeId === 't3' && account.parts.get('c1').currentTakeId === 'c-2' && (await quiet(mac)), 'hers, gone up');
});

test('sync: a song there\'s no room to bring back holds nothing up either: the others are back, nothing of it goes up in pieces, and it comes once there\'s room', async () => {
    const { account, phone, onPhone, mac, first, ben, signsIn } = await threeSongs();
    await signsIn('ben', ben);
    // The account's own copy changes meanwhile, so that a pull has something to say of the song.
    account.limits.offline = false;
    await onPhone.run();
    await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), title: 'From the phone' });
    await onPhone.enqueue('project', 'p1');
    await onPhone.run();
    mac.db.refuses = (store, key) => store === 'audio' && key === 'a1';
    await signsIn('ann', first);
    for (let i = 0; i < 2; i++) await first.run();
    assert(String(await listed(mac, 'ann')) === 'p2,p3', `hers: ${await listed(mac, 'ann')}`);
    assert(account.parts.get('c1').currentTakeId === 'c-2' && account.parts.get('a1').currentTakeId === 't1' && !first.state.conflicts.length, 'the others went up, and this one waits');
    assert(levels(mac).includes(0.375), 'its take');
    mac.db.refuses = null;
    for (let i = 0; i < 3; i++) await first.run();
    assert(String(await listed(mac, 'ann')) === 'p1,p2,p3' && account.parts.get('a1').currentTakeId === 't3' && account.uploads.get('t3').samples[0] === 0.375, 'back, and gone up');
    assert((await mac.db.get('projects', 'p1')).title === 'From the phone' && (await quiet(mac)), 'with what came meanwhile');
    assert(![...mac.stores.meta.keys()].some((key) => String(key).startsWith('away')), 'nothing left where it was');
});

test('sync: with no room even to say whose songs are leaving, the ones that are safe in the account go, and then there is', async () => {
    const { mac, ben, signsIn } = await threeSongs();
    mac.db.refuses = () => mac.stores.projects.has('p3');
    await signsIn('ben', ben);
    assert((await mac.db.get('meta', 'owner')) === 'ben' && !(await mac.db.all('projects')).length, `${[...mac.stores.projects.keys()]}`);
    assert(songsAway(await mac.db.keys('meta'), 'ben') === 2, 'both put away');
});

test('sync: a leaving or a coming back that\'s cut short anywhere goes on from there, whoever signs in next, and no take is lost', async () => {
    let cuts = 0;
    for (const back of [false, true]) {
        for (const next of ['ann', 'ben']) {
            for (let cut = 1; cut < 80; cut++) {
                const { account, bens, mac, first, ben, signsIn } = await threeSongs();
                if (back) await signsIn('ben', ben);
                const { together, put } = mac.db;
                let left = cut;
                let closed = false;
                const step = (what) => async (...args) => {
                    if (closed || --left < 0) {
                        closed = true;
                        throw new Error('The page closed');
                    }
                    return what(...args);
                };
                Object.assign(mac.db, { together: step(together) });
                await signsIn(back ? 'ann' : 'ben', back ? first : ben).catch(() => {});
                Object.assign(mac.db, { together, put });
                if (!closed) break;
                cuts++;
                // Opened again. Then hers, once more.
                await signsIn(next, next === 'ann' ? first : ben);
                if (next === 'ben') {
                    await ben.run();
                    assert(!(await listed(mac, 'ben')).length && !bens.projects.size && !bens.parts.size, `${back}, ${next}, ${cut}: among his: ${await listed(mac, 'ben')}`);
                    await signsIn('ann', first);
                }
                assert([0.0625, 0.25, 0.375, 0.625].every((level) => level === 0.25 || levels(mac).includes(level)), `${back}, ${next}, ${cut}: ${levels(mac)}`);
                account.limits.offline = false;
                for (let i = 0; i < 2; i++) await first.run();
                assert(account.uploads.get('t3')?.samples[0] === 0.375 && account.uploads.get('c-2')?.samples[0] === 0.625 && account.parts.get('a1').currentTakeId === 't3' && account.parts.get('c1').currentTakeId === 'c-2', `${back}, ${next}, ${cut}: not all up`);
                assert(String(await listed(mac, 'ann')) === 'p1,p2,p3' && (await mac.db.getAudio('a1'))[0] === 0.375 && (await mac.db.getAudio('take:c-1'))[0] === 0.0625, `${back}, ${next}, ${cut}: not all here`);
                assert(!first.state.conflicts.length && ![...mac.stores.meta.keys()].some((key) => String(key).startsWith('away')), `${back}, ${next}, ${cut}: left over`);
            }
        }
    }
    assert(cuts > 30, `${cuts} places`);
});

test('sync: a run of the last account\'s still under way brings nothing back once the device is someone else\'s', async () => {
    const { mac, first, ben, signsIn } = await threeSongs();
    await signsIn('ben', ben);
    mac.db.refuses = (store, key) => store === 'audio' && key === 'a1';
    await signsIn('ann', first); // `p1` isn't all back
    mac.db.refuses = null;
    const { keys } = mac.db;
    let once = true;
    mac.db.keys = async (store) => {
        const found = await keys(store);
        if (once) { // her run has just looked what there is to bring back, and he moves in
            once = false;
            await signsIn('ben', ben);
        }
        return found;
    };
    await first.run();
    mac.db.keys = keys;
    assert(!(await mac.db.all('projects')).length && songsAway(await mac.db.keys('meta'), 'ben') === 2, `${(await mac.db.all('projects')).map((song) => song.id)}`);
});

test('sync: a take sung in a tab of its account\'s while the song is on its way out is there with the one before it', async () => {
    const { mac, first, ben, signsIn } = await threeSongs();
    mac.db.refuses = (store, key) => key === 'awaySound:ann:p1:t1';
    await signsIn('ben', ben); // the newest is out, the one before it isn't
    // As projects.js writes it, finding no sound of the one before.
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), takeId: 't4' });
    await mac.db.putAudio('a1', tone(0.75));
    mac.db.refuses = null;
    await ben.run();
    assert(!(await mac.db.get('projects', 'p1')), 'still here');
    await signsIn('ann', first);
    const now = await mac.db.get('parts', 'a1');
    assert(now.takeId === 't4' && (await mac.db.getAudio('a1'))[0] === 0.75, 'the new one plays');
    assert(now.keptTakes.some((kept) => kept.takeId === 't3') && (await mac.db.getAudio('take:t3'))?.[0] === 0.375, `the one before: ${JSON.stringify(now.keptTakes)}`);
});

// ---- Two tabs that move the songs at once ----------------------------------------------------------

/**
 * Ann's device, its transactions one after another as the browser's are, with two tabs that sign in at once: `second` begins once `first` has had `at` of them.
 * `how`: 'lock' (one at a time), 'none' (a browser with no locks), 'frozen' (the first stops there, its lock is taken, and it goes on when the second is done).
 * `full`: the tabs there's no room for, to say that they move the songs. `blind`: the browser doesn't say who signed in last (its storage is blocked).
 */
async function atOnce(first, second, { before = null, at, how, full = [], blind = false }) {
    const device = fakeDevice();
    const { stores } = device;
    const raw = device.db;
    let here = before ?? first;
    let last = Promise.resolve();
    let count = 0;
    const turn = (work) => {
        const mine = last.then(() => {
            if (++count > 4000) throw new Error('Without end');
            return work();
        });
        last = mine.catch(() => {});
        return mine;
    };
    const dbOf = (hold = () => null, noRoom = false) => Object.fromEntries(['get', 'put', 'remove', 'all', 'keys', 'allBy', 'together'].map((name) => [name, async (...args) => {
        await hold();
        return turn(() => {
            raw.refuses = noRoom ? (store, key) => store === 'meta' && key === 'moving' : null;
            return raw[name](...args);
        });
    }]));
    let queue = Promise.resolve();
    const inLine = (work) => {
        const mine = queue.then(work, work);
        queue = mine;
        return mine;
    };
    const idle = async () => {
        for (let i = 0; i < 300; i++) await turn(() => null);
    };
    const tab = (me, extra = {}) => createSync({ db: dbOf(), me: () => me, signedIn: () => true, uuid: () => crypto.randomUUID(), api: {}, pause: idle, lastHere: () => (blind ? null : here), ...(how === 'lock' ? { alone: inLine } : {}), ...extra });
    for (const song of ['p1', 'p2']) {
        await raw.put('projects', project(song, { version: 1, accountId: 'ann' }));
        for (const [i, one] of [`${song}-a`, `${song}-b`].entries()) {
            await raw.put('parts', part(one, song, { version: 1, takeId: `${one}-2`, syncedTakeId: `${one}-1`, keptTakes: [{ takeId: `${one}-1`, synced: true, frames: 10, sampleRate: 48000 }] }));
            await raw.put('audio', new Float32Array([song === 'p1' ? 1 + i : 3 + i]), one);
            await raw.put('audio', new Float32Array([song === 'p1' ? 5 + i : 7 + i]), `take:${one}-1`);
        }
    }
    await raw.put('meta', 'ann', 'owner');
    await raw.put('meta', true, 'adopted:ann');
    if (before) await tab(before, { alone: undefined }).moveIn(before);
    count = 0;
    here = first;
    let over = null;
    let begins;
    const begun = new Promise((resolve) => (begins = resolve));
    let asked = 0;
    const one = tab(first, { db: dbOf(async () => {
        if (asked++ < at) return;
        begins();
        if (how === 'frozen') await over;
    }, full.includes('first')) }).moveIn(first).finally(begins);
    over = begun.then(() => {
        here = second;
        return tab(second, { db: dbOf(undefined, full.includes('second')) }).moveIn(second);
    });
    const ends = await Promise.allSettled([one, over]);
    const steps = asked;
    // Then a run of the one who signed in last, as the app makes it.
    const songs = [...stores.projects.values()];
    return { owner: stores.meta.get('owner'), sounds: levels(device), ends, steps, home: songs.filter((song) => !notTheirs(song, second)).map((song) => song.id).sort(), left: [...stores.meta.keys()].filter((key) => String(key).startsWith('away')) };
}

test('sync: two tabs that sign in at once, at any moment of each other, with a lock, without one, or one frozen while it has it: it ends, the device is the last one\'s, and no take is lost', async () => {
    const all = '1,2,3,4,5,6,7,8';
    let starts = 0;
    for (const [how, full, blind] of [['lock'], ['none'], ['frozen'], ['none', ['first', 'second']], ['none', ['first']], ['none', ['second']], ['frozen', ['first', 'second']], ['frozen', ['second']], ['none', [], true], ['none', ['first', 'second'], true], ['frozen', [], true], ['frozen', ['first', 'second'], true]]) {
        for (const [first, second, before] of [['ann', 'ann', 'ben'], ['ben', 'ann', null]]) {
            let at = 0;
            for (let steps = 1; at <= steps && at < 200; at++) {
                const it = await atOnce(first, second, { before, at, how, full, blind });
                if (at === 0) steps = 1000;
                const where = `${how}${full ? `, no room for the ${full.join(' and the ')}` : ''}${blind ? ', blind' : ''}, ${first} then ${second}, at ${at}`;
                const failed = it.ends.find((end) => end.status === 'rejected');
                assert(!failed, `${where}: ${failed?.reason?.stack}`);
                assert(String(it.sounds) === all, `${where}: sounds ${it.sounds}`);
                starts++;
                // Told by nothing who signed in last, it may end as the other's; whole all the same.
                if (blind && it.owner !== 'ann') {
                    assert(it.owner === first, `${where}: the device is ${it.owner}'s`);
                    continue;
                }
                assert(it.owner === 'ann', `${where}: the device is ${it.owner}'s`);
                assert(String(it.home) === 'p1,p2' && !it.left.length, `${where}: hers ${it.home}, left ${it.left}`);
                if (it.steps <= at) break; // the first was done by then
            }
        }
    }
    assert(starts > 600, `${starts} starts`);
});

test('sync: a song of the next one\'s own comes down once another account\'s copy of it, stuck here for want of room, is out of the way', async () => {
    const { bens, mac, ben, signsIn } = await threeSongs();
    await bens.api.projects.save('p1', projectBody(project('p1', { title: 'His, the same id' }), 'x'));
    mac.db.refuses = (store, key) => key.startsWith('awaySound:ann:p1:');
    await signsIn('ben', ben);
    assert(bens.projects.get('p1').version === (await mac.db.get('projects', 'p1')).version, 'the same version, as two people\'s copies can have');
    for (let i = 0; i < 2; i++) await ben.run();
    assert((await mac.db.get('projects', 'p1')).awayFor?.account === 'ann', 'hers is stuck');
    mac.db.refuses = null;
    for (let i = 0; i < 2; i++) await ben.run();
    const now = await mac.db.get('projects', 'p1');
    assert(now?.title === 'His, the same id' && now.accountId === 'ben' && !now.awayFor, JSON.stringify(now));
    assert(songsAway(await mac.db.keys('meta'), 'ben') === 2, 'and hers is put away');
});

test('sync: where there was no room to write down who signed in, the one before is still said to be the last: the songs move in all the same', async () => {
    const { bens, mac, signsIn } = await threeSongs();
    const ben = sync(bens, mac, { me: () => 'ben', lastHere: () => 'ann' });
    await signsIn('ben', { moveIn: (who) => ben.moveIn(who, null, 'ann') });
    assert((await mac.db.get('meta', 'owner')) === 'ben' && !(await mac.db.all('projects')).length, `the device is ${await mac.db.get('meta', 'owner')}'s`);
    const late = sync(bens, mac, { me: () => 'ben', lastHere: () => 'cleo' });
    await mac.db.put('meta', 'cleo', 'owner');
    await late.moveIn('ben', null, 'ben');
    assert((await mac.db.get('meta', 'owner')) === 'cleo', 'someone who signed in since is asked about as ever');
});

test('sync: with nothing put away and nothing new, a run reads the songs once', async () => {
    const { account, mac, first } = await threeSongs();
    account.limits.offline = false; // so that it asks what's new, too
    for (let i = 0; i < 3; i++) await first.run();
    const { all } = mac.db;
    let read = 0;
    mac.db.all = (store) => {
        if (store === 'projects') read++;
        return all(store);
    };
    await first.run();
    assert(read === 1 && !first.state.offline && !first.state.pending, `read ${read} times`);
});

test('sync: a song there\'s no room for is tried with one sound at each run, not all of them', async () => {
    const { mac, first, ben, signsIn } = await threeSongs();
    await signsIn('ben', ben);
    mac.db.refuses = (store) => store === 'audio';
    await signsIn('ann', first);
    const [{ get }, sounds] = [mac.db, []];
    mac.db.get = (store, key) => {
        if (String(key).startsWith('awaySound:')) sounds.push(key);
        return get(store, key);
    };
    await first.run();
    mac.db.get = get;
    assert(sounds.length === 2, `two songs, a sound each: ${sounds}`);
    assert(songsWaiting(await mac.db.keys('meta'), 'ann', await mac.db.all('projects')) === 2 && songsAway(await mac.db.keys('meta'), 'ann', await mac.db.all('projects')) === 0, 'said to be hers, and waiting');
});

test('sync: a part deleted in an old tab while its song was on its way out leaves no sound behind', async () => {
    const { mac, first, ben, signsIn } = await threeSongs();
    mac.db.refuses = (store, key) => key === 'awaySound:ann:p1:t1';
    await signsIn('ben', ben);
    await mac.db.remove('parts', 'a1');
    mac.db.refuses = null;
    await ben.run();
    await signsIn('ann', first);
    assert(![...mac.stores.meta.keys()].some((key) => String(key).startsWith('away')), `left: ${[...mac.stores.meta.keys()]}`);
});

test('sync: a take sung in an old tab in a song that\'s put away, with no row of the song after it: back with it, the later one plays, and none is lost', async () => {
    const { account, mac, first, ben, signsIn } = await threeSongs();
    const [a1, c1] = [await mac.db.get('parts', 'a1'), await mac.db.get('parts', 'c1')]; // as her old tab has them
    const before = levels(mac).filter((level) => level !== 0.875); // p3's is safe in her account
    await signsIn('ben', ben);
    assert(!(await mac.db.get('projects', 'p1')) && !(await mac.db.get('parts', 'a1')), 'put away');
    // Sung over, a part of its own that's new, and a level alone, with no sound of it.
    await mac.db.put('parts', { ...a1, takeId: 'late' });
    await mac.db.putAudio('a1', tone(0.75));
    await mac.db.put('parts', part('new', 'p1', { takeId: 'late-2' }));
    await mac.db.putAudio('new', tone(0.1875));
    await mac.db.put('parts', { ...c1, volume: 0.5 });
    await ben.run();
    await signsIn('ann', first);
    const sung = await mac.db.get('parts', 'a1');
    assert(String(levels(mac)) === String([...before, 0.75, 0.1875].sort()), `sounds: ${levels(mac)}, before ${before}`);
    assert(sung.takeId === 'late' && (await mac.db.getAudio('a1'))[0] === 0.75, `plays: ${sung.takeId}`);
    for (const { takeId } of sung.keptTakes) assert(await mac.db.getAudio(`take:${takeId}`), `no sound of ${takeId}`);
    assert(sung.keptTakes.some(({ takeId }) => takeId === a1.takeId) && (await mac.db.getAudio(`take:${a1.takeId}`))[0] === 0.375, `earlier: ${sung.keptTakes.map((kept) => kept.takeId)}`);
    const other = await mac.db.get('parts', 'c1');
    assert(other.takeId === c1.takeId && other.volume === 0.5 && (await mac.db.getAudio('c1'))[0] === 0.625, `the other song: ${JSON.stringify(other)}`);
    assert(![...mac.stores.meta.keys()].some((key) => String(key).startsWith('away')), 'left put away');
    // And both go up.
    account.limits.offline = false;
    for (let i = 0; i < 3; i++) await first.run();
    assert(account.parts.get('a1').currentTakeId === (await mac.db.get('parts', 'a1')).takeId && account.parts.has('new'), 'in her account');
});

test('sync: in a friend\'s song both sing in, a part the last one\'s old tab saved with no row of the song is theirs again, never in the copy of the one who is back', async () => {
    const { account, bens, mac, ann, ben, singOn, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    account.limits.offline = bens.limits.offline = true;
    // Cat's song: Ann sings a1, which hasn't gone up, and b1 is Ben's, as her copy has it.
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), accountId: null, shared: { role: 'singer', owner: { id: 'cat', name: 'Cat' } } });
    await singOn(mac, first, 'a1', 't3', 0.375);
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), createdBy: { id: 'ann', name: 'Ann' } });
    const his = part('b1', 'p1', { takeId: 't9', syncedTakeId: 't9', frames: 4800, createdBy: { id: 'ben', name: 'Ben' } });
    await mac.db.put('parts', his);
    const hisSound = 0.625;
    await mac.db.putAudio('b1', new Float32Array(4800).fill(hisSound));
    await signsIn('ben', ben);
    assert(mac.stores.meta.has('away:ann:p1') && !(await mac.db.get('projects', 'p1')), 'put away');
    // Ben's old tab: b1 sung again, and a part of his that's new.
    await mac.db.put('parts', { ...his, takeId: 'late', syncedTakeId: null });
    await mac.db.putAudio('b1', new Float32Array(4800).fill(0.75));
    await mac.db.put('parts', part('new', 'p1', { takeId: 'late-2', createdBy: { id: 'ben', name: 'Ben' } }));
    await mac.db.putAudio('new', new Float32Array(4800).fill(0.1875));

    await signsIn('ann', first);
    assert((await mac.db.get('projects', 'p1'))?.shared && (await mac.db.getAudio('a1'))[0] === 0.375, 'hers is back, with her take');
    assert(!(await mac.db.get('parts', 'new')) && !(await mac.db.getAudio('new')), 'his new part is in her copy');
    assert((await mac.db.get('parts', 'b1')).takeId === his.takeId && (await mac.db.getAudio('b1'))?.[0] === hisSound, `his part as her copy had it: ${(await mac.db.get('parts', 'b1')).takeId}`);

    await signsIn('ben', ben);
    const [b1, late] = [await mac.db.get('parts', 'b1'), await mac.db.get('parts', 'new')];
    assert(b1?.takeId === 'late' && (await mac.db.getAudio('b1'))[0] === 0.75 && late && (await mac.db.getAudio('new'))[0] === 0.1875, `his: ${JSON.stringify([b1?.takeId, late?.takeId])}`);
    assert(!(await mac.db.get('parts', 'a1')), 'her part with his');
    await signsIn('ann', first);
    assert((await mac.db.get('parts', 'a1')).takeId === 't3' && (await mac.db.getAudio('a1'))[0] === 0.375 && !(await mac.db.get('parts', 'new')), 'hers once more');
});

// ---- Whose a take is, when a tab of whoever was here before is still open ---------------------------

const ANN = { id: 'ann', name: 'Ann' };
const BEN = { id: 'ben', name: 'Ben' };
const CAT = { id: 'cat', name: 'Cat' };
const inFriends = (owner, fields = {}) => project('p1', { version: 1, accountId: null, shared: { role: 'singer', owner }, ...fields });
/** A take sung in a tab of someone's who isn't the one here any more, as projects.js writes it. */
async function lateTake(device, s, id, by, level, takeId = `late-${id}`) {
    const had = await device.db.get('parts', id);
    const old = await device.db.getAudio(id);
    if (old) await device.db.putAudio(`take:${had.takeId}`, old);
    const keptTakes = old ? [{ takeId: had.takeId, synced: had.takeId === had.syncedTakeId, by: had.sungBy ?? null, frames: had.frames, sampleRate: 48000 }, ...(had.keptTakes ?? [])] : [];
    await device.db.put('parts', { ...had, takeId, frames: 4800, sungBy: by, keptTakes });
    await device.db.putAudio(id, tone(level));
    await s.enqueue('part', id, { projectId: had.projectId });
}
const saved = (id, by, fields = {}) => part(id, 'p1', { version: 1, takeId: `${id}-1`, syncedTakeId: `${id}-1`, frames: 4800, createdBy: by, ...fields });
/** A device with nothing on it but Cat's song (or whoever's), as `who` has it: a1 is Ann's, b1 is Ben's, o1 the owner's; all of it saved. */
async function theSong(who, song) {
    const two = await twoTabs();
    const { mac } = two;
    for (const store of ['projects', 'parts', 'audio', 'outbox']) mac.stores[store].clear();
    await mac.db.put('meta', who, 'owner');
    await mac.db.put('meta', true, `adopted:${who}`);
    await mac.db.put('projects', song);
    const owner = song.shared?.owner.id ?? song.accountId;
    let level = 0.0625;
    for (const [id, by] of [['a1', ANN], ['b1', BEN], ['o1', null]]) {
        if (by?.id === owner) continue; // (the owner's have no name on them)
        await mac.db.put('parts', saved(id, by));
        await mac.db.putAudio(id, tone(level));
        level += 0.0625;
    }
    return two;
}

test('sync: in a friend\'s song, what the last one sang in a tab still open is never deleted with the copy of the one here, and is theirs when they\'re back', async () => {
    for (const run of [true, false]) {
        const { mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
        const first = ann();
        cookie('ann');
        await lateTake(mac, first, 'b1', 'ben', 0.75);
        if (run) for (let i = 0; i < 2; i++) await first.run();
        await signsIn('ben', ben);
        const b1 = await mac.db.get('parts', 'b1');
        assert(b1?.takeId === 'late-b1' && (await mac.db.getAudio('b1'))?.[0] === 0.75, `run ${run}: his take: ${JSON.stringify(b1)}, ${levels(mac)}`);
        assert((await mac.db.get('projects', 'p1'))?.shared.owner.id === 'cat' && !(await mac.db.get('parts', 'a1')), `run ${run}: her part with his`);
        assert(!songsAway(await mac.db.keys('meta'), 'ben'), `run ${run}: hers was all saved`);
    }
});

test('sync: a friend\'s take, sung in a tab still open, never goes up as the owner\'s, and is the friend\'s when they\'re back', async () => {
    for (const run of [true, false]) {
        const { account, bens, mac, ann, ben, signsIn, cookie } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
        const first = ann();
        cookie('ann');
        bens.projects.set('p1', { ...account.projects.get('p1') }); // the fakes are one account each: he sings in it
        await lateTake(mac, first, 'b1', 'ben', 0.75);
        if (run) for (let i = 0; i < 2; i++) await first.run();
        assert(![...account.uploads.values()].some(({ samples }) => samples?.[0] === 0.75), 'in her account');
        await signsIn('ben', ben);
        const [song, b1] = [await mac.db.get('projects', 'p1'), await mac.db.get('parts', 'b1')];
        assert(song?.shared?.owner.id === 'ann' && !song.accountId, `run ${run}: her song, as a friend has it: ${JSON.stringify(song)}`);
        assert(b1?.takeId === 'late-b1' && (await mac.db.getAudio('b1'))?.[0] === 0.75, `run ${run}: his take: ${JSON.stringify(b1)}`);
        await ben.run();
        assert([...bens.uploads.values()].some(({ samples }) => samples?.[0] === 0.75), `run ${run}: it goes up as his`);
    }
});

test('sync: the owner\'s take, sung in a tab still open, is never deleted with the singer\'s copy, and is the owner\'s when they\'re back', async () => {
    // From before takes said who sang them, too; and just joined by an invite, when the song doesn't say yet whose it is.
    for (const [by, owner] of [['ann', ANN], [undefined, ANN], ['ann', { id: null, name: 'Ann' }]]) {
        for (const run of [true, false]) {
            const { account, mac, ann, ben, signsIn, cookie } = await theSong('ben', inFriends(owner));
            const first = ann();
            cookie('ben');
            await lateTake(mac, ben, 'o1', by, 0.75);
            if (run) for (let i = 0; i < 2; i++) await ben.run();
            await signsIn('ann', first);
            const [song, o1] = [await mac.db.get('projects', 'p1'), await mac.db.get('parts', 'o1')];
            assert(song && !song.shared && song.accountId === 'ann', `${by}, run ${run}: her own song: ${JSON.stringify(song)}`);
            assert(o1?.takeId === 'late-o1' && (await mac.db.getAudio('o1'))?.[0] === 0.75, `${by}, run ${run}: her take: ${JSON.stringify(o1)}`);
            await first.run();
            assert([...account.uploads.values()].some(({ samples }) => samples?.[0] === 0.75), `${by}, run ${run}: it goes up as hers`);
        }
    }
});

test('sync: a part sung in a friend\'s song with no one signed in is there and plays for the one whose copy it is as they sign in, also with someone else in between, and goes up as theirs', async () => {
    for (const between of [false, true]) {
        for (const noted of [true, false]) { // the change noted for the account, or lost (the page closed just then)
            const { account, bens, mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
            const first = ann({ name: () => 'Ann' });
            const guest = part('g1', 'p1', { takeId: 'sung', syncedTakeId: null, frames: 4800, sungBy: null });
            await mac.db.put('parts', guest);
            await mac.db.putAudio('g1', tone(0.75));
            if (noted) await first.enqueue('part', 'g1', { projectId: 'p1' });
            if (between) {
                await signsIn('ben', ben);
                await ben.run();
                assert(!(await mac.db.get('projects', 'p1')) && !bens.uploads.size && levels(mac).includes(0.75), 'with her copy, not his');
            }
            cookie('ann');
            await signsIn('ann', first);
            await first.run();
            const where = `between ${between}, noted ${noted}`;
            const g1 = await mac.db.get('parts', 'g1');
            assert(g1?.takeId === 'sung' && (await mac.db.getAudio('g1'))?.[0] === 0.75 && !(await mac.db.keys('meta')).some((key) => String(key).startsWith('away')), `${where}: ${JSON.stringify(g1)}, ${await mac.db.keys('meta')}`);
            assert(g1.createdBy?.id === 'ann' && g1.createdBy.name === 'Ann', `${where}: hers: ${JSON.stringify(g1.createdBy)}`);
            assert([...account.uploads.values()].some(({ samples }) => samples?.[0] === 0.75) && g1.syncedTakeId === 'sung', `${where}: it goes up`);
        }
    }
});

for (const [what, noted] of [['the owner\'s new part, from a tab still running the code from before takes said who sang them,', true], ['a part sung signed out before takes said who sang them', false]]) {
    test(`sync: ${what} stays in the friend's copy as it is, and never goes up under the friend's name`, async () => {
        const { account, bens, mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
        const { sungBy: _none, ...old } = part('old', 'p1', { takeId: 'sung', syncedTakeId: null, frames: 4800 });
        await mac.db.put('parts', old);
        await mac.db.putAudio('old', tone(0.75));
        const first = ann({ name: () => 'Ann' });
        cookie('ann');
        if (noted) await first.enqueue('part', 'old', { projectId: 'p1' });
        for (let i = 0; i < 2; i++) await first.run();
        await signsIn('ben', ben);
        await ben.run();
        await signsIn('ann', first);
        await first.run();
        const now = await mac.db.get('parts', 'old');
        assert(now?.takeId === 'sung' && !now.createdBy && !now.sungBy && (await mac.db.getAudio('old'))?.[0] === 0.75, `as it was: ${JSON.stringify(now)}, ${levels(mac)}`);
        const sent = [account, bens].flatMap(({ uploads, parts }) => [...uploads.values()].filter(({ samples }) => samples?.[0] === 0.75).length + Number(parts.has('old')));
        assert(String(sent) === '0,0', `sent: ${sent}`);
    });
}

test('sync: a part sung in a friend\'s song with no one signed in, and the account whose copy it is deleted before it\'s sent: it\'s no one\'s, as the rest, wherever it is', async () => {
    for (const away of [false, true]) {
        const { bens, mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
        const first = ann();
        cookie('ann');
        await mac.db.put('parts', part('g1', 'p1', { takeId: 'sung', syncedTakeId: null, frames: 4800, sungBy: null }));
        await mac.db.putAudio('g1', tone(0.75));
        if (away) await signsIn('ben', ben);
        await first.disown('ann');
        await signsIn('ben', ben);
        for (let i = 0; i < 3; i++) await ben.run();
        assert([...bens.uploads.values()].map(({ samples }) => samples?.[0]).join() === '0.75' && !bens.projects.has('p1'), `away ${away}: ${[...bens.projects.keys()]}; ${await mac.db.keys('meta')}`);
    }
});

test('sync: a friend\'s recording in a deleted account\'s song never goes up as the next one\'s, wherever the song is: it waits on the device for the friend, with the owner\'s own going on', async () => {
    for (const away of [false, true]) for (const over of [false, true]) { // `over`: the owner sang over the friend's part too
        const { bens, mac, ann, ben, signsIn, cookie } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
        const first = ann();
        cookie('ann');
        await mac.db.put('parts', saved('a1', null));
        await mac.db.putAudio('a1', tone(0.3125));
        await mac.db.put('parts', { ...(await mac.db.get('parts', 'b1')), createdBy: CAT }); // Cat's, all saved in Ann's account
        const cats = (await mac.db.getAudio('b1'))[0];
        await lateTake(mac, first, over ? 'b1' : 'a1', 'ann', 0.75);
        if (away) await signsIn('ben', ben);
        await first.disown('ann');
        await signsIn('ben', ben);
        for (let i = 0; i < 3; i++) await ben.run();
        const where = `away ${away}, over ${over}`;
        const sent = [...bens.uploads.values()].map(({ samples }) => samples?.[0]);
        assert(sent.includes(0.75) && !sent.includes(cats), `${where}: sent ${sent}`);
        const waits = [...mac.stores.meta].filter(([key]) => String(key).startsWith('awaySound:cat:p1:')).map(([, { sound }]) => sound[0]);
        assert(String(waits) === String(cats) && ![...mac.stores.audio.values()].some((sound) => sound[0] === cats), `${where}: Cat's waits: ${waits}, ${levels(mac)}`);
        const row = await mac.db.get('meta', 'away:cat:p1');
        assert(row?.project.shared?.owner.id === 'ann' && !row.project.accountId && String(row.parts.map(({ id }) => id)) === 'b1', `${where}: as a friend has it: ${JSON.stringify(row)}`);
        assert((await mac.db.all('parts')).every((one) => !one.createdBy), `${where}: no friend's name on what goes on`);
        assert(!(await mac.db.keys('meta')).some((key) => String(key).includes(':ann:')), `${where}: ${await mac.db.keys('meta')}`);
    }
});

test('sync: a deleted account\'s song that someone else has put away here too goes on under new ids, and theirs comes back as it was', async () => {
    const { bens, mac, ann, ben, signsIn, cookie } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const first = ann();
    cookie('ann');
    await mac.db.put('parts', saved('a1', null));
    await mac.db.putAudio('a1', tone(0.3125));
    await lateTake(mac, first, 'b1', 'ben', 0.5); // Ben's, in a tab of his: put away as the account goes
    await lateTake(mac, first, 'a1', 'ann', 0.75);
    await first.disown('ann');
    const songs = await mac.db.all('projects');
    assert(songs.length === 1 && songs[0].id !== 'p1' && !songs[0].accountId && !songs[0].awayFor, `new ids: ${JSON.stringify(songs)}`);
    const one = (await mac.db.allBy('parts', 'projectId', songs[0].id)).find(({ takeId }) => takeId === 'late-a1');
    assert(one && one.id !== 'a1' && (await mac.db.getAudio(one.id))?.[0] === 0.75, `its part: ${JSON.stringify(one)}`);
    await signsIn('ben', ben);
    const his = await mac.db.get('parts', 'b1');
    assert((await mac.db.get('projects', 'p1'))?.shared?.owner.id === 'ann' && (await mac.db.getAudio('b1'))?.[0] === 0.5 && his.projectId === 'p1', `Ben's: ${JSON.stringify(his)}`);
    await ben.run();
    assert(bens.projects.has(songs[0].id), 'and hers, no one\'s now, is his to keep');
});

test('sync: a take put back from a backup into a friend\'s song stays with whoever put it back, or with who signs in next, whoever\'s name is on the part', async () => {
    for (const signedIn of [true, false]) {
        const { mac, ann, ben, signsIn } = await theSong(signedIn ? 'ben' : 'ann', inFriends(CAT, { restored: !signedIn }));
        const back = saved('a1', ANN, { takeId: 'back', syncedTakeId: null });
        await mac.db.put('parts', sungHere(back, signedIn ? 'ben' : null));
        await mac.db.putAudio('a1', tone(0.75));
        await signsIn('ben', ben);
        for (let i = 0; i < 2; i++) await ben.run();
        await signsIn('ann', ann()); // the one whose name it is, in between
        assert(!(await mac.db.get('parts', 'a1')), `signed in ${signedIn}: not hers`);
        await signsIn('ben', ben);
        const a1 = await mac.db.get('parts', 'a1');
        assert(a1?.takeId === 'back' && (await mac.db.getAudio('a1'))?.[0] === 0.75 && !songsAway(await mac.db.keys('meta'), 'ben'), `signed in ${signedIn}: ${JSON.stringify(a1)}; ${await mac.db.keys('meta')}`);
        assert(!(await mac.db.get('projects', 'p1')).restored, 'said once');
    }
});

test('sync: a run still under way for someone who has signed out makes no song theirs any more', async () => {
    const { mac } = await twoTabs();
    let me = 'ben';
    await mac.db.put('meta', 'ben', 'owner');
    await mac.db.put('meta', true, 'adopted:ben');
    await mac.db.put('projects', project('p1', { accountId: null }));
    const { all } = mac.db;
    mac.db.all = async (store) => {
        const rows = await all(store);
        if (store === 'projects') me = 'ann'; // signs in just then
        return rows;
    };
    const his = sync(fakeAccount(), mac, { me: () => me });
    await his.run();
    assert(!(await mac.db.get('projects', 'p1')).accountId, `whose: ${(await mac.db.get('projects', 'p1')).accountId}`);
});

test('sync: a song put back from a backup of another account goes on without what a friend sang in it, which waits for the friend; back in its own account, or put back by the friend, it\'s all there', async () => {
    for (const [who, from, friend, all] of [['ben', 'ann', CAT, false], ['ben', true, CAT, true], ['ann', 'ann', CAT, true], ['ben', 'ann', BEN, true]]) for (const here of [true, false]) { // `here`: signed in as it was put back, or after
        const { account, bens, mac, ann, ben, signsIn } = await theSong(here ? who : 'cat', project('p1', { version: 1, restored: from }));
        const s = who === 'ann' ? ann() : ben;
        for (const store of ['parts', 'audio']) mac.stores[store].clear();
        for (const [id, by, level] of [['x1', null, 0.6875], ['b1', friend, 0.625]]) {
            await mac.db.put('parts', { ...friendNamed(saved(id, by)), syncedTakeId: null });
            await mac.db.putAudio(id, tone(level));
        }
        account.projects.delete('p1');
        await signsIn(who, s);
        for (let i = 0; i < 3; i++) await s.run();
        const where = `${who}'s, from ${from}, ${friend.name} in it, here ${here}`;
        const sent = [...(who === 'ann' ? account : bens).uploads.values()].map(({ samples }) => samples?.[0]).filter((level) => [0.6875, 0.625].includes(level)).sort();
        assert(String(sent) === (all ? '0.625,0.6875' : '0.6875'), `${where}: sent ${sent}`);
        const away = await mac.db.get('meta', 'away:cat:p1');
        const waits = (await mac.db.get('meta', 'awaySound:cat:p1:b1-1'))?.sound[0];
        assert(all ? !away : waits === 0.625 && away.project.shared.owner.id === from && !away.project.restored, `${where}: waits: ${JSON.stringify(away)}`);
        assert(!(await mac.db.all('projects')).some((song) => song.restored), `${where}: said once`);
    }
});

test('sync: a friend\'s song once put back from a backup, and marked so since: a take that says who sang it stays that one\'s, whoever signs in', async () => {
    const { mac, ann, ben, signsIn } = await theSong('ann', inFriends(CAT, { restored: true }));
    const first = ann();
    await lateTake(mac, first, 'a1', 'ann', 0.6875, 'newer');
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), keptTakes: [{ takeId: 'k1', synced: false, by: 'ann', frames: 4800 }, { takeId: 'k2', synced: false, by: null, frames: 4800 }] });
    await signsIn('ben', ben);
    await ben.run();
    await signsIn('ann', first);
    const a1 = await mac.db.get('parts', 'a1');
    assert(a1?.takeId === 'newer' && a1.sungBy === 'ann' && (await mac.db.getAudio('a1'))?.[0] === 0.6875, `hers: ${JSON.stringify(a1)}; ${await mac.db.keys('meta')}`);
    assert(a1.keptTakes.find(({ takeId }) => takeId === 'k1').by === 'ann' && a1.keptTakes.find(({ takeId }) => takeId === 'k2').by === 'ben', `the earlier ones: ${JSON.stringify(a1.keptTakes)}`);
});

test('sync: an account\'s deletion that broke off is finished with no one signed in, and its songs are the device\'s own again', async () => {
    const { mac, ann, ben, signsIn } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const first = ann();
    await lateTake(mac, first, 'o1', 'ann', 0.6875);
    await signsIn('ben', ben); // hers is put away
    mac.db.refuses = (store, key) => store === 'audio' && key !== 'cursor';
    await first.disown('ann').catch(() => {});
    assert(String(await mac.db.get('meta', 'gone')) === 'ann' && !(await listed(mac, null)).length, 'not free yet');
    mac.db.refuses = null;
    const { finishGone } = sync(fakeAccount(), mac, { me: () => null, signedIn: () => false });
    assert(String(await finishGone()) === 'ann' && (await listed(mac, null)).length === 1 && !(await mac.db.get('meta', 'gone')).length, `${await mac.db.keys('meta')}`);
    assert([...mac.stores.audio.values()].some((sound) => sound[0] === 0.6875), 'with what she sang');
    assert(!(await finishGone()).length, 'and no more');
});

test('sync: the songs a deleted account wrote are seen to with its deletion, and tried again if that breaks off', async () => {
    const { mac, signsIn, ben } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const asked = [];
    let full = true;
    const disownMine = async (was, its) => {
        asked.push([was, its]);
        if (full) throw new Error('No room');
    };
    await signsIn('ben', ben);
    const later = sync(fakeAccount(), mac, { me: () => null, signedIn: () => false, disownMine });
    await later.disown('ann');
    assert(String(await mac.db.get('meta', 'gone')) === 'ann', 'noted');
    full = false;
    await later.finishGone();
    assert(asked.join(' ') === 'ann,false ann,false' && !(await mac.db.get('meta', 'gone')).length, `the device is ben's by now: ${asked.join(' ')}`);
});

// ---- A deleted account's songs that were all saved: what's here is the last of them ---------------

/** No one signed in, on this device. */
const noOne = (mac, extra = {}) => sync(fakeAccount(), mac, { me: () => null, signedIn: () => false, ...extra });

test('sync: a deleted account\'s song that was all saved is never deleted: it\'s put away whole while anyone is signed in, and shows while no one is, every time', async () => {
    for (const again of [false, true]) for (const away of [false, true]) { // `again`: the same person, with a new account; `away`: put away as it was deleted, for a title that hadn't gone up
        const { bens, mac, ann, ben, signsIn } = await theSong('ann', project('p1', { version: 1, accountId: 'ann', readOnly: 'over_limit' }));
        const had = String(levels(mac));
        const first = ann();
        if (away) {
            await first.enqueue('project', 'p1');
            await signsIn('ben', ben);
        }
        await first.disown('ann');
        await first.disown('ann'); // as the app does (stores/cloud.js, accountDeleted)
        const [who, here] = again ? ['ann2', sync(bens, mac, { me: () => 'ann2' })] : ['ben', ben];
        const where = `again ${again}, away ${away}`;
        for (let i = 0; i < 3; i++) {
            if (i || !away) {
                const song = (await mac.db.all('projects'))[0];
                assert((await listed(mac, null)).length === 1 && song.accountId === DELETED && !song.readOnly && String([...mac.stores.audio.values()].map((sound) => sound[0]).sort()) === had, `${where}, ${i}: shown whole: ${JSON.stringify(song)}, ${levels(mac)}`);
                assert((await mac.db.allBy('parts', 'projectId', song.id)).some(({ createdBy }) => createdBy?.id === 'ben'), `${where}, ${i}: his part still says it's his`);
            }
            await signsIn(who, here);
            for (let j = 0; j < 2; j++) await here.run();
            const [keys, songs] = [await mac.db.keys('meta'), await mac.db.all('projects')];
            assert(!songs.length && String(levels(mac)) === had && songsDeleted(keys, songs) === 1 && songsAway(keys, who, songs) === 1, `${where}, ${i}: put away: ${keys}, ${levels(mac)}`);
            assert(!bens.projects.size && !bens.uploads.size, `${where}, ${i}: nothing of it goes up`);
            assert(!(await noOne(mac, { lastHere: () => who }).showDeleted()).length && !(await mac.db.all('projects')).length, `${where}, ${i}: not while someone is signed in in another tab`);
            assert((await noOne(mac).showDeleted()).length === 1, `${where}, ${i}: back`);
        }
    }
});

test('sync: a deleted account\'s saved song survives whatever it breaks off at: the deletion, its way out, with no room, and its way back', async () => {
    const start = async () => {
        const all = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
        return { ...all, had: String(levels(all.mac)) };
    };
    // The deletion.
    for (let at = 0; at < 8; at++) {
        const { mac, ann, ben, signsIn, had } = await start();
        let n = 0;
        mac.db.refuses = () => n++ >= at;
        await ann().disown('ann').catch(() => {});
        mac.db.refuses = null;
        if (at > 1) await noOne(mac).finishGone(); // with no room even to note it, no one knows of it
        await signsIn('ben', ben);
        await ben.run();
        if (at > 1) assert(String(levels(mac)) === had && !(await listed(mac, 'ben')).length, `deleting, ${at}: ${levels(mac)}, ${await mac.db.keys('meta')}`);
    }
    // Its way out: it stays, seen by no one, and goes as soon as there's room.
    for (const refuses of [(store, key) => key.startsWith('awaySound:'), (store, key) => key.startsWith('away:'), (store) => store === 'projects']) {
        const { bens, mac, ann, ben, signsIn, had } = await start();
        await ann().disown('ann');
        mac.db.refuses = refuses;
        await signsIn('ben', ben);
        await ben.run();
        assert(String(levels(mac)) === had && !(await listed(mac, 'ben')).length && !bens.projects.size, `no room: ${levels(mac)}`);
        mac.db.refuses = null;
        await ben.run();
        assert(String(levels(mac)) === had && !(await mac.db.all('projects')).length, `room again: ${levels(mac)}, ${await mac.db.keys('meta')}`);
    }
    // Its way back: someone signs in after so many steps.
    for (let at = 1; at < 9; at++) {
        const { mac, ann, ben, signsIn, had } = await start();
        await ann().disown('ann');
        await signsIn('ben', ben);
        let n = 0;
        await noOne(mac, { lastHere: () => (n++ < at ? null : 'ben') }).showDeleted();
        assert(String(levels(mac)) === had, `on its way back, ${at}: ${levels(mac)}`);
        if (at < 5) assert(!(await mac.db.all('projects')).some(({ awayFor }) => !awayFor), `it stopped, ${at}`);
        await ben.run();
        assert(String(levels(mac)) === had && !(await mac.db.all('projects')).length, `out again, ${at}: ${levels(mac)}, ${await mac.db.keys('meta')}`);
        await noOne(mac).showDeleted();
        assert(String([...mac.stores.audio.values()].map((sound) => sound[0]).sort()) === had && (await listed(mac, null)).length === 1, `back, ${at}: ${levels(mac)}`);
    }
});

test('sync: what a deleted account sang in a friend\'s song went with it: saved there, it waits here as a song of its own, and never sent, it goes on', async () => {
    for (const late of [false, true]) {
        const { bens, mac, ann, ben, signsIn } = await theSong('ann', inFriends(CAT));
        const first = ann();
        if (late) {
            await mac.db.put('parts', part('g1', 'p1', { takeId: 'sung', syncedTakeId: null, frames: 4800, sungBy: null }));
            await mac.db.putAudio('g1', tone(0.75));
        }
        await first.disown('ann');
        await signsIn('ben', ben);
        for (let i = 0; i < 3; i++) await ben.run();
        assert(String([...bens.uploads.values()].map(({ samples }) => samples?.[0])) === (late ? '0.75' : ''), `late ${late}: sent`);
        await noOne(mac).showDeleted();
        const hers = (await mac.db.all('projects')).filter(({ accountId }) => accountId === DELETED);
        assert(hers.length === 1 && !hers[0].shared, `late ${late}: ${JSON.stringify(hers)}, ${await mac.db.keys('meta')}`);
        const [one, ...more] = await mac.db.allBy('parts', 'projectId', hers[0].id);
        assert(!more.length && (await mac.db.getAudio(one.id))?.[0] === 0.0625, `late ${late}: ${JSON.stringify(one)}, ${levels(mac)}`);
    }
});

test('sync: an earlier take that was saved in a deleted account isn\'t saved in the next one: it stays on the device for them as someone else signs in', async () => {
    const { bens, mac, ann, ben, signsIn } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const first = ann();
    const earlier = (await mac.db.getAudio('o1'))[0];
    await lateTake(mac, first, 'o1', 'ann', 0.75);
    await first.disown('ann');
    await signsIn('ben', ben);
    for (let i = 0; i < 3; i++) await ben.run();
    assert([...bens.uploads.values()].some(({ samples }) => samples?.[0] === 0.75) && !(await mac.db.all('outbox')).length, 'the one that plays is his');
    await signsIn('cat', sync(fakeAccount(), mac, { me: () => 'cat' }));
    assert(levels(mac).includes(earlier), `gone: ${levels(mac)}`);
    await signsIn('ben', ben);
    const o1 = (await mac.db.all('parts')).find(({ keptTakes }) => keptTakes?.length);
    assert((await mac.db.getAudio(`take:${o1?.keptTakes[0].takeId}`))?.[0] === earlier, `his again: ${JSON.stringify(o1)}`);
});

test('sync: what a friend sang in a song that\'s gone with its account, or that its owner has no more, stays on the device for them, however often others sign in', async () => {
    const others = (mac) => sync(fakeAccount(), mac, { me: () => 'cat' });
    for (const how of ['put away as the account went', 'put away before', 'gone', 'removed']) {
        const { mac, ann, ben, signsIn } = how.startsWith('put') ? await theSong('ann', project('p1', { version: 1, accountId: 'ann' })) : await theSong('ben', inFriends(CAT, { shared: { role: 'singer', owner: CAT, removed: how } }));
        const his = (await mac.db.getAudio('b1'))[0];
        if (how === 'put away as the account went') {
            const first = ann();
            await lateTake(mac, first, 'o1', 'ann', 0.75);
            await first.disown('ann');
        } else if (how === 'put away before') {
            const b1 = await mac.db.get('parts', 'b1');
            for (const store of ['projects', 'parts', 'audio']) mac.stores[store].clear();
            await mac.db.put('meta', { project: project('p1', { version: 1, shared: { role: 'singer', owner: { id: 'ann', name: 'Ann' } } }), parts: [b1], outbox: [] }, 'away:ben:p1');
            await mac.db.put('meta', { part: 'b1', kept: null, sound: tone(his) }, 'awaySound:ben:p1:b1-1');
            await ann().disown('ann');
        }
        for (let i = 0; i < 2; i++) {
            await signsIn('ben', ben);
            if (i || how.startsWith('put')) assert((await mac.db.get('projects', 'p1'))?.shared.removed === 'gone' && (await mac.db.getAudio('b1'))?.[0] === his, `${how}, ${i}: his: ${levels(mac)}`);
            await signsIn('cat', others(mac));
            assert(levels(mac).includes(his) === (how !== 'removed') && !(await listed(mac, 'cat')).includes('p1'), `${how}, ${i}: as he leaves: ${levels(mac)}`); // taken out of it, the owner still has it
            if (how === 'removed') break;
        }
    }
});

test('sync: a deleted account\'s song on its way back under new ids, broken off there, shows once that\'s gone on with, whatever became of the other one', async () => {
    const { mac, ann, ben, signsIn } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const had = String(levels(mac));
    await ann().disown('ann');
    await signsIn('ben', ben);
    await mac.db.put('projects', project('p1', { version: 0, accountId: 'ben', title: 'His' }));
    mac.db.refuses = (store) => store === 'projects';
    await noOne(mac).showDeleted();
    assert((await mac.db.get('meta', `away:${DELETED}:p1`)).freed, 'broken off once its new ids were noted');
    mac.db.refuses = null;
    await mac.db.remove('projects', 'p1');
    await noOne(mac).showDeleted();
    const songs = await mac.db.all('projects');
    assert(songs.length === 1 && songs[0].accountId === DELETED && String([...mac.stores.audio.values()].map((sound) => sound[0]).sort()) === had, `${JSON.stringify(songs)}, ${await mac.db.keys('meta')}`);
});

test('sync: a lesson\'s own song stays on the device when the account is deleted, and as someone else signs in', async () => {
    for (const accountId of [null, 'ann']) {
        const { mac, ann, ben, signsIn } = await theSong('ann', project('p1', { version: 0, accountId, course: { lessonId: 'l1' } }));
        const had = String(levels(mac));
        await ann().disown('ann');
        await signsIn('ben', ben);
        await ben.run();
        assert((await mac.db.get('projects', 'p1')) && String(levels(mac)) === had, `${accountId}: ${levels(mac)}`);
    }
});

test('sync: someone\'s own copy of a song under the same id is never mixed up with a deleted account\'s that waits', async () => {
    const { mac, ann, ben, signsIn } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const had = levels(mac);
    await ann().disown('ann');
    await signsIn('ben', ben);
    await mac.db.put('projects', project('p1', { version: 0, accountId: 'ben', title: 'His' })); // from a backup
    await mac.db.put('parts', part('o1', 'p1', { takeId: 'his', frames: 4800 }));
    await mac.db.putAudio('o1', tone(0.875));
    await noOne(mac).showDeleted();
    const songs = await mac.db.all('projects');
    assert(songs.length === 2 && songs.find(({ id }) => id === 'p1').accountId === 'ben' && songs.find(({ id }) => id !== 'p1').accountId === DELETED, JSON.stringify(songs));
    assert((await mac.db.getAudio('o1'))[0] === 0.875 && String(levels(mac)) === String([...had, 0.875].sort()), `${levels(mac)}`);
});

test('sync: a friend\'s saved part put away never takes the place of a take of theirs that waits there unsent', async () => {
    for (const away of [false, true]) {
        const { mac, ann, ben, signsIn } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
        const first = ann();
        await lateTake(mac, first, 'b1', 'ben', 0.6875, 'his-new');
        await first.othersOut('ann', 'p1'); // his unsent take is put away, and the account's comes down again
        await mac.db.put('parts', saved('b1', BEN));
        await mac.db.putAudio('b1', tone(0.0625));
        await lateTake(mac, first, 'o1', 'ann', 0.8125);
        if (away) await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), awayFor: { account: 'ann', outbox: [] } });
        await first.disown('ann');
        await signsIn('ben', ben);
        const b1 = await mac.db.get('parts', 'b1');
        assert(b1?.takeId === 'his-new' && (await mac.db.getAudio('b1'))?.[0] === 0.6875, `away ${away}: his new one plays: ${JSON.stringify(b1)}`);
        assert(b1.keptTakes.some(({ takeId }) => takeId === 'b1-1') && (await mac.db.getAudio('take:b1-1'))?.[0] === 0.0625, `away ${away}: with the saved one among the earlier`);
    }
});

test('sync: a guest\'s part put back from a backup into a friend\'s song goes up as theirs who put it back, or who signs in next; one from before takes said who sang them doesn\'t', async () => {
    for (const here of [true, false]) for (const old of [false, true]) {
        const { account, mac, ann, signsIn, cookie } = await theSong(here ? 'ann' : 'ben', inFriends(CAT, { restored: !here }));
        const { sungBy: _none, ...bare } = part('g1', 'p1', { takeId: 'sung', syncedTakeId: null, frames: 4800 });
        const back = putBackIn(inFriends(CAT), old ? bare : { ...bare, sungBy: null }, here ? { id: 'ann', name: 'Ann' } : null);
        await mac.db.put('parts', back);
        await mac.db.putAudio('g1', tone(0.6875));
        const s = ann({ name: () => 'Ann' });
        cookie('ann');
        await signsIn('ann', s);
        for (let i = 0; i < 2; i++) await s.run();
        const sent = [...account.uploads.values()].some(({ samples }) => samples?.[0] === 0.6875);
        const g1 = await mac.db.get('parts', 'g1');
        assert(sent === !old && (g1?.createdBy?.name === 'Ann') === !old && g1.takeId === 'sung', `here ${here}, old ${old}: sent ${sent}, ${JSON.stringify(g1)}`);
    }
});

test('sync: what someone sang over a friend\'s part, put back from their own older backup that says nothing of whose it is, stays theirs', async () => {
    for (const here of [true, false]) for (const has of [true, false]) { // `has`: the account still has the song
        const { account, mac, ann, signsIn } = await theSong(here ? 'ann' : 'cat', project('p1', { version: 1, restored: true }));
        for (const store of ['parts', 'audio']) mac.stores[store].clear();
        const { sungBy: _none, ...old } = saved('b1', BEN);
        await mac.db.put('parts', { ...friendNamed(old), syncedTakeId: null });
        await mac.db.putAudio('b1', tone(0.6875));
        if (!has) account.projects.delete('p1'); // then it goes up as a new one, under new ids
        const s = ann();
        await signsIn('ann', s);
        for (let i = 0; i < 3; i++) await s.run();
        const where = `here ${here}, has ${has}`;
        assert(!(await mac.db.keys('meta')).some((key) => String(key).startsWith('away')), `${where}: ${await mac.db.keys('meta')}`);
        const plays = [];
        for (const one of await mac.db.all('parts')) if ((await mac.db.getAudio(one.id))?.[0] === 0.6875) plays.push(one.projectId);
        assert(plays.length === 1 && (await mac.db.get('projects', plays[0]))?.accountId === 'ann' && [...account.uploads.values()].some(({ samples }) => samples?.[0] === 0.6875), `${where}: plays in ${plays}; ${levels(mac)}`);
    }
});

test('sync: with no room to put a friend\'s part of a restored song away, everything else syncs; that song follows once there\'s room, without the friend\'s part', async () => {
    for (const here of [true, false]) {
        const { bens, mac, ben, signsIn } = await theSong(here ? 'ben' : 'cat', project('p1', { version: 1, restored: 'ann' }));
        for (const store of ['parts', 'audio']) mac.stores[store].clear();
        for (const [id, by, level] of [['x1', null, 0.6875], ['c1', CAT, 0.625]]) {
            await mac.db.put('parts', { ...friendNamed(saved(id, by)), syncedTakeId: null });
            await mac.db.putAudio(id, tone(level));
        }
        await mac.db.put('projects', project('new'));
        const sent = () => String([...bens.uploads.values()].map(({ samples }) => samples?.[0]).filter((level) => [0.6875, 0.625].includes(level)));
        mac.db.refuses = (store, key) => store === 'meta' && key.startsWith('awaySound:');
        await signsIn('ben', ben);
        await ben.enqueue('project', 'new');
        await ben.enqueue('project', 'p1'); // changed here meanwhile
        await ben.enqueue('part', 'c1', { projectId: 'p1' });
        for (let i = 0; i < 2; i++) await ben.run();
        assert(bens.projects.has('new') && !bens.projects.has('p1') && !sent(), `here ${here}: ${[...bens.projects.keys()]}, sent ${sent()}`);
        assert(levels(mac).includes(0.625) && levels(mac).includes(0.6875) && (await mac.db.get('projects', 'p1')).restored === 'ann', `here ${here}: all still here`);
        mac.db.refuses = null;
        for (let i = 0; i < 3; i++) await ben.run();
        assert(bens.projects.size === 2 && sent() === '0.6875', `here ${here}: then ${[...bens.projects.keys()]}, sent ${sent()}`);
        assert((await mac.db.get('meta', 'awaySound:cat:p1:c1-1'))?.sound[0] === 0.625 && !(await mac.db.get('parts', 'c1')), `here ${here}: hers waits for her`);
    }
});

test('sync: a restored song the account never had, held back once for lack of room, goes up in the same visit once there\'s room', async () => {
    const { bens, mac, ben, signsIn } = await theSong('cat', project('p1', { version: 0, restored: 'ann' }));
    for (const store of ['projects', 'parts', 'audio']) mac.stores[store].clear();
    await signsIn('ben', ben);
    await ben.run(); // the visit's look for what was never sent is over
    await mac.db.put('projects', project('p1', { version: 0, restored: 'ann' }));
    for (const [id, by, level] of [['x1', null, 0.6875], ['c1', CAT, 0.625]]) {
        await mac.db.put('parts', { ...friendNamed(saved(id, by, { version: 0 })), syncedTakeId: null });
        await mac.db.putAudio(id, tone(level));
    }
    mac.db.refuses = (store, key) => store === 'meta' && key.startsWith('awaySound:');
    await ben.run();
    assert(!bens.projects.size && (await mac.db.get('projects', 'p1')).restored === 'ann', 'held back');
    mac.db.refuses = null;
    for (let i = 0; i < 2; i++) await ben.run();
    assert(bens.projects.has('p1') && String([...bens.uploads.values()].map(({ samples }) => samples?.[0])) === '0.6875', `${[...bens.projects.keys()]}, ${await mac.db.keys('outbox')}`);
});

test('sync: a restored song held back for lack of room is whose it was put back for, with what they sing in it since: it never goes to the next one', async () => {
    for (const here of [true, false]) for (const version of [0, 1]) { // `here`: signed in as it was put back (backup.js notes it), or after
        const { account, bens, mac, ann, ben, signsIn } = await theSong(here ? 'ben' : 'cat', project('p1', { version, restored: 'dan', ...(here ? { accountId: 'ben' } : {}) }));
        for (const store of ['parts', 'audio']) mac.stores[store].clear();
        for (const has of [account.projects, account.parts, account.uploads]) has.clear();
        for (const [id, by, level] of [['x1', null, 0.6875], ['c1', CAT, 0.625]]) {
            await mac.db.put('parts', { ...friendNamed(saved(id, by)), syncedTakeId: null });
            await mac.db.putAudio(id, tone(level));
        }
        mac.db.refuses = (store, key) => store === 'meta' && key.startsWith('awaySound:');
        await signsIn('ben', ben);
        await ben.run();
        const { id: x1, projectId } = (await mac.db.all('parts')).find(({ createdBy }) => !createdBy); // a song the account doesn't know has new ids by now
        await lateTake(mac, ben, x1, 'ben', 0.59375, 'since');
        assert(projectId === 'p1', `here ${here}, version ${version}: it keeps its id while it waits`);
        mac.db.refuses = null;
        const hers = ann();
        await signsIn('ann', hers);
        for (let i = 0; i < 2; i++) await hers.run();
        const where = `here ${here}, version ${version}`;
        const hasOf = (one, levels) => [...one.uploads.values()].map(({ samples }) => samples?.[0]).filter((level) => levels.includes(level));
        assert(!hasOf(account, [0.6875, 0.625, 0.59375]).length && !(await listed(mac, 'ann')).includes(projectId), `${where}: not the next one's: ${await listed(mac, 'ann')}, ${hasOf(account, [0.6875, 0.625, 0.59375])}`);
        await signsIn('ben', ben);
        for (let i = 0; i < 3; i++) await ben.run();
        assert(String(hasOf(bens, [0.6875, 0.625, 0.59375])) === '0.59375' && levels(mac).includes(0.6875), `${where}: his again: ${hasOf(bens, [0.6875, 0.625, 0.59375])}; ${levels(mac)}`);
        assert([...mac.stores.meta].some(([key, row]) => String(key).startsWith('awaySound:cat:') && row.sound[0] === 0.625), `${where}: and hers waits for her: ${await mac.db.keys('meta')}`);
    }
});

test('sync: a restored song with nothing in it that says it was never sent is put away, not deleted, when someone else signs in before a run has seen to it', async () => {
    const { mac, ann, ben, signsIn } = await theSong('ben', project('p1', { version: 1, restored: 'dan', accountId: 'ben' }));
    const had = levels(mac);
    await signsIn('ann', ann());
    assert(!(await mac.db.get('projects', 'p1')) && String(levels(mac)) === String(had), `put away whole: ${levels(mac)}`);
    await signsIn('ben', ben);
    assert((await mac.db.get('projects', 'p1'))?.accountId === 'ben', 'his again');
});

test('sync: an earlier take over a friend\'s part that says it\'s the owner\'s goes on with the song from a backup; the friend\'s waits for the friend', async () => {
    const { mac, ben, signsIn } = await theSong('ben', project('p1', { version: 1, restored: 'ann' }));
    for (const store of ['parts', 'audio']) mac.stores[store].clear();
    const keptTakes = [{ takeId: 'hers', synced: true, by: 'ann', frames: 4800 }, { takeId: 'cats', synced: false, by: 'cat', frames: 4800 }];
    await mac.db.put('parts', { ...friendNamed(saved('c1', CAT, { sungBy: 'ann', keptTakes })), syncedTakeId: null });
    for (const [key, level] of [['c1', 0.6875], ['take:hers', 0.625], ['take:cats', 0.59375]]) await mac.db.putAudio(key, tone(level));
    await signsIn('ben', ben);
    const c1 = await mac.db.get('parts', 'c1');
    assert(c1?.takeId === 'c1-1' && String(c1.keptTakes.map(({ takeId, by }) => [takeId, by])) === 'hers,', `goes on: ${JSON.stringify(c1)}`);
    assert((await mac.db.get('meta', 'awaySound:cat:p1:cats'))?.sound[0] === 0.59375 && !(await mac.db.get('meta', 'awaySound:cat:p1:hers')), `waits: ${await mac.db.keys('meta')}`);
});

test('sync: a take sung in an older tab into a part whose own was still to come down goes up, and is never left behind as the song goes', async () => {
    for (const goes of [false, true]) {
        const { account, mac, ann, ben, signsIn, cookie } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
        const first = ann();
        cookie('ann');
        account.parts.set('b1', { ...account.parts.get('a1'), id: 'b1', version: 1 });
        await mac.db.put('parts', saved('b1', BEN, { takeId: 'hers', sungBy: null, comes: true })); // as an older tab writes it: with what it doesn't know of
        await mac.db.putAudio('b1', tone(0.75));
        await first.enqueue('part', 'b1', { projectId: 'p1' });
        if (goes) {
            await signsIn('ben', ben);
            assert(![...mac.stores.audio.values()].some((sound) => sound[0] === 0.75) && levels(mac).includes(0.75), `out with the song: ${levels(mac)}`);
            await signsIn('ann', first);
        }
        for (let i = 0; i < 2; i++) await first.run();
        assert([...account.uploads.values()].some(({ samples }) => samples?.[0] === 0.75) && (await mac.db.get('parts', 'b1')).syncedTakeId === 'hers', `goes ${goes}: ${JSON.stringify(await mac.db.get('parts', 'b1'))}`);
    }
});

test('sync: what an owner sings over a friend\'s part of their own song stays the owner\'s; what the friend sang over that goes to the friend, and the owner\'s stays', async () => {
    const { account, mac, ann, ben, signsIn, cookie } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const first = ann();
    cookie('ann');
    account.limits.offline = true;
    await lateTake(mac, first, 'b1', 'ann', 0.75, 'hers');
    await signsIn('ben', ben);
    assert(!(await mac.db.get('projects', 'p1')) && mac.stores.meta.has('away:ann:p1') && !mac.stores.meta.has('away:ben:p1'), 'hers, put away as hers');
    await signsIn('ann', first);
    assert((await mac.db.get('parts', 'b1')).takeId === 'hers' && (await mac.db.getAudio('b1'))[0] === 0.75, 'hers is back');
    await lateTake(mac, first, 'b1', 'ben', 0.875, 'his');
    await signsIn('ben', ben);
    assert((await mac.db.get('parts', 'b1')).takeId === 'his' && (await mac.db.getAudio('b1'))[0] === 0.875 && !(await mac.db.get('parts', 'b1')).keptTakes.some((kept) => kept.takeId === 'hers'), 'his alone');
    await signsIn('ann', first);
    const b1 = await mac.db.get('parts', 'b1');
    assert(b1.keptTakes.some((kept) => kept.takeId === 'hers') && (await mac.db.getAudio('take:hers'))?.[0] === 0.75 && b1.takeId !== 'his', `hers among the earlier ones: ${JSON.stringify(b1)}`);
});

test('sync: an owner who sings over what a friend sang in a tab still open: the owner\'s goes up, and the friend\'s goes to the friend', async () => {
    const { account, mac, ann, ben, signsIn, cookie } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const first = ann();
    cookie('ann');
    account.parts.set('b1', { ...account.parts.get('a1'), id: 'b1', version: 1 });
    await lateTake(mac, first, 'b1', 'ben', 0.875, 'his');
    await lateTake(mac, first, 'b1', 'ann', 0.75, 'hers');
    for (let i = 0; i < 2; i++) await first.run();
    const up = [...account.uploads.values()].map(({ samples }) => samples?.[0]);
    assert(up.includes(0.75) && !up.includes(0.875), `${up}`);
    assert((await mac.db.get('parts', 'b1')).syncedTakeId === 'hers', JSON.stringify(await mac.db.get('parts', 'b1')));
    await signsIn('ben', ben);
    const b1 = await mac.db.get('parts', 'b1');
    assert(b1?.keptTakes.some((kept) => kept.takeId === 'his') && (await mac.db.getAudio('take:his'))?.[0] === 0.875, `his: ${JSON.stringify(b1)}`);
});

test('sync: with no room for what someone else sang to go to them, nothing is deleted: it leaves with the song', async () => {
    const { mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
    const first = ann();
    cookie('ann');
    await lateTake(mac, first, 'b1', 'ben', 0.75);
    mac.db.refuses = (store, key) => store === 'meta' && key.startsWith('awaySound:');
    await signsIn('ben', ben);
    assert(levels(mac).includes(0.75), `${levels(mac)}`);
    assert(!(await listed(mac, 'ben')).length, 'seen by him before it\'s his');
    mac.db.refuses = null;
    await ben.run();
    await ben.run();
    assert((await mac.db.get('parts', 'b1'))?.takeId === 'late-b1' && (await mac.db.getAudio('b1'))?.[0] === 0.75, 'his once there\'s room');
});

test('sync: a friend\'s part with nothing unsent, saved again in a tab still open, isn\'t put away for a friend who may never come', async () => {
    const { mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
    const first = ann();
    cookie('ann');
    await lateTake(mac, first, 'a1', 'ann', 0.75, 'hers');
    await signsIn('ben', ben);
    await mac.db.put('parts', saved('b1', BEN, { volume: 0.5 }));
    await signsIn('ann', first);
    assert(!songsAway(await mac.db.keys('meta'), 'ann'), `${await mac.db.keys('meta')}`);
    assert((await mac.db.getAudio('b1')) && (await mac.db.getAudio('a1'))[0] === 0.75, 'her copy, whole');
});

test('sync: a song saved here again while its own were put away, with someone else\'s take in it: each has their own', async () => {
    const { mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
    const first = ann();
    cookie('ann');
    await lateTake(mac, first, 'a1', 'ann', 0.75, 'hers');
    await signsIn('ben', ben);
    // His old tab saves the song's row as well, and a take.
    await mac.db.put('projects', inFriends(CAT));
    await mac.db.put('parts', saved('b1', BEN, { takeId: 'his', sungBy: 'ben' }));
    await mac.db.putAudio('b1', tone(0.875));
    await first.takeBack('ann'); // as she's back: it was saved once his had left
    await mac.db.put('meta', 'ann', 'owner');
    assert((await mac.db.get('parts', 'a1')).takeId === 'hers' && (await mac.db.get('parts', 'b1'))?.takeId !== 'his', 'his is in hers');
    await signsIn('ben', ben);
    assert((await mac.db.get('parts', 'b1')).takeId === 'his' && (await mac.db.getAudio('b1'))[0] === 0.875 && !(await mac.db.get('parts', 'a1')), 'his');
});

test('sync: a deleted account\'s songs that were put away, or on their way, and what it sang in a friend\'s, are no one\'s and go into the next account, also broken off anywhere', async () => {
    for (let broken = 0, done = false; !done; broken++) {
        assert(broken < 60, 'without end');
        const { bens, mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
        const first = ann();
        cookie('ann');
        const { db } = mac;
        await lateTake(mac, first, 'a1', 'ann', 0.75, 'hers');
        // Two of her own: one put away, one half out of the way.
        await db.put('meta', { project: project('away', { version: 2, accountId: 'ann' }), parts: [part('x1', 'away', { version: 1, takeId: 'x', syncedTakeId: null, sungBy: 'ann' })], outbox: [] }, 'away:ann:away');
        await db.put('meta', { part: 'x1', kept: null, sound: tone(0.8125) }, 'awaySound:ann:away:x');
        await db.put('projects', project('half', { version: 2, accountId: 'ann', awayFor: { account: 'ann', outbox: [] } }));
        await db.put('parts', part('y1', 'half', { version: 1, takeId: 'y', syncedTakeId: null }));
        await db.put('meta', { part: 'y1', kept: null, sound: tone(0.875) }, 'awaySound:ann:half:y');
        const { together } = db;
        let steps = 0;
        db.together = (...args) => (++steps > broken ? Promise.reject(new Error('The page closed')) : together(...args));
        await first.disown('ann').catch(() => {});
        done = steps <= broken;
        db.together = together;
        for (const level of [0.75, 0.8125, 0.875]) assert(levels(mac).includes(level), `broken off at ${broken}: ${level} of ${levels(mac)}`);
        if (!done && !(await db.get('meta', 'gone'))?.length) continue; // not begun
        await signsIn('ben', ben);
        for (let i = 0; i < 4; i++) await ben.run();
        const up = [...bens.uploads.values()].map(({ samples }) => samples?.[0]).sort();
        assert(String(up) === '0.75,0.8125,0.875', `broken off at ${broken}: ${up}; ${await db.keys('meta')}`);
        const songs = await db.all('projects');
        assert(songs.length === 3 && songs.every((song) => song.accountId === 'ben' && !song.shared) && !bens.projects.has('p1'), `broken off at ${broken}: ${JSON.stringify(songs.map((song) => [song.id, song.accountId]))}`);
        assert((await db.all('parts')).length === 3, 'a friend\'s parts in his account');
    }
});

test('sync: an account deleted with a friend\'s take in its own song, sung in a tab still open: that\'s the friend\'s, never the next account\'s', async () => {
    const { mac, ann, ben, signsIn, cookie } = await theSong('ann', project('p1', { version: 1, accountId: 'ann' }));
    const first = ann();
    cookie('ann');
    await lateTake(mac, first, 'o1', 'ann', 0.75, 'hers');
    await lateTake(mac, first, 'b1', 'ben', 0.875, 'his');
    await first.disown('ann');
    const [song] = await mac.db.all('projects');
    assert(song.accountId === null && (await mac.db.all('parts')).some((one) => one.takeId === 'hers' && one.projectId === song.id) && !(await mac.db.all('parts')).some((one) => one.takeId === 'his'), 'hers is no one\'s, without his');
    assert((await mac.db.get('meta', 'away:ben:p1'))?.parts[0].takeId === 'his' && levels(mac).includes(0.875), 'his');
});

test('sync: an account deleted when someone else is here already, in the same friend\'s song: theirs stays as it is, and what the other sang goes in as a song of its own', async () => {
    const { bens, mac, ann, ben, signsIn, cookie } = await theSong('ann', inFriends(CAT));
    const first = ann();
    cookie('ann');
    await lateTake(mac, first, 'a1', 'ann', 0.75, 'hers');
    await signsIn('ben', ben);
    await mac.db.put('projects', inFriends(CAT));
    await mac.db.put('parts', saved('b1', BEN));
    await mac.db.putAudio('b1', tone(0.125));
    await first.disown('ann');
    for (let i = 0; i < 3; i++) await ben.run();
    assert((await mac.db.get('projects', 'p1')).shared.owner.id === 'cat' && (await mac.db.get('parts', 'b1')).takeId === 'b1-1' && !(await mac.db.get('parts', 'a1')), 'his copy');
    assert([...bens.uploads.values()].map(({ samples }) => samples?.[0]).join() === '0.75' && bens.projects.size === 1, `${[...bens.projects.keys()]}`);
});

// ---- What a song that comes back sends --------------------------------------------------------------

test('sync: a song that comes back asks nothing about what was changed elsewhere meanwhile, and a newer take from there plays', async () => {
    const { account, mac, phone, onPhone, ann, ben, singOn, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    await singOn(mac, first, 'b1', 't5', 0.5);
    await first.run();
    await onPhone.run();
    account.limits.offline = true;
    await singOn(mac, first, 'a1', 't3', 0.375);
    await signsIn('ben', ben);
    account.limits.offline = false;
    await singOn(phone, onPhone, 'b1', 't6', 0.75); // the bass, on another device of hers
    await phone.db.put('projects', { ...(await phone.db.get('projects', 'p1')), title: 'From the phone' });
    await onPhone.enqueue('project', 'p1');
    await onPhone.run();
    await signsIn('ann', first);
    for (let i = 0; i < 2; i++) await first.run();
    assert(!first.state.conflicts.length && !(await mac.db.get('meta', 'conflicts')).length, JSON.stringify(first.state.conflicts));
    assert(account.parts.get('b1').currentTakeId === 't6' && (await mac.db.getAudio('b1'))[0] === 0.75, `the bass: ${account.parts.get('b1').currentTakeId}`);
    assert(account.parts.get('a1').currentTakeId === 't3' && (await mac.db.get('projects', 'p1')).title === 'From the phone', 'the alto, and the title');
});

test('sync: a title, a level or an empty part made offline is there again with its account, and goes up', async () => {
    const { account, bens, mac, ann, ben, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    account.limits.offline = true;
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), title: 'Renamed on the train' });
    await first.enqueue('project', 'p1');
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), volume: 0.25 });
    await first.enqueue('part', 'a1', { projectId: 'p1' });
    await mac.db.put('parts', part('e1', 'p1', { name: 'To sing', frames: 0, takeId: null }));
    await first.enqueue('part', 'e1', { projectId: 'p1' });
    await signsIn('ben', ben);
    await ben.run();
    assert(!(await listed(mac, 'ben')).length && !bens.projects.size, 'among his');
    await signsIn('ann', first);
    account.limits.offline = false;
    for (let i = 0; i < 2; i++) await first.run();
    assert(account.projects.get('p1').title === 'Renamed on the train' && account.parts.get('a1').volume === 0.25 && account.parts.get('e1')?.name === 'To sing', `${account.projects.get('p1').title}, ${account.parts.get('a1').volume}`);
});

test('sync: a take in a friend\'s song, also one they were taken out of, isn\'t lost when the coming back is cut off just before the device is theirs', async () => {
    for (const removed of [undefined, 'removed']) {
        const { mac, ann, ben, signsIn } = await twoTabs();
        const first = ann();
        await first.run();
        const shared = { role: 'singer', owner: { id: 'cat', name: 'Cat' }, ...(removed ? { removed } : {}) };
        await mac.db.put('projects', project('f1', { version: 4, shared }));
        await mac.db.put('parts', part('mine', 'f1', { version: 2, takeId: 'm2', syncedTakeId: 'm1', createdBy: { id: 'ann', name: 'Ann' } }));
        await mac.db.putAudio('mine', tone(0.625));
        await signsIn('ben', ben);
        assert(!(await mac.db.get('projects', 'f1')) && songsAway(await mac.db.keys('meta'), 'ben') === 1, `${removed}: put away`);
        // Back, and the page closes before the device is said to be hers.
        const { put } = mac.db;
        mac.db.put = async (store, value, key) => {
            if (key === 'owner' && value === 'ann') throw new Error('The page closed');
            return put(store, value, key);
        };
        await signsIn('ann', first).catch(() => {});
        mac.db.put = put;
        assert(await mac.db.get('projects', 'f1'), 'it was back');
        await signsIn('ben', ben);
        assert(!(await mac.db.get('projects', 'f1')), 'among his');
        await signsIn('ann', first);
        assert((await mac.db.getAudio('mine'))?.[0] === 0.625 && (await mac.db.get('parts', 'mine')).takeId === 'm2', `${removed}: the take`);
    }
});

test('sync: a song that\'s all in its account leaves nothing behind, and one with an earlier take that never went up is put away', async () => {
    const { mac, ann, ben, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    const had = await mac.db.get('parts', 'a1');
    for (const synced of [true, false]) {
        await mac.db.put('projects', project('p7', { version: 1, accountId: 'ann' }));
        await mac.db.put('parts', { ...had, id: 'g1', projectId: 'p7', keptTakes: [{ takeId: 'old', synced, frames: 4800, sampleRate: 48000 }] });
        await mac.db.putAudio('g1', tone(0.25));
        await mac.db.putAudio('take:old', tone(0.875));
        await signsIn('ben', ben);
        assert(!mac.stores.audio.size && songsAway(await mac.db.keys('meta'), 'ben') === (synced ? 0 : 1), `${synced}: ${[...mac.stores.audio.keys()]}`);
        await signsIn('ann', first);
        assert(((await mac.db.getAudio('take:old'))?.[0] === 0.875) === !synced, `${synced}: the earlier take`);
    }
});

test('sync: a deleted account\'s read-only or unsaved song is as any other in the next one', async () => {
    const { bens, mac, ann, ben, signsIn } = await twoTabs();
    const first = ann();
    await first.run();
    await mac.db.put('projects', { ...(await mac.db.get('projects', 'p1')), readOnly: 'plan_limit' });
    await mac.db.put('parts', { ...(await mac.db.get('parts', 'a1')), takeId: 't3' });
    await mac.db.put('projects', project('over', { accountId: 'ann', notSaved: 'limit' }));
    await first.disown('ann');
    const [one, two] = [await mac.db.get('projects', 'p1'), await mac.db.get('projects', 'over')];
    assert(!one.readOnly && !two.notSaved && !one.accountId, JSON.stringify([one.readOnly, two.notSaved]));
    await signsIn('ben', ben);
    for (let i = 0; i < 2; i++) await ben.run();
    assert(bens.projects.has('p1') && bens.projects.has('over') && !(await mac.db.get('projects', 'p1')).readOnly, `${[...bens.projects.keys()]}`);
});

test('sync: a take is the account\'s only when the answer names it as saved', async () => {
    const account = fakeAccount();
    const device = fakeDevice();
    const { complete } = account.api.takes;
    const s = sync(account, device);
    await device.db.put('projects', project('p1'));
    await device.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
    await device.db.putAudio('a1', new Float32Array(4800).fill(0.1));
    await s.enqueue('project', 'p1');
    await s.enqueue('part', 'a1', { projectId: 'p1' });
    for (const status of ['uploading', undefined, 'some-new-one']) {
        account.api.takes.complete = async (id) => ({ data: { ...account.takes.get(id), status } });
        await s.run();
        const kept = await device.db.get('parts', 'a1');
        assert(kept.syncedTakeId !== 't1' && (await device.db.getAudio('a1')) && device.stores.outbox.size, `${status}: ${JSON.stringify(kept)}`);
    }
    account.api.takes.complete = complete;
    await s.run();
    assert((await device.db.get('parts', 'a1')).syncedTakeId === 't1' && !device.stores.outbox.size && account.takes.size === 1, 'saved, once');
});

/** Until `holds()`, asked again and again. */
const until = async (holds) => {
    for (const end = performance.now() + 5000; !(await holds()); await new Promise((resolve) => setTimeout(resolve, 10))) if (performance.now() > end) throw new Error('never came to be');
};

test('sync: a request that is never answered does not stop saving: the next run ends it, and asks again', async () => {
    const account = fakeAccount();
    const device = fakeDevice();
    const { save } = account.api.projects;
    let asked = 0;
    let late;
    account.api.projects.save = (id, body) => (++asked === 1 ? new Promise((resolve) => (late = async () => resolve(await save(id, body)))) : save(id, body));
    const s = sync(account, device, { still: 60 });
    await device.db.put('projects', project('p1'));
    await device.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
    await device.db.putAudio('a1', new Float32Array(4800));
    await s.adopt();
    const stuck = s.run();
    await new Promise((resolve) => setTimeout(resolve, 20));
    s.run(); // so soon, it's one run: nothing is asked twice
    assert(asked === 1, `asked ${asked} times`);
    await new Promise((resolve) => setTimeout(resolve, 80));
    await s.run();
    await stuck; // over, and quietly
    assert(asked >= 2 && account.projects.has('p1') && account.takes.get('t1')?.status === 'ready' && account.takes.size === 1, `asked ${asked}: ${[...account.projects.keys()]}`);
    const version = (await device.db.get('projects', 'p1')).version;
    await late();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert((await device.db.get('projects', 'p1')).version === version && !device.stores.outbox.size, 'the late answer writes nothing');
    assert((await device.db.getAudio('a1'))?.length === 4800, 'the recording is still on the device');
});

test('sync: an upload that hangs is not known to have arrived: the take stays, and goes up again as the same one', async () => {
    const account = fakeAccount();
    const device = fakeDevice();
    let sent = 0;
    const s = sync(account, device, {
        still: 60 - 60_004, // on top of it an upload has its 60 s and its size's time
        upload: async (url, { body }) => {
            if (++sent === 1) return new Promise(() => {});
            account.uploads.set(url.replace('upload://', ''), body);
            return { ok: true, status: 200 };
        },
    });
    await device.db.put('projects', project('p1'));
    await device.db.put('parts', part('a1', 'p1', { takeId: 't1' }));
    await device.db.putAudio('a1', new Float32Array(48));
    await s.adopt();
    const stuck = s.run();
    await until(() => sent === 1);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await s.run();
    await stuck;
    assert(sent === 2 && account.takes.get('t1')?.status === 'ready', `sent ${sent} times`);
    assert(account.takes.size === 1 && account.parts.get('a1').currentTakeId === 't1', `${account.takes.size} takes`);
    assert((await device.db.getAudio('a1'))?.length === 48 && !device.stores.outbox.size, 'on the device still, and nothing waits');
});

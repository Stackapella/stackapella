// A take is kept though its song is closed before the recording is all in: Stop, and away at once (js/stores/session.js, keepLeft). The recorder's end
// comes a round trip after Stop; here it's held back as long as a slow phone's. What's on the device is read back, and held against every piece the recorder sent.
import { all, get, getAudio, allBy, put, remove, useDatabase } from '/js/db.js';
import { closeMic, engine, unlock } from '/js/audio.js';
import { loadTemplate } from '/js/templates.js';
import { createProject, deleteProject, loadProjects, projects, savePart, startFromTemplate } from '/js/stores/projects.js';
import { account } from '/js/stores/account.js';
import { mockFetch } from '/js/api-mock.js';
import { useTransport } from '/js/api.js';
import { cloudChanged, syncNow } from '/js/stores/cloud.js';
import { closeSession, dropPart, dropRecording, finishRecording, holdRecording, keepTake, openSession, session, startRecording, storeTake, takeOf, togglePlay, tryTake, updatePart } from '/js/stores/session.js';
import { toasts } from '/js/components/ui.js';
import { t } from '/js/i18n.js';
import { assert, test } from './harness.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const HELD = 250; // ms the end of a take is held back

/** `body({ sing, sent })` with an empty device, a noise that never repeats in the mic's place, and the recorder's end held back. */
async function withRecorder(body) {
    useDatabase('stackapella-test-left');
    useTransport(() => Promise.reject(new TypeError('No line'))); // a song of someone signed in would sync
    await loadProjects();
    for (const p of [...projects.all]) await deleteProject(p.id);
    await unlock();
    engine.setLoopback(true);
    const noise = engine.ctx.createBuffer(1, engine.sampleRate * 20, engine.sampleRate);
    noise.getChannelData(0).forEach((_, i, all) => (all[i] = Math.random() * 0.2 - 0.1));
    const source = Object.assign(engine.ctx.createBufferSource(), { buffer: noise, loop: true });
    source.connect(engine.recorder);
    source.start();
    const heard = {};
    let atEnd = null;
    const real = engine.onRecorderMessage;
    engine.onRecorderMessage = function (message) {
        if (message.type === 'chunk') (heard[message.id] ??= []).push(message.data.slice());
        if (message.type === 'ended') {
            return void setTimeout(() => {
                real.call(this, message);
                atEnd?.();
                atEnd = null;
            }, HELD);
        }
        return real.call(this, message);
    };
    /** Records in the song that's open for about `seconds`: the recording's number. */
    async function sing(part, seconds = 0.8) {
        session.rerecordId = part?.id ?? null;
        await startRecording();
        const { id } = engine.capture;
        while (!heard[id]?.length) await wait(20);
        await wait(seconds * 1000);
        return id;
    }
    const sent = (id) => heard[id].flatMap((piece) => [...piece]);
    try {
        await body({ sing, sent, heard, onEnd: (then) => (atEnd = then) });
    } finally {
        delete engine.onRecorderMessage;
        source.stop();
        source.disconnect();
        await closeSession();
        engine.setLoopback(false);
        await syncNow(); // with nobody signed in: the run that was to come is called off
        useTransport(mockFetch);
        useDatabase('stackapella-test');
    }
}

/** On the device a take is 16-bit: each sample may be off by one step of that. */
async function same(partId, all, what) {
    const audio = await getAudio(partId);
    assert(audio?.length === all.length, `${what}: ${audio?.length} samples on the device, ${all.length} sung`);
    const off = all.findIndex((x, i) => Math.abs(x - audio[i]) > 1 / 32767);
    assert(off < 0, `${what}: another sample at ${off}`);
}
const song = async () => startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 });
const partOf = (key) => session.parts.find((p) => p.templatePartKey === key);

test('left take: the song closed between Stop and the recorder\'s end, the whole take is on the device, and the one before it kept', () => withRecorder(async ({ sing, sent }) => {
    const project = await song();
    await openSession(project.id);
    const alto = partOf('alto').id;
    const first = await sing(partOf('alto'));
    const keeping = finishRecording();
    closeSession();
    closeMic();
    assert(!session.recording && !session.playing && session.project === null, 'the song is closed at once');
    const kept = await keeping;
    assert(kept.kind === 'slot' && kept.closed && kept.first && kept.part.id === alto, JSON.stringify(kept));
    await same(alto, sent(first), 'left right after Stop');
    const saved = await get('parts', alto);
    assert(saved.frames === sent(first).length && saved.takeId && saved.scoring === null, `its part says so: ${saved.frames}, ${saved.takeId}, ${saved.scoring}`);

    // Sung over, and left again: the first is still there as a kept take.
    await openSession(project.id);
    assert(takeOf(partOf('alto'))?.length === sent(first).length, 'opened again, the take is there');
    const second = await sing(partOf('alto'));
    const again = finishRecording();
    closeSession();
    assert((await again).first === false, 'not the part\'s first');
    await same(alto, sent(second), 'the second');
    const now = await get('parts', alto);
    assert(now.keptTakes.length === 1 && now.keptTakes[0].takeId === saved.takeId, 'the first is kept');
}));

test('left take: a long one, the song closed once all of it has come and before it\'s put together', () => withRecorder(async ({ sing, sent, heard, onEnd }) => {
    const project = await song();
    await openSession(project.id);
    const alto = partOf('alto').id;
    const id = await sing(partOf('alto'));
    const before = new Float32Array(12 * engine.sampleRate).map(() => Math.random() * 0.2 - 0.1); // 12 seconds more, as if they'd been sung
    engine.capture.chunks.unshift(before.slice());
    heard[id].unshift(before);
    let done = false;
    const keeping = finishRecording().finally(() => (done = true));
    const early = await new Promise((resolve) => onEnd(() => {
        const was = done;
        closeSession();
        closeMic();
        resolve(!was);
    }));
    const kept = await keeping;
    assert(early && kept.closed && kept.part.id === alto, `closed before it was kept: ${early}, ${kept.kind}, ${kept.closed}`);
    await same(alto, sent(id), 'a long one');
}));

test('left take: another song opened and recorded in before it\'s all in, what came is kept, and the new recording goes on', () => withRecorder(async ({ sing, sent }) => {
    const [one, other] = [await song(), await createProject({ title: 'Other', bpm: 240 })];
    await openSession(one.id);
    const tune = partOf('soprano').id;
    const first = await sing(partOf('soprano'));
    const keeping = finishRecording();
    await openSession(other.id);
    const second = await sing(null, 0.3);
    const kept = await keeping;
    assert(kept.closed && kept.part.id === tune, JSON.stringify(kept));
    const audio = await getAudio(tune);
    assert(audio?.length > 0.6 * engine.sampleRate && audio.length <= sent(first).length, `${audio?.length} of ${sent(first).length} samples`);
    assert(session.project.id === other.id && session.recording && engine.playing?.recording && engine.capture, 'the new recording goes on');
    assert((await finishRecording()).kind === 'new', 'and is kept');
    await same(session.parts[0].id, sent(second), 'the new one');
}));

test('left take: the same song opened again has it, and one with no parts yet has a new part', () => withRecorder(async ({ sing, sent }) => {
    const project = await createProject({ title: 'Plain', bpm: 240 });
    await openSession(project.id);
    const id = await sing(null);
    const keeping = finishRecording();
    await openSession(project.id);
    const kept = await keeping;
    assert(kept.kind === 'new' && kept.closed, JSON.stringify(kept));
    await same(kept.part.id, sent(id), 'a new part');
    assert(session.project?.id === project.id && session.parts.length === 1 && takeOf(session.parts[0])?.length === sent(id).length, `shown where it was opened again: ${session.parts.length} parts`);
}));

test('left take: what they threw away stays away: Start over, and a song deleted', () => withRecorder(async ({ sing }) => {
    const project = await song();
    await openSession(project.id);
    const alto = partOf('alto').id;
    await sing(partOf('alto'));
    const dropping = dropRecording();
    closeSession();
    await dropping;
    await wait(HELD + 100);
    assert(!(await getAudio(alto)) && !(await get('parts', alto)).frames, 'started over: nothing kept');

    await openSession(project.id);
    await sing(partOf('alto'));
    const keeping = finishRecording();
    closeSession();
    await deleteProject(project.id);
    const kept = await keeping;
    assert(kept.kind === 'short', JSON.stringify(kept));
    assert(!(await get('projects', project.id)) && !(await allBy('parts', 'projectId', project.id)).length && !(await getAudio(alto)), 'deleted: it doesn\'t come back');
}));

test('left take: the song opened again and played at once, with Solo and the volume changed before the take is in and after, never loses it', () => withRecorder(async ({ sing, sent }) => {
    const project = await song();
    for (const again of [false, true]) { // its first take, and one over it
        await openSession(project.id);
        const alto = partOf('alto').id;
        const id = await sing(partOf('alto'));
        const keeping = finishRecording();
        await openSession(project.id);
        assert(partOf('alto').frames === (again ? takeOf(partOf('alto')).length : 0), 'opened again before it is in');
        updatePart(partOf('alto'), { volume: 0.4 });
        await togglePlay();
        updatePart(partOf('alto'), { solo: true });
        const kept = await keeping;
        updatePart(partOf('alto'), { solo: false }); // saved at once
        assert(kept.closed && session.playing, `${kept.kind}, and what plays goes on: ${session.playing}`);
        await wait(700); // the volume's own save
        const shown = partOf('alto');
        assert(shown.frames === sent(id).length && takeOf(shown)?.length === sent(id).length && shown.takeId, `on the screen: ${shown.frames} of ${sent(id).length}, ${shown.takeId}`);
        await togglePlay();
        await closeSession();
        await same(alto, sent(id), 'on the device');
        const saved = await get('parts', alto);
        assert(saved.frames === sent(id).length && saved.takeId === shown.takeId && saved.volume === 0.4 && saved.keptTakes.length === (again ? 1 : 0), JSON.stringify([saved.frames, saved.takeId, saved.volume, saved.keptTakes.length]));
    }
}));

test('left take: a flight sung freely, held and cut short, is kept as a part with a name and a color of its own', () => withRecorder(async ({ sing, sent }) => {
    const project = await song();
    await openSession(project.id);
    const [colors, parts] = [session.parts.map((p) => p.color), session.parts.length];
    const id = await sing(null);
    await holdRecording();
    assert(session.live === null, 'held');
    const kept = await finishRecording({ interrupted: true, held: true }); // the page hidden, a call
    assert(kept.kind === 'new' && kept.part.name && kept.part.color && !colors.includes(kept.part.color) && session.parts.length === parts + 1, `${kept.kind}, ${kept.part?.name}, ${kept.part?.color}`);
    await same(kept.part.id, sent(id), 'what was sung so far');
}));

/** `body(go)` with the next recording's getting ready held up until `go()`. */
async function slowlyReady(body) {
    let go;
    const wanted = new Promise((resolve) => (go = resolve));
    engine.unlock = async function () { // `unlock` is asked first of all by whatever is to sound
        await wanted;
        return Object.getPrototypeOf(this).unlock.call(this);
    };
    try {
        await body(go);
    } finally {
        go();
        delete engine.unlock;
    }
}

test('left take: a recording getting ready stays its own part\'s, whatever comes in meanwhile: the take before it, a change from another device', () => withRecorder(async ({ sing, sent }) => {
    const project = await song();
    await openSession(project.id);
    const first = await sing(partOf('alto'));
    const keeping = finishRecording();
    await openSession(project.id);
    const [alto, tenor, parts] = [partOf('alto').id, partOf('tenor').id, session.parts.length];
    let second;
    await slowlyReady(async (go) => {
        const singing = sing(partOf('tenor'));
        await keeping;
        cloudChanged([{ kind: 'project', id: project.id }]);
        await wait(100);
        go();
        second = await singing;
    });
    const kept = await finishRecording();
    assert(kept.kind === 'slot' && kept.part.id === tenor && session.parts.length === parts, `${kept.kind}, ${kept.part?.templatePartKey}, ${session.parts.length} parts`);
    await same(tenor, sent(second), 'the second');
    await same(alto, sent(first), 'the first');
}));

test('left take: a song or part deleted while the take is being written, by the sync or here, doesn\'t come back', () => withRecorder(async ({ sing }) => {
    const real = IDBObjectStore.prototype.put;
    /** Runs `then` right behind the first write to `store` of `key`. */
    const behind = (store, key, then) => (IDBObjectStore.prototype.put = function (value, as) {
        const request = real.call(this, value, as);
        if (this.name === store && (as ?? value.id) === key) {
            IDBObjectStore.prototype.put = real;
            then();
        }
        return request;
    });
    const cases = {
        'the sync takes the part away as its sound is written': ['audio', (part) => { remove('audio', part.id); remove('parts', part.id); }],
        'the sync takes the song away as its sound is written': ['audio', (part) => { remove('audio', part.id); remove('parts', part.id); remove('projects', part.projectId); }],
        'the last account\'s songs go as the part is written': ['parts', (part) => { remove('audio', part.id); remove('parts', part.id); remove('projects', part.projectId); }],
        'the song deleted here as its sound is written': ['audio', (part) => deleteProject(part.projectId)],
        'the song deleted here as the part is written': ['parts', (part) => deleteProject(part.projectId)],
    };
    try {
        for (const [what, [store, then]] of Object.entries(cases)) {
            const project = await song();
            await openSession(project.id);
            await sing(partOf('alto'));
            await finishRecording(); // one there already, which the new one would keep
            const part = await get('parts', partOf('alto').id);
            await sing(partOf('alto'));
            const keeping = finishRecording();
            await closeSession();
            behind(store, part.id, () => then(part));
            const kept = await keeping;
            await wait(150);
            assert(IDBObjectStore.prototype.put === real, `${what}: never written`);
            assert(kept.closed || kept.kind === 'short', `${what}: ${kept.kind}`);
            assert(!(await getAudio(part.id)) && !(await get('parts', part.id)), `${what}: still there: ${!!(await getAudio(part.id))}, ${!!(await get('parts', part.id))}`);
            await deleteProject(project.id);
        }
    } finally {
        IDBObjectStore.prototype.put = real;
    }
}));

test('left take: in a friend\'s song the part made for it is the singer\'s, though they sign out while it\'s being saved', () => withRecorder(async ({ sing, sent }) => {
    const was = account.me;
    try {
        const project = await song();
        await put('projects', { ...(await get('projects', project.id)), shared: { role: 'singer', owner: { id: 'owner', name: 'Dana' } } });
        account.me = { id: 'singer-1', name: 'Ana' };
        for (const [key, target] of [['alto', () => partOf('alto')], [null, () => null]]) { // the owner's part sung, and one sung freely
            await openSession(project.id, { refresh: false });
            const id = await sing(target());
            const keeping = finishRecording();
            closeSession();
            account.me = null;
            const kept = await keeping;
            account.me = { id: 'singer-1', name: 'Ana' };
            const saved = await get('parts', kept.part.id);
            assert(saved?.createdBy?.id === 'singer-1' && (saved.templatePartKey ?? null) === key, `${key}: ${JSON.stringify(saved?.createdBy)}, ${saved?.templatePartKey}`);
            await same(kept.part.id, sent(id), key ?? 'freely');
        }
    } finally {
        account.me = was;
    }
}));

// ---- Undo --------------------------------------------------------------------------------------

/** The same store as another tab has it: a copy of its own, over the same storage. */
const otherTab = () => import('/js/stores/projects.js?tab=other');

/** Runs `then` right behind the first write to `store` of `key`; what it was written with and when it's done: `{ done }`. */
function rightBehind(store, key, then) {
    const real = IDBObjectStore.prototype.put;
    let tell;
    const done = new Promise((resolve) => (tell = resolve));
    IDBObjectStore.prototype.put = function (value, as) {
        const request = real.call(this, value, as);
        if (this.name === store && (as ?? value.id) === key) {
            IDBObjectStore.prototype.put = real;
            tell(then());
        }
        return request;
    };
    return { done, off: () => (IDBObjectStore.prototype.put = real) };
}

/** A song with takes in three parts, the alto sung twice, closed; `{ project, ids, sung }`, `sung` by part key, the newest last. */
async function sungSong() {
    const project = await song();
    await put('projects', { ...(await get('projects', project.id)), bpm: 240 }); // short count-ins
    await openSession(project.id);
    const [ids, sung] = [{}, {}];
    for (const key of ['soprano', 'alto', 'alto', 'bass']) {
        ids[key] = partOf(key).id;
        const samples = new Float32Array(4800 + Math.round(Math.random() * 4800)).map(() => Math.random() * 0.2 - 0.1);
        await storeTake(partOf(key), { offsetSeconds: 0, sampleRate: engine.sampleRate, frames: samples.length, peaks: [0.1] }, samples);
        (sung[key] ??= []).push([...samples]);
    }
    return { project, ids, sung };
}

/** All of `sung` is on the device, each part's newest as its take and the others among its earlier ones. */
async function allThere({ ids, sung }, what) {
    for (const [key, takes] of Object.entries(sung)) {
        const part = await get('parts', ids[key]);
        assert(part?.frames === takes.at(-1).length && part.takeId, `${what}: ${key} says ${part?.frames} of ${takes.at(-1).length}, ${part?.takeId}`);
        await same(ids[key], takes.at(-1), `${what}: ${key}`);
        assert(part.keptTakes.length === takes.length - 1, `${what}: ${part.keptTakes.length} earlier takes of ${key}, ${takes.length - 1} sung`);
        for (const [i, before] of [...takes.slice(0, -1)].reverse().entries()) await same(`take:${part.keptTakes[i].takeId}`, before, `${what}: an earlier ${key}`);
    }
}

for (const [where, store] of [['here', () => import('/js/stores/projects.js')], ['in another tab', otherTab]]) {
    test(`left take: a song or part deleted ${where} while a take of it is being saved, and Undo: every take is back, the new one and the earlier`, () => withRecorder(async ({ sing, sent }) => {
        const { deletePart, deleteProject: deleteSong } = await store();
        for (const [what, away] of [['the song', (ids, project) => deleteSong(project.id)], ['the part', (ids) => deletePart(ids.alto)]]) {
            for (const [as, table] of [['its sound', 'audio'], ['the part', 'parts']]) {
                const about = `${what} deleted as ${as} is written`;
                const { project, ids, sung } = await sungSong();
                const id = await sing(partOf('alto'), 0.3);
                const keeping = finishRecording();
                closeSession();
                const behind = rightBehind(table, ids.alto, () => away(ids, project));
                try {
                    await keeping;
                    const undo = await behind.done;
                    sung.alto.push(sent(id));
                    assert(!(await get('parts', ids.alto)) && !(await getAudio(ids.alto)), `${about}: still there`);
                    await undo();
                    await allThere({ ids, sung }, about);
                } finally {
                    behind.off();
                }
                await deleteProject(project.id);
            }
        }
    }));
}

test('left take: the song opened again, and the part deleted there while its take is being saved: Undo brings the take back, on the screen too', () => withRecorder(async ({ sing, sent }) => {
    const { project, ids, sung } = await sungSong();
    const id = await sing(partOf('alto'), 0.3);
    const keeping = finishRecording();
    await openSession(project.id);
    const behind = rightBehind('audio', ids.alto, () => dropPart(partOf('alto')));
    try {
        await keeping;
        const undo = await behind.done;
        sung.alto.push(sent(id));
        assert(!partOf('alto') && !(await get('parts', ids.alto)), 'still there');
        await undo();
        await allThere({ ids, sung }, 'undone');
        assert(partOf('alto').frames === sent(id).length && takeOf(partOf('alto')).length === sent(id).length, `on the screen: ${partOf('alto').frames}, ${takeOf(partOf('alto'))?.length}`);
        // Undone from the message once the song is closed: it's back all the same.
        const later = await dropPart(partOf('alto'));
        await closeSession();
        await later();
        await allThere({ ids, sung }, 'undone after leaving');
    } finally {
        behind.off();
    }
}));

test('left take: deleted in another tab, sung again here meanwhile, then Undo there: the new take stays, with those before it', () => withRecorder(async ({ sing, sent }) => {
    const { project, ids, sung } = await sungSong();
    const undo = await (await otherTab()).deleteProject(project.id);
    const id = await sing(partOf('alto'), 0.3); // this tab still has it open
    await finishRecording();
    sung.alto.push(sent(id));
    await undo();
    await allThere({ ids, sung }, 'undone');
}));

test('left take: a Solo tap waiting as its part is deleted, here or in another tab, never brings it back without its sound, nor calls its delete off', () => withRecorder(async () => {
    const { ids } = await sungSong();
    const { deletePart } = await otherTab();
    for (const [key, away] of [['alto', () => dropPart(partOf('alto'))], ['bass', () => deletePart(ids.bass)]]) {
        await put('parts', { ...(await get('parts', ids[key])), version: 3 }); // the account knows it
        const part = partOf(key);
        for (const solo of [true, false, true]) updatePart(part, { solo });
        const going = away();
        updatePart(part, { solo: false });
        await going;
        updatePart(part, { solo: true });
        await wait(150);
        assert(!(await get('parts', ids[key])), `${key} is back`);
        const waiting = (await all('outbox')).filter((e) => e.targetId === ids[key]).map((e) => e.kind);
        assert(String(waiting) === 'deletePart', `${key}: ${waiting} for the account`);
    }
}));

test('left take: Undo of a deleted part calls its delete off in the same step that puts it back', () => withRecorder(async () => {
    const { ids, sung } = await sungSong();
    await put('parts', { ...(await get('parts', ids.alto)), version: 3 });
    const undo = await dropPart(partOf('alto'));
    assert(await get('outbox', `deletePart:${ids.alto}`), 'its delete waits to go');
    const real = IDBObjectStore.prototype.put;
    let together = null;
    IDBObjectStore.prototype.put = function (value, as) {
        const request = real.call(this, value, as);
        if (this.name === 'parts' && value.id === ids.alto && together === null) {
            const { transaction } = this;
            together = false;
            if (transaction.objectStoreNames.contains('outbox')) transaction.objectStore('outbox').get(`deletePart:${ids.alto}`).onsuccess = (event) => (together = !event.target.result);
        }
        return request;
    };
    try {
        await undo();
    } finally {
        IDBObjectStore.prototype.put = real;
    }
    assert(together === true, 'put back with its delete still waiting');
    await allThere({ ids, sung }, 'undone');
}));

test('left take: a phrase sung again that can\'t be saved leaves the take as it was, heard too; kept, a copy from before it changes nothing of it; and Undo', () => withRecorder(() => failingStorage(async ({ broken, mended }) => {
    const { ids, sung } = await sungSong();
    const part = partOf('alto');
    updatePart(part, { recordedAt: 1000 });
    await wait(600);
    const before = takeOf(part);
    const [was, row] = [{ peaks: String(part.peaks), takeId: part.takeId }, await get('parts', ids.alto)];
    const samples = before.map((x, i) => (i < 2000 ? x : x * 0.5));
    tryTake(part, samples);
    broken('UnknownError');
    const none = await keepTake(part, samples, before);
    mended();
    await wait(150);
    assert(none === null && takeOf(part) === before && String(part.peaks) === was.peaks && part.takeId === was.takeId && part.recordedAt === 1000, `not saved: ${none}, the take before heard: ${takeOf(part) === before}, ${part.takeId === was.takeId}, ${part.recordedAt}`);
    assert(toasts.list.length === 1 && toasts.list[0].message === t('sing.resing.notSaved'), `${toasts.list.map((one) => one.message)}`);
    await allThere({ ids, sung }, 'not saved');

    tryTake(part, samples);
    const undo = await keepTake(part, samples, before);
    sung.alto.push([...samples]);
    const kept = await get('parts', ids.alto);
    assert(undo && kept.recordedAt > 1000 && kept.frames === row.frames, `kept: ${!!undo}, sung at ${kept.recordedAt}`);
    await savePart({ ...row, nudgeSeconds: 0.25, volume: 0.5 }, null, { there: true });
    const now = await get('parts', ids.alto);
    assert(now.volume === 0.5 && !now.nudgeSeconds && now.recordedAt === kept.recordedAt && String(now.peaks) === String(kept.peaks), `an older copy: ${now.volume}, ${now.nudgeSeconds}, ${now.recordedAt === kept.recordedAt}`);
    await undo();
    sung.alto.push([...before]);
    assert((await get('parts', ids.alto)).recordedAt === 1000, 'Undo: sung when it was');
    await allThere({ ids, sung }, 'Undo');
})));

test('left take: a save that hangs holds up neither the next one nor a delete, and brings nothing back when it goes on', () => withRecorder(async () => {
    const { project, ids } = await sungSong();
    await put('parts', { ...(await get('parts', ids.alto)), version: 3 });
    const real = IDBObjectStore.prototype.get;
    let free = null;
    IDBObjectStore.prototype.get = function (key) {
        const request = real.call(this, key);
        if (free || key !== ids.alto || !this.transaction.objectStoreNames.contains('outbox')) return request;
        const held = {}; // what's heard of it comes only once it's let go
        free = () => held.onsuccess?.();
        return held;
    };
    try {
        updatePart(partOf('alto'), { solo: true });
        await wait(100);
        assert(free, 'nothing hangs');
        const began = performance.now();
        const undo = await dropPart(partOf('alto'));
        const waited = performance.now() - began;
        assert(waited < 9000 && !(await get('parts', ids.alto)), `the part, after ${Math.round(waited)} ms: ${!(await get('parts', ids.alto))}`);
        free();
        await wait(100);
        assert(!(await get('parts', ids.alto)) && (await get('outbox', `deletePart:${ids.alto}`)), 'back again as the hung save went on');
        await undo();
        assert((await getAudio(ids.alto))?.length && (await get('parts', ids.alto)).solo, 'and Undo brings it back');
        assert(await get('projects', project.id), 'the song is there');
    } finally {
        IDBObjectStore.prototype.get = real;
    }
}));

test('left take: a take that can\'t be saved leaves the part as it was, on the screen and on the device', () => withRecorder(async ({ sing, sent }) => {
    const { project, ids, sung } = await sungSong();
    const real = IDBObjectStore.prototype.put;
    const { error } = console;
    console.error = (what, why, ...more) => why?.name !== 'QuotaExceededError' && error(what, why, ...more); // what it says of the full disk is meant
    const full = () => (IDBObjectStore.prototype.put = function (value, as) {
        if (this.name === 'audio') throw new DOMException('No room left', 'QuotaExceededError');
        return real.call(this, value, as);
    });
    const asBefore = async (what) => {
        await wait(150);
        const [shown, last] = [partOf('alto'), sung.alto.at(-1).length];
        assert(shown.frames === last && takeOf(shown)?.length === last && shown.peaks?.length, `${what}: shown ${shown.frames}, ${takeOf(shown)?.length} of ${last}`);
        await allThere({ ids, sung }, what);
    };
    try {
        await sing(partOf('alto'), 0.6);
        full();
        assert((await finishRecording()).kind === 'short', 'said to be kept');
        updatePart(partOf('alto'), { solo: true });
        await asBefore('sung here');
        const parts = session.parts.length;
        await sing(null, 0.3);
        await finishRecording();
        assert(session.parts.length === parts, 'a new part without its sound stays on the screen');

        IDBObjectStore.prototype.put = real;
        // Saved, and only what's noted beside it fails: it's kept, and stays on the screen.
        IDBObjectStore.prototype.put = function (value, as) {
            if (['outbox', 'projects'].includes(this.name)) throw new DOMException('No room left', 'QuotaExceededError');
            return real.call(this, value, as);
        };
        const id = await sing(partOf('alto'), 0.6);
        assert((await finishRecording()).kind === 'slot', 'one that is saved is said not to be');
        IDBObjectStore.prototype.put = real;
        sung.alto.push(sent(id));
        await asBefore('saved, and not noted');

        await sing(partOf('alto'), 0.6);
        const keeping = finishRecording();
        await openSession(project.id);
        full();
        assert((await keeping).kind === 'short', 'a late one said to be kept');
        await asBefore('sung before it was opened again');
    } finally {
        IDBObjectStore.prototype.put = real;
        console.error = error;
        toasts.list = [];
    }
}));

/** The storage as it fails: `broken(error, { stores, times })` makes the writes to those stores fail with an error of that name, `mended()` ends it. */
async function failingStorage(body) {
    const real = IDBObjectStore.prototype.put;
    const { error } = console;
    console.error = (what, why, ...more) => why?.message !== 'As meant' && !String(why?.message).startsWith('The take before it') && error(what, why, ...more);
    let failed = 0;
    const mended = () => (IDBObjectStore.prototype.put = real);
    const broken = (name, { stores = ['audio'], times = Infinity } = {}) => {
        failed = 0;
        IDBObjectStore.prototype.put = function (value, as) {
            if (stores.includes(this.name) && failed < times) {
                failed += 1;
                throw new DOMException('As meant', name);
            }
            return real.call(this, value, as);
        };
    };
    toasts.list = [];
    try {
        await body({ broken, mended, failed: () => failed });
    } finally {
        mended();
        console.error = error;
        toasts.list = [];
    }
}
test('left take: a song deleted in another tab while it\'s sung here is there again with what was sung', () => withRecorder(async ({ sing, sent }) => {
    const { project, ids } = await sungSong();
    await (await otherTab()).deleteProject(project.id);
    const id = await sing(partOf('alto'), 0.3);
    assert((await finishRecording()).kind === 'slot', 'not kept');
    await closeSession();
    await openSession(project.id);
    assert(session.project?.id === project.id && takeOf(partOf('alto'))?.length === sent(id).length, `opened again: ${session.missing ? 'the song is gone' : takeOf(partOf('alto'))?.length}`);
    await same(ids.alto, sent(id), 'on the device');
}));

test('left take: a save the browser breaks off is made once more, and nothing is said of it; twice, or with no room left, the part is as it was, and that\'s said', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended, failed }) => {
    const { project, ids, sung } = await sungSong();
    for (const late of [false, true]) {
        for (const [why, times, tries] of [['AbortError', 1, 1], ['UnknownError', Infinity, 2], ['QuotaExceededError', Infinity, 1]]) {
            const what = `${late ? 'left' : 'here'}, ${why} ${tries}`;
            toasts.list = [];
            const id = await sing(partOf('alto'), 0.3);
            const keeping = late ? finishRecording() : null;
            if (late) await openSession(project.id);
            broken(why, { times });
            const { kind } = await (keeping ?? finishRecording());
            assert(failed() === tries, `${what}: ${failed()} tries`);
            mended();
            const well = times === 1;
            if (well) sung.alto.push(sent(id));
            assert(kind === (well ? 'slot' : 'short'), `${what}: ${kind}`);
            assert(well ? !toasts.list.length : toasts.list.length === 1 && toasts.list[0].message === t('studio.takeNotSaved'), `${what}: ${toasts.list.map((one) => one.message)}`);
            await wait(150);
            const [shown, row, last] = [partOf('alto'), await get('parts', ids.alto), sung.alto.at(-1).length];
            assert(shown.frames === last && takeOf(shown)?.length === last && shown.takeId === row.takeId, `${what}: shown ${shown.frames}, ${takeOf(shown)?.length} of ${last}, ${shown.takeId === row.takeId}`);
            await allThere({ ids, sung }, what);
        }
    }
})));

test('left take: a part\'s row never says of its sound what another take is like, whatever is saved of the part while one is being saved, or fails', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const { ids, sung } = await sungSong();
    for (const key of ['alto', 'tenor']) { // with a take before it, and with none
        ids[key] = partOf(key).id;
        const id = await sing(partOf(key), 0.3);
        broken('UnknownError');
        const mine = IDBObjectStore.prototype.put;
        const rows = [];
        let shown = null;
        IDBObjectStore.prototype.put = function (value, as) {
            if (this.name === 'parts' && value.id === ids[key]) rows.push(value.frames);
            if (this.name === 'audio' && !shown) { // Solo tapped with the new take on the screen, right as its save fails
                shown = partOf(key).frames;
                updatePart(partOf(key), { solo: true });
            }
            return mine.call(this, value, as);
        };
        assert((await finishRecording()).kind === 'short' && shown === sent(id).length, `${key}: kept, or Solo tapped at another time: ${shown}`);
        await wait(150);
        mended();
        const had = sung[key]?.at(-1)?.length ?? 0;
        assert(rows.length && rows.every((frames) => frames === had) && (await get('parts', ids[key])).solo, `${key}, failed: rows of ${rows}, with a sound of ${had}`);

        // A copy read before a take, and saved after it: another tab's, or a song opened again as its left take came in.
        const older = await get('parts', ids[key]);
        const again = await sing(partOf(key), 0.3);
        assert((await finishRecording()).kind === 'slot', `${key}: not kept`);
        (sung[key] ??= []).push(sent(again));
        const { takeId } = await get('parts', ids[key]);
        await savePart({ ...older, volume: 0.5, nudgeSeconds: 0.25 }, null, { there: true });
        const row = await get('parts', ids[key]);
        assert(row.takeId === takeId && takeId && row.frames === sent(again).length && row.volume === 0.5 && !row.nudgeSeconds, `${key}, an older copy: ${row.takeId === takeId}, ${row.frames} of ${sent(again).length}, ${row.volume}, ${row.nudgeSeconds}`);
        await allThere({ ids, sung }, `${key}, an older copy`);

        // And its own settings, its take given another id by the sync, are saved as ever.
        await put('parts', { ...row, takeId: 'sent-again', takeWas: [row.takeId] });
        await savePart({ ...row, nudgeSeconds: 0.1 }, null, { there: true });
        const now = await get('parts', ids[key]);
        assert(now.nudgeSeconds === 0.1 && now.takeId === 'sent-again', `${key}, the same take: ${now.nudgeSeconds}, ${now.takeId}`);
    }
})));

test('session: a change that came for a song while it played is forgotten as it\'s closed: the next one isn\'t opened again for it', () => withRecorder(async () => {
    const [one, other] = [await song(), await song()];
    await openSession(one.id);
    await togglePlay();
    cloudChanged([{ kind: 'project', id: one.id }]);
    await closeSession();
    await openSession(other.id);
    const [reloads, parts] = [session.reloads, session.parts];
    await togglePlay();
    await wait(100);
    await togglePlay();
    await wait(300);
    assert(session.reloads === reloads && session.parts === parts, 'opened again');
}));

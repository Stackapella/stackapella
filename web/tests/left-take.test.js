// A take is kept though its song is closed before the recording is all in: Stop, and away at once (js/stores/session.js, keepLeft). The recorder's end
// comes a round trip after Stop; here it's held back as long as a slow phone's. What's on the device is read back, and held against every piece the recorder sent.
import { createApp } from 'vue';
import { all, get, getAudio, allBy, keys, put, remove, together, useDatabase } from '/js/db.js';
import { closeMic, engine, unlock } from '/js/audio.js';
import { DELETED } from '/js/choir-take-state.js';
import { loadTemplate } from '/js/templates.js';
import { createProject, deleteProject, loadProjects, openProject, projects, savePart, saveProject, startFromTemplate, useKeptTake } from '/js/stores/projects.js';
import { account, providerSignIn } from '/js/stores/account.js';
import { openStripe, stripe } from '/js/stores/plan.js';
import { local } from '/js/storage.js';
import { mockFetch } from '/js/api-mock.js';
import { useTransport } from '/js/api.js';
import { accountDeleted, cloudChanged, finishDeletions, signedInSync, syncNow } from '/js/stores/cloud.js';
import { inTurn } from '/js/request-line.js';
import { allSaved, closeSession, countTake, dropPart, dropRecording, finishRecording, holdRecording, keepTake, openSession, saveAgain, session, startRecording, storeTake, takeOf, togglePlay, tryTake, updatePart } from '/js/stores/session.js';
import { mayReload, notSaved } from '/js/stores/session-live.js';
import { learning, loadLearning } from '/js/stores/learning.js';
import { deleteFlight, keepFlight, openKeptFlight } from '/js/flight-take.js';
import { IdeaVoice } from '/js/components/idea-voice.js';
import { ConfirmHost } from '/js/components/confirm.js';
import { encodeWav } from '/js/wav.js';
import { toasts } from '/js/components/ui.js';
import { t } from '/js/i18n.js';
import { assert, test } from './harness.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('one tab at a time: the next waits its turn; one that never ends its turn loses it, and what it does after that is its own', async () => {
    const seen = [];
    const slow = inTurn(async () => {
        await wait(60);
        seen.push('first');
        return 1;
    });
    assert((await inTurn(async () => (seen.push('second'), 2))) === 2 && (await slow) === 1 && String(seen) === 'first,second', String(seen));
    let thaw;
    const frozen = inTurn(() => new Promise((resolve, reject) => (thaw = { resolve, reject })));
    await wait(20);
    const began = performance.now();
    assert((await inTurn(async () => 'on', { patience: 150 })) === 'on' && performance.now() - began >= 140, 'on after a while');
    thaw.reject(Object.assign(new Error('gone past'), { code: 'another_move' }));
    assert((await frozen.catch((error) => error.code)) === 'another_move', 'the frozen one hears how its own work ended');
    assert((await inTurn(async () => { throw new Error('its own'); }).catch((error) => error.message)) === 'its own', 'a failure is its own, never done twice');
    assert((await inTurn(async () => 'plain', { locks: null })) === 'plain', 'a browser with no locks');
});

test('one tab at a time: a browser without AbortSignal.timeout (Chrome 96 to 102) has its turn as well, and one whose lock fails before the work begins does it without, once', async () => {
    const { timeout } = AbortSignal;
    AbortSignal.timeout = undefined;
    try {
        assert((await inTurn(async () => 'there')) === 'there', 'without AbortSignal.timeout');
        let thaw;
        const frozen = inTurn(() => new Promise((resolve) => (thaw = resolve)));
        await wait(20);
        assert((await inTurn(async () => 'on', { patience: 100 })) === 'on', 'nor to wait for one that never ends');
        thaw('late');
        assert((await frozen) === 'late', 'the frozen one');
    } finally {
        AbortSignal.timeout = timeout;
    }
    const refused = () => Promise.reject(new DOMException('Not here', 'SecurityError'));
    const never = (name, { signal, steal }) => (steal ? refused() : new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason))));
    for (const [how, request] of Object.entries({ refused, 'thrown at once': () => { throw new TypeError('No'); }, 'never had, and not to be taken': never })) {
        let times = 0;
        assert((await inTurn(async () => (times++, 'done'), { locks: { request }, patience: 50 })) === 'done' && times === 1, `${how}: ${times} times`);
    }
    let times = 0;
    const failed = await inTurn(() => { times++; throw new Error('its own'); }).catch((error) => error.message);
    assert(failed === 'its own' && times === 1, `${failed}, ${times} times`);
});
test('one tab at a time: songs that another tab brings back while this one waits its turn are all listed here too', () => withRecorder(async () => {
    const { me } = account;
    const song = (id, more = {}) => ({ id, title: id, accountId: 'ann', version: 1, createdAt: 1, updatedAt: 1, ...more });
    let done;
    try {
        // The other tab has them on their way back: one is, the other isn't yet.
        await put('meta', 'leaving:ann', 'owner');
        await put('projects', song('back'));
        await put('projects', song('on-its-way', { awayFor: { account: 'ann', outbox: [] } }));
        const other = inTurn(() => new Promise((resolve) => (done = resolve)));
        await wait(20);
        const signedIn = signsIn({ id: 'ann', name: 'Ann' });
        await loadProjects();
        assert(String(projects.list.map((one) => one.id)) === 'back', `midway: ${projects.list.map((one) => one.id)}`);
        await put('projects', song('on-its-way'));
        await put('meta', 'ann', 'owner');
        done();
        await other;
        await signedIn;
        await until(() => projects.list.length === 2, 'both listed');
    } finally {
        done?.();
        account.me = me;
        for (const id of ['back', 'on-its-way']) await remove('projects', id);
        for (const key of await keys('meta')) await remove('meta', key); // as the next one expects it: no one's
    }
}));

test('a friend\'s song opened by its link while the songs change hands opens once they have, however long that takes', () => withRecorder(async () => {
    const { me } = account;
    let done;
    try {
        await put('meta', 'leaving:ann', 'owner');
        await put('projects', { id: 'friends', title: 'friends', version: 1, createdAt: 1, updatedAt: 1, shared: { role: 'singer', owner: { id: 'cat', name: 'Cat' } } });
        const other = inTurn(() => new Promise((resolve) => (done = resolve)));
        await wait(20);
        const signedIn = signsIn({ id: 'ben', name: 'Ben' });
        let opened;
        const opens = openProject('friends').then((song) => (opened = song));
        await wait(5500); // longer than a save ever waits for another
        assert(opened === undefined, `not said to be missing: ${opened}`);
        await put('meta', 'ben', 'owner');
        done();
        await other;
        await signedIn;
        await opens;
        assert(opened?.project.id === 'friends', 'opened');
    } finally {
        done?.();
        account.me = me;
        await remove('projects', 'friends');
        for (const key of await keys('meta')) await remove('meta', key);
    }
}));

test('the list: while another account\'s songs are leaving, a friend\'s song they sing in isn\'t listed; a list begun for one never writes over the next one\'s', () => withRecorder(async () => {
    const { me } = account;
    const song = (id, more = {}) => ({ id, title: id, version: 1, createdAt: 1, updatedAt: 1, ...more });
    const shown = () => String(projects.list.map((one) => one.id).sort());
    /** Nothing of the songs' parts can be read till `free` is called: the lists that need them wait. */
    async function held() {
        let free;
        const freed = new Promise((resolve) => (free = resolve));
        let on = true;
        freed.then(() => (on = false));
        let began;
        const begun = new Promise((resolve) => (began = resolve));
        const over = together(['parts'], async (at) => { while (on) { await at.get('parts', 'none'); began(); } });
        await begun;
        return async () => (free(), await over);
    }
    try {
        await put('meta', 'leaving:ann', 'owner');
        await put('projects', song('friends', { shared: { role: 'singer', owner: { id: 'cat', name: 'Cat' } } }));
        await put('projects', song('bens', { accountId: 'ben' }));
        account.me = { id: 'ben', name: 'Ben' };
        await loadProjects();
        assert(shown() === 'bens', `while hers are leaving: ${shown()}`);
        assert(!(await openProject('friends')) && (await openProject('bens')), 'opened by its link');
        await put('meta', 'ben', 'owner');
        assert(await openProject('friends'), 'by its link, once the device is his');
        await loadProjects();
        assert(shown() === 'bens,friends', `once the device is his: ${shown()}`);

        // Ann's list is slow; Ben, with no songs here, has his at once.
        for (const id of ['friends', 'bens']) await remove('projects', id);
        await put('meta', 'ann', 'owner');
        await put('projects', song('hers', { accountId: 'ann' }));
        for (const again of [true, false]) {
            account.me = { id: 'ann', name: 'Ann' };
            await loadProjects();
            assert(shown() === 'hers', `hers: ${shown()}`);
            const free = await held();
            const slow = loadProjects();
            await wait(30);
            account.me = { id: 'ben', name: 'Ben' };
            if (again) await loadProjects();
            await free();
            await slow;
            assert(shown() === '', `${again ? 'after his list' : 'with none begun for him'}: ${shown()}`);
        }

        // The very first list, with nothing yet that lists again as the account changes.
        account.me = { id: 'ann', name: 'Ann' };
        projects.loaded = false;
        let free = await held();
        let slow = loadProjects();
        await wait(30);
        account.me = { id: 'ben', name: 'Ben' };
        await free();
        await slow;
        assert(shown() === '', `the first list, begun for her: ${shown()}`);
        // And for the same person: one begun before a song went, done after the one that knows.
        account.me = { id: 'ann', name: 'Ann' };
        await loadProjects();
        assert(shown() === 'hers', `hers again: ${shown()}`);
        free = await held();
        slow = loadProjects();
        await wait(30);
        await remove('projects', 'hers');
        await loadProjects();
        await free();
        await slow;
        assert(shown() === '', `an earlier list over a later one: ${shown()}`);
    } finally {
        account.me = me;
        for (const id of ['friends', 'bens', 'hers']) await remove('projects', id);
        for (const key of await keys('meta')) await remove('meta', key);
        await loadProjects();
    }
}));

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

test('left take: signed out in another tab in the middle of a recording in a friend\'s song, the take is still its singer\'s, and goes up once they\'re back', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const was = account.me;
    const [ann, ben] = [{ id: 'ann', name: 'Ann' }, { id: 'ben', name: 'Ben' }];
    const other = new BroadcastChannel('stackapella.leaving'); // the tab that's closed as it signs out
    const asked = [];
    let line = false;
    useTransport((url, init) => {
        asked.push([init.operation, init.headers['X-Account'], url]);
        if (init.operation.startsWith('auth.signout')) return Promise.resolve(new Response(null, { status: 204 }));
        const says = {
            'sync.pull': () => ({ data: { projects: [], parts: [], takes: [], removed: [] }, meta: { cursor: '1', more: false } }),
            'parts.save': () => ({ data: { version: 1 } }),
            'takes.create': () => ({ data: { ...JSON.parse(init.body), status: 'ready' }, upload: null }),
        }[init.operation];
        return line && says ? Promise.resolve(new Response(JSON.stringify(says()), { status: 200 })) : Promise.reject(new TypeError('No line'));
    });
    try {
        for (const [key, target] of [['alto', () => partOf('alto')], [null, () => null]]) { // the owner's part sung, and one sung freely
            await signsIn(ben);
            const project = await song();
            await put('projects', { ...(await get('projects', project.id)), version: 2, accountId: null, shared: { role: 'singer', owner: { id: 'owner', name: 'Dana' } } });
            await openSession(project.id, { refresh: false });
            const id = await sing(target());
            other.postMessage({ who: 'ben', at: Date.now(), everywhere: false });
            await until(() => account.me === null, 'signed out by the other tab');
            assert(session.recording, 'the recording goes on');
            await wait(200);
            const { part } = await finishRecording();
            const there = await get('parts', part.id);
            assert(there?.createdBy?.id === 'ben' && there.createdBy.name === 'Ben' && (there.templatePartKey ?? null) === key, `${key}: ${JSON.stringify(there?.createdBy)}, ${there?.templatePartKey}`);
            await same(part.id, sent(id), key ?? 'freely');
            closeSession();
            await put('parts', { ...there, scoring: null }); // no screen here that works out how it went, which the take waits for

            // Someone else's visit takes nothing of it, and sends nothing; back, it goes up as his.
            asked.length = 0;
            line = true;
            await signsIn(ann);
            assert(!(await get('parts', part.id)) && !asked.some(([operation]) => /^(parts|takes)\./.test(operation)), `${key}: hers`);
            await signsIn(ben);
            await until(async () => (await get('parts', part.id))?.syncedTakeId === there.takeId, `${key}: in his account`);
            assert(asked.some(([operation, whose, url]) => operation === 'parts.save' && whose === 'ben' && url.includes(part.id)), `${key}: ${JSON.stringify(asked.filter(([operation]) => operation.startsWith('parts')))}`);
            line = false;
            await deleteProject(project.id);
        }

        // And one that couldn't be saved is his too: the next one to sign in isn't given it.
        await signsIn(ben);
        const project = await song();
        await put('projects', { ...(await get('projects', project.id)), version: 2, accountId: null, shared: { role: 'singer', owner: { id: 'owner', name: 'Dana' } } });
        await openSession(project.id, { refresh: false });
        await sing(null);
        other.postMessage({ who: 'ben', at: Date.now(), everywhere: false });
        await until(() => account.me === null, 'signed out by the other tab');
        broken('AbortError');
        await finishRecording();
        assert(notSaved.any(), 'said while nobody else is here');
        await signsIn(ann);
        assert(!notSaved.any(), 'asked of her');
        mended();
        await notSaved.save();
        assert(!(await all('parts')).some((part) => part.projectId === project.id && part.frames > 0), 'saved as hers');
        await signsIn(ben);
        await until(async () => (await all('parts')).some((part) => part.projectId === project.id && part.frames > 0 && part.createdBy?.id === 'ben'), 'saved once he\'s back');
        await deleteProject(project.id);
    } finally {
        other.close();
        account.me = was;
        for (const key of await keys('meta')) await remove('meta', key);
    }
})));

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
/** What was said last: `{ message, again }`, `again()` pressing Try again. */
const said = () => ({ message: toasts.list.at(-1)?.message, again: toasts.list.at(-1)?.actions.find((a) => a.label === t('common.tryAgain'))?.run });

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

test('left take: a save the browser breaks off is made once more, and nothing is said of it', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, failed }) => {
    const { ids, sung } = await sungSong();
    const id = await sing(partOf('alto'), 0.3);
    broken('AbortError', { times: 1 });
    const kept = await finishRecording();
    sung.alto.push(sent(id));
    assert(kept.kind === 'slot' && failed() === 1 && !partOf('alto').unsaved && !toasts.list.length, `${kept.kind}, broken off ${failed()} times, ${partOf('alto').unsaved}, ${toasts.list.length} messages`);
    await allThere({ ids, sung }, 'made again');
})));

test('left take: one that can\'t be saved stays on the screen, marked, the one before it whole on the device; Try again saves it, with one sung over it meanwhile', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended, failed }) => {
    for (const [why, tries] of [['AbortError', 2], ['QuotaExceededError', 1]]) {
        const { project, ids, sung } = await sungSong();
        const first = await sing(partOf('alto'), 0.3);
        broken(why);
        const kept = await finishRecording();
        assert(failed() === tries, `${why}: ${failed()} tries`);
        const shown = () => [partOf('alto').frames, takeOf(partOf('alto'))?.length, partOf('alto').unsaved];
        assert(kept.kind === 'slot' && String(shown()) === String([sent(first).length, sent(first).length, true]), `${why}: ${kept.kind}, on the screen ${shown()} of ${sent(first).length}`);
        assert(said().message === t('studio.unsaved.message') && said().again, `${why}: ${said().message}`);
        updatePart(partOf('alto'), { solo: true });
        await wait(150);
        await allThere({ ids, sung }, `${why}, meanwhile`);
        assert((await get('parts', ids.alto)).solo, `${why}: Solo isn't saved`);

        await said().again();
        assert(partOf('alto').unsaved && said().again, `${why}: failed once more, and not said`);
        const second = await sing(partOf('alto'), 0.3);
        await finishRecording();
        await allThere({ ids, sung }, `${why}, sung over`);
        mended();
        await said().again();
        sung.alto.push(sent(first), sent(second));
        await allThere({ ids, sung }, `${why}, tried again`);
        const part = partOf('alto');
        assert(!part.unsaved && part.takeId === (await get('parts', ids.alto)).takeId && said().message === t('studio.takeKeptLeft'), `${why}: ${part.unsaved}, ${part.takeId}, ${said().message}`);
        await closeSession();
        await deleteProject(project.id);
    }
})));

test('left take: one that can\'t be saved is there when the song is left and opened again, sung before it was left or after', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const { project, ids, sung } = await sungSong();
    for (const late of [false, true]) {
        const id = await sing(partOf('alto'), 0.3);
        const keeping = late ? finishRecording() : null;
        if (late) closeSession();
        broken('AbortError');
        await (keeping ?? finishRecording());
        assert(late || partOf('alto').unsaved, 'not marked');
        await closeSession();
        await openSession(project.id);
        assert(takeOf(partOf('alto')).length === sent(id).length && partOf('alto').unsaved, `opened again: ${takeOf(partOf('alto')).length} of ${sent(id).length}, ${partOf('alto').unsaved}`);
        await allThere({ ids, sung }, 'still');
        mended();
        await closeSession(); // tried again as it's left
        sung.alto.push(sent(id));
        await allThere({ ids, sung }, 'left');
        await openSession(project.id);
        assert(takeOf(partOf('alto')).length === sent(id).length && !partOf('alto').unsaved, 'and saved');
    }
})));

test('left take: one that can\'t be saved let go: the one before it is on the screen again; a new part goes; and each can be had back', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const { ids, sung } = await sungSong();
    const parts = session.parts.length;
    const id = await sing(partOf('alto'), 0.6);
    broken('AbortError');
    const undo = await (await finishRecording()).undo();
    const [shown, last] = [partOf('alto'), sung.alto.at(-1).length];
    assert(shown.frames === last && takeOf(shown)?.length === last && !shown.unsaved, `shown ${shown.frames}, ${takeOf(shown)?.length} of ${last}, ${shown.unsaved}`);
    await allThere({ ids, sung }, 'let go');

    const free = await sing(null, 0.3);
    const made = await finishRecording();
    assert(made.kind === 'new' && session.parts.length === parts + 1 && made.part.unsaved && !(await get('parts', made.part.id)), `${made.kind}, ${session.parts.length} parts, ${made.part.unsaved}`);
    const back = await made.undo();
    assert(session.parts.length === parts, 'a new part let go is still there');
    mended();
    await back();
    await wait(150);
    await same(made.part.id, sent(free), 'the new part, had back');
    assert(session.parts.length === parts + 1 && !session.parts.find((p) => p.id === made.part.id).unsaved, `${session.parts.length} parts`);

    await undo();
    sung.alto.push(sent(id));
    await allThere({ ids, sung }, 'had back');

    // Saved, and only what's noted beside it fails: it's saved, and says nothing else.
    const other = await sing(partOf('alto'), 0.3);
    broken('AbortError', { stores: ['outbox', 'projects'] });
    assert((await finishRecording()).kind === 'slot' && !partOf('alto').unsaved, 'saved, and said not to be');
    mended();
    sung.alto.push(sent(other));
    await allThere({ ids, sung }, 'saved, and not noted');
})));

/** Runs `act` as the next sound is about to be written, once. What was in `put`'s place then goes on being. */
function asItsWritten(act) {
    const mine = IDBObjectStore.prototype.put;
    let done = false;
    IDBObjectStore.prototype.put = function (value, as) {
        if (this.name === 'audio' && !done) {
            done = true;
            act();
        }
        return mine.call(this, value, as);
    };
    return () => done;
}

test('left take: what\'s changed of a part while its take is saved, can\'t be, or is tried again never says of its sound what another is like, and is kept', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const { ids, sung } = await sungSong();
    for (const key of ['alto', 'tenor']) { // with a take before it, and with none
        ids[key] = partOf(key).id;
        const had = sung[key]?.at(-1)?.length ?? 0;
        const id = await sing(partOf(key), 0.3);
        broken('UnknownError');
        const tapped = asItsWritten(() => updatePart(partOf(key), { solo: true })); // right as its save fails
        assert((await finishRecording()).kind === 'slot' && tapped(), `${key}: let go, or Solo tapped at another time`);
        updatePart(partOf(key), { volume: 0.5 }); // and once it has
        await wait(600);
        let row = await get('parts', ids[key]);
        assert(row.frames === had && row.solo && row.volume === 0.5 && !!row.takeId === !!had, `${key}, not saved: ${row.frames} of ${had}, ${row.solo}, ${row.volume}`);
        await allThere({ ids, sung }, `${key}, not saved`);

        mended();
        const again = asItsWritten(() => updatePart(partOf(key), { pan: 0.25, score: { percent: 80, takeId: partOf(key).takeId } })); // as a flight's score comes, during Try again
        await said().again();
        assert(again(), 'nothing written');
        await wait(600);
        mended();
        (sung[key] ??= []).push(sent(id));
        row = await get('parts', ids[key]);
        assert(row.frames === sent(id).length && row.takeId === partOf(key).takeId && row.pan === 0.25 && row.score?.percent === 80 && row.solo && !partOf(key).unsaved, `${key}, saved: ${row.frames} of ${sent(id).length}, ${row.takeId === partOf(key).takeId}, ${row.pan}, ${row.score?.percent}, ${row.solo}`);
        await allThere({ ids, sung }, `${key}, saved`);

        // A copy read before a take, and saved after it: another tab's, say.
        const older = row;
        const next = await sing(partOf(key), 0.3);
        assert((await finishRecording()).kind === 'slot', `${key}: not kept`);
        sung[key].push(sent(next));
        await savePart({ ...older, volume: 0.75, nudgeSeconds: 0.25 }, null, { there: true });
        row = await get('parts', ids[key]);
        assert(row.takeId === partOf(key).takeId && row.frames === sent(next).length && row.volume === 0.75 && !row.nudgeSeconds, `${key}, an older copy: ${row.frames} of ${sent(next).length}, ${row.volume}, ${row.nudgeSeconds}`);
    }
})));

test('left take: a part deleted while its take is tried again, then Undo: the take is back, saved, and the song opens', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    for (const key of ['alto', 'tenor']) {
        const { project, ids, sung } = await sungSong();
        ids[key] = partOf(key).id;
        const id = await sing(partOf(key), 0.3);
        broken('AbortError');
        await finishRecording();
        mended();
        let undo = null;
        const part = partOf(key);
        const deleted = asItsWritten(() => (undo = dropPart(part)));
        await said().again();
        const back = await undo;
        mended();
        assert(deleted() && !(await get('parts', ids[key])) && !partOf(key), `${key}: still there`);
        await back();
        await wait(150);
        (sung[key] ??= []).push(sent(id));
        assert(!partOf(key).unsaved && takeOf(partOf(key))?.length === sent(id).length, `${key}: ${partOf(key).unsaved}, ${takeOf(partOf(key))?.length} of ${sent(id).length}`);
        await allThere({ ids, sung }, `${key}, had back`);
        await closeSession();
        await openSession(project.id);
        assert(session.project?.id === project.id && takeOf(partOf(key))?.length === sent(id).length, `${key}: the song doesn't open`);
        await closeSession();
        await deleteProject(project.id);
    }
})));

test('left take: a flight deleted while its take is tried again goes, saved by then or not, and the one before it is there again', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const { ids, sung } = await sungSong();
    for (const well of [true, false]) {
        await sing(partOf('alto'), 0.3);
        broken('AbortError');
        await finishRecording();
        if (well) mended();
        let going = null;
        const deleted = asItsWritten(() => (going = deleteFlight(partOf('alto'))));
        await said().again();
        await going;
        mended();
        await wait(150);
        const row = await get('parts', ids.alto);
        assert(deleted() && !partOf('alto').unsaved && (well ? !row.takeId && !(await getAudio(ids.alto)) && !partOf('alto').frames : row.frames === sung.alto.at(-1).length && partOf('alto').frames === row.frames), `saved by then ${well}: ${row.takeId}, ${row.frames}, on the screen ${partOf('alto').frames}`);
        if (well) { // sung again, for the second time round
            const id = await sing(partOf('alto'), 0.3);
            await finishRecording();
            sung.alto = [sent(id)];
        }
    }
})));

test('left take: Try again of what\'s saved or let go by now says nothing; Share waits for the save; a full device is said to be full the second time', () => withRecorder(({ sing }) => failingStorage(async ({ broken, mended }) => {
    await sungSong();
    assert((await saveAgain('no such part')) && (await allSaved()) && (await mayReload()) && !toasts.list.length, `said: ${toasts.list.map((one) => one.message)}`);
    await sing(partOf('alto'), 0.3);
    broken('QuotaExceededError');
    await finishRecording();
    assert(said().message === t('studio.unsaved.message'), said().message);
    const { again } = said();
    assert(!(await allSaved()) && said().message === t('studio.unsaved.full'), `Share: ${said().message}`);
    assert(notSaved.any() && !(await notSaved.save()), 'a reload would lose it');
    mended();
    assert((await allSaved()) && said().message === t('studio.takeKeptLeft') && !notSaved.any(), 'saved, then shared');
    toasts.list = [];
    await again();
    assert(!toasts.list.length, `an old message's Try again: ${said().message}`);
})));

test('left take: a take that isn\'t saved waits unseen while another account is signed in, and is saved once its own is back; a guest\'s goes into theirs', () => withRecorder(({ sing }) => failingStorage(async ({ broken, mended }) => {
    const { me } = account;
    try {
        for (const guest of [false, true]) {
            account.me = guest ? null : { id: 'ann', name: 'Ann' };
            const { project, ids } = await sungSong();
            await sing(partOf('alto'), 0.3);
            broken('AbortError');
            await finishRecording();
            await closeSession();
            account.me = { id: 'ben', name: 'Ben' };
            await wait(50);
            assert(notSaved.any() === guest, `a guest's ${guest}: ${notSaved.any()}`);
            const before = (await get('parts', ids.alto)).takeId;
            mended();
            await notSaved.save();
            assert(((await get('parts', ids.alto)).takeId !== before) === guest, `a guest's ${guest}: ${guest ? 'not kept' : 'kept in another account'}`);
            account.me = guest ? null : { id: 'ann', name: 'Ann' };
            await wait(400);
            assert((await get('parts', ids.alto)).takeId !== before && !notSaved.any(), `a guest's ${guest}: lost`);
            await deleteProject(project.id);
        }
    } finally {
        account.me = me;
    }
})));

test('left take: one that can\'t be saved in a deleted account\'s song, sung with no one signed in, is saved once there\'s room', () => withRecorder(({ sing }) => failingStorage(async ({ broken, mended }) => {
    const { me } = account;
    const owner = await get('meta', 'owner');
    try {
        account.me = null;
        await put('meta', 'ann', 'owner'); // whoever was signed in here last
        const { project, ids } = await sungSong();
        await put('projects', { ...(await get('projects', project.id)), accountId: DELETED });
        await openSession(project.id);
        await sing(partOf('alto'), 0.3);
        broken('QuotaExceededError');
        await finishRecording();
        assert(partOf('alto').unsaved, 'saved');
        const before = (await get('parts', ids.alto)).takeId;
        mended();
        await notSaved.save();
        const now = await get('parts', ids.alto);
        assert(now.takeId !== before && !now.sungBy && !notSaved.any(), `still not saved: ${JSON.stringify([now.takeId, before, now.sungBy])}`);
        assert((await get('projects', project.id)).accountId === DELETED, 'whose the song is');
        await deleteProject(project.id);
    } finally {
        account.me = me;
        await (owner === undefined ? remove('meta', 'owner') : put('meta', owner, 'owner'));
    }
})));

test('left take: a copy of the part from before a take, saved after it, changes nothing of the take, and its own settings after the sync gave the take another id are saved', () => withRecorder(async ({ sing, sent }) => {
    const { ids, sung } = await sungSong();
    for (const key of ['alto', 'tenor']) { // with a take before it, and with none
        ids[key] = partOf(key).id;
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
}));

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

/** Waits until `there()`, or says `what` never was. */
async function until(there, what, seconds = 5) {
    for (const end = performance.now() + seconds * 1000; performance.now() < end; await wait(25)) if (await there()) return;
    assert(false, `never: ${what}`);
}

/** `me` signs in here (null: signs out), as the app has it (main.js): the device's songs change hands. */
async function signsIn(me) {
    account.me = me;
    if (me) await signedInSync().catch((error) => console.info('With no line', error?.message ?? error));
}

test('left take: a take that isn\'t saved goes through another account\'s visit, signed out before and after it: never on the device meanwhile, nor said to be saved, and saved once its own is back', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const { me } = account;
    const [ann, ben] = [{ id: 'ann', name: 'Ann' }, { id: 'ben', name: 'Ben' }];
    const saved = () => toasts.list.some((one) => one.message === t('studio.takeKeptLeft'));
    try {
        for (const [way, visits] of Object.entries({ 'signed out between': [null, ben, null], 'straight there and back': [ben], 'sung signed out': [ben, null] })) {
            await signsIn(ann);
            const { project, ids } = await sungSong();
            // Her account has all of it: nothing of it stays on the device as someone else signs in.
            await put('projects', { ...(await get('projects', project.id)), version: 3, accountId: 'ann' });
            for (const part of await allBy('parts', 'projectId', project.id)) await put('parts', { ...part, version: 2, syncedTakeId: part.takeId ?? null });
            for (const key of await keys('outbox')) await remove('outbox', key);
            await openSession(project.id);
            if (way === 'sung signed out') await signsIn(null);
            const id = await sing(partOf('alto'), 0.3);
            broken('AbortError');
            await finishRecording();
            const { takeId } = partOf('alto');
            await closeSession();
            await wait(50);
            let been = false;
            for (const visit of visits) {
                await signsIn(visit);
                if (visit) {
                    toasts.list = [];
                    mended();
                    been = true;
                }
                if (!been) continue; // nobody else has been here yet: it's still her device, and could be saved
                await notSaved.save();
                document.dispatchEvent(new Event('visibilitychange')); // back in the app
                await wait(100);
                assert(!notSaved.any() && !saved() && !(await get('projects', project.id)) && !(await get('parts', ids.alto)) && !(await getAudio(ids.alto)), `${way}, ${visit?.name ?? 'nobody'} here: asked ${notSaved.any()}, said to be saved ${saved()}, on the device ${!!(await get('parts', ids.alto))}`);
            }
            await signsIn(ann);
            await until(async () => (await get('parts', ids.alto))?.takeId === takeId, `${way}: her take on the device`);
            await until(() => saved() && !notSaved.any(), `${way}: told that it's saved`);
            const there = await get('projects', project.id);
            assert(there?.accountId === 'ann' && (await get('parts', ids.alto))?.takeId === takeId && !notSaved.any() && saved(), `${way}: ${there?.accountId}, asked ${notSaved.any()}, said ${saved()}`);
            await same(ids.alto, sent(id), way);
            await deleteProject(project.id);
        }
        // Her account deleted meanwhile: it's no one's, as her songs that never went up are.
        await signsIn(ann);
        const { ids } = await sungSong();
        const id = await sing(partOf('alto'), 0.3);
        broken('AbortError');
        await finishRecording();
        await closeSession();
        await accountDeleted('ann');
        await signsIn(null);
        mended();
        await signsIn(ben);
        await notSaved.save();
        await same(ids.alto, sent(id), 'her account deleted');
    } finally {
        account.me = me;
        for (const key of await keys('meta')) await remove('meta', key);
    }
})));

test('a take says who sang it, whoever is here as it\'s saved, through its settings, the earlier takes and Use this one; a friend\'s song stays one whichever copy is saved', () => withRecorder(async () => {
    const { me } = account;
    const id = `who-${Date.now()}`;
    const part = { id: `${id}-a`, projectId: id, name: 'Alto', order: 0, volume: 1, sampleRate: 48000, frames: 480, peaks: null, offsetSeconds: 0, createdBy: { id: 'ann', name: 'Ann' } };
    const row = () => get('parts', part.id);
    try {
        account.me = { id: 'ann', name: 'Ann' };
        await put('projects', { id, title: 'Whose', version: 1, createdAt: 1, updatedAt: 1, shared: { role: 'singer', owner: { id: 'cat', name: 'Cat' } } });
        await savePart(part, new Float32Array(480).fill(0.25));
        const first = await row();
        assert(first.sungBy === 'ann', `hers: ${first.sungBy}`);
        await savePart({ ...part, takeId: first.takeId, volume: 0.5 });
        assert((await row()).sungBy === 'ann' && (await row()).volume === 0.5, 'after her volume, from a screen that doesn\'t know');
        await savePart(part, new Float32Array(480).fill(0.5), { by: 'ben' }); // sung as Ben was here
        const second = await row();
        assert(second.sungBy === 'ben' && second.keptTakes[0].by === 'ann', `his, over hers: ${second.sungBy}, ${second.keptTakes[0].by}`);
        await useKeptTake(part.id, first.takeId);
        const third = await row();
        assert(third.sungBy === 'ann' && third.keptTakes[0].by === 'ben', `hers again: ${third.sungBy}, ${third.keptTakes[0].by}`);
        await put('parts', { ...(await row()), createdBy: { id: 'dan', name: 'Dan' } });
        await savePart({ ...part, createdBy: null, takeId: first.takeId, volume: 0.25 });
        assert((await row()).createdBy?.id === 'dan', 'whose part it is, from a screen that read it before it said');
        // One from before takes said it goes on saying nothing; one sung signed out says that no one was.
        const old = { ...part, id: `${id}-old`, createdBy: null, takeId: 'old', syncedTakeId: null };
        await put('parts', old);
        await put('audio', new Float32Array(480).fill(0.75), old.id);
        await savePart({ ...old, volume: 0.5 });
        assert((await get('parts', old.id)).sungBy === undefined, `after its volume: ${(await get('parts', old.id)).sungBy}`);
        account.me = null;
        await savePart(old, new Float32Array(480).fill(0.5));
        assert((await get('parts', old.id)).sungBy === null && (await get('parts', old.id)).keptTakes[0].by === undefined, 'sung signed out, over the old one');
        await useKeptTake(old.id, 'old');
        assert((await get('parts', old.id)).sungBy === undefined, 'the old one again');
        account.me = { id: 'ann', name: 'Ann' };
        await remove('parts', old.id);
        // Deleted by Ann: what plays is hers and goes; Ben's in it is his.
        await useKeptTake(part.id, second.takeId);
        const undo = await deleteProject(id);
        assert(!(await get('projects', id)) && (await get('meta', `away:ben:${id}`))?.parts[0].takeId === second.takeId && (await get('meta', `awaySound:ben:${id}:${second.takeId}`)), 'his went with the song she deleted');
        await undo();
        await saveProject({ id, title: 'Whose', version: 1, createdAt: 1, accountId: 'cat' }); // from a tab with the owner's copy
        assert((await get('projects', id)).shared?.owner.id === 'cat', 'no friend\'s any more');
        await put('projects', { id, title: 'Whose', version: 1, createdAt: 1, updatedAt: 1, accountId: 'cat' });
        await saveProject({ id, title: 'Whose', version: 1, createdAt: 1, shared: { role: 'singer', owner: { id: 'cat', name: 'Cat' } } });
        assert(!(await get('projects', id)).shared, 'the owner\'s own became a friend\'s');
    } finally {
        account.me = me;
        for (const one of await allBy('parts', 'projectId', id)) for (const key of [one.id, ...(one.keptTakes ?? []).map((kept) => `take:${kept.takeId}`)]) await remove('audio', key);
        await remove('parts', part.id);
        await remove('projects', id);
        for (const key of await keys('meta')) if (String(key).includes(id)) await remove('meta', key);
        for (const { key } of await all('outbox')) if (key.includes(id)) await remove('outbox', key);
    }
}));

test('an account\'s deletion that broke off goes on as the app starts, with no one signed in: its songs are listed here again', () => withRecorder(async () => {
    const { me } = account;
    const id = `broke-off-${Date.now()}`;
    const title = `The song of ${id}`; // not the id itself: that's another one from then on
    const listed = () => projects.list.some((one) => one.title === title);
    try {
        account.me = null;
        const part = { id: `${id}-a`, projectId: id, name: 'Alto', order: 0, volume: 1, sampleRate: 48000, frames: 480, takeId: `${id}-t`, syncedTakeId: null, version: 1, createdBy: null };
        await put('meta', { project: { id, title, version: 1, accountId: 'ann', createdAt: 1, updatedAt: 1 }, parts: [part], outbox: [] }, `away:ann:${id}`);
        await put('meta', { part: part.id, kept: null, sound: new Int16Array(480).fill(900) }, `awaySound:ann:${id}:${part.takeId}`);
        await loadProjects();
        await finishDeletions();
        assert(!listed() && (await get('meta', `away:ann:${id}`)), 'no one\'s deletion: it waits for her');
        await put('meta', ['ann'], 'gone');
        await finishDeletions();
        await until(listed, 'listed again');
        const [one] = (await all('projects')).filter((song) => song.title === title);
        const [sung] = await allBy('parts', 'projectId', one.id);
        assert(one.accountId === null && (await get('audio', sung.id))?.[0] === 900 && !(await get('meta', 'gone')).length, JSON.stringify([one, sung]));
    } finally {
        account.me = me;
        for (const one of await all('projects')) if (one.title === title) await deleteProject(one.id);
        for (const key of await keys('meta')) await remove('meta', key);
    }
}));

test('an account deleted while another tab moves the songs: what never went up is no one\'s at once, not only once that\'s over', () => withRecorder(async () => {
    const { me } = account;
    let project = null;
    let free = () => {};
    try {
        await signsIn({ id: 'ann', name: 'Ann' });
        project = await createProject({ title: 'Only here' });
        await put('projects', { ...(await get('projects', project.id)), accountId: 'ann' });
        await signsIn({ id: 'ben', name: 'Ben' });
        void inTurn(() => new Promise((resolve) => (free = resolve)));
        account.me = { id: 'ann', name: 'Ann' };
        const back = signedInSync().catch((error) => console.info('With no line', error?.message ?? error));
        let over = false;
        const deleted = accountDeleted('ann').then(() => (over = true));
        const there = async () => (await all('projects')).find((one) => one.title === 'Only here' && !one.awayFor);
        for (let i = 0; i < 60 && !(await there()); i++) await wait(50);
        assert((await there())?.accountId === null && !over, `before it's over: ${JSON.stringify(await there())}, over ${over}`);
        account.me = null;
        free();
        await Promise.all([deleted, back]);
        assert((await there())?.accountId === null, 'and after');
    } finally {
        free();
        account.me = me;
        for (const one of await all('projects')) if (one.title === 'Only here') await deleteProject(one.id);
        for (const key of await keys('meta')) await remove('meta', key);
    }
}));

test('the account deleted while its songs are still coming back after someone else\'s visit: what never went up is the device\'s own, not put away for an account that\'s gone', () => withRecorder(async () => {
    const { me } = account;
    const [ann, ben] = [{ id: 'ann', name: 'Ann' }, { id: 'ben', name: 'Ben' }];
    let project = null;
    try {
        await signsIn(ann);
        project = await createProject({ title: 'Only here' });
        await put('projects', { ...(await get('projects', project.id)), accountId: 'ann' });
        await signsIn(ben);
        assert(!(await get('projects', project.id)) && (await keys('meta')).some((key) => String(key) === `away:ann:${project.id}`), 'put away while he is here');
        account.me = ann;
        const back = signedInSync().catch((error) => console.info('With no line', error?.message ?? error));
        await accountDeleted('ann');
        account.me = null;
        await back;
        const there = (await all('projects')).find((one) => one.title === 'Only here'); // under another id, where it was put away
        project = there ?? project;
        assert(there && there.accountId === null, `once it's deleted: ${there ? `still ${there.accountId}'s` : 'not on the device'}`);
    } finally {
        account.me = me;
        if (project) await deleteProject(project.id);
        for (const key of await keys('meta')) await remove('meta', key);
    }
}));

test('left take: a song deleted asks nothing of its take that isn\'t saved, and says it again once it\'s back; the browser\'s own Reload asks while there\'s one', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const asks = () => !dispatchEvent(new Event('beforeunload', { cancelable: true }));
    const { project, ids } = await sungSong();
    assert(!asks(), 'asks with nothing to lose');
    const id = await sing(partOf('alto'), 0.3);
    broken('AbortError');
    await finishRecording();
    assert(asks() && said().again, 'a reload would lose it, and nobody asked');
    await closeSession();
    const undo = await deleteProject(project.id);
    await wait(20);
    assert(!notSaved.any() && !asks() && (await mayReload()) && !toasts.list.length, `deleted: ${notSaved.any()}, ${toasts.list.length} messages`);
    mended();
    assert(!(await get('parts', ids.alto)), 'saved in a song that\'s deleted');
    await undo();
    await wait(20);
    assert(notSaved.any() && asks() && said().message === t('studio.unsaved.message'), `back: ${notSaved.any()}, ${said().message}`);
    await said().again();
    await same(ids.alto, sent(id), 'saved after the Undo');
    assert(!asks(), 'asks with all of it saved');
})));

test('left take: asked before a reload, "Keep it here" holds for a reload the app can do without, till there\'s another; and what they let go isn\'t asked about twice', () => withRecorder(({ sing }) => failingStorage(async ({ broken, mended }) => {
    const box = document.body.appendChild(document.createElement('div'));
    const app = createApp(ConfirmHost);
    app.config.globalProperties.t = t;
    app.mount(box);
    const went = [];
    const { open } = stripe;
    stripe.open = (url) => (went.push(url), 'here');
    const signedInWith = local.get('stackapella.lastSignIn');
    const asked = () => [...document.querySelectorAll('button')].find((one) => one.textContent.trim() === t('studio.unsaved.leave.stay'));
    const answer = async (words) => {
        await until(asked, 'the question');
        [...document.querySelectorAll('button')].find((one) => one.textContent.trim() === t(words)).click();
    };
    const asks = () => !dispatchEvent(new Event('beforeunload', { cancelable: true }));
    try {
        await sungSong();
        broken('AbortError');
        await sing(partOf('alto'), 0.3);
        await finishRecording();
        let going = mayReload({ once: true });
        await answer('studio.unsaved.leave.stay');
        assert(!(await going) && asks(), 'it stays');
        assert(!(await mayReload({ once: true })) && !asked(), 'asked again for each view');
        // Leaving for another site's page asks too: Stripe's, Google's.
        for (const [where, leave] of Object.entries({ Stripe: () => openStripe('https://example.com/pay', 'plus'), Google: () => providerSignIn('google') })) {
            const leaving = leave();
            await answer('studio.unsaved.leave.stay');
            await leaving;
            assert(!went.length && local.get('stackapella.lastSignIn') === signedInWith && !document.querySelector('form[action^="/auth/"]'), `${where}: gone, though it's to stay`);
        }
        await sing(partOf('bass'), 0.3);
        await finishRecording();
        going = mayReload({ once: true });
        await answer('studio.unsaved.leave.go');
        assert((await going) && !asks(), 'let go, and the browser asks as well');
        going = openStripe('https://example.com/pay', 'plus');
        await answer('studio.unsaved.leave.go');
        await going;
        assert(went.length === 1, `let go, and to Stripe ${went.length} times`);
    } finally {
        stripe.open = open;
        mended();
        await notSaved.save();
        app.unmount();
        box.remove();
    }
})));

test('left take: Try again in two places is one try, said once; a full device is said to be full of the same part sung again too; and a flight that isn\'t saved opens again', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const { ids } = await sungSong();
    broken('QuotaExceededError');
    await sing(partOf('alto'), 0.3);
    await finishRecording();
    assert(partOf('alto').unsaved === true, `the first time: ${partOf('alto').unsaved}`);
    const id = await sing(partOf('alto'), 0.3);
    await finishRecording();
    assert(partOf('alto').unsaved === 'full' && said().message === t('studio.unsaved.full'), `the second: ${partOf('alto').unsaved}, ${said().message}`);
    await keepFlight(partOf('alto'), { rings: 'c' });
    await closeSession();
    const flight = await openKeptFlight(ids.alto);
    assert(flight?.slot.takeId === flight?.flight.takeId && takeOf(flight.slot).length === sent(id).length, `opened again: ${JSON.stringify(flight?.flight)}`);
    mended();
    toasts.list = [];
    const both = await Promise.all([saveAgain(ids.alto), saveAgain(ids.alto)]);
    assert(both.every(Boolean) && toasts.list.filter((one) => one.message === t('studio.takeKeptLeft')).length === 1, `${both}: said ${toasts.list.length} times`);
    await same(ids.alto, sent(id), 'saved');
})));

test('left take: a take saved at any moment while its song is being opened is the one on the screen', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    const { project, ids } = await sungSong();
    for (let i = 0; i < 12; i++) {
        broken('AbortError');
        const id = await sing(partOf('alto'), 0.3);
        await finishRecording();
        await closeSession();
        await wait(30);
        mended();
        const opening = openSession(project.id);
        for (let turns = i * 3; turns > 0; turns--) await Promise.resolve();
        if (i % 3 === 2) await wait(i);
        await saveAgain(ids.alto);
        await opening;
        await wait(50);
        const shown = partOf('alto');
        assert(!shown.unsaved && shown.takeId === (await get('parts', ids.alto)).takeId && takeOf(shown)?.length === sent(id).length, `time ${i}: ${shown.unsaved}, ${shown.takeId}, ${takeOf(shown)?.length} of ${sent(id).length}`);
    }
})));

test('left take: a voice added to an idea is the take they heard, though it isn\'t saved yet', () => withRecorder(({ sing, sent }) => failingStorage(async ({ broken, mended }) => {
    await sungSong();
    broken('AbortError');
    const id = await sing(partOf('alto'), 0.4);
    await finishRecording();
    const part = partOf('alto');
    assert(part.unsaved && (await getAudio(part.id)).length !== sent(id).length, 'the device has the one before it');
    let body = null;
    useTransport(async (url, init) => {
        if (/voices$/.test(String(url).split('?')[0])) body = JSON.parse(init.body);
        return new Response(JSON.stringify({ data: { id: 'v1' }, upload: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const at = { idea: { id: 'i1' }, part, state: 'idle', error: null };
    await IdeaVoice.methods.send.call(at);
    const wav = encodeWav([takeOf(part)], part.sampleRate);
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await wav.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');
    assert(at.state === 'sent' && body.frames === sent(id).length && body.sha256 === digest, `${at.state}, ${at.error}: ${body?.frames} of ${sent(id).length}`);
    mended();
    await saveAgain(part.id);
})));

test('a part is counted once somebody is heard in it: a take nobody was heard in waits for that, however many later', async () => {
    await loadLearning();
    const parts = () => learning.progress.counts?.parts ?? 0;
    const [had, id] = [parts(), crypto.randomUUID()];
    const counts = async (what, take, by) => {
        countTake({ id }, take);
        for (let i = 0; i < 40 && parts() !== had + by; i++) await wait(25);
        await wait(60);
        assert(parts() === had + by, `${what}: ${parts() - had}`);
    };
    await counts('a fan and no voice', { first: true, unheard: true }, 0);
    await counts('the same again', { first: false, unheard: true }, 0);
    await counts('heard, the third time', { first: false }, 1);
    await counts('and once only', { first: false }, 1);
    assert(!(local.get('stackapella.flight.unheard') ?? '').includes(id), 'nothing waits any more');
});

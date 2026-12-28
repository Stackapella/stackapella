// One request without an answer never stops saving for good: the singers' takes (js/beta-outbox.js sendAll) and the course's progress
// (js/stores/learning.js syncLearning). The cloud save's own are in sync.test.js, and the runs' in silence.test.js.
import { api, useTransport } from '/js/api.js';
import { mockFetch } from '/js/api-mock.js';
import * as db from '/js/db.js';
import { enqueue, loadOutbox, outbox, sendAll } from '/js/beta-outbox.js';
import { STILL_MS } from '/js/one-run.js';
import { uploadTime } from '/js/silence.js';
import { account } from '/js/stores/account.js';
import { learning, loadLearning, syncLearning } from '/js/stores/learning.js';
import { loadMine, mine } from '/js/stores/templates.js';
import { loadTemplate } from '/js/templates.js';
import { assert, test } from './harness.js';

const until = async (holds, what) => {
    for (const end = performance.now() + 5000; !(await holds()); await new Promise((resolve) => setTimeout(resolve, 10))) if (performance.now() > end) throw new Error(`never: ${what}`);
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

/** `body(later)` signed in on a device of its own; `later()`: so long after that a run without a sign of life is one that stands still. */
async function signedIn(body) {
    const was = { me: account.me, loaded: account.loaded, submissions: api.beta.submissions, learning: api.account.learning, now: Date.now, progress: learning.progress, epoch: learning.epoch, syncedFor: learning.syncedFor };
    db.useDatabase('stackapella-test-saves-go-on');
    try {
        for (const store of ['meta', 'audio', 'betaTakes', 'learning']) for (const key of await db.keys(store)) await db.remove(store, key);
        Object.assign(account, { me: { id: 'u1', betaSinger: true }, loaded: true });
        await loadOutbox();
        await body(() => {
            const ahead = STILL_MS + uploadTime(1_000_000); // an upload has its size's time on top
            Date.now = () => was.now.call(Date) + ahead;
        });
    } finally {
        Date.now = was.now;
        api.beta.submissions = was.submissions;
        api.account.learning = was.learning;
        Object.assign(account, { me: was.me, loaded: was.loaded });
        Object.assign(learning, { progress: was.progress, epoch: was.epoch, syncedFor: was.syncedFor });
        useTransport(mockFetch);
        outbox.takes = [];
        db.useDatabase('stackapella-test');
    }
}

const sung = () => ({ assignmentId: 'a1', templateId: null, partKey: null, samples: new Float32Array(4800).fill(0.25), sampleRate: 48000, latencyFrames: 0, device: 'x', mic: '', scores: { verdict: 'ready' }, note: null });
const upload = () => ({ url: 'https://files.example.com/take', method: 'PUT', headers: {}, expiresAt: new Date(Date.now() + 600_000).toISOString() });

test('saves go on: a singer\'s take whose upload hangs stays on the device, and the next run sends it once', () => signedIn(async (later) => {
    let ups = 0;
    let created = 0;
    const completed = [];
    // Only the uploads are counted: signing in has requests of its own (the device's time zone, js/funnel.js), later than this on a busy computer.
    useTransport((url, init) => {
        if (init?.operation !== 'upload') return mockFetch(url, init);
        return ++ups === 1 ? new Promise(() => {}) : Promise.resolve(new Response(null, { status: 200 }));
    });
    api.beta.submissions = {
        create: async () => ({ data: { id: `s${++created}` }, upload: upload() }),
        complete: async (id) => (completed.push(id), { data: { id, status: 'processing' } }),
    };
    const id = await enqueue(sung());
    const stuck = sendAll();
    await until(() => ups === 1, 'the upload begun');
    assert(sendAll() === stuck && ups === 1, 'a call meanwhile joins it');
    later();
    await sendAll();
    await stuck;
    assert(ups >= 2 && completed.length === 1, `${ups} uploads, completed: ${completed}`);
    assert(!(await db.get('betaTakes', id)) && !outbox.sending && !outbox.takes.length, 'sent, so it leaves the device');
}));

test('saves go on: an answer that comes after a run was ended never takes a take off the device', () => signedIn(async (later) => {
    let answer;
    let calls = 0;
    useTransport(async () => new Response(null, { status: 200 }));
    api.beta.submissions = {
        create: async () => ({ data: { id: 's1' }, upload: upload() }),
        complete: () => (++calls === 1 ? new Promise((resolve) => (answer = resolve)) : Promise.reject(Object.assign(new Error('busy'), { status: 500, code: 'server_error' }))),
    };
    const id = await enqueue(sung());
    const stuck = sendAll();
    await until(() => answer, 'the confirming begun');
    later();
    await sendAll();
    await stuck;
    answer({ data: { id: 's1', status: 'processing' } });
    await settle();
    assert(calls >= 2 && !!(await db.get('betaTakes', id)) && !!(await db.get('audio', `betaTake:${id}`)), 'the take and its sound are still here');
    assert(outbox.takes[0]?.state === 'waiting' && !outbox.sending, JSON.stringify(outbox.takes));
}));

test('saves go on: the course\'s progress is asked for again after a question that hung', () => signedIn(async (later) => {
    await loadLearning();
    let shows = 0;
    const saved = [];
    api.account.learning = {
        show: () => (++shows === 1 ? new Promise(() => {}) : Promise.resolve({ data: { version: 3, epoch: learning.epoch, progress: { lessons: { 'from-elsewhere': { stars: 2 } } } } })),
        update: async (body) => void saved.push(body),
    };
    const stuck = syncLearning();
    await until(() => shows === 1, 'the account asked');
    syncLearning();
    await settle();
    assert(shows === 1, 'a call meanwhile joins it');
    later();
    await syncLearning();
    await stuck;
    assert(shows === 2 && learning.progress.lessons['from-elsewhere']?.stars === 2, `${shows} asked`);
    assert(saved.length <= 1 && saved.every((body) => body.version === 3), 'saved once, from what the account had');
}));

test('saves go on: a song of their own whose save hangs is saved by the next sync, and nothing waits for it for good', () => signedIn(async (later) => {
    const was = api.templates;
    const template = { ...(await loadTemplate('amazing-grace')), id: '0f8f6a52-1111-4222-8333-444455556666', version: 1 };
    for (const key of await db.keys('templates')) await db.remove('templates', key);
    await db.put('templates', { id: template.id, template, visibility: 'private', libraryOptIn: false, savedVersion: 0, state: 'device', pending: true, deleted: false, createdAt: 1, updatedAt: 1 });
    const versions = [];
    api.templates = {
        ...was,
        mine: async () => ({ data: [], meta: { nextCursor: null } }),
        save: (id, body) => (versions.push(body.template.version), versions.length === 1 ? new Promise(() => {}) : Promise.resolve({ data: { id, version: body.template.version, visibility: 'private', libraryOptIn: false } })),
    };
    try {
        const stuck = loadMine();
        await until(() => versions.length === 1, 'the save begun');
        loadMine();
        await settle();
        assert(versions.length === 1, 'a call meanwhile joins it');
        later();
        await loadMine();
        await stuck;
        const kept = await db.get('templates', template.id);
        assert(versions.join() === '1,1' && kept.state === 'saved' && !kept.pending && !mine.syncing, `${versions}: ${kept.state}`);
    } finally {
        api.templates = was;
    }
}));

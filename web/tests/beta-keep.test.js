// A singer's takes are never lost or mixed up (js/beta-drafts.js, js/beta-outbox.js, js/beta-clip.js; the singers' UX report,
// 2026-12-08): one recorded and not sent stays on the device, for its account alone, until one is sent or they delete it;
// takes waiting for a signal go in the order sung, the newest chosen last; one take at a time, with no song under it.
import { api, ApiError, useTransport } from '/js/api.js';
import { mockFetch } from '/js/api-mock.js';
import { engine, unlock } from '/js/audio.js';
import { checkClip, recordClip, takeSeconds } from '/js/beta-clip.js';
import * as db from '/js/db.js';
import { draftTake, drafts, dropDraft, keepDraft, loadDrafts } from '/js/beta-drafts.js';
import { enqueue, loadOutbox, outbox, sendAll } from '/js/beta-outbox.js';
import { account } from '/js/stores/account.js';
import { assert, close, test } from './harness.js';

const RATE = 48000;
const take = (value = 0.25, seconds = 1) => ({ samples: new Float32Array(Math.round(seconds * RATE)).fill(value), sampleRate: RATE, sungSeconds: seconds });
const of = (id) => drafts.list.filter((d) => d.assignmentId === id);
const queued = (assignmentId) => ({ assignmentId, templateId: null, partKey: null, samples: take().samples, sampleRate: RATE, latencyFrames: 0, device: 'x', mic: '', scores: { verdict: 'ready' }, note: null });

/** `body` on a device of its own, signed in as the singer 'u1'. */
async function asSinger(body) {
    const was = { me: account.me, loaded: account.loaded, submissions: api.beta.submissions, update: api.account.update };
    db.useDatabase('stackapella-test-beta-keep');
    try {
        for (const store of ['meta', 'audio', 'betaTakes']) for (const key of await db.keys(store)) await db.remove(store, key);
        api.account.update = async () => ({ data: { ...account.me } });
        Object.assign(account, { me: { id: 'u1', betaSinger: true }, loaded: true });
        await loadDrafts();
        await loadOutbox();
        await body();
    } finally {
        api.beta.submissions = was.submissions;
        api.account.update = was.update;
        Object.assign(account, { me: was.me, loaded: was.loaded });
        useTransport(mockFetch);
        drafts.list = [];
        outbox.takes = [];
        db.useDatabase('stackapella-test');
    }
}

/** The server's side of sending: what reached it, in order; `fails(id)` is asked of each take's upload. */
function server(fails = () => false) {
    const got = [];
    let n = 0;
    const of = {};
    useTransport(async () => new Response('', { status: 200 })); // the upload itself
    api.beta.submissions = {
        create: async ({ assignmentId, sha256 }) => {
            const id = `s${++n}`;
            of[id] = { assignmentId, sha256 };
            if (fails(assignmentId, n)) throw new TypeError('Failed to fetch');
            return { data: { id }, upload: { url: `${location.origin}/upload`, method: 'PUT', headers: {}, expiresAt: new Date(Date.now() + 3.6e6).toISOString() } };
        },
        complete: async (id) => (got.push(of[id]), { data: { id, status: 'processing' } }),
    };
    return got;
}

test('singers: a take recorded and not sent is there again after a reload', () => asSinger(async () => {
    await keepDraft({ assignmentId: 'c1', take: take(0.5), check: { ready: true } });
    drafts.list = []; // the page goes, and comes back
    await loadDrafts();
    const [kept] = of('c1');
    assert(kept?.check.ready, JSON.stringify(kept));
    const heard = await draftTake(kept.id);
    assert(heard.sampleRate === RATE && heard.samples.length === RATE, `${heard.samples.length} frames`);
    close(heard.samples[100], 0.5, 1e-3, 'the same sound');
}));

test('singers: sung again, the first is kept beside it until they delete it', () => asSinger(async () => {
    const first = await keepDraft({ assignmentId: 'c1', take: take(0.5), check: { ready: true } });
    const second = await keepDraft({ assignmentId: 'c1', take: take(0.1), check: { ready: false, quiet: true } });
    await keepDraft({ assignmentId: 'c2', take: take(0.2), check: { ready: true } });
    assert(of('c1').map((d) => d.id).join() === [first.id, second.id].join(), 'both, in the order sung');
    await dropDraft(second.id);
    assert(of('c1').map((d) => d.id).join() === first.id && of('c2').length === 1, 'only the one they deleted');
    assert(!(await db.keys('audio')).some((key) => String(key).includes(second.id)), 'and its sound');
}));

test('singers: nobody else signing in on this device can reach a take', () => asSinger(async () => {
    await keepDraft({ assignmentId: 'c1', take: take(), check: { ready: true } });
    await enqueue(queued('c2'));
    const got = server();
    account.me = { id: 'u2', betaSinger: true };
    await loadDrafts();
    await loadOutbox();
    assert(drafts.list.length === 0 && outbox.takes.length === 0, 'the first singer’s takes are shown');
    await sendAll();
    assert(got.length === 0 && (await db.all('betaTakes')).length === 1, 'the first singer’s take was sent, or thrown away');
    account.me = { id: 'u1', betaSinger: true };
    await loadDrafts();
    await loadOutbox();
    assert(of('c1').length === 1 && outbox.takes.length === 1, 'theirs again when they’re back');
}));

test('singers: no room to keep a take, it’s still here to send', () => asSinger(async () => {
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    try {
        const kept = await keepDraft({ assignmentId: 'c1', take: take(0.5), check: { ready: true } });
        assert(kept.unsaved && (await draftTake(kept.id)).samples.length === RATE, 'the take went');
    } finally {
        IDBObjectStore.prototype.put = real;
    }
}));

test('singers: takes waiting for a signal go in the order sung, and the newest of a clip is the last to arrive', () => asSinger(async () => {
    const sha = {};
    const realUuid = crypto.randomUUID;
    // Ids that sort the wrong way round: they were sent in their ids' order.
    let n = 9;
    crypto.randomUUID = () => `${n--}0000000-0000-4000-8000-000000000000`;
    try {
        for (const [name, value] of [['old', 0.1], ['middle', 0.2], ['new', 0.3]]) {
            await enqueue({ ...queued('c1'), samples: take(value).samples });
            sha[(await db.all('betaTakes')).sort((a, b) => b.createdAt - a.createdAt)[0].sha256] = name;
            await new Promise((r) => setTimeout(r, 5));
        }
    } finally {
        crypto.randomUUID = realUuid;
    }
    const got = server();
    await sendAll();
    assert(got.map((g) => sha[g.sha256]).at(-1) === 'new', `sent ${got.map((g) => sha[g.sha256])}`);
    assert((await db.all('betaTakes')).length === 0, 'none left behind');
}));

test('singers: an older take that couldn’t go never follows the newer one that did', () => asSinger(async () => {
    await enqueue({ ...queued('c1'), samples: take(0.1).samples });
    const oldest = (await db.all('betaTakes'))[0];
    await new Promise((r) => setTimeout(r, 5));
    await enqueue({ ...queued('c1'), samples: take(0.3).samples });
    const got = server((_, n) => n === 1); // the first try, the older one's, fails
    await sendAll();
    await sendAll();
    assert(got.length === 1 && got[0].sha256 !== oldest.sha256, 'the older one went after the newer');
    assert((await db.all('betaTakes')).length === 0, 'the older one is still waiting');
}));

test('singers: once a take arrives, the others of its clip go; one sung since stays', () => asSinger(async () => {
    await keepDraft({ assignmentId: 'c1', take: take(0.1), check: { ready: true } });
    await keepDraft({ assignmentId: 'c2', take: take(0.1), check: { ready: true } });
    await new Promise((r) => setTimeout(r, 5));
    await enqueue(queued('c1'));
    await new Promise((r) => setTimeout(r, 5));
    const since = await keepDraft({ assignmentId: 'c1', take: take(0.4), check: { ready: true } });
    server();
    await sendAll();
    assert(of('c1').map((d) => d.id).join() === since.id && of('c2').length === 1, JSON.stringify(drafts.list.map((d) => d.assignmentId)));
}));

test('singers: one clip records at a time, with no song under it', async () => {
    await unlock();
    engine.setLoopback(true);
    engine.setPart('a-song', new Float32Array(RATE).fill(0.1), RATE, { volume: 1, pan: 0, audible: true, offsetSeconds: 0 });
    const first = await recordClip({ seconds: 2, check: 'level' });
    try {
        assert(engine.parts.size === 0, 'the studio’s song plays under the clip');
        assert((await recordClip({ seconds: 2, check: 'level' })) === null, 'a second clip began over the first');
    } finally {
        await first.stop();
        await first.done;
        engine.setLoopback(false);
    }
    const again = await recordClip({ seconds: 2, check: 'level' });
    assert(again, 'the next can be recorded once it’s over');
    await again.stop();
});

test('singers: a take cut off by a call says so, and the next one records', async () => {
    await unlock();
    engine.setLoopback(true);
    try {
        const run = await recordClip({ seconds: 5, check: 'level' });
        await new Promise((resolve) => { const look = () => (engine.positionSeconds() > 0.6 ? resolve() : requestAnimationFrame(look)); look(); });
        await engine.ctx.suspend(); // as a call does
        const cut = await Promise.race([run.done, new Promise((r) => setTimeout(() => r('still recording'), 3000))]);
        assert(cut?.interrupted === true, `after the call: ${JSON.stringify(cut?.interrupted ?? cut)}`);
        assert(!checkClip({ ...cut, samples: take(0.3, 3).samples }, 2, 'level').ready, 'half a take is called ready');
        await unlock();
        const next = await recordClip({ seconds: 2, check: 'level' });
        assert(next, 'nothing records after the call');
        await next.stop();
    } finally {
        engine.setLoopback(false);
    }
});

test('singers: a clip runs until they stop it, with time to spare', () => {
    assert(takeSeconds(17) >= 34 && takeSeconds(2) >= 15, `${takeSeconds(17)}, ${takeSeconds(2)}`);
    assert(takeSeconds(10, 'level') >= 25, `${takeSeconds(10, 'level')}`);
});

/** What's still on the device of a take: its row and its sound. */
const still = async (id) => ({ row: await db.get('betaTakes', id), sound: !!(await db.get('audio', `betaTake:${id}`)) });

test('singers: a take stays on the device while the server is still checking its file, is asked about again, not sent again, and goes once it is named as saved', () => asSinger(async () => {
    server();
    let ups = 0;
    useTransport(async () => (ups++, new Response('', { status: 200 })));
    const answers = [{ data: { status: 'uploading' } }, { data: { status: 'uploading' } }, undefined, {}, { data: { status: 'some-new-one' } }, { data: { status: 'processing' } }];
    let asked = 0;
    api.beta.submissions.complete = async () => answers[asked++];
    await keepDraft({ assignmentId: 'c1', take: take(0.5), check: { ready: true } });
    const id = await enqueue(queued('c1'));
    for (let i = 1; i < answers.length; i++) {
        await sendAll();
        const { row, sound } = await still(id);
        assert(asked === i && ups === 1, `asked ${asked}, sent ${ups} times`);
        assert(row?.state === 'waiting' && row.uploaded && sound, `answer ${i} (${JSON.stringify(answers[i - 1])}): ${JSON.stringify(row)}, its sound ${sound}`);
        assert(of('c1').length === 1, 'and so does the one kept before it was sent');
    }
    await sendAll();
    const { row, sound } = await still(id);
    assert(!row && !sound && ups === 1 && !of('c1').length, 'saved: it leaves the device, sent once in all');
}));

test('singers: a take whose row is gone from the server is sent again from the start; one it cannot read stays until it is removed', () => asSinger(async () => {
    const got = server();
    const { create, complete } = api.beta.submissions;
    let created = 0;
    api.beta.submissions.create = (body) => (created++, create(body));
    api.beta.submissions.complete = async () => ({ data: { status: 'uploading' } });
    const id = await enqueue(queued('c1'));
    await sendAll();
    api.beta.submissions.complete = async (which) => {
        if (which === 's1') throw new ApiError({ status: 404, code: 'not_found', operation: 'beta.submissions.complete' }); // never confirmed: gone after an hour
        return complete(which);
    };
    await sendAll();
    assert(created === 2 && got.length === 1 && !(await still(id)).row, `made ${created} times, in: ${got.length}`);

    api.beta.submissions.complete = async () => ({ data: { status: 'failed' } });
    const other = await enqueue(queued('c2'));
    await sendAll();
    await sendAll();
    const { row, sound } = await still(other);
    assert(row?.state === 'refused' && sound && created === 3, `${JSON.stringify(row)}, made ${created} times`);
}));

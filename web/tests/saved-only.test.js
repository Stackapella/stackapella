// A recording leaves this device only on an answer that names it as saved, never on a 2xx alone (js/api.js isSaved, savedBy; docs/decisions.md,
// 2026-12-27): here the AI choir's clips. The singers' takes are in beta-keep.test.js, a project's in sync.test.js.
import { api, ApiError, isSaved, savedBy, useTransport } from '/js/api.js';
import { mockFetch } from '/js/api-mock.js';
import { joinBegun, joinWithClip, leaveBegun, sendClip, sendGuidedClip } from '/js/own-choir.js';
import { assert, test } from './harness.js';

const caught = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));

test('saved only: a file still being checked is asked about again, and anything but a name for "saved" is not saved', async () => {
    const answers = ['uploading', 'uploading', 'queued'];
    let asked = 0;
    const record = await savedBy('choir', async () => ({ data: { status: answers[asked++] } }), { every: 1 });
    assert(record.status === 'queued' && asked === 3, `asked ${asked}`);
    asked = 0;
    const { error } = await caught(savedBy('choir', async () => (asked++, { data: { status: 'uploading' } }), { every: 1, times: 3 }));
    assert(error?.code === 'upload_pending' && asked === 4, `${error}, asked ${asked}`);
    for (const answer of [null, undefined, {}, { data: null }, { data: { status: 'failed' } }, { data: { status: 'deleted' } }, { data: { status: 'new' } }]) {
        assert((await caught(savedBy('choir', async () => answer, { every: 1 }))).error?.code === 'upload_pending', JSON.stringify(answer) ?? 'nothing');
    }
    for (const kind of ['take', 'submission', 'choir', 'member']) for (const status of ['uploading', 'failed', undefined]) assert(!isSaved(kind, { status }), `${kind} ${status}`);
});

test('saved only: a choir clip the server does not say it has is not sent, so whoever sent it keeps the singing', async () => {
    const was = api.ownChoir.requests;
    const gone = [];
    let status = 'failed'; // an upload that never came is, after an hour
    useTransport(async (url, init) => (init.operation === 'upload' ? new Response('', { status: 200 }) : mockFetch(url, init)));
    api.ownChoir.requests = {
        ...was,
        create: async () => ({ data: { id: 'r1', status: 'uploading' }, upload: { url: `${location.origin}/upload`, method: 'PUT', headers: {} } }),
        complete: async () => ({ data: { id: 'r1', status } }),
        delete: async (id) => void gone.push(id),
    };
    const clip = { templateId: 'amazing-grace', partKey: 'soprano', samples: new Float32Array(4800).fill(0.1), sampleRate: 48000, startSeconds: 0 };
    try {
        assert((await caught(sendClip(clip))).error?.code === 'upload_pending' && !gone.length, `a failed request is only forgotten, never deleted: ${gone}`);
        status = 'queued';
        assert((await sendClip(clip)).status === 'queued' && !gone.length, 'and one it has is');
    } finally {
        api.ownChoir.requests = was;
        useTransport(mockFetch);
    }
});

/** The choir's requests answered here: `complete` by the list given, one a time (a code is refused, 'lost' never comes back), each upload by `uploads`. */
async function choirServer(answers, uploads, run) {
    const was = api.ownChoir.requests;
    const seen = [];
    useTransport(async (url, init) => {
        if (init.operation !== 'upload') return mockFetch(url, init);
        seen.push('upload');
        if (uploads.shift() === false) throw new TypeError('the line dropped');
        return new Response('', { status: 200 });
    });
    api.ownChoir.requests = {
        ...was,
        create: async () => (seen.push('create'), { data: { id: 'r1', status: 'uploading' }, upload: { url: `${location.origin}/upload`, method: 'PUT', headers: {} } }),
        complete: async () => {
            const answer = answers.shift();
            seen.push(`complete:${answer}`);
            if (answer === 'lost') throw new ApiError({ status: 0, code: 'offline' });
            if (answer.startsWith('upload_')) throw new ApiError({ status: 409, code: answer });
            return { data: { id: 'r1', status: answer } };
        },
        delete: async () => {
            seen.push('delete');
            await new Promise((resolve) => setTimeout(resolve, 30)); // a create that doesn't wait for it would be refused
            seen.push('deleted');
        },
    };
    try {
        await run(seen);
    } finally {
        api.ownChoir.requests = was;
        useTransport(mockFetch);
    }
}

const tune = (level) => ({ templateId: 'amazing-grace', partKey: 'soprano', samples: new Float32Array(4800).fill(level), sampleRate: 48000, startSeconds: 0 });
const held = (level) => ({ templateId: 'amazing-grace', partKey: 'soprano', notes: [60, 62, 64, 60, 62, 64], samples: new Float32Array(4800).fill(level), sampleRate: 48000 });

for (const [name, send, clip] of [['a clip', sendClip, tune], ['the held notes', sendGuidedClip, held]]) {
    test(`saved only: ${name} whose answer was lost is asked about first, and not sent again when it's there`, () =>
        choirServer(['lost', 'queued'], [], async (seen) => {
            assert((await send(clip(0.2))).status === 'queued', 'sent');
            assert(seen.join() === 'create,upload,complete:lost,complete:queued', seen.join());
        }));

    test(`saved only: ${name} that may already be being made is never deleted, and Send again asks about the same one`, () =>
        choirServer(['lost', 'lost', 'rendering'], [], async (seen) => {
            assert((await caught(send(clip(0.3)))).error?.code === 'offline', 'the first Send says so');
            assert(seen.join() === 'create,upload,complete:lost,complete:lost', seen.join());
            assert((await send(clip(0.3))).status === 'rendering' && seen.slice(4).join() === 'complete:rendering', seen.join());
        }));

    test(`saved only: ${name} the server says didn't arrive is sent again, and its request goes only when that fails too`, async () => {
        await choirServer(['lost', 'upload_incomplete', 'queued'], [], async (seen) => {
            assert((await send(clip(0.4))).status === 'queued', 'sent');
            assert(seen.join() === 'create,upload,complete:lost,complete:upload_incomplete,upload,complete:queued', seen.join());
        });
        await choirServer(['lost', 'upload_incomplete', 'upload_incomplete'], [true, false], async (seen) => {
            assert((await caught(send(clip(0.5)))).error, 'it says so');
            assert(seen.join() === 'create,upload,complete:lost,complete:upload_incomplete,upload,complete:upload_incomplete,delete', seen.join());
        });
        // "Not there" said while the server was still taking it in: asked once more before the request would go.
        await choirServer(['lost', 'upload_incomplete', 'queued'], [true, false], async (seen) => {
            assert((await send(clip(0.7))).status === 'queued' && !seen.includes('delete'), seen.join());
        });
        await choirServer([], [false, false], async (seen) => {
            assert((await caught(send(clip(0.6)))).error, 'it says so');
            assert(seen.join() === 'create,upload,upload,delete', seen.join());
        });
    });
}

test('saved only: a song that failed on the server is never deleted by Send, so a free song given back stays given back', () =>
    choirServer(['lost', 'lost', 'failed', 'queued'], [], async (seen) => {
        await caught(sendClip(tune(0.3)));
        assert((await caught(sendClip(tune(0.3)))).error, 'it says so');
        assert((await sendClip(tune(0.3))).status === 'queued', 'and the next Send is a new song');
        assert(seen.join() === 'create,upload,complete:lost,complete:lost,complete:failed,create,upload,complete:queued', seen.join());
    }));

test('saved only: a new singing settles the one before it, which goes only if the server says it never came', async () => {
    await choirServer(['lost', 'lost', 'upload_incomplete', 'queued'], [], async (seen) => {
        await caught(sendClip(tune(0.3)));
        assert((await sendClip(tune(0.4))).status === 'queued', 'sent');
        assert(seen.slice(4).join() === 'complete:upload_incomplete,delete,deleted,create,upload,complete:queued', seen.join());
    });
    await choirServer(['lost', 'lost', 'rendering', 'queued'], [], async (seen) => {
        await caught(sendClip(tune(0.3)));
        await sendClip(tune(0.4));
        assert(!seen.includes('delete'), seen.join());
    });
});

/** A friend's invite, used once: `accept` answers the first time only. */
async function joinServer(answers, uploads, run) {
    const { invites, members } = api.ownChoir;
    let used = false;
    await choirServer(answers, uploads, async (seen) => {
        api.ownChoir.invites = {
            ...invites,
            accept: async () => {
                seen.push('accept');
                if (used) throw new ApiError({ status: 409, code: 'invite_closed' });
                used = true;
                return { data: { id: 'm1', status: 'uploading' }, upload: { url: `${location.origin}/upload`, method: 'PUT', headers: {} } };
            },
        };
        api.ownChoir.members = { complete: api.ownChoir.requests.complete, delete: async (id) => void seen.push(`leave:${id}`) };
        try {
            await run(seen);
        } finally {
            Object.assign(api.ownChoir, { invites, members });
        }
    });
}

const joining = { partKey: 'soprano', parts: ['alto'], samples: new Float32Array(4800).fill(0.2), sampleRate: 48000, startSeconds: 0 };

test("saved only: a friend whose singing did arrive, its answer lost, is in the choir at the next try, never 'closed'", () =>
    joinServer(['lost', 'lost', 'on_its_way'], [], async (seen) => {
        assert((await caught(joinWithClip('tok-a', joining))).error?.code === 'offline' && joinBegun('tok-a'), 'the joining is kept');
        assert((await joinWithClip('tok-a', joining)).status === 'on_its_way' && !joinBegun('tok-a'), 'and finished');
        assert(seen.join() === 'accept,upload,complete:lost,complete:lost,complete:on_its_way', seen.join());
    }));

test("saved only: a friend whose singing didn't arrive sends the same singing again, on the same joining", () =>
    joinServer(['waiting_minutes'], [false, false, true], async (seen) => {
        assert((await caught(joinWithClip('tok-b', joining))).error, 'it says so');
        assert((await joinWithClip('tok-b', joining)).status === 'waiting_minutes', 'sent');
        assert(seen.join() === 'accept,upload,upload,upload,complete:waiting_minutes', seen.join());
    }));

test('saved only: "No thanks" after a joining that did not finish leaves the choir, one the server gave up on too', async () => {
    await joinServer([], [false, false], async (seen) => {
        await caught(joinWithClip('tok-c', joining));
        await leaveBegun('tok-c');
        assert(!joinBegun('tok-c') && seen.at(-1) === 'leave:m1', seen.join());
        await leaveBegun('tok-c');
        assert(seen.filter((x) => x.startsWith('leave')).length === 1, 'left once');
    });
    await joinServer(['failed'], [], async (seen) => {
        assert((await caught(joinWithClip('tok-d', joining))).error?.code === 'upload_pending' && joinBegun('tok-d'), 'their place is still held');
        await leaveBegun('tok-d');
        assert(seen.join() === 'accept,upload,complete:failed,leave:m1', seen.join());
    });
});

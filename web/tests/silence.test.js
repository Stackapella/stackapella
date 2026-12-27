// No endless waits (js/silence.js, js/one-run.js, js/api.js; docs/decisions.md, 2026-12-27): a request that's never answered ends, one that's slow but
// still coming doesn't, and work that goes one run at a time never stands still for good.
import '/js/admin/operations.js'; // adds the admin's to api, for the test of its reads
import { api, ApiError, askedIn, serverReachable, uploadTo, useTransport } from '/js/api.js';
import { mockFetch } from '/js/api-mock.js';
import { t } from '/js/i18n.js';
import { STILL_MS, oneRun } from '/js/one-run.js';
import { QUIET, bodyOf, fetchFile, silence, uploadTime } from '/js/silence.js';
import { assert, test } from './harness.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const never = () => new Promise(() => {});
const caught = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));
/** Whether it's over within `ms`. */
const over = (promise, ms) => Promise.race([promise.then(() => true, () => true), wait(ms).then(() => false)]);

/** `work` with short limits, and the app's own transport back after it. */
async function short(work, { question = 150, save = 400, outside = 400 } = {}) {
    const usual = { ...QUIET };
    Object.assign(QUIET, { question, save, outside });
    try {
        await work();
    } finally {
        Object.assign(QUIET, usual);
        useTransport(mockFetch);
    }
}

/** A JSON answer that comes in `pieces`, `gap` ms apart; with `stops`, it's never finished. */
const inPieces = (pieces, gap, { stops = false } = {}) => new Response(new ReadableStream({
    async start(controller) {
        for (const piece of pieces) {
            await wait(gap);
            controller.enqueue(new TextEncoder().encode(piece));
        }
        if (!stops) controller.close();
    },
}), { status: 200, headers: { 'Content-Type': 'application/json' } });

test('no endless waits: a question that is never answered ends, whether or not the request heeds its signal', () => short(async () => {
    for (const heeds of [true, false]) {
        let signal;
        useTransport((url, init) => new Promise((_, reject) => {
            signal = init.signal;
            if (heeds) signal.addEventListener('abort', () => reject(new DOMException('ended', 'AbortError')));
        }));
        const began = performance.now();
        const { error } = await caught(api.account.learning.show());
        const took = performance.now() - began;
        assert(error instanceof ApiError && error.code === 'offline' && error.noAnswer === true, `heeds ${heeds}: ${error}`);
        assert(signal.aborted, 'the request itself is ended');
        assert(took >= 140 && took < 3000, `${took} ms`);
    }
    // The next one is asked: nothing holds the line.
    useTransport(async () => new Response('{"data":[1]}', { status: 200 }));
    assert((await api.account.learning.show()).data[0] === 1, 'the next question is answered');
}));

test('no endless waits: an answer that stops half way ends too; a slow one that keeps coming is never cut', () => short(async () => {
    useTransport(async () => inPieces(['{"data":'], 10, { stops: true }));
    const { error } = await caught(api.account.learning.show());
    assert(error?.code === 'offline' && error.noAnswer, `half an answer: ${error}`);

    useTransport(async () => inPieces(['{"da', 'ta":[', '1,', '2,', '3', ']', '}'], 60));
    const began = performance.now();
    const { value, error: cut } = await caught(api.account.learning.show());
    assert(!cut && value.data.join() === '1,2,3', `cut: ${cut}`);
    assert(performance.now() - began > QUIET.question * 2, 'it took longer than the limit in all');
}));

test('no endless waits: a line that fails half way through the answer is a connection that failed', () => short(async () => {
    useTransport(async () => new Response(new ReadableStream({ start: (controller) => controller.error(new Error('gone')) }), { status: 200 }));
    const { error } = await caught(api.account.learning.show());
    assert(error instanceof ApiError && error.code === 'offline' && !error.noAnswer, String(error));
}));

test('no endless waits: what a run saves has longer; what someone pressed is never ended, the same change too', () => short(async () => {
    const free = [];
    useTransport(() => new Promise((resolve) => free.push(() => resolve(new Response(null, { status: 204 })))));
    const run = { signal: new AbortController().signal, heard: () => {} };
    const saves = askedIn(run, () => ({
        'projects.save': api.projects.save('p', {}),
        'projects.delete': api.projects.delete('p', { version: 1, changeId: 'c' }),
        'parts.save': api.parts.save('a', {}),
        'takes.create': api.takes.create({}),
        'takes.complete': api.takes.complete('t'),
        'account.learning.update': api.account.learning.update({}),
        'beta.submissions.complete': api.beta.submissions.complete('s'),
    }));
    const pressed = { restore: api.projects.restore('p'), 'delete a take': api.takes.delete('t'), contact: api.support.create({}), name: api.account.update({ displayName: 'A' }) };
    const ends = Object.fromEntries(Object.entries({ ...saves, ...pressed }).map(([name, promise]) => [name, caught(promise)]));
    for (const name of Object.keys(saves)) assert(!(await over(ends[name], 1)), `${name} is still waited for`);
    await wait(200);
    for (const name of Object.keys(saves)) assert(!(await over(ends[name], 1)), `${name}: longer than a question`);
    for (const name of Object.keys(saves)) {
        const { error } = await ends[name];
        assert(error?.code === 'offline' && error.noAnswer, `${name}: ${error}`);
    }
    await wait(400);
    for (const name of Object.keys(pressed)) assert(!(await over(ends[name], 1)), `${name} was ended`);
    free.forEach((answer) => answer());
    for (const name of Object.keys(pressed)) assert(!(await ends[name]).error, `${name}: its answer is heard, however late`);
}));

test('no endless waits: what the server waits on others for, and an admin\'s reads, have longer than a question', () => short(async () => {
    useTransport(never);
    const asked = {
        schedules: api.eventSchedule.schedules.list(), members: api.groups.eventSchedule.members({ params: { id: 'g' } }), rehearsals: api.groups.rehearsals.list({ params: { id: 'g' } }),
        connect: api.coach.connect.show(), growth: api.admin.growth.show(), plain: api.account.learning.show(),
    };
    const ends = Object.fromEntries(Object.entries(asked).map(([name, promise]) => [name, caught(promise)]));
    // Each one's time begins once it's sent, which a busy computer can be late with: so by the plain one's end, not by the clock.
    assert(await over(ends.plain, 1000), 'plain after a question\'s time');
    for (const name of Object.keys(asked)) assert((await over(ends[name], 1)) === (name === 'plain'), `${name} after a question's time`);
    for (const name of Object.keys(asked)) assert((await ends[name]).error?.noAnswer, `${name} ends too`);
}, { outside: 1500 }));

test('no endless waits: "does the server answer" is told no', () => short(async () => {
    const real = window.fetch;
    window.fetch = never;
    try {
        assert((await Promise.race([serverReachable(), wait(3000).then(() => 'never')])) === false, 'no answer, no server');
    } finally {
        window.fetch = real;
    }
}));

test('no endless waits: a file ends when it goes silent, and comes whole when it is slow', () => short(async () => {
    const real = window.fetch;
    try {
        window.fetch = never;
        const { error } = await caught(fetchFile('/x'));
        assert(error instanceof TypeError && error.noAnswer, `as a line that fails: ${error}`);
        window.fetch = async () => inPieces(['a'], 5, { stops: true });
        assert((await caught(fetchFile('/x'))).error?.noAnswer, 'half a file');
        window.fetch = async () => inPieces(['ab', 'cd', 'ef', 'gh'], 80);
        let heard = 0;
        const response = await fetchFile('/x', {}, { heard: () => heard++ });
        assert(response.ok && (await response.text()) === 'abcdefgh' && heard === 5, `slow and whole, ${heard} signs of life`);
        window.fetch = async () => new Response('no', { status: 404 });
        assert((await fetchFile('/x')).status === 404, 'a refusal is still an answer');
        const stop = new AbortController();
        window.fetch = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('ended'))));
        const ended = caught(fetchFile('/x', {}, { signal: stop.signal }));
        stop.abort();
        assert((await ended).error?.message === 'ended', 'ended with the run that asked');
    } finally {
        window.fetch = real;
    }
}));

test('no endless waits: an upload has time for its size, and for as long as it moves', async () => {
    assert(uploadTime(0) === 60_000 && uploadTime(1_250_000) === 160_000, `100 kbit/s: ${uploadTime(1_250_000)}`);
    const real = window.XMLHttpRequest;
    const sent = [];
    let does;
    window.XMLHttpRequest = class {
        upload = {};
        headers = {};
        open(method, url) { Object.assign(this, { method, url }); }
        setRequestHeader(name, value) { this.headers[name] = value; }
        send(body) { sent.push(this); this.body = body; does(this); }
        abort() { this.aborted = true; this.onabort?.(); }
    };
    const upload = { url: 'https://files.example.com/take', method: 'PUT', headers: { 'Content-Type': 'audio/wav', 'Content-Length': '4' } };
    try {
        await short(async () => {
            const { sendFile } = await import('/js/silence.js');
            const go = () => caught(sendFile(upload.url, { ...upload, body: new Blob(['abcd']) }));
            does = () => {};
            const { error } = await go();
            assert(error instanceof TypeError && error.noAnswer && sent[0].aborted, `never moves: ${error}`);
            assert(sent[0].headers['Content-Type'] === 'audio/wav' && !('Content-Length' in sent[0].headers), 'the browser writes its own headers');
            does = async (request) => {
                for (let loaded = 1; loaded <= 4; loaded++) {
                    await wait(80);
                    request.upload.onprogress({ loaded });
                }
                await wait(80);
                Object.assign(request, { status: 200 }).onload();
            };
            const slow = await go();
            assert(slow.value?.ok && slow.value.status === 200, `slow but moving: ${slow.error}`);
            does = (request) => Object.assign(request, { status: 403 }).onload();
            assert((await go()).value?.ok === false, 'a refusal');
            does = (request) => request.onerror();
            assert((await go()).error instanceof TypeError, 'a line that fails');
        }, { question: 150, save: 150 });
    } finally {
        window.XMLHttpRequest = real;
    }
});

test('no endless waits: a take that stops going up is not known to be there', () => short(async () => {
    useTransport(async () => { throw Object.assign(new TypeError('no answer'), { noAnswer: true }); });
    const { error } = await caught(uploadTo({ url: 'https://files.example.com/x', method: 'PUT', headers: {} }, new Blob(['a'])));
    assert(error instanceof ApiError && error.code === 'offline', String(error));
}));

test('no endless waits: a watch that is over ends nothing, and a body is whole however it comes', async () => {
    const quiet = silence(30);
    quiet.begin();
    quiet.over();
    quiet.heard();
    await wait(80);
    assert(!quiet.out && !quiet.signal.aborted, 'over is over');
    assert(new TextDecoder().decode(await bodyOf(new Response('été'))) === 'été' && (await bodyOf(new Response(null))).length === 0, 'the bytes');
});

test('no endless waits: "You\'re offline" only when the device says so', () => {
    const mine = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    try {
        for (const [onLine, words] of [[true, "We couldn't reach Stackapella. Check your connection, then try again."], [false, "You're offline. Check your connection, then try again."]]) {
            Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => onLine });
            assert(t('common.offline') === words, `${onLine}: ${t('common.offline')}`);
        }
    } finally {
        if (mine) Object.defineProperty(navigator, 'onLine', mine);
        else delete navigator.onLine;
    }
});

test('one run: a call joins the run under way, and one that stands still is over before the next begins', async () => {
    const seen = [];
    let n = 0;
    let joined = 0;
    const go = oneRun(async (run) => {
        const me = ++n;
        seen.push(`${me} begins`);
        try {
            if (me === 1) await run.outside(never);
            seen.push(`${me} done`);
        } finally {
            await wait(40); // its last write to the device
            seen.push(`${me} over`);
        }
    }, { still: 100, joined: () => joined++ });
    const first = caught(go());
    const same = caught(go());
    assert(joined === 1 && n === 1, 'joined');
    await wait(140);
    const second = go();
    const third = go(); // while the first one is on its way out: it joins the one that's next
    await Promise.all([second, third]);
    assert(!(await first).error && !(await same).error, 'whoever waited for the one that stood still is let go');
    assert(seen.join() === '1 begins,1 over,2 begins,2 done,2 over', seen.join());
    await go();
    assert(n === 3, 'and it goes on');
});

test('one run: signs of life keep it, a late answer after its end is not heard, and another account waits for no one', async () => {
    const heard = [];
    let answer;
    const slow = oneRun(async (run) => {
        for (let i = 0; i < 6; i++) await run.outside(() => wait(40));
        heard.push('slow done');
    }, { still: 100 });
    const going = slow();
    await wait(160);
    await Promise.all([slow(), going]);
    assert(heard.join() === 'slow done', 'a slow one that moves is never ended');

    const go = oneRun(async (run, key) => {
        if (key === 'a' && !answer) heard.push(await run.outside(() => new Promise((resolve) => (answer = resolve))));
        heard.push(`${key} done`);
    }, { still: 60 });
    const a = caught(go('a'));
    await go('b');
    assert(heard.at(-1) === 'b done', 'another account goes at once');
    await go('a');
    answer('too late');
    await wait(10);
    assert(!(await a).error && !heard.includes('too late') && heard.at(-1) === 'a done', heard.join());
    assert(QUIET.outside > 60_000 && STILL_MS > QUIET.save * 2 && STILL_MS < 10 * 60_000, 'longer than any one limit, short enough to matter');
});

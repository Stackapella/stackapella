// No endless waits (js/silence.js, js/one-run.js, js/api.js; docs/decisions.md, 2026-12-27): a request that's never answered ends, one that's slow but
// still coming doesn't, and work that goes one run at a time never stands still for good.
import '/js/admin/operations.js'; // adds the admin's to api, for the test of its reads
import { api, apiEvents, ApiError, askedIn, PRESSED, serverReachable, uploadTo, useTransport } from '/js/api.js';
import { mockFetch } from '/js/api-mock.js';
import { t } from '/js/i18n.js';
import { STILL_MS, oneRun } from '/js/one-run.js';
import { QUIET, bodyOf, fetchFile, silence, uploadTime } from '/js/silence.js';
import * as db from '/js/db.js';
import { account } from '/js/stores/account.js';
import { setAppearance } from '/js/stores/appearance.js';
import { saveTemplate } from '/js/stores/templates.js';
import { loadTemplate } from '/js/templates.js';
import { assert, test } from './harness.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Once `so()` holds, or 5 s have gone. */
const until = async (so) => {
    for (const end = performance.now() + 5000; !so() && performance.now() < end; ) await wait(2);
};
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

test('no endless waits: a whole song to look through has a save\'s time, and a large one the time it takes to go up', () => short(async () => {
    useTransport(never);
    const check = caught(api.templates.check({ id: 'x' }));
    const large = caught(api.templates.check({ id: 'x'.repeat(1_000_000) }));
    await wait(250);
    assert(!(await over(check, 1)), 'longer than a question');
    assert((await check).error?.noAnswer, 'and it ends, so the import can say so');
    await wait(200);
    assert(!(await over(large, 1)), 'a megabyte is still going up');
}));

test('no endless waits: a run is told how long what it sends takes to go up, at each time it is sent', async () => {
    const more = [];
    const run = { signal: new AbortController().signal, heard: (ms = 0) => more.push(Math.round(ms)) };
    const answers = [new Response('', { status: 419 }), new Response('{}'), new Response('{"data":{}}')];
    try {
        useTransport(async () => answers.shift());
        await askedIn(run, () => api.projects.save('p', { title: 'שלום'.repeat(25_000) })); // 200,000 bytes in 100,000 letters
        const up = Math.round(uploadTime(200_000) - uploadTime(0));
        assert(more.filter((ms) => Math.abs(ms - up) < 20).length === 2, `${more}, wanted ${up} twice`);
        more.length = 0;
        useTransport(async () => new Response('{"data":{}}'));
        await askedIn(run, () => api.account.learning.show());
        assert(more.length && more.every((ms) => ms === 0), String(more));
    } finally {
        useTransport(mockFetch);
    }
});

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

/** `work(said)` with a short wait before "No answer yet": `said` is what the app was told, in order. */
async function pressing(work) {
    const usual = { after: PRESSED.after, unanswered: apiEvents.unanswered };
    const said = [];
    Object.assign(PRESSED, { after: 80 });
    apiEvents.unanswered = (none) => said.push(none);
    try {
        await work(said);
    } finally {
        PRESSED.after = usual.after;
        apiEvents.unanswered = usual.unanswered;
        useTransport(mockFetch);
    }
}

test('no answer yet: a pressed change without an answer is said, waited for, and the line goes with its answer', () => pressing(async (said) => {
    let answer;
    useTransport(() => new Promise((resolve) => (answer = () => resolve(new Response(null, { status: 204 })))));
    const sending = caught(api.support.create({}));
    await wait(30);
    assert(!said.length, 'not at once');
    await wait(120);
    assert(said.join() === 'true' && !(await over(sending, 1)), `said once, and still waited for: ${said}`);
    answer();
    assert(!(await sending).error && said.join() === 'true,false', `its answer is heard and the line goes: ${said}`);
    // One that's quick, and a question, say nothing.
    said.length = 0;
    useTransport(async () => new Response(null, { status: 204 }));
    await api.support.create({});
    await wait(120);
    assert(!said.length, String(said));
}));

test('no answer yet: two of them share the line, which goes with the last answer', () => pressing(async (said) => {
    const answers = [];
    useTransport(() => new Promise((resolve) => answers.push(() => resolve(new Response(null, { status: 204 })))));
    const both = [caught(api.support.create({})), caught(api.account.update({ displayName: 'A' }))];
    await wait(150);
    answers[0]();
    await both[0];
    assert(!said.includes(false), 'one is still out');
    answers[1]();
    await both[1];
    assert(said.at(-1) === false && said.filter((none) => !none).length === 1, String(said));
}));

test('no answer yet: a refusal after the line is still heard, and what the app sends by itself never says it', () => pressing(async (said) => {
    let refuse;
    useTransport(() => new Promise((resolve) => (refuse = () => resolve(new Response('{"code":"rate_limited"}', { status: 429 })))));
    const sending = caught(api.support.create({}));
    await wait(150);
    refuse();
    assert((await sending).error?.code === 'rate_limited' && said.join() === 'true,false', String(said));
    said.length = 0;
    useTransport(never);
    // (Each ends after its own time, maybe while a later test runs: `caught`.)
    caught(api.account.update({ tried: {} }, { quietly: true }));
    caught(api.takes.complete('t'));
    caught(api.counts.create({}));
    caught(api.account.partEmail.sung({}));
    caught(api.flightVideos.claim('t'));
    caught(api.boards.ghost.update({ params: { template: 'a', part: 'b' } }));
    caught(api.templates.check({}));
    caught(askedIn({ signal: new AbortController().signal, heard: () => {} }, () => api.projects.save('p', {})));
    await wait(150);
    assert(!said.length, String(said));
}));

test('no answer yet: a song of their own is safe on the device, so its save says nothing and ends', () => short(() => pressing(async (said) => {
    db.useDatabase('stackapella-test-own-song');
    const was = account.me;
    account.me = { id: 'u1' };
    try {
        for (const key of await db.keys('templates')) await db.remove('templates', key);
        useTransport(never);
        const template = { ...(await loadTemplate('amazing-grace')), id: '0f8f6a52-1111-4222-8333-444455556667', version: 1 };
        const record = await saveTemplate(template);
        assert(record.state === 'offline' && record.pending && !said.length, `${record.state} ${said}`);
    } finally {
        account.me = was;
        db.useDatabase('stackapella-test');
    }
})));

test('no answer yet: a look that is never answered does not hold up the next one', () => short(() => pressing(async (said) => {
    const was = account.me;
    account.me = { id: 'u1' };
    const before = localStorage.getItem('stackapella.appearance');
    const sent = [];
    try {
        useTransport((url, init) => (sent.push(JSON.parse(init.body).appearance), sent.length === 1 ? new Promise(() => {}) : Promise.resolve(new Response(JSON.stringify({ data: { id: 'u1' } }), { status: 200 }))));
        setAppearance({ mode: 'light' });
        await wait(600);
        setAppearance({ mode: 'dark' });
        await wait(100);
        assert(sent.length === 2 && sent[1].mode === 'dark' && !said.length, JSON.stringify([sent, said]));
    } finally {
        account.me = was;
        if (before === null) localStorage.removeItem('stackapella.appearance');
        else localStorage.setItem('stackapella.appearance', before);
        localStorage.removeItem('stackapella.appearanceUnsent');
    }
})));

// Last: these two are never answered, so their line stays for good.
test('no answer yet: a line that fails after it was said never calls the change failed; one that fails before does', () => pressing(async (said) => {
    let fail;
    useTransport(() => new Promise((_, reject) => (fail = () => reject(new TypeError('gone')))));
    const early = caught(api.support.create({}));
    await until(() => fail); // on its way: on a busy machine that takes longer than a fixed wait
    fail();
    assert((await early).error?.code === 'offline' && !said.length, 'before the line: an ordinary failure');
    const late = caught(api.support.create({}));
    await wait(150);
    fail();
    assert(!(await over(late, 60)) && said.join() === 'true', `it may have gone through, so the button stays off: ${said}`);
}));

test('no answer yet: a gateway that gave up after the line knows no more than a lost connection; our own refusal is an answer', () => pressing(async (said) => {
    let answer;
    const held = () => useTransport(() => new Promise((resolve) => (answer = (body, status) => resolve(new Response(body, { status })))));
    held();
    const early = caught(api.support.create({}));
    await until(() => answer);
    answer('<html>504</html>', 504);
    assert((await early).error?.status === 504 && !said.length, 'before the line: an ordinary failure');
    const ours = caught(api.support.create({}));
    await wait(150);
    answer('{"code":"mail_down"}', 502);
    assert((await ours).error?.code === 'mail_down', 'our own words are heard');
    const late = caught(api.support.create({}));
    await wait(150);
    answer('<html>504</html>', 504);
    assert(!(await over(late, 60)) && said.at(-1) === true, String(said));
}));

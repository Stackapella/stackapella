// Signing out is the last request on the line (js/request-line.js): an answer that came after it would bring its cookies, and whoever just left with them.

import { adminSignOut, api, apiEvents, ApiError, functionFor, useTransport } from '/js/api.js';
import { lastOnTheLine, onTheLine } from '/js/request-line.js';
import { assert, test } from './harness.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Until it holds: a browser's first lock can take a tenth of a second, more on a busy machine. */
const until = async (holds, what) => {
    for (const end = performance.now() + 5000; !holds(); await wait(5)) if (performance.now() > end) throw new Error(`never: ${what}`);
};
/** Browsers' ways with locks: as they are, none (Safari before 15.4), and two that refuse. */
const WAYS = {
    'as they are': navigator.locks,
    'no locks': null,
    'refused': { request: () => Promise.reject(new DOMException('Not here', 'SecurityError')) },
    'thrown at once': { request: () => { throw new TypeError('No'); } },
};

test('the line: a sign-out waits for the answers under way, and what is asked for meanwhile goes after it', async () => {
    for (const [way, locks] of Object.entries(WAYS)) {
        const seen = [];
        let answer;
        const early = onTheLine(() => new Promise((resolve) => (answer = () => (seen.push('early in'), resolve('early')))), { locks });
        await until(() => answer, 'the first sent');
        const out = lastOnTheLine(async () => (seen.push('out sent'), await wait(20), seen.push('out in'), 'out'), { locks });
        await wait(30);
        const later = onTheLine(async () => (seen.push('later sent'), 'later'), { locks });
        await wait(30);
        assert(!seen.length, `${way}: ${seen}`);
        answer();
        assert((await early) === 'early' && (await out) === 'out' && (await later) === 'later', way);
        assert(String(seen) === 'early in,out sent,out in,later sent', `${way}: ${seen}`);
    }
});

test('the line: an answer that never comes is ended before the sign-out goes, and a failure is its own', async () => {
    for (const [way, locks] of Object.entries(WAYS)) {
        const seen = [];
        let begun = false;
        const stuck = onTheLine((signal) => new Promise((resolve, reject) => {
            begun = true;
            signal.addEventListener('abort', () => (seen.push('ended'), reject(new Error('ended'))));
        }), { locks }).catch((error) => error.message);
        await until(() => begun, 'the first sent');
        const began = performance.now();
        await lastOnTheLine(async () => seen.push('out sent'), { locks, patience: 120 });
        const took = performance.now() - began;
        assert((await stuck) === 'ended' && seen.includes('ended') && took >= 100 && took < 1500, `${way}: ${seen}, ${took} ms`);
        const failed = (go) => go(() => Promise.reject(new Error('its own')), { locks }).catch((error) => error.message);
        assert((await failed(onTheLine)) === 'its own' && (await failed(lastOnTheLine)) === 'its own', `${way}: a failure`);
        assert((await onTheLine(async () => 'on', { locks })) === 'on', `${way}: the line is free again`);
    }
});

test('the line: a request waits for a sign-out that never ends only so long', async () => {
    for (const [way, locks] of Object.entries(WAYS)) {
        let end;
        const out = lastOnTheLine(() => new Promise((resolve) => (end = resolve)), { locks });
        await until(() => end, 'the sign-out sent');
        assert((await onTheLine(async () => 'sent', { locks, held: 100 })) === 'sent', way);
        end();
        await out;
    }
});

test('the line: a page closed while a sign-out waits sends it as it goes, once, and one that wasn\'t closed sends it at its turn', async () => {
    for (const [way, locks] of Object.entries(WAYS)) {
        for (const closed of ['in line', 'before it, with the reminders', 'hidden', 'not at all']) {
            let sent = 0;
            let answer;
            let ready;
            let told = 0;
            const early = onTheLine((signal) => new Promise((resolve, reject) => {
                answer = resolve;
                signal.addEventListener('abort', () => reject(new Error('ended')));
            }), { locks }).catch((error) => error.message);
            await until(() => answer, 'the first sent');
            const out = lastOnTheLine(async () => (++sent, 'out'), { locks, leaving: () => ++told, first: () => (closed.startsWith('before') ? new Promise((resolve) => (ready = resolve)) : null) });
            await wait(20);
            assert(sent === 0, `${way}, ${closed}: sent early`);
            if (closed === 'hidden') {
                Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
                delete document.visibilityState;
                dispatchEvent(new Event('pagehide')); // and closed then: nothing more
            } else if (closed !== 'not at all') dispatchEvent(new Event('pagehide'));
            assert(sent === (closed === 'not at all' ? 0 : 1), `${way}, ${closed}: sent ${sent} times as it closed`);
            assert(told === sent, `${way}, ${closed}: the others told ${told} times`);
            ready?.();
            answer();
            assert((await early) === (closed === 'not at all' ? undefined : 'ended'), `${way}, ${closed}: the one under way`);
            assert((await out) === 'out' && sent === 1, `${way}, ${closed}: sent ${sent} times`);
            dispatchEvent(new Event('pagehide'));
            assert(sent === 1, `${way}, ${closed}: sent again once it's over`);
        }
        // A sign-in isn't sent by closing the page.
        let signedIn = 0;
        let answer;
        const early = onTheLine(() => new Promise((resolve) => (answer = resolve)), { locks });
        await until(() => answer, 'the first sent');
        const going = lastOnTheLine(async () => ++signedIn, { locks });
        dispatchEvent(new Event('pagehide'));
        assert(signedIn === 0, `${way}: a sign-in sent as the page closed`);
        answer();
        await Promise.all([early, going]);
    }
});

test('the line: behind a sign-in with no answer, one time for all the waiting, and the next requests don\'t wait it again', async () => {
    for (const [way, locks] of Object.entries(WAYS)) {
        let end;
        const stuck = lastOnTheLine(() => new Promise((resolve) => (end = resolve)), { locks, held: 200 });
        await until(() => end, 'the sign-in sent');
        const began = performance.now();
        await Promise.all([onTheLine(async () => 1, { locks }), onTheLine(async () => 2, { locks })]);
        const first = performance.now() - began;
        await onTheLine(async () => 3, { locks });
        const all = performance.now() - began;
        assert(first > 100 && first < 900 && all - first < 100, `${way}: ${Math.round(first)} ms, then ${Math.round(all - first)}`);
        end('in');
        assert((await stuck) === 'in', `${way}: its own answer, late`);
    }
    // One that never lets go of the line at all (a tab the phone has frozen).
    let free;
    const frozen = navigator.locks.request('stackapella.requests', () => new Promise((resolve) => (free = resolve)));
    await until(() => free, 'the line held');
    const began = performance.now();
    await onTheLine(async () => 1, { held: 250 });
    const first = performance.now() - began;
    await onTheLine(async () => 2, { held: 250 });
    const second = performance.now() - began - first;
    assert(first >= 240 && first < 900 && second < 100, `${Math.round(first)} ms, then ${Math.round(second)}`);
    free();
    await frozen;
    await wait(30);
    // Free again, a request holds it once more: a sign-out waits for it.
    const seen = [];
    let answer;
    const early = onTheLine(() => new Promise((resolve) => (answer = () => (seen.push('in'), resolve()))));
    await until(() => answer, 'the first sent');
    const out = lastOnTheLine(async () => seen.push('out'));
    await wait(20);
    answer();
    await Promise.all([early, out]);
    assert(String(seen) === 'in,out', String(seen));
});

test('the line: that someone signed out here themselves is kept once their account has answered it, not when it says no one was signed in, and not once they are back', async () => {
    const { account, signedOutHere, signOut } = await import('/js/stores/account.js');
    const { me } = account;
    let status = 204;
    useTransport(() => Promise.resolve(status === 204 ? new Response(null, { status }) : new Response(JSON.stringify({ code: 'unauthenticated' }), { status })));
    const signsIn = async (id) => {
        account.me = { id, name: id };
        await wait(20);
    };
    try {
        await signsIn('ann-1');
        await signOut();
        assert(signedOutHere('ann-1') && !signedOutHere('ben-1') && !signedOutHere(null), 'signed out herself');
        await signsIn('ben-1');
        assert(signedOutHere('ann-1'), 'still, as someone else signs in: her songs leave then');
        await signsIn('ann-1');
        assert(!signedOutHere('ann-1'), 'back');
        status = 401; // the session had ended, or the account is gone
        await signOut();
        assert(account.me === null && !signedOutHere('ann-1'), 'signed out already');
    } finally {
        localStorage.removeItem('stackapella.signedOutHere');
        account.me = me;
        useTransport((...args) => fetch(...args));
    }
});

test('the line: signed out already, by another tab, a sign-out is done and no error; everywhere is said only when it was', async () => {
    const { account, signOut } = await import('/js/stores/account.js');
    const { me } = account;
    let status = 401;
    let made = null;
    useTransport((url, init) => {
        if (init.operation.startsWith('auth.signout')) made = init;
        return Promise.resolve(status === 204 ? new Response(null, { status }) : new Response(JSON.stringify({ code: status === 401 ? 'unauthenticated' : 'server_error' }), { status }));
    });
    try {
        for (const everywhere of [false, true]) {
            account.me = { id: 'ann', name: 'Ann' };
            status = 401;
            assert((await signOut({ everywhere })) === false && account.me === null, `401, everywhere ${everywhere}`);
            account.me = { id: 'ann', name: 'Ann' };
            status = 204;
            assert((await signOut({ everywhere })) === everywhere && account.me === null && made.keepalive === true, `204, everywhere ${everywhere}`);
        }
        account.me = { id: 'ann', name: 'Ann' };
        status = 500;
        const error = await signOut().catch((failed) => failed);
        assert(error instanceof ApiError && account.me?.id === 'ann', 'a failure is one');
    } finally {
        account.me = me;
        useTransport((...args) => fetch(...args));
    }
});

test('the line: a sign-out says whose it is, and someone else who signed in meanwhile stays, with a refusal or without', async () => {
    const { account, signOut } = await import('/js/stores/account.js');
    const { me } = account;
    const [ann, ben] = [{ id: 'ann', name: 'Ann' }, { id: 'ben', name: 'Ben' }];
    const { anotherAccount } = apiEvents;
    let [said, looked, answers] = [null, 0, null];
    apiEvents.anotherAccount = () => looked++;
    useTransport((url, init) => {
        if (init.operation !== 'auth.signout') return Promise.resolve(new Response(null, { status: 204 }));
        said = init.headers['X-Account'];
        return answers();
    });
    try {
        account.me = ann;
        answers = async () => new Response(JSON.stringify({ code: 'another_account' }), { status: 409 });
        const error = await signOut().catch((failed) => failed);
        assert(said === 'ann' && error.code === 'another_account' && looked === 1 && account.me?.id === 'ann', `refused: as ${said}, ${error.code}, looked ${looked}, ${account.me?.id}`);
        answers = async () => {
            account.me = ben; // told so by another request, before this one's answer is read
            return new Response(null, { status: 204 });
        };
        await signOut();
        assert(said === 'ann' && account.me?.id === 'ben', `his account cleared: ${account.me?.id}`);
        account.me = null;
        answers = async () => new Response(null, { status: 204 });
        await signOut();
        assert(said === undefined, `nobody's: as ${said}`);
    } finally {
        account.me = me;
        apiEvents.anotherAccount = anotherAccount;
        useTransport((...args) => fetch(...args));
    }
});

test('the line: a sign-out for a tab that was closed, dropped as too late, leaves the reminders on; one that goes stops them', async () => {
    const { account, signOut } = await import('/js/stores/account.js');
    const db = await import('/js/db.js');
    const { me } = account;
    const asked = [];
    useTransport((url, init) => (/^(auth|reminders)/.test(init.operation) && asked.push(init.operation), Promise.resolve(new Response(null, { status: 204 }))));
    try {
        account.me = { id: 'ann', name: 'Ann' };
        await db.put('meta', { id: 'device-1', token: 'none', endpoint: 'https://example.com/push' }, 'reminderDevice');
        const error = await signOut({ still: () => false }).catch((failed) => failed);
        assert(error.code === 'too_late' && !asked.length && (await db.get('meta', 'reminderDevice')) && account.me, `dropped: ${error.code}, ${asked}`);
        await signOut({ still: () => true });
        assert(String(asked) === 'auth.signout,reminders.devices.delete' && !(await db.get('meta', 'reminderDevice')) && !account.me, `sent: ${asked}`);
    } finally {
        account.me = me;
        await db.remove('meta', 'reminderDevice');
        useTransport((...args) => fetch(...args));
    }
});

test('the line: a tab closed as it signs out is seen through by one that\'s still open, as that person only, and not long after', async () => {
    const { account } = await import('/js/stores/account.js');
    const { me } = account;
    const other = new BroadcastChannel('stackapella.leaving'); // the tab that's closed
    const asked = [];
    let status = 204;
    useTransport((url, init) => {
        if (init.operation.startsWith('auth.signout')) asked.push([init.operation, init.headers['X-Account']]);
        return Promise.resolve(status === 204 ? new Response(null, { status }) : new Response(JSON.stringify({ code: 'another_account' }), { status }));
    });
    const says = async (what) => {
        asked.length = 0;
        other.postMessage(what);
        await wait(120);
        return JSON.stringify(asked);
    };
    try {
        for (const everywhere of [false, true]) {
            account.me = { id: 'ann', name: 'Ann' };
            const said = await says({ who: 'ann', at: Date.now(), everywhere });
            assert(said === JSON.stringify([[everywhere ? 'auth.signout.everywhere' : 'auth.signout', 'ann']]) && account.me === null, `everywhere ${everywhere}: ${said}`);
        }
        account.me = null;
        for (const who of [undefined, null, '']) assert((await says({ who, at: Date.now() })) === '[]', `a guest's tab, told of ${who}`);
        account.me = { id: 'ben', name: 'Ben' };
        assert((await says({ at: Date.now() })) === '[]' && account.me?.id === 'ben', 'told of no one');
        assert((await says({ who: 'ann', at: Date.now() })) === '[]' && account.me?.id === 'ben', 'someone else is here');
        assert((await says({ who: 'ben', at: Date.now() - 60_000 })) === '[]' && account.me?.id === 'ben', 'heard of a minute later');
        status = 409; // someone else signed in meanwhile, in another tab
        await says({ who: 'ben', at: Date.now() });
        assert(account.me?.id === 'ben', 'refused: not signed out');
    } finally {
        other.close();
        account.me = me;
        useTransport((...args) => fetch(...args));
    }
});

test('the line: a tab told of a sign-out that is held up past its time doesn\'t send it: they can be back by then; and the admin\'s sign-out tells the others as it\'s closed', async () => {
    const { account, sayLeaving } = await import('/js/stores/account.js');
    const { me } = account;
    const { now } = Date;
    const other = new BroadcastChannel('stackapella.leaving');
    const heard = [];
    other.addEventListener('message', ({ data }) => heard.push(data));
    const sent = [];
    const { fetch: real } = window;
    let answer = null;
    useTransport((url, { operation }) => {
        sent.push(operation);
        return operation === 'usage.show' ? new Promise((resolve) => (answer = () => resolve(new Response('{"data":{}}', { status: 200 })))) : Promise.resolve(new Response(null, { status: 204 }));
    });
    try {
        account.me = { id: 'ann', name: 'Ann' };
        const early = functionFor('usage.show')();
        await until(() => answer, 'the first sent');
        other.postMessage({ who: 'ann', at: Date.now(), everywhere: false });
        await wait(150); // it stands in line
        Date.now = () => now() + 31_000;
        answer();
        await early;
        await wait(150);
        assert(!sent.includes('auth.signout') && account.me?.id === 'ann', `sent too late: ${sent}, ${account.me?.id}`);
        Date.now = now;

        // The admin's: closed while it waits for an answer.
        answer = null;
        const second = functionFor('usage.show')();
        await until(() => answer, 'the second sent');
        let posts = 0;
        window.fetch = async (url) => (url === '/admin/sign-out' ? (posts++, new Response(null, { status: 200 })) : real(url));
        const out = adminSignOut({ leaving: () => sayLeaving() });
        await wait(50);
        assert(posts === 0 && !heard.length, `not waited: ${posts}, ${heard.length}`);
        dispatchEvent(new Event('pagehide'));
        await until(() => heard.length, 'the others told');
        assert(posts === 1 && heard.length === 1 && heard[0].who === 'ann' && heard[0].everywhere === false, `${posts}, ${JSON.stringify(heard)}`);
        answer();
        await Promise.allSettled([second, out]);
        assert(posts === 1, `sent ${posts} times`);
    } finally {
        Date.now = now;
        window.fetch = real;
        other.close();
        account.me = me;
        useTransport((...args) => fetch(...args));
    }
});

test('the line: what a request says is what was there when it was asked for', async () => {
    const asked = [];
    let answer;
    useTransport((url, { operation, body }) => {
        asked.push(body);
        return operation === 'auth.signin' ? new Promise((resolve) => (answer = () => resolve(new Response('{"data":{}}', { status: 200 })))) : Promise.resolve(new Response(null, { status: 204 }));
    });
    try {
        const going = api.auth.signin({ email: 'a@example.com', password: 'x' });
        await until(() => answer, 'the sign-in sent');
        const body = { day: '2026-11-02' };
        const later = api.account.back(body);
        body.day = 'changed since';
        answer();
        await Promise.all([going, later]);
        assert(asked[1] === '{"day":"2026-11-02"}', asked[1]);
    } finally {
        useTransport((...args) => fetch(...args));
    }
});

test('the line: the app signs out after what it asked for before, once more with a fresh token too, and every way in or out is on it', async () => {
    const asked = [];
    const answers = {};
    let stale = true;
    const said = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), { status });
    useTransport((url, { operation, signal }) => {
        asked.push(operation);
        if (operation === 'usage.show') return new Promise((resolve) => (answers.usage = () => resolve(said(200, { data: {} }))));
        if (operation === 'auth.signout' && stale) return (stale = false), Promise.resolve(said(419, { code: 'csrf_mismatch' }));
        assert(signal || operation.startsWith('auth.') || operation.startsWith('account.'), operation);
        return Promise.resolve(operation === 'auth.config' ? said(200, { data: {} }) : said(204));
    });
    try {
        const before = functionFor('usage.show')();
        await until(() => answers.usage, 'the first sent');
        const out = api.auth.signout();
        const after = functionFor('groups.list')();
        await wait(40);
        assert(String(asked) === 'usage.show', String(asked));
        answers.usage();
        await Promise.all([before, out, after]);
        assert(String(asked) === 'usage.show,auth.signout,auth.config,auth.signout,groups.list', String(asked));

        for (const [name, go] of Object.entries({
            'auth.signin': () => api.auth.signin({ email: 'a@example.com', password: 'x' }),
            'auth.signout.everywhere': () => api.auth.signout.everywhere(),
            'auth.register': () => api.auth.register({}),
            'auth.verify': () => api.auth.verify('t'),
            'auth.verifyCode': () => api.auth.verifyCode('123456'),
            'auth.link.open': () => api.auth.link.open('t'),
            'auth.password.reset': () => api.auth.password.reset({}),
            'account.delete': () => api.account.delete({}),
            'account.password.update': () => functionFor('account.password.update')({}),
            'account.email.revert': () => api.account.email.revert('t'),
        })) {
            asked.length = 0;
            answers.usage = null;
            const first = functionFor('usage.show')();
            await until(() => answers.usage, 'the first sent');
            const it = go();
            await wait(15);
            assert(String(asked) === 'usage.show', `${name}: ${asked}`);
            answers.usage();
            await Promise.all([first, it]);
            assert(String(asked) === `usage.show,${name}`, `${name}: ${asked}`);
        }
    } finally {
        useTransport((...args) => fetch(...args));
    }
});

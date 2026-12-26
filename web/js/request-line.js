// Work that has to wait for other work in the same browser: one tab at a time (inTurn), and a change of who's signed in after every answer still on its way
// (onTheLine, lastOnTheLine).
//
// Why that one: an answer sets its cookies when it arrives. One that arrives after a sign-out can carry the cookies of whoever just left, and the browser is
// signed in as them again, for good. So a sign-out (a sign-in, an account's deletion) is the last on the line: nothing new is asked for, what's under way comes
// in or is ended, in every tab, and only then it's sent. A web lock is that line: each request holds it with the others, a sign-out holds it alone.

const PATIENCE = 10_000; // ms: far longer than a move takes but for a very large library, and short enough to wait for a tab the phone has frozen
const LINE = 'stackapella.requests';
const LAST = 4_000; // ms a sign-out waits for the answers under way, before it ends them
const HELD = 15_000; // ms a sign-out has the line alone, and a request waits for it, at most

/** `work`, one tab of the browser's at a time. A tab that has its turn and doesn't end it (frozen, most likely) loses it: sync.js stops what it had begun. */
export async function inTurn(work, { locks = navigator.locks, patience = PATIENCE, name = 'stackapella.moving' } = {}) {
    if (!locks) return work();
    let mine = null;
    const waiting = new AbortController(); // not AbortSignal.timeout: Chrome 96 to 102 don't have it
    const timer = setTimeout(() => waiting.abort(), patience);
    const turn = (options) => locks.request(name, options, () => {
        clearTimeout(timer);
        return (mine = (async () => work())());
    });
    try {
        return await turn({ signal: waiting.signal }).catch((error) => {
            if (mine || !waiting.signal.aborted) throw error;
            return turn({ steal: true });
        });
    } catch (error) {
        if (mine) return mine; // its own failure, or its turn was taken from it: how it ends says which
        console.warn('No lock across tabs here', error);
        return work();
    } finally {
        clearTimeout(timer);
    }
}

const underWay = new Set(); // this tab's requests with no answer yet, for a browser without locks: { answered, end }
const last = new Set(); // this tab's sign-outs, sign-ins and deletions at work
let blocked = false; // the line has been held longer than anything takes (a tab the phone has frozen): requests go past it until it's free
const within = (promise, ms) => new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    promise.catch(() => {}).then(() => (clearTimeout(timer), resolve()));
});

/** A request that may bring cookies: `send(signal)` is sent once no change of who's signed in is at work, in any tab, and its signal ends it when one can't wait. */
export async function onTheLine(send, { locks = navigator.locks, held = HELD } = {}) {
    const until = performance.now() + held; // one time for both waits
    if (last.size) await within(Promise.all(last), held);
    const ending = new AbortController();
    let answer = null;
    const go = () => {
        answer = (async () => send(ending.signal))();
        const one = { end: () => ending.abort(), answered: answer.then(() => {}, () => {}).then(() => underWay.delete(one)) };
        underWay.add(one);
        return one.answered;
    };
    if (!locks || blocked) {
        go();
        return answer;
    }
    const waiting = new AbortController();
    const timer = setTimeout(() => waiting.abort(), Math.max(0, until - performance.now()));
    await new Promise((sent) => {
        (async () => locks.request(LINE, { mode: 'shared', signal: waiting.signal }, () => {
            clearTimeout(timer);
            const answered = go();
            sent();
            return answered;
        }))().catch(() => {
            // Sent, and its place taken: a sign-out couldn't wait any longer. Else no lock to be had here, or none in time: sent as it was before there were any.
            if (answer) ending.abort();
            else {
                if (waiting.signal.aborted) goPast(locks);
                go();
            }
            sent();
        });
    });
    clearTimeout(timer);
    return answer;
}

/** The requests after one that has waited its time don't wait as long again, each of them: they go past the line until it can be had. */
function goPast(locks) {
    blocked = true;
    locks.request(LINE, { mode: 'shared' }, () => {}).catch(() => {}).then(() => (blocked = false));
}

/**
 * A change of who's signed in: `work()` once every request under way, in every tab, has its answer; those that take too long are ended first. The
 * line is its alone for `held` ms at most, however long its own answer takes. `first`: what is to be done before it stands in line. With `leaving`, a page
 * that's closed or left meanwhile sends it as it goes (as a request that outlives the page), once, whichever comes first; `leaving` is called then, as the line is
 * no longer held for it: a tab that's still open has to see it through.
 */
export async function lastOnTheLine(work, { locks = navigator.locks, patience = LAST, held = HELD, first = null, leaving = null } = {}) {
    let answer = null;
    const go = () => {
        answer ??= (async () => work())();
        answer.catch(() => {}); // whoever asked hears of it below
        return answer;
    };
    let left = false;
    const leave = () => {
        if (left) return;
        left = true;
        for (const one of [...underWay]) one.end();
        go();
        leaving();
    };
    // Hidden, too: a phone's app swiped away may never hear of more.
    const hidden = () => document.visibilityState === 'hidden' && leave();
    if (leaving) {
        addEventListener('pagehide', leave);
        document.addEventListener('visibilitychange', hidden);
    }
    let over;
    const alone = new Promise((resolve) => (over = resolve));
    try {
        if (first) await first();
        const until = performance.now() + patience;
        await inTurn(async () => {
            last.add(alone);
            await within(Promise.all([...underWay].map((one) => one.answered)), Math.max(0, until - performance.now()));
            for (const one of [...underWay]) one.end();
            await within(go(), held);
        }, { locks, patience, name: LINE });
    } finally {
        removeEventListener('pagehide', leave);
        document.removeEventListener('visibilitychange', hidden);
        last.delete(alone);
        over();
    }
    return answer;
}

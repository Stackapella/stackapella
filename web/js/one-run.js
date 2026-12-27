// Work that goes one run at a time and that no request can hold up for good (docs/decisions.md, 2026-12-27): the cloud
// save, the singers' takes, the course's progress. Each used to join the run under way, so one request without an answer
// stopped saving until the app was opened again. Every request has its own limit now (js/silence.js); this is the second
// lock, for whatever hangs next: a run with no sign of life for STILL_MS is ended, and the next one starts.
//
// Never two at once: an ended run writes nothing more (each of its waits fails, and `check` too), and the next begins
// only when it's really over. So what the device itself never finishes (its storage, a sound being made ready) still
// holds up the next one until the app is opened again: better that than two writing at once.

/** Longer than any one step takes to end by itself: a wait for the line (15 s), a save's limit (60 s), and both once more. */
export const STILL_MS = 4 * 60_000;

/** One run: what `work` is given. */
function aRun(still) {
    const stop = new AbortController();
    const ended = () => Object.assign(new Error('The run was ended'), { code: 'run_ended' });
    let until;
    let fail;
    const gone = new Promise((_, reject) => (fail = reject));
    gone.catch(() => {});
    const run = {
        /** Ends its requests with it. */
        signal: stop.signal,
        /** A sign of life. `more`: ms the next step may take beyond the usual (a large file going up). */
        heard: (more = 0) => {
            until = Date.now() + still + more;
        },
        still: () => Date.now() > until,
        end: () => {
            stop.abort();
            fail(ended());
        },
        check: () => {
            if (stop.signal.aborted) throw ended();
        },
        /** Waits for something outside the device: `ask()`'s answer, unless the run is ended first; then it's not heard. */
        async outside(ask) {
            run.check();
            const answer = await Promise.race([ask(), gone]);
            run.check();
            run.heard();
            return answer;
        },
    };
    run.heard();
    return run;
}

/**
 * `work(run, key)`, one at a time: resolves to `go(key)`. A call during a run joins it (`joined()` hears of it), unless
 * the run stands still. One for another `key` (another account) doesn't wait: `work` sees to it that the first one stops
 * by itself. An ended one resolves, to nothing. Back at the first key while its run is still about, that one is ended, and waited for, too.
 */
export function oneRun(work, { still = STILL_MS, joined = () => {} } = {}) {
    let now = null; // the last one begun: { key, run, begun, over }
    const under = new Set(); // every one that isn't over
    return function go(key = null) {
        if (now?.key === key && (!now.begun || !now.run.still())) {
            joined();
            return now.over;
        }
        const before = [...under].filter((one) => one.key === key);
        const mine = (now = { key, run: aRun(still), begun: false, over: null });
        under.add(mine);
        const begin = async () => {
            mine.begun = true;
            mine.run.heard();
            try {
                return await work(mine.run, key);
            } catch (error) {
                if (error?.code !== 'run_ended') throw error; // ended, not failed: the next one does what it was at
            } finally {
                under.delete(mine);
                if (now === mine) now = null;
            }
        };
        if (!before.length) return (mine.over = begin());
        console.info('A run stood still: ended, and begun again');
        for (const one of before) one.run.end();
        return (mine.over = Promise.allSettled(before.map((one) => one.over)).then(begin));
    };
}

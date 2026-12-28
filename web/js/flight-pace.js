// How much of Fly the Song's picture this phone can draw (docs/fly-worlds-plan.md, "The tiers"): it goes by the frames' own time,
// against the screen's own rate. Down a tier when frames keep coming late, and never up again in the same flight, so the
// picture settles and stays. One slow moment (the mic opening, a message coming in) is not a slow phone. Pure, and tested in
// tests/flight-pace.test.js.

export const TIERS = 4; // 0 everything ... 3 the least
const SETTLE = 12; // frames after a change that say nothing about it
const LOOK = 0.75; // seconds of frames to a verdict
const FEWEST = 16;
const PAUSE = 0.25; // a gap this long is something else going on
const LATE = 1.3; // the screen's own frame, times this: late
const VERY = 2; // and times this, as the flight begins: step down at once
const EARLY = 4; // seconds that is: later on it takes three late looks running, so a bad second is let go
const FAR = 2.6; // and times this it's plainly too slow: two steps down at once, and later on after two such looks, not three
const SAME = 0.93; // drawing less left the frames this much as long, or more: it isn't the drawing

/** The usual frame of `frames` (seconds), its slowest tenth left out. */
export function usual(frames) {
    const sorted = [...frames].sort((a, b) => a - b);
    const kept = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.9)));
    return kept.reduce((sum, x) => sum + x, 0) / kept.length;
}

/** The tier to start on, from what the opening view costs to draw (`cost`, seconds) on a screen of `screen` seconds a frame. */
export function startingTier(cost, screen = 1 / 60) {
    const room = Math.max(screen, 1 / 60) * 0.72; // the song has fuller views than its first, and the voice needs its share
    if (!(cost > room)) return 0;
    return cost > room * 3 ? 3 : cost > room * 1.8 ? 2 : 1;
}

/**
 * `frame(seconds)` for each frame's time since the last: the tier to go to, or null to stay. `screen`: the screen's own frame, as
 * measured with nothing being drawn (a phone saving its battery is held at 30 a second, and drawing less won't change it).
 */
export function pace({ tier = 0, screen = 1 / 60 } = {}) {
    let own = Math.max(screen, 1 / 60);
    let frames = [];
    let skip = SETTLE;
    let late = 0; // looks in a row that were late
    let slow = 0; // and that were far too late
    let seen = 0; // seconds of frames so far
    let before = null; // the usual frame before the last step down, until it's known whether that helped
    let from = tier; // and the tier it stepped down from
    let given = false; // a step down that changed nothing was given back: once a flight
    const go = (n) => {
        tier = n;
        frames = [];
        skip = SETTLE;
        late = slow = 0;
        return n;
    };
    return {
        get tier() {
            return tier;
        },
        frame(seconds) {
            if (!(seconds > 0) || seconds > PAUSE) return null;
            if (skip > 0) {
                skip -= 1;
                return null;
            }
            frames.push(seconds);
            seen += seconds;
            if (frames.length < FEWEST || frames.reduce((sum, x) => sum + x, 0) < LOOK) return null;
            const each = usual(frames);
            frames = [];
            if (before !== null) {
                const was = before;
                before = null;
                if (!given && each > was * SAME && each < 1 / 25) {
                    // The screen itself is held at this rate: what was taken away is given back, and this is its rate from now on.
                    given = true;
                    own = each;
                    return go(from);
                }
            }
            if (each <= own * LATE) {
                late = slow = 0;
                return null;
            }
            late += 1;
            const far = each >= own * FAR;
            slow = far ? slow + 1 : 0;
            if (tier >= TIERS - 1 || (slow < 2 && late < (seen > EARLY ? 3 : each < own * VERY ? 2 : 1))) return null;
            before = each;
            from = tier;
            return go(Math.min(TIERS - 1, tier + (far ? 2 : 1)));
        },
    };
}

/** The screen's own frame, in seconds, from `count` frames of the page's: the quicker ones, so whatever else is going on hardly counts. */
export function screenFrame(count = 30) {
    return new Promise((resolve) => {
        const gaps = [];
        let last = null;
        const tick = (now) => {
            if (last !== null) gaps.push((now - last) / 1000);
            last = now;
            if (gaps.length < count) requestAnimationFrame(tick);
            else resolve(gaps.sort((a, b) => a - b)[Math.floor(count * 0.2)]);
        };
        requestAnimationFrame(tick);
    });
}

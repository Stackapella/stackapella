// What a shared flight's page (flight-page.js) works out, with no page in it: where the sound is, from an <audio> element's coarse
// clock, and the rings as the share says they were. Pure; tests/flight-follow.test.js.

const JUMP = 0.25; // seconds apart: a seek, or a sound that stopped and went on, not a clock's own grain
const HOLD = 0.35; // seconds a clock may stand still before the sound has stopped for more of the file

/**
 * An <audio> element says where it is a few times a second in some browsers, and a plane drawn by that would stutter. `at(now, heard)`, seconds on
 * the page's clock and the element's `currentTime`, answers where the sound is now: evenly between the element's own answers, never
 * back but for a jump, and standing still when the sound does.
 */
export function follow() {
    let offset = null; // the sound's time less the page's
    let last = null; // the element's latest new answer, and when: { heard, now }
    let shown = 0;
    return {
        at(now, heard) {
            if (last === null || heard !== last.heard) {
                const said = heard - now;
                offset = offset === null || Math.abs(said - offset) > JUMP || heard < last.heard ? said : offset + (said - offset) * 0.1;
                if (last === null || heard < last.heard) shown = heard;
                last = { heard, now };
            }
            shown = Math.max(shown, Math.min(now + offset, last.heard + HOLD));
            return shown;
        },
        /** The sound paused or was moved: the next answer is taken as it is. */
        forget() {
            offset = last = null;
        },
    };
}

const STATES = { c: 'through', m: 'missed', o: 'other' };

/** Every ring already flown past, as the share says it went: today's rules never judge a flight again. */
export function asKept(state, { rings, forks }) {
    [[state.rings, rings], [state.forks, forks]].forEach(([line, letters]) => line.forEach((ring, i) => {
        if (ring.state !== 'ahead' && letters?.[i]) ring.state = STATES[letters[i]];
    }));
}

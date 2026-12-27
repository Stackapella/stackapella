// The end's count of the rings caught (Hillel, 2026-12-23: "should it animate counting up as the rings go up like in a video game?"): one more as each
// ring opens in the sky and its note sounds, by the very times those go by (flight-victory.js), never a clock of its own. Only the numbers and their times are here:
// where they're written is the end card itself (flight-one-paper.js), and the same sheet in a saved video (flight-film-paper.js).

import { opensAt } from './flight-victory.js';

export const HOLD = 0.083; // seconds a number stays at the least: the last rings open 2 or 3 frames apart, and that would be a flicker
const PRESS = 0.1; // how long a number takes to be pressed on the paper
const LAST = 0.42; // and the last one, that all of them came to
export const DRIES = 1.1; // the last one's ink goes on warm, and dries

/**
 * What the count says, and from when: `[{ at, n }]`, in seconds from the song's end. Each number comes as its own ring opens, and the last with the last;
 * where they open quicker than can be read, some are passed over (found from the last one back, so none is short and the landing is no leap).
 */
export function countSteps(caught) {
    if (!caught) return [];
    const steps = [{ at: opensAt(caught - 1, caught), n: caught }];
    for (let i = caught - 2; i > 0; i--) {
        const at = opensAt(i, caught);
        if (steps[0].at - at >= HOLD) steps.unshift({ at, n: i + 1 });
    }
    if (caught === 1) return steps;
    const first = { at: opensAt(0, caught), n: 1 };
    return [first, ...steps.filter(({ at }) => at - first.at >= HOLD)];
}

/** The count `seconds` after the song's end: `{ n, since, landed }`, `since` how long it has said so (null before the first ring). */
export function countAt(steps, seconds) {
    const step = steps.findLast(({ at }) => seconds >= at);
    if (!step) return { n: 0, since: null, landed: !steps.length };
    return { n: step.n, since: seconds - step.at, landed: step === steps.at(-1) };
}

/** How a number arrives: `{ size, warm }`, its size against its own (1) and how much of the warm ink is still wet (0 to 1). A stamp: down at once and still, never back up. */
export function pressed({ since, landed }) {
    if (since === null) return { size: 1, warm: 0 };
    const left = Math.max(0, 1 - since / (landed ? LAST : PRESS));
    return { size: 1 + (landed ? 0.2 : 0.07) * left ** 3, warm: landed ? Math.max(0, 1 - since / DRIES) : 0 };
}

const WIDENS = 0.16; // seconds the words take to make room for one more digit
const digits = (n) => String(n).length;
/**
 * How many digits' room in the number's own place is still empty `seconds` after the song's end: the words are moved half of that, so what's seen is in the middle
 * from the first ring on. It closes over a moment as a digit comes (9 to 10), never in one jump.
 */
export function emptyAt(steps, seconds) {
    if (!steps.length) return 0;
    return steps.reduce((room, { at, n }, i) => {
        const more = i ? digits(n) - digits(steps[i - 1].n) : 0;
        const k = Math.min(1, Math.max(0, (seconds - at) / WIDENS));
        return room - more * (1 - (1 - k) ** 3);
    }, digits(steps.at(-1).n) - digits(steps[0].n));
}

/** `said(n)`, the words with a number in them, as `{ before, after, most }`: what's round the number, in any language, and the largest it comes to. */
export function roundNumber(said, most) {
    const mark = '\u0001';
    const [before, after = ''] = said(mark).split(mark);
    return { before, after, most };
}

export const COMES = 0.1; // seconds before the first ring opens: the sheet comes with it, and says 1. Never a 0 to a singer who has just caught them all
export const FADES = 0.16;
const RESTS = 0.6; // and the number they came to has this long to be read before its sheet opens

/** When all of it has been read and the sheet opens, in seconds from the song's end. */
export const readAt = (caught) => opensAt(caught - 1, caught) + RESTS;

/** Seconds until the count has been read and what comes after it may come, `since` the song's end by the picture's own clock (null: there's no picture any more). */
export const countLeft = (caught, since) => (since === null ? 0 : readAt(caught) - since);

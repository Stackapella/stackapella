// Each world's own wonder (docs/fly-worlds-plan.md): the one thing that happens only there, and when. Pure, unit-tested
// (tests/flight-wonders.test.js). A wonder comes in on the song's highest note when that falls in its part of the day, or as a phrase
// begins, so it's the singer who seems to call it. One at a time, beside the way or far ahead, never between the plane and its
// next ring. Respect: nothing built and no crop in the river's or the hills' world, the lights in the snow only with a
// Christmas song (worlds.js gives no other song that world), no faith's symbol, never a person.

import { bookOf } from '../books.js';

/** Today's book's, by world: `[name, the hour]`. */
export const { wonders: WONDERS } = bookOf();

/** The beats a wonder has the stage for: `{ from, to, dawn }`. */
export function spanOf({ name, beat }, course, { spans } = bookOf()) {
    const [lead, lasts, dawn] = spans[name];
    return { from: beat - lead / course.secondsPerBeat, to: lasts === undefined ? course.beats : beat + lasts / course.secondsPerBeat, dawn: !!dawn };
}

/** When a world's wonders come in this song: `[{ name, beat }]`. What else a flight meets is moments.js's. */
export function wondersFor(world, course, { wonders } = bookOf()) {
    let before = -Infinity;
    return (wonders[world] ?? []).map(([name, hour]) => {
        const near = 0.13 * course.beats;
        const at = hour * course.beats;
        const peak = course.calls?.peak ?? course.peak?.beat; // the song's, whichever part is flown
        const starts = (course.phrases ?? []).map(([start]) => start).filter((start) => start > 2);
        const phrase = starts.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a), Infinity);
        let beat = peak !== undefined && Math.abs(peak - at) < near ? peak : Math.abs(phrase - at) < near ? phrase : at;
        beat = Math.max(beat, before + 0.2 * course.beats); // one, and then the other
        before = beat;
        return { name, beat };
    });
}

/** How high the tide of cloud stands in the mountains at `beat`, `k` how far it has come in: under the lowest ground near, so its heads (3 units over it) never reach a ring. */
export const tideLevel = (lay, beat, k) => Math.min(...[-1, 3, 7, 11, 16].map((ahead) => lay.now(beat + ahead).floor)) - 7 + 4.4 * k;

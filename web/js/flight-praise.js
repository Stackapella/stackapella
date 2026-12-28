// How a flight went, said warmly (Hillel, 2026-12-23, after watching a child finish one: "other apps say congrats, great job, you did awesome ... maybe in
// addition to counting stars we can do a 1, 2, 3 kind of top level score, along with ... accuracy, how long you held the pitches"). Pure: the end card
// (views/kite.js, components/flight-stars.js) shows it.
//
//   starsFor(result)          1, 2 or 3; 0 only where there were no rings to catch (flight-star.js)
//   praiseFor(result, ...)    one line, fitted to how it went, never the one said last time
//   toldOf(result)            the three things known: rings, how much was in tune (and, when that went up, from what), the longest note held
//   unheard(result)           nothing was heard: said so, with what helps, and nothing asked of them but to fly again
//   mayHarmonize(result)      whether a voice over their own is offered next
//
// The rings give the stars. Singing in tune and holding a note only ever add to them: nobody loses a star by letting go early, by a note too quick to have a
// ring of its own, or by a mic nothing could be heard well in. Never sent or compared with anyone's; only the share in tune is kept, on the device
// (flight-better.js).

import { starsFor } from './flight-star.js';
import { tk } from './i18n.js';

export { starsFor };

const LONG = 4; // seconds: a note worth a word of its own
const TUNEFUL = 0.88; // of what was sung, the same
const SAID = 1; // seconds: a shorter hold isn't told
const ASTRAY = 0.25; // under this the line with its tune comes next, however many rings were caught, and the praise is of having flown
const KIND = 0.5; // of what was sung: less in tune than this isn't told either, since it would only be a bad mark

/** What's true of every flight in its row, however it went: so a line never promises more than was sung. */
export const PRAISE = {
    every: [tk('kite.praise.every1'), tk('kite.praise.every2')], // every ring caught
    three: [tk('kite.praise.three1'), tk('kite.praise.three2'), tk('kite.praise.three3'), tk('kite.praise.three4')],
    two: [tk('kite.praise.two1'), tk('kite.praise.two2'), tk('kite.praise.two3'), tk('kite.praise.two4')],
    one: [tk('kite.praise.one1'), tk('kite.praise.one2'), tk('kite.praise.one3')],
    tuneful: [tk('kite.praise.tuneful')], // fewer rings, but what was sung was in tune
    long: [tk('kite.praise.long')], // a note held long
    better: [tk('kite.praise.better1'), tk('kite.praise.better2')], // than this song's flight before it
    quiet: [tk('kite.praise.quiet')], // no voice heard to speak of
};
/** And what helps then, under it, in place of a bare row of nothing. */
export const QUIET_HELPS = tk('kite.praise.quietHelp');

/** Whether the mic heard no voice to speak of: no ring, and nothing to say of the singing. A flight it heard the music in was heard, and so was one they sang in before it was stopped (`heard`). */
export const unheard = ({ stars, tune = null, music = false, heard = false }) => !stars && tune === null && !music && !heard;

/** Whether so little of what was sung was in tune (`tune`, 0 to 1; null when that isn't known) that one line with the tune is what helps, whatever the stars: rings open wide are caught a good way off their notes. */
export const astray = (tune) => tune !== null && tune < ASTRAY;

/** Whether under half of what was sung was in tune: a real singer with them is what's offered first, and a voice over themselves later. Two such voices are no chord (measured 2026-12-27: a beginner's are 1.6 half steps off their interval). */
export const wavers = (tune) => (tune ?? 1) < KIND;

const HARMONY = 2; // stars, at the least: a harmony is a step on for who has the tune, never what to do about a hard flight
const CLEAR = 0.75; // of what was sung in tune, at the least, for a voice over their own. Under it the two are some 80 cents off their interval, and a real singer softly under them mends 3 of those: the first voice is off as well (measured 2026-12-28)
/** Whether singing over themselves, or one voice more, is what's offered next. What isn't known is never held against them. */
export const mayHarmonize = (result) => starsFor(result) >= HARMONY && (result.tune ?? 1) >= CLEAR;

/** The line for this flight: a word key, not `last` where there's another. `random` 0 to 1. One `better` than the last of this song is told so, but for every ring. With little of it in tune (`astray`) it's that they flew, whatever the stars: never what wasn't so, and never a word about it. */
export function praiseFor(result, { last = null, random = Math.random() } = {}) {
    const stars = starsFor(result);
    if (unheard(result)) return PRAISE.quiet[0];
    const lines = (astray(result.tune ?? null) ? PRAISE.one : result.better && result.stars < result.rings ? PRAISE.better : [
        ...(result.stars >= result.rings ? PRAISE.every : [PRAISE.one, PRAISE.one, PRAISE.two, PRAISE.three][stars]),
        ...(stars < 3 && result.tune >= TUNEFUL ? PRAISE.tuneful : []),
        ...(result.longest >= LONG ? PRAISE.long : []),
    ]).filter((line, i, all) => line !== last || all.length === 1);
    return lines[Math.min(lines.length - 1, Math.floor(random * lines.length))];
}

/**
 * What's told under it, only what's known and good to hear: `{ stars, rings, right, tune, before, yet, longest }`, `right` the rings sung right on their notes, for a screen reader always and on the card when they're many (`tellsRight`), `tune` a whole percent or null, `before` the whole percent of the flights
 * before when the last ones are really better, `yet` whether it's the most in tune so far (`tuneWas`, flight-better.js, risen), `longest` in tenths of a second or null.
 */
export function toldOf({ stars, rings, right = 0, tune = null, tuneWas = null, longest = 0 }) {
    const told = tune !== null && tune >= KIND;
    return { stars, rings, right, tune: told ? Math.round(tune * 100) : null, before: (told && tuneWas?.before) || null, yet: told && !!tuneWas?.yet, longest: longest >= SAID ? Math.round(longest * 10) / 10 : null };
}

/** Whether how many rings were right on the note is told in the longest note's place: from a third of them, a thing to be glad of; fewer is left to the gold in the picture. */
export const tellsRight = ({ rings, right }) => right > 0 && right * 3 >= rings;

/** A flight its mic heard the music in as well (js/scoring.js, bleedCheck): the rings stand, and nothing is said of a voice that may not be theirs. */
export const heardMusic = (result) => ({ ...result, right: 0, tune: null, longest: 0, music: true });

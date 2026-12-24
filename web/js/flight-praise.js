// How a flight went, said warmly (Hillel, 2026-12-23, after watching a child finish one: "other apps say congrats, great job, you did awesome ... maybe in
// addition to counting stars we can do a 1, 2, 3 kind of top level score, along with ... accuracy, how long you held the pitches"). Pure: the end card
// (views/kite.js, components/flight-stars.js) shows it.
//
//   starsFor(result)          1, 2 or 3; 0 only where there were no rings to catch
//   praiseFor(result, ...)    one line, fitted to how it went, never the one said last time
//   toldOf(result)            the three things known: rings, how much was in tune, the longest note held
//
// The rings give the stars. Singing in tune and holding a note only ever add to them: nobody loses a star by letting go early, by a note too quick to have a
// ring of its own, or by a mic nothing could be heard well in. Never kept, sent or compared with anyone's.

import { tk } from './i18n.js';

const [TWO, THREE] = [0.5, 0.9]; // of the rings, with what the voice adds
const ADDS = { tune: 0.15, held: 0.05 }; // the most each adds
const IN_TUNE = [0.5, 0.9]; // of what was sung: where it begins to add, and adds all it can
const HELD = [1, 3]; // seconds, the same
const LONG = 4; // seconds: a note worth a word of its own
const TUNEFUL = 0.88; // of what was sung, the same
const SAID = 1; // seconds: a shorter hold isn't told
const KIND = 0.5; // of what was sung: less in tune than this isn't told either, since it would only be a bad mark

const between = ([from, to], x) => Math.min(1, Math.max(0, ((x ?? 0) - from) / (to - from)));

/** One star for flying it, two for half of it, three for nearly all: `stars` of `rings` caught, `tune` 0 to 1 or null, `longest` in seconds. */
export function starsFor({ stars, rings, tune = null, longest = 0 }) {
    if (!rings) return 0;
    const share = stars / rings;
    if (share >= 1) return 3;
    const all = share + ADDS.tune * between(IN_TUNE, tune) + ADDS.held * between(HELD, longest);
    return stars && all >= THREE - 1e-9 ? 3 : stars && all >= TWO - 1e-9 ? 2 : 1;
}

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

/** The line for this flight: a word key, not `last` where there's another. `random` 0 to 1. One `better` than the last of this song is told so, but for every ring. */
export function praiseFor(result, { last = null, random = Math.random() } = {}) {
    const stars = starsFor(result);
    if (!result.stars && result.tune === null) return PRAISE.quiet[0];
    const lines = (result.better && result.stars < result.rings ? PRAISE.better : [
        ...(result.stars >= result.rings ? PRAISE.every : [PRAISE.one, PRAISE.one, PRAISE.two, PRAISE.three][stars]),
        ...(stars < 3 && result.tune >= TUNEFUL ? PRAISE.tuneful : []),
        ...(result.longest >= LONG ? PRAISE.long : []),
    ]).filter((line, i, all) => line !== last || all.length === 1);
    return lines[Math.min(lines.length - 1, Math.floor(random * lines.length))];
}

/** What's told under it, only what's known and good to hear: `{ stars, rings, tune, longest }`, `tune` a whole percent or null, `longest` in tenths of a second or null. */
export const toldOf = ({ stars, rings, tune = null, longest = 0 }) => ({ stars, rings, tune: tune === null || tune < KIND ? null : Math.round(tune * 100), longest: longest >= SAID ? Math.round(longest * 10) / 10 : null });

/** A flight its mic heard the music in as well (js/scoring.js, bleedCheck): the rings stand, and nothing is said of a voice that may not be theirs. */
export const heardMusic = (result) => ({ ...result, tune: null, longest: 0 });

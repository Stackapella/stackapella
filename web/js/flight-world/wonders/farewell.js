// What the night sky does once the singer's stars are up (docs/fly-worlds-plan.md, "The night's farewell"): painted fireworks, or, for
// a song they'd be wrong for, falling stars. Pure, unit-tested (tests/flight-farewell.test.js); finale.js draws them.

import { worldFor } from '../worlds.js';

/** Worlds whose songs ask for a quiet sky: lullabies and evening hymns, the spirituals and the blues, the Jewish and Yiddish songs. */
const QUIET_WORLDS = new Set(['evening', 'river', 'hills']);

/** Songs that mourn, plead or whisper, though their genres don't say so. */
const QUIET_SONGS = new Set([
    'danny-boy', 'asleep-in-the-deep', 'nearer-my-god', 'it-is-well', 'jerusalem', 'silent-night', 'noche-de-paz', 'away-in-a-manger',
    'in-the-bleak-midwinter', 'o-come-o-come-emmanuel', 'coventry-carol', 'lo-how-a-rose', 'el-cant-dels-ocells',
]);

/** Church music for the concert hall is mostly Passion and prayer; these of it are joy. */
const JOYFUL = new Set(['hallelujah-chorus', 'and-the-glory-of-the-lord', 'for-unto-us-a-child-is-born']);

/** `song`: `{ id, genre }`. 'fireworks' or 'stars'. */
export function farewellFor(song) {
    const slug = String(song?.id ?? '').replace(/-(uk|line)$/, '');
    if (JOYFUL.has(slug)) return 'fireworks';
    if (QUIET_SONGS.has(slug) || QUIET_WORLDS.has(worldFor(song))) return 'stars';
    const genres = [song?.genre ?? []].flat().map((name) => String(name).trim().toLowerCase());
    return genres.includes('sacred') ? 'stars' : 'fireworks';
}

export const BURSTS = 3; // how many at once light the water
export const TOGETHER = 0.36; // seconds between the great ones at the end

/**
 * When each firework opens, in seconds from the first star: `[{ at, big }]`. More for more notes caught, never fewer than five, never
 * two within a third of a second of each other but in the last flourish, and dark again `quiet` seconds before `seconds` is up.
 */
export function programme(share, seconds, { quiet = 1.1 } = {}) {
    const count = 5 + Math.round(8 * Math.max(0, Math.min(1, share || 0)));
    const last = seconds - quiet - 1.7; // the great ones take this long to go
    const shots = [];
    const flourish = Math.min(4, 2 + Math.floor(count / 5));
    const before = count - flourish;
    for (let i = 0; i < before; i++) shots.push({ at: (last - 0.9) * (i / Math.max(1, before)) ** 0.85, big: i % 4 === 3 });
    for (let i = 0; i < flourish; i++) shots.push({ at: last - TOGETHER * (flourish - 1 - i), big: i === flourish - 1 || i === 0 });
    return shots;
}

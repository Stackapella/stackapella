// The end of a flight (docs/fly-worlds-plan.md, "The night's farewell"): every ring you caught goes up out of the valley and opens as a firework
// of its own, one after another in the order you sang them, then the great ones. For a song fireworks would be wrong for, each goes up as a
// soft light, and stars fall. A missed ring has none (Hillel, 2026-12-22: the line of stars wasn't clear). Pure, unit-tested
// (tests/flight-farewell.test.js); finale.js draws them.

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

/** `song`: `{ id, genre }`. 'fireworks', or 'stars' for a quiet sky. */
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

/** Two wet colors to a firework: they run into each other. A phrase has its own. */
export const PAINTS = [[0xffc659, 0xf2673f], [0xff7f9c, 0xffc98a], [0x7fd0f2, 0xd9f0ff], [0xffe08a, 0xff9d4d], [0x86e0c0, 0xf6ef9c], [0xc79bff, 0xff93c2]];
const HARMONY = [0x86efd8, 0x2fb5ac]; // teal is the harmony's, all through the game
const VOICES = { theirs: [0x86efd8, 0x2fb5ac], mine: [0xffd08a, 0xff8f3e], met: [0x86efd8, 0xffa552] };
export const SKYFUL = 36; // more than this at once is a blur: a long song's rings go up a few to each

/**
 * Each ring's own firework: `[{ x, y, size, paints, big, voice, ring }]`, `x` -1 to 1 across the sky, `y` 0 to 1 up it, `ring` its place in `rings`.
 * They cross the sky as a page is written, `across` to a line, left to right, high and low by turns; the next line crosses in the other half of the
 * sky, so each has opened and gone before another comes near it, and the last line leaves the top to the great ones.
 * `together`: for a picture that has them all at once (reduced motion, a quiet song's lights, the share card), each line in a row of its own, the first at the top.
 * `rings`: those caught, in the order they were sung, `[{ u, phrase, harmony, voice }]`, `u` 0 to 1 through the song; `voice` when two sang: 'theirs'
 * keep to the upper sky, 'mine' to the lower, and where they met ('met') is between them, the biggest.
 */
export function sendOff(rings, across = 7, together = false) {
    const many = Math.max(1, Math.ceil(rings.length / SKYFUL));
    const shown = rings.map((ring, i) => ({ ...ring, ring: i })).filter((_, i) => i % many === 0);
    const lines = Math.max(1, Math.round(shown.length / across));
    const small = Math.min(1, together ? 2.7 / lines : (30 / Math.max(1, shown.length)) ** 0.3);
    return shown.map(({ u, phrase = 0, harmony = false, voice = null, ring }, i) => {
        const met = voice === 'met';
        const at = ((i + 0.5) * lines) / shown.length;
        const line = Math.min(lines - 1, Math.floor(at));
        const turn = (together ? Math.floor((at - line) * across) : i) % 2;
        const upper = (lines - 1 - line) % 2;
        const [whole, half] = together ? Array(2).fill((lines - 1 - line + turn / 2) / Math.max(1, lines - 0.5)) : [(upper * 2 + turn) / 3, turn];
        return {
            ring, voice, x: shown.length < 4 ? 2 * u - 1 : 2 * (at - line) - 1, y: voice === null ? whole : met ? 0.5 : (voice === 'theirs' ? 0.67 : 0) + half * 0.33,
            size: small * (met ? 1.75 : 0.92 + 0.16 * ((i * 0.618) % 1)), big: met,
            paints: VOICES[voice] ?? (harmony ? HARMONY : PAINTS[phrase % PAINTS.length]),
        };
    });
}

/** One of them on a flat picture (the share card): `g` a canvas's context, `r` how far it reaches. */
export function burstOn(g, x, y, r, [one, two], seed = 0) {
    const css = (hex, a) => `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${a})`;
    const wash = g.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, css(one, 0.34));
    wash.addColorStop(1, css(two, 0));
    g.fillStyle = wash;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.lineCap = 'round';
    for (const [many, from, to, paint] of [[14, 0.34, 0.92, one], [8, 0.12, 0.5, two]]) for (let i = 0; i < many; i++) {
        const own = Math.abs(Math.sin(i * 12.9 + seed * 7.7 + many));
        const a = ((i + 0.5 * own) / many) * Math.PI * 2;
        const [c, d, out] = [Math.cos(a), Math.sin(a), r * to * (0.82 + 0.2 * own)];
        g.strokeStyle = css(paint, 0.62);
        g.lineWidth = r * 0.035;
        g.beginPath();
        g.moveTo(x + c * r * from, y + d * r * from);
        g.lineTo(x + c * out, y + d * out);
        g.stroke();
        g.fillStyle = css(paint, 0.95);
        g.beginPath();
        g.arc(x + c * out, y + d * out, r * 0.045, 0, Math.PI * 2);
        g.fill();
    }
}

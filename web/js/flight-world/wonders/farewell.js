// The end of a flight (docs/fly-worlds-plan.md, "The night's farewell"): every ring you caught goes up out of the valley and opens as a firework
// of its own, one after another in the order you sang them, then the great ones. For a song fireworks would be wrong for, each goes up and
// is a soft star there till the morning, and stars fall. A missed ring has none (Hillel, 2026-12-22: the line of stars wasn't clear). Pure, unit-tested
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

/** How large the last great one is, against all of it: with every ring caught (`share` 1) whole, and never under two thirds, a finale by itself (Hillel, 2026-12-27). Nothing says there's a larger. */
export const greatest = (share) => {
    const k = Math.max(0, Math.min(1, share || 0));
    return (2 + k * k * (3 - 2 * k)) / 3;
};

/** Two wet colors to a firework: they run into each other. A phrase has its own. */
export const PAINTS = [[0xffc659, 0xf2673f], [0xff7f9c, 0xffc98a], [0x7fd0f2, 0xd9f0ff], [0xffe08a, 0xff9d4d], [0x86e0c0, 0xf6ef9c], [0xc79bff, 0xff93c2]];
const HARMONY = [0x86efd8, 0x2fb5ac]; // teal is the harmony's, all through the game
const VOICES = { theirs: [0x86efd8, 0x2fb5ac], mine: [0xffd08a, 0xff8f3e], met: [0x86efd8, 0xffa552] };
export const SKYFUL = 36; // more than this at once is a blur: a long song's rings go up a few to each

/**
 * Each ring's own firework: `[{ x, y, size, paints, big, voice, ring }]`, `x` -1 to 1 across the sky, `y` 0 to 1 up it, `ring` its place in `rings`.
 * They cross the sky as a page is written, `across` to a line, left to right, high and low by turns; the next line crosses in the other half of the
 * sky, so each has opened and gone before another comes near it, and the last line leaves the top to the great ones.
 * `together`: for a picture that has them all at once (reduced motion, the share card), each line in a row of its own, the first at the top.
 * `rings`: those caught, in the order they were sung, `[{ u, phrase, harmony, voice }]`, `u` 0 to 1 through the song; `voice` when two sang: 'theirs'
 * keep to the upper sky, 'mine' to the lower, and where they met ('met') is between them, the biggest.
 */
export function sendOff(rings, across = 7, together = false) {
    const many = Math.max(1, Math.ceil(rings.length / SKYFUL));
    const shown = rings.map((ring, i) => ({ ...ring, ring: i })).filter((_, i) => i % many === 0);
    const lines = Math.max(1, Math.round(shown.length / across));
    const small = Math.min(1, together ? 2.7 / lines : (30 / Math.max(1, shown.length)) ** 0.3);
    const sky = shown.map(({ u, phrase = 0, harmony = false, voice = null, ring }, i) => {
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
    return together || shown.length < 4 ? sky : loosened(sky);
}

/**
 * Who goes up with whom, where a long song has more rings than fireworks: for each firework of `sky` (either kind), the places in `rings` of those sung after its own and before
 * the next one's. Every ring caught leaves the tail, with its own or with these, and by the time the last has gone up none is left on it.
 */
export const alongWith = (sky, count) => sky.map(({ ring }, i) => Array.from({ length: (sky[i + 1]?.ring ?? count) - ring - 1 }, (_, k) => ring + 1 + k));

export const APART = 0.12; // seconds between two of a quiet song's going up
/** Which of a quiet song's are seen on their way, by when each leaves (`[seconds]`): one at a time, never two so close that they'd bunch. The others are just the star that comes out. */
export function seenRising(leaves) {
    let last = -Infinity;
    const seen = leaves.map(() => false);
    for (const i of leaves.map((_, i) => i).sort((a, b) => leaves[a] - leaves[b])) if (leaves[i] - last >= APART) [seen[i], last] = [true, leaves[i]];
    return seen;
}

const [ASIDE, UP, SIZES] = [0.2, 0.13, [0.76, 1.3]]; // how far one may be from its place in the row, and how small and large
const OWN = 0.21; // and what's left between it and those up with it, in half heights of a tall phone's sky
const chance = (i, k) => Math.abs((Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1);
/** Out of their rows, as if by hand: each a little off its place and of its own size, still from one side to the other, and with a sky of its own. The same every time. */
function loosened(sky) {
    const there = [];
    for (const [i, one] of sky.entries()) {
        const before = there.at(-1);
        const goes = before && one.x > sky[i - 1].x ? before.x + 0.02 : -1; // further on than the last in its line
        const clear = ({ x, y }) => x >= goes && x <= 1 && y >= 0 && y <= 1 && [...there.slice(-10), ...sky.slice(i + 1, i + 11)].every((near) => Math.hypot((x - near.x) * 0.55, (y - near.y) * 0.76) > OWN);
        const free = one.voice === null ? UP : 0; // two voices keep to their own part of the sky
        const tries = [0, 1, 2, 3, 4, 5].map((k) => ({ x: one.x + ASIDE * (2 * chance(i, k) - 1), y: one.y + free * (2 * chance(i, k + 9) - 1) }));
        const size = one.big ? one.size : one.size * (SIZES[0] + (SIZES[1] - SIZES[0]) * chance(i, 23));
        there.push({ ...one, ...(tries.find(clear) ?? {}), size });
    }
    return there;
}

export const STARRY = 96; // stars are small, and a sky holds more of them
const TRIES = 12; // places looked at for each

/**
 * A quiet song's: each ring its own soft star, as `sendOff` has them, but scattered as stars are: thicker toward the middle, here two close together and there none,
 * from small to four times that, and never a row, a line or a pattern (Hillel, 2026-12-25: "without the stars making a line in the sky"). `roll`: the flight's own dice. `shape`: half
 * the sky's width and all its height, to the same measure.
 */
export function scattered(rings, roll, [wide, high] = [0.42, 0.76]) {
    const many = Math.max(1, Math.ceil(rings.length / STARRY));
    const shown = rings.map((ring, i) => ({ ...ring, ring: i })).filter((_, i) => i % many === 0);
    const middle = () => (roll() + roll() + roll()) / 3; // 0 to 1, more often near the half
    const near = 0.62 * Math.sqrt((2 * wide * high) / Math.max(6, shown.length)); // about what each would have if they stood evenly
    const there = [];
    /** How good a place is: room of its own as far as it cares for any (`cares`), and not in a line with others. */
    const worth = ({ x, y, px, py, size }, cares, from) => {
        const close = [];
        for (const one of there) {
            const [dx, dy] = [px - one.px, py - one.py];
            const far = Math.hypot(dx, dy);
            if (far < near * 3) close.push({ dx, dy, far, big: size + one.size });
        }
        const rows = close.filter(({ dx, dy }) => Math.min(Math.abs(dx), Math.abs(dy)) < near * 0.16).length;
        const lines = close.reduce((sum, a, i) => sum + close.slice(i + 1).filter((b) => {
            if (Math.abs(a.dx * b.dy - a.dy * b.dx) > 0.2 * a.far * b.far) return false;
            const [one, two] = a.dx * b.dx + a.dy * b.dy < 0 ? [a.far, b.far] : [Math.min(a.far, b.far), Math.abs(a.far - b.far)];
            return one < two * 1.5 && two < one * 1.5; // three in a row and as far apart: seen as one thing
        }).length, 0);
        const run = close.filter(({ far, big }) => far < near * (0.15 + 0.4 * big)).length; // into each other
        return Math.min(cares, ...close.map(({ far }) => far)) - near * (run + 0.25 * rows + 0.5 * lines + 0.35 * Math.hypot(x, y - from));
    };
    return shown.map(({ phrase = 0, harmony = false, voice = null, ring }) => {
        const met = voice === 'met';
        const [low, tall] = voice === null ? [0, 1] : met ? [0.32, 0.36] : voice === 'theirs' ? [0.5, 0.5] : [0, 0.45];
        const cares = near * (0.35 + 0.85 * roll());
        const size = met ? 1 : 0.25 + 0.75 * roll() ** 2;
        let best = null;
        for (let i = 0; i < TRIES; i++) {
            const [x, y] = [2 * middle() - 1, low + tall * middle()];
            const one = { x, y, px: x * wide, py: y * high, size };
            one.worth = worth(one, cares, low + tall / 2);
            if (!best || one.worth > best.worth) best = one;
        }
        there.push(best);
        return { ring, voice, x: best.x, y: best.y, size, big: met, paints: VOICES[voice] ?? (harmony ? HARMONY : PAINTS[phrase % PAINTS.length]) };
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

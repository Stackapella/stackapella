// The lay of the land under a flight (docs/fly-worlds-plan.md): numbers and heights, nothing drawn. The song's journey becomes a way
// through one country: a high meadow, a brink where it all falls away under you, a valley that climbs back up to meet you, each
// place with its own shape, a wall the water comes over, and past the last note a lake for the sunrise with the great fall at its
// head. Out at sea it's all water, and islands. No ring ever hangs in the ground (tests/flight-lay.test.js).

import { pathX } from '../kite-game.js';
import { morningFor } from './mornings.js';
import { PLACES } from './places.js';
import { dice } from './worlds.js';

const STEP = 0.5;
const BLEND = 6; // beats a place takes to become the next, either side
const LEVEL = ['wide', 'steep', 'rough', 'river', 'wind', 'fields', 'rows', 'flowers', 'heath', 'sea', 'bend', 'wall', 'spur', 'woods', 'ground'];
export const BEFORE = 14; // beats of land before the first
export const REACH = 640 / 3.5; // and past the last note: as far as the eye goes
const GULF = 25; // how much further down the valley lies where the land falls away
export const AHEAD = 8; // beats: what you look at lies ahead of you, so a phrase's place does too
const RISE = 15; // beats the valley takes to climb back up to you
const STEEP = 15; // how high a wall in mid-journey stands, that you fly over with its water

const smooth = (x) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
};

/** Soft bumps, -1 to 1, the same for the same place. */
function rolling(seed) {
    const cell = (x, y) => {
        const s = Math.sin(x * 127.1 + y * 311.7 + seed * 0.001) * 43758.5453;
        return s - Math.floor(s);
    };
    const at = (x, y) => {
        const i = Math.floor(x);
        const j = Math.floor(y);
        const f = x - i;
        const g = y - j;
        const a = f * f * (3 - 2 * f);
        const b = g * g * (3 - 2 * g);
        return (cell(i, j) * (1 - a) + cell(i + 1, j) * a) * (1 - b) + (cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a) * b;
    };
    return (x, y) => (at(x, y) * 0.65 + at(x * 2.3 + 9, y * 2.3) * 0.35) * 2 - 1;
}

/**
 * `now(beat)` the place's numbers there (one object, rewritten each call), `height(x, beat)`, `shore(x, beat)` (under 0 is water),
 * `water(beat)` its level, `wood(x, beat)` how wooded, `lips` the brinks and walls (`{ beat, up, x, low, high }`), `legs` the
 * journey's places (each with its `phrase`) and `all` with the land past them, `knoll` to raise an island. `nature` (places.js) bends it to a world's own shape,
 * and `morning` (mornings.js) the land the sun comes up on.
 */
export function layOfTheLand({ course, journey, seed, nature, morning = morningFor('valley', seed), BEAT, UNIT }) {
    const { woods = 1, wall = 19, spur = 17, broad = 1, river = 0, built = true, falls: falling = true } = nature;
    const noise = rolling(seed % 100000);
    const roll = dice(seed ^ 0x6a4d);
    const yOf = (midi) => (midi - course.low) * UNIT;
    const lowestIn = (a, b) => yOf(Math.min(course.high, ...[...course.notes, ...course.forks].filter((note) => note.beat + note.length > a && note.beat < b).map((note) => note.midi)));
    const sea = PLACES[journey[0].place].sea > 0.5;
    const dress = (place, over = {}) => ({ ...Object.fromEntries(LEVEL.map((name) => [name, place[name] ?? 0])), wide: place.wide * broad, river: place.sea ? 400 : Math.max(place.river, Math.min(river, place.river + river * 0.6)), wall: wall * (place.wall ?? 1), spur, woods: (place.woods ?? 0.5) * woods, ...over });
    const buildOf = (place) => (!place.build || (!built && !['boats', 'falls'].includes(place.build)) ? null : place.build);
    const legs = journey.map((leg, i) => {
        const place = PLACES[leg.place];
        const [start, stop] = [i ? leg.start + AHEAD : leg.start, leg.stop + AHEAD];
        const ground = Math.min(lowestIn(start - 6, stop + 6) - Math.max(6, place.drop - 1), -3.6);
        return { ...leg, start, stop, phrase: [leg.start, leg.stop], trees: place.trees, build: buildOf(place), numbers: dress(place, { bend: leg.side, ground }) };
    });

    // The brinks: early in the first phrase, and in a long song again each time the journey has climbed back to open meadow.
    const lips = [];
    const brink = (beat) => lips.push({ beat, up: false, seed: roll() * 50 });
    if (!sea) {
        if (legs.length > 1) {
            legs[0].high = true;
            brink(Math.min(5.5, (legs[0].stop - legs[0].start) * 0.45));
        }
        for (let i = 5; i < legs.length - 2; i += 5) {
            legs[i].high = true;
            brink(legs[i].start + Math.min(7, (legs[i].stop - legs[i].start) * 0.5));
        }
        // A wall across the way, its water falling toward you as you come, and then under you.
        if (falling) legs.forEach((leg) => {
            if (leg.build === 'falls' && !leg.high && !lips.some((lip) => Math.abs(lip.beat - leg.start - 6) < 26)) lips.push({ beat: leg.start + Math.min(6, (leg.stop - leg.start) * 0.5), up: true, seed: roll() * 50 });
        });
        lips.sort((a, b) => a.beat - b.beat);
    }

    // After the last note: a lake the sun rises over, and at its head, far off, the great wall and its fall.
    const last = legs.at(-1);
    const end = course.beats;
    last.stop = end + 9;
    const lower = last.numbers.ground - 2.5;
    const dawn = { ...last, place: 'dawn', start: last.stop, stop: end + 62, build: 'dawn', high: false, numbers: { ...last.numbers, ground: sea ? last.numbers.ground : lower, river: sea ? 400 : morning.river ?? 14, wind: 5, wide: sea ? last.numbers.wide : (morning.wide ?? 48) * broad, fields: 0, rows: 0, flowers: sea ? 0 : morning.flowers ?? 0.8, rough: 1.6, woods: 0.6 * woods, heath: last.numbers.heath * 0.6 } };
    const beyond = { ...dawn, place: 'beyond', start: dawn.stop, stop: end + REACH + 60, build: null, trees: [], numbers: { ...dawn.numbers, river: sea ? 400 : Math.min(9, dawn.numbers.river), woods: 0.85 * woods, flowers: 0.2, spur: spur * 1.4 } };
    const all = [...legs, dawn, beyond];
    const HEAD = 27;
    if (!sea && morning.head) lips.push({ beat: end + 74, up: true, head: true, seed: roll() * 50 });

    const rows = Math.ceil((end + REACH + BEFORE + 60) / STEP) + 1;
    const table = LEVEL.map(() => new Float32Array(rows));
    let at = 0;
    for (let r = 0; r < rows; r++) {
        const beat = -BEFORE - 4 + r * STEP;
        while (at < all.length - 1 && beat > all[at].stop) at++;
        const leg = all[at];
        const reach = Math.min(BLEND, (leg.stop - leg.start) / 2.2);
        const next = all[at + 1];
        const before = all[at - 1];
        let other = leg;
        let k = 0;
        if (next && beat > leg.stop - reach) [other, k] = [next, (beat - (leg.stop - reach)) / (2 * reach)];
        else if (before && beat < leg.start + reach) [other, k] = [before, (leg.start + reach - beat) / (2 * reach)];
        k = smooth(Math.min(0.5, Math.max(0, k)));
        LEVEL.forEach((name, i) => {
            let a = leg.numbers[name];
            let b = other.numbers[name];
            if (name === 'river') [a, b] = [Math.min(a, 150), Math.min(b, 150)]; // a river opens into the sea over its last stretch
            table[i][r] = a + (b - a) * k;
        });
    }
    const made = Object.fromEntries([...LEVEL, 'floor'].map((name) => [name, 0]));
    const GROUND = LEVEL.indexOf('ground');
    const groundAt = (beat) => {
        const f = Math.min(rows - 1.001, Math.max(0, (beat + BEFORE + 4) / STEP));
        const i = Math.floor(f);
        return table[GROUND][i] * (1 - f + i) + table[GROUND][i + 1] * (f - i);
    };

    const tail = pathX(end);
    // Past the last note the way bends toward the sunrise, so its light runs down the water.
    const wayAt = (beat) => {
        const k = smooth((beat - end) / 26);
        return pathX(beat) * (1 - k) + k * (tail + morning.az * 0.8 * (beat - end) * BEAT);
    };
    for (const lip of lips) {
        lip.x = wayAt(lip.beat) + (lip.head ? 15 : 0);
        const level = groundAt(lip.beat);
        [lip.low, lip.high] = lip.head ? [level, level + HEAD] : lip.up ? [level - STEEP, level] : [level - GULF, level];
    }
    /** How far through a brink a place is, 0 to 1. Its line is ragged; a wall at the valley's head curves round toward you. */
    const through = (lip, x, beat) => {
        const dx = x - lip.x;
        const ragged = noise(x * 0.055 + lip.seed, 3.3) * 1.5 + noise(x * 0.018, lip.seed) * (lip.up ? 2.4 : 3.2);
        const curve = lip.up ? Math.min(lip.head ? 26 : 12, (Math.max(0, Math.abs(dx) - 9) / 52) ** 1.6 * 7) : -Math.min(6, (dx / 60) ** 2 * 1.6);
        const wide = lip.up ? 1.7 + Math.min(9, Math.abs(dx) * 0.035) : 2.6 + Math.min(5, Math.abs(dx) * 0.03);
        const t = (beat - lip.beat + ragged * Math.min(1, Math.abs(dx) / 14 + (lip.up ? 0 : 0.35)) + curve) / wide + 0.5;
        if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
        const s = smooth(t); // ledges in the rock
        return Math.min(1, Math.max(0, s + 0.05 * Math.sin(s * 15 + noise(x * 0.04, lip.seed) * 7) * Math.sin(s * Math.PI)));
    };
    function floorAt(x, beat) {
        let y = groundAt(beat);
        for (const lip of lips) {
            if (beat < lip.beat - 40) break;
            if (lip.head) y += HEAD * through(lip, x, beat);
            else if (lip.up) {
                // The land sinks toward the wall's foot, and stands at its own height again from its top.
                if (beat < lip.beat + 14) y -= STEEP * smooth((beat - lip.beat + 24) / 13) * (1 - through(lip, x, beat));
            } else if (beat < lip.beat + 5 + RISE) y -= GULF * through(lip, x, beat) * (1 - smooth((beat - lip.beat - 5) / RISE));
        }
        return y;
    }
    function now(beat) {
        const f = Math.min(rows - 1.001, Math.max(0, (beat + BEFORE + 4) / STEP));
        const i = Math.floor(f);
        const t = f - i;
        for (let c = 0; c < LEVEL.length; c++) made[LEVEL[c]] = table[c][i] * (1 - t) + table[c][i + 1] * t;
        made.floor = floorAt(wayAt(beat), beat); // the land's own level, by the way itself
        return made;
    }
    const phase = roll() * 6;
    const calm = (beat) => 1 - smooth((beat - end - 2) / 12) * 0.6;
    const riverAt = (beat, m) => wayAt(beat) + m.wind * calm(beat) * (Math.sin(beat * 0.15 + phase) * 0.72 + Math.sin(beat * 0.066 + phase * 2) * 0.55) + (m.river < 12 ? m.bend * 2 : 0);
    const knolls = [];
    const face = (x, beat) => {
        let k = 0;
        for (const lip of lips) {
            if (Math.abs(beat - lip.beat) > 40) continue;
            const t = through(lip, x, beat);
            k = Math.max(k, Math.min(1, 6 * t * (1 - t)));
        }
        return k;
    };

    function waterline(x, beat, m = now(beat)) {
        const width = m.river * (0.86 + 0.26 * Math.sin(beat * 0.21 + phase) + 0.22 * noise(beat * 0.2, 7) + (m.river > 16 && m.river < 100 ? 0.24 * noise(beat * 0.08, x > riverAt(beat, m) ? 17 : 27) : 0));
        let mid = riverAt(beat, m);
        // By a wall the river comes to the fall's own foot, and leaves from its head.
        for (const lip of lips) if (lip.up) mid += (lip.x - mid) * smooth(1.6 - Math.abs(beat - lip.beat) / 9);
        let d = m.river < 0.3 ? 40 : Math.abs(x - mid) - width;
        for (const k of knolls) {
            const away = Math.hypot(x - k.x, (beat - k.beat) * BEAT * (k.long ?? 1));
            if (away > k.r * 1.6) continue;
            d = Math.max(d, (k.r * (1 + 0.28 * noise(x * 0.09 + k.x, beat * 0.4)) - away) * 0.9);
        }
        for (const lip of lips) {
            // The pool under the fall; and no water lies on a face.
            if (lip.up) d = Math.min(d, Math.hypot((x - lip.x) / 1.5, (beat - lip.beat + 5.2) * BEAT) - 11);
            if (Math.abs(beat - lip.beat) < 40 && face(x, beat) > 0.02) d = Math.max(d, 4);
        }
        return d;
    }
    const ridged = (x, y) => 1 - Math.abs(noise(x, y)) * 1.7;
    function height(x, beat) {
        const m = now(beat);
        const s = beat * BEAT;
        const bottom = floorAt(x, beat);
        const d = waterline(x, beat, m);
        const level = bottom - 0.6;
        if (d <= 0) return level;
        const dx = x - wayAt(beat);
        const side = Math.abs(dx);
        const hand = dx > 0 ? 31 : 57;
        let y = level + 0.6;
        if (m.sea < 0.5) {
            // Spurs come down into the valley, first from one side and then the other, so it opens as you go.
            const turn = Math.sin(s * 0.023 + phase + (dx > 0 ? 0 : 2.9)) * 0.6 + noise(s * 0.02, hand) * 0.7;
            const inner = Math.max(m.wide * 0.86, 21, m.wide - turn * m.spur);
            const past = Math.max(0, side - inner);
            const crest = m.wall * (0.86 + 0.42 * noise(s * 0.011, hand + 5) + 0.2 * Math.max(0, turn));
            y = bottom + crest * (1 - Math.exp((-(past ** 1.22) * m.steep) / Math.max(8, crest)));
            const up = smooth(past / 46);
            y += (ridged(s * 0.03 + x * 0.008, x * 0.012 + hand) - 0.5) * crest * 0.46 * up;
            y += (ridged(s * 0.075 + x * 0.02, x * 0.03 + hand) - 0.5) * crest * 0.1 * up;
            y += noise(x * 0.045, s * 0.045) * m.rough * smooth((side - 3) / 16) * (1 + Math.min(1.4, past / 40)) * (0.35 + 0.65 * smooth((d - 2) / 14));
        }
        for (const k of knolls) {
            const away = Math.hypot(x - k.x, (beat - k.beat) * BEAT * (k.long ?? 1)) / k.r;
            if (away >= 1.5) continue;
            const t = Math.max(0, 1 - away);
            y = Math.max(y, level + k.h * (k.cliff ? Math.min(1, t * 3.4) * (0.82 + 0.18 * t) : t * t * (3 - 2 * t)) * (1 + 0.3 * noise(x * 0.12, s * 0.12)));
        }
        const over = Math.max(0, side - 330) / 90; // down at the sheet's edges, behind its own hills
        y -= over * over * 40;
        const bank = Math.min(1, d / 7);
        return level + (Math.max(y, level + 0.25) - level) * bank * bank * (3 - 2 * bank) + 0.02;
    }
    /** How wooded a place is, 0 to 1: forests in masses, with glades and meadows left open, and the way itself always clear. */
    function wood(x, beat, m = now(beat)) {
        const s = beat * BEAT;
        const side = Math.abs(x - wayAt(beat));
        const v = noise(x * 0.017 + 40, s * 0.017) * 0.6 + noise(x * 0.05, s * 0.05 + 70) * 0.25 + Math.min(0.5, side / 160);
        return smooth((v + m.woods * 0.72 - 0.42) / 0.22) * Math.min(1, m.woods * 2.2) * smooth((side - 15) / 12) * (1 - face(x, beat)) * (m.sea > 0.5 ? 0 : 1);
    }
    return {
        legs, all, dawn, now, height, wood, face, floorAt, lips, noise, sea,
        // For whatever looks for a place to stand: a brink's face is no such place.
        shore: (x, beat, m) => (face(x, beat) > 0.02 ? Math.min(2, waterline(x, beat, m)) : waterline(x, beat, m)),
        water: (beat) => now(beat).floor - 0.6,
        riverAt: (beat) => riverAt(beat, now(beat)),
        path: wayAt,
        knoll: (k) => knolls.push(k),
    };
}

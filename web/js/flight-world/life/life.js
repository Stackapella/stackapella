// What lives along the way (docs/fly-worlds-plan.md): one thing to notice in each place, moving on the song's own beat, set beside the flight and
// never over its next ring. Horses canter through the shallows a stride to a beat; sheep bunch and run; deer lift their
// heads; geese sit on the lake until a note is held, then run on the water and go. At the sunrise the geese come back and fly
// the paper plane home. Nothing here is a person, and nothing here minds a missed note.

import { heightsOf } from '../../flight-frame.js';
import { pathX } from '../../kite-game.js';
import { pigment } from '../paint.js';
import { SAME } from '../wander.js';
import { dice } from '../worlds.js';
import { clipsOf, GRAZE, LOOK, RUN, strideOf } from './beasts.js';
import { canStand, isDry } from './footing.js';
import { birdClips, FLAP, GLIDE, SWIM } from './birds.js';
import { bookOf } from '../books.js';
import { castFor, WILD } from './cast.js';
import { bake, clamp, ease, keeper, mix } from './rig.js';
import { DROP, RIPPLE, SMOKE, spray } from './spray.js';
import { train } from './train.js';
import { whaleClips } from './whale.js';

const COATS = [[0xeee7da, 0xb9b2ae], [0x9c5a34, 0x33241f], [0xb87a45, 0xe8d6b4], [0x6b4432, 0x251b1b], [0x8d8b92, 0x4b4a55], [0xc99a63, 0xf1e4c8]];

export function life(scene, U, { lay, journey, opening: picture = null, course, world, phone, still, afar = false, pixels, seed, BEAT, UNIT, keep, taken, clear: open, listen, snow, cross = 'geese', homely = false, faces = 0, today = SAME, busy = [], way = null }) {
    const roll = dice(seed ^ 0x3b7a);
    const clear = (x, beat, r) => open(x, beat, r) || lay.rises(x, beat, r);
    const air = spray(scene, U, { phone, pixels, keep });
    const baked = {};
    const whole = !!bookOf(seed).whole;
    const upright = phone && whole; // from the eighth book, nothing with legs is cut off by the foot of a phone's picture
    const dry = whole ? 1.5 : 0; // and they run up on the bank and not in the water's edge
    const animal = (kind) => (baked[kind] ??= bake(U, kind === 'whale' ? whaleClips() : (birdClipsOf(kind) ?? clipsOf(kind)), { keep, way, pale: kind === 'sheep' ? 1 : 0, stands: upright && kind !== 'whale' && !birdClipsOf(kind) }));
    const birdClipsOf = (kind) => (kind === 'goose' || kind === 'gull' || kind === 'heron' ? birdClips(kind) : null);
    const high = heightsOf(course)(course.high);
    const seconds = course.secondsPerBeat;
    // A stride to a beat, or to two thirds or half of one, whichever is nearest a horse's own time.
    const strides = [0.5, 1, 1.5, 2, 3].reduce((a, b) => (Math.abs(seconds / b - 0.62) < Math.abs(seconds / a - 0.62) ? b : a));
    const acts = [];
    let eye = null; // the camera, for what flies to keep out of the words' way
    const early = afar ? 60 : 0; // beats sooner: for a film what stands grazing or swims is there from the first, not come to be there
    const stood = []; // every place something stands still, for the tests
    /** Whether something can stand at each of these places, `[x, beat]` (footing.js); from the eighth book, on dry ground too. */
    const level = (spots) => spots.every(([x, beat]) => canStand(lay, x, beat, BEAT) && (!whole || isDry(lay, x, beat, BEAT)));
    /** The first level ground up from there on `side`, or null: then it isn't there at all. */
    const upFrom = (x, beat, side) => {
        for (let k = 0; k < 16; k++) if (level([[x + side * k * 0.5, beat]])) return x + side * k * 0.5;
        return null;
    };
    const resting = (kind, spots) => stood.push(...spots.map(([x, beat]) => ({ kind, x, beat })));

    /** The bank's line beside the flight: where the water meets the land on `side`, smoothed so nothing on it jitters. */
    function bankOf(side, from, to) {
        const n = Math.ceil((to - from) * 2) + 1;
        const raw = Array.from({ length: n }, (_, i) => {
            const beat = from + i / 2;
            const middle = lay.riverAt(beat);
            let x = middle;
            for (let k = 0; k < 90 && lay.shore(x, beat) < 0; k++) x += side * 0.35;
            return x;
        });
        const soft = raw.map((_, i) => {
            let sum = 0;
            let weight = 0;
            for (let j = -4; j <= 4; j++) {
                const w = Math.exp(-(j * j) / 5);
                sum += raw[clamp(i + j, 0, n - 1)] * w;
                weight += w;
            }
            return sum / weight;
        });
        return (beat) => {
            const f = clamp((beat - from) * 2, 0, n - 1.001);
            const i = Math.floor(f);
            const [a, b, c, d] = [soft[Math.max(0, i - 1)], soft[i], soft[i + 1], soft[Math.min(n - 1, i + 2)]];
            const t = f - i;
            return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
        };
    }

    /** Horses: a small band running with the flight along the water, drawing slowly ahead, then away over the land. */
    function horses(leg) {
        const size = 2;
        const n = phone ? 5 : 6;
        // With the first place they're there from the start, grazing while the plane waits in the grass, and go when it does; later ones
        // come up from behind.
        const opening = leg.start < 1;
        const from = opening ? -course.countIn - 1 : leg.start - 3;
        const until = leg.stop - 1;
        const wet = leg.numbers.river > 0.5 && leg.numbers.river < 60;
        const stride = (strideOf('horse') * size * strides) / BEAT; // beats of land they cover in a beat of song
        const lead = (beat) => (opening ? 4.1 : 0.7 + (upright ? 3.7 : 1.9) * ease((beat - from) / 3.5)) + (Math.max(1.16, stride) - 1) * (beat - from) * (opening ? 0.52 : 0.72);
        const reach = until + lead(until) + 14;
        const side = (() => {
            const off = [-1, 1].map((s) => {
                let sum = s === leg.next ? 3 : 0;
                for (let b = from + 4; b < until + 4; b += 2) sum += Math.abs((wet ? lay.riverAt(b) + s * leg.numbers.river : lay.path(b) + s * 9) - lay.path(b));
                return sum;
            });
            return off[0] < off[1] ? -1 : 1;
        })();
        const bank = wet ? bankOf(side, from, reach) : (b) => lay.path(b) + side * 9;
        // Where the land falls away ahead they wheel, and run on along its edge.
        const edge = lay.lips.find((lip) => !lip.up && lip.beat > from && lip.beat < leg.stop + 4);
        const wheel = (b) => {
            if (!edge) { const u = Math.max(0, b - until - 3); return [b, side * (u * u * 0.32)]; }
            const R = 2.7;
            const t = Math.max(0, b - (edge.beat - 5));
            const a = Math.min(t / R, 1.45);
            const past = Math.max(0, t - R * 1.45);
            return [Math.min(b, edge.beat - 5) + R * Math.sin(a) + past * Math.cos(1.45), side * BEAT * (R * (1 - Math.cos(a)) + past * Math.sin(1.45))];
        };
        const band = Array.from({ length: n }, (_, i) => ({ back: [0, 0.75, 0.95, 1.75, 2.05, 2.9][i] * 0.92, across: [0.9, 2.7, -0.5, 1.4, 3.6, 0.4][i], phase: [0, 0.37, 0.71, 0.16, 0.55, 0.88][i], size: size * [1.05, 0.98, 1, 0.96, 1.02, 0.78][i], own: roll() * 6 }));
        for (let b = from + 3; b < reach; b += 0.7) { const [on, off] = wheel(b); taken(bank(on) + side * (1.6 + (wet ? dry : 0)) + off, on, 3.1); }
        const herd = animal('horse').herd(scene, n);
        band.forEach((_, i) => herd.dress(i, ...COATS[(i + Math.floor(seed % 3)) % COATS.length].map(pigment)));
        const seen = band.map(() => [0, 0, 0, 0]);
        // In the first picture each stands where it was composed (opening.js), well apart; when the plane goes they fall in with the band.
        const spots = opening && picture ? picture.herd : [];
        for (const spot of spots) taken(spot.x, spot.beat, 2.6);
        const gather = (beat, i) => (spots[i] ? ease((beat - from - 0.15 - i * 0.12) / 4.6) : 1);
        const landing = [0, 0.15, 0.36, 0.52];
        // With reduced motion they only graze: where they were composed, or up from the water where it's level.
        const grazing = band.map((horse, i) => {
            const b = spots[i]?.beat ?? leg.start + 8 + i * 0.8;
            return { b, x: spots[i]?.x ?? (still ? upFrom(bank(b) + side * (3.5 + horse.across), b, side) : null) };
        });
        resting('horse', grazing.filter(({ x }) => x !== null).map(({ x, b }) => [x, b]));
        acts.push({
            from: from - 1, to: edge ? edge.beat + 5 : until + 13,
            update(beat) {
                band.forEach((horse, i) => {
                    if (still) {
                        const { x, b } = grazing[i];
                        herd.put(i, { x: x ?? 0, y: lay.height(x ?? 0, b), z: -b * BEAT, heading: spots[i]?.heading ?? horse.own, size: x === null ? 0 : horse.size, clip: GRAZE, phase: horse.phase });
                        return;
                    }
                    const sway = Math.sin(beat * 0.31 + horse.own) * 0.22;
                    const at = (e) => { const b = beat + e + lead(beat + e) - horse.back + sway; const [on, off] = wheel(b); const run = [lay.through(bank(on) + off + side * ((wet ? dry : 0) + horse.across + Math.sin(b * 0.4 + horse.own) * 0.35), 0, on, 0.9)[0], on]; const k = gather(beat + e, i); return k < 1 ? [mix(spots[i].x, run[0], k), mix(spots[i].beat, run[1], k)] : run; };
                    const [x, b] = at(0);
                    const [x1, b1] = at(0.18);
                    const shore = lay.shore(x, b);
                    const ground = lay.height(x, b);
                    const depth = shore < 0.4 ? 0.2 * clamp((0.4 - shore) / 0.8) : 0;
                    const ahead = lay.height(x1, b1);
                    const phase = beat * strides + horse.phase;
                    const stands = spots[i]?.heading;
                    const go = opening ? ease((beat - from - 0.02 - i * 0.03) / 0.5) : 1;
                    if (go < 1) {
                        const t = U.uTime.value * 0.09 + horse.phase;
                        const up = ease((Math.sin(t * 6 + horse.own) - 0.1) / 0.3);
                        const way = go > 0 || stands === undefined ? Math.atan2(-(x1 - x), (b1 - b) * BEAT) : stands;
                        const turn = stands === undefined ? way : stands + Math.atan2(Math.sin(way - stands), Math.cos(way - stands)) * go;
                        const wander = stands === undefined ? Math.sin(horse.own) * 1.2 * (1 - go) : 0;
                        if (go <= 0) herd.put(i, { x, y: ground - depth, z: -b * BEAT, heading: turn + wander, size: horse.size, clip: GRAZE, phase: t, other: LOOK, over: up, ground });
                        else herd.put(i, { x, y: ground - depth, z: -b * BEAT, heading: turn + wander, size: horse.size, clip: RUN, phase, other: LOOK, over: 1 - go, ground });
                        return;
                    }
                    const heading = Math.atan2(-(x1 - x), (b1 - b) * BEAT);
                    herd.put(i, { x, y: ground - depth, z: -b * BEAT, heading, size: horse.size, pitch: clamp(Math.atan2(ahead - ground, Math.hypot(x1 - x, (b1 - b) * BEAT)) * 0.8, -0.3, 0.3), roll: 0, clip: RUN, phase, ground });
                    // Each hoof as it lands: water thrown forward and to the sides, or snow, or a breath of dust.
                    landing.forEach((land, k) => {
                        const step = Math.floor(phase - land);
                        if (step === seen[i][k]) return;
                        const first = seen[i][k] === 0;
                        seen[i][k] = step;
                        if (first || beat > until + 9) return;
                        const f = k < 2 ? -0.05 : 0.6;
                        const p = [x - Math.sin(heading) * f * horse.size + (k % 2 ? 0.14 : -0.14), ground + 0.05, -b * BEAT - Math.cos(heading) * f * horse.size];
                        const speed = (stride * BEAT) / seconds;
                        const soaked = shore < 0.35;
                        if (!soaked && !snow) return;
                        for (let q = 0; q < (soaked ? 5 : 3); q++) air.throw(DROP, p, [(roll() - 0.5) * 3, 1.3 + roll() * (soaked ? 2.6 : 1.3), -speed * (0.25 + roll() * 0.45)], 0.5 + roll() * 0.35, soaked ? 0.13 + roll() * 0.12 : 0.2, soaked ? 0.05 : 0.42, soaked ? 7.5 : 4);
                        if (soaked && k % 2 === 0) air.throw(RIPPLE, [p[0], p[1] + 0.05, p[2]], [0, 0, 0], 1.3, 0.3, 2.4, 0);
                    });
                });
                herd.commit(n);
            },
            hide: () => herd.commit(0),
        });
    }

    /** Sheep: a flock in the grass that lifts its heads, bunches and runs as the flight comes over, then settles. */
    function sheep(leg) {
        const n = phone ? 12 : 17;
        const at = leg.start + Math.min(8.5, (leg.stop - leg.start) * 0.6);
        const more = dice(seed ^ 0x58e9);
        let best = null;
        for (let k = 0; k < (best?.room >= 1.2 ? 60 : 240); k++) {
            const any = k < 60 ? roll : more;
            const side = k % 2 ? leg.side : -leg.side;
            const b = at + (any() - 0.4) * 6;
            const x = lay.path(b) + side * (phone ? 6 + any() * (k < 60 ? 3 : 10) : 8.5 + any() * (k < 60 ? 8 : 12));
            const room = Math.min(...[[0, 0], [4, 0.5], [-4, 0.5], [2, 2], [-2, -1.4], [side * 8, 2]].map(([dx, db]) => (clear(x + dx, b + db, 2.4) ? -5 : lay.shore(x + dx, b + db)))) - 4 * [[0, 0], [3.6, 0], [-3.6, 0], [0, 0.9], [0, -0.9]].filter(([dx, db]) => !level([[x + dx, b + db]])).length / 5;
            if (!best || room > best.room) best = { side, b, x, room };
        }
        if (best.room < 1.2) return;
        const { side, b: middle, x: across } = best;
        for (let k = 0; k < 6; k++) taken(across + side * k * 1.6, middle + k * 0.55, 4.6 - k * 0.3);
        const all = Array.from({ length: n }, (_, i) => {
            const a = i * 2.4;
            const d = Math.sqrt((i + 0.5) / n) * 4.6;
            return { x: Math.cos(a) * d * 1.15 + (roll() - 0.5), z: Math.sin(a) * d * 0.95 + (roll() - 0.5), heading: roll() * 6.3, late: d * 0.05 + roll() * 0.25, phase: roll(), size: (i % 5 === 4 ? 0.72 : 1) * (0.98 + roll() * 0.14), own: roll() };
        });
        const flock = all.filter((s) => level([[across + s.x, middle - s.z / BEAT]]));
        if (flock.length < 5) return;
        resting('sheep', flock.map((s) => [across + s.x, middle - s.z / BEAT]));
        const herd = animal('sheep').herd(scene, flock.length);
        flock.forEach((s, i) => herd.dress(i, pigment(i % 7 === 3 ? 0x8b7a6e : 0xf6efe0), pigment(i % 3 ? 0x4a4144 : 0xd9c9b4)));
        const run = 7.5; // units they go
        const beatRun = 4.2; // beats it takes
        acts.push({
            from: middle - 40 - early, to: middle + 6,
            update(beat) {
                const start = middle - 7.2;
                flock.forEach((s, i) => {
                    const u = still ? 0 : clamp((beat - start - s.late * 2) / beatRun);
                    const gone = u - Math.sin(u * Math.PI * 2) / (Math.PI * 2);
                    const speed = still ? 0 : Math.sin(Math.min(1, u) * Math.PI) ** 0.6;
                    const alert = still ? 0 : ease((beat - start + 1.6 - s.late) / 0.8) * (1 - ease((beat - start - beatRun - 1.5 - s.own * 3) / 1.5));
                    // They draw together as they run, and open out again.
                    const close = 1 - 0.32 * Math.sin(clamp(u * 1.1) * Math.PI);
                    const turn = side * -1.05 + (s.own - 0.5) * 0.4;
                    const x = across + s.x * close + side * gone * run * (0.75 + 0.3 * s.own);
                    const z = -middle * BEAT + s.z * close - gone * run * 0.62;
                    const b = -z / BEAT;
                    const y = lay.height(x, b);
                    let heading = s.heading;
                    const d = Math.atan2(Math.sin(turn - heading), Math.cos(turn - heading));
                    heading += d * ease((beat - start + 0.4 - s.late) / 0.7);
                    const scamper = u * beatRun * Math.max(2, Math.round(2 * strides)) + s.phase;
                    herd.put(i, speed > 0.02
                        ? { x, y, z, heading, size: 1.16 * s.size, clip: RUN, phase: scamper, other: LOOK, over: 1 - ease(speed * 2.2) }
                        : { x, y, z, heading, size: 1.16 * s.size, clip: LOOK, phase: beat * 0.09 + s.phase, other: GRAZE, over: 1 - alert });
                });
                herd.commit(flock.length);
            },
            hide: () => herd.commit(0),
        });
    }

    /** Deer: three or four at the wood's edge. They graze, they look, they are gone in long bounds. */
    function deer(leg) {
        const n = 4;
        const about = (side, x, b) => Array.from({ length: n }, (_, i) => [x + [0, 1.9, -1.2, 2.9][i] * side, b - [0, 1.7, 2.3, -1.3][i] / BEAT]);
        let best = null;
        const more = dice(seed ^ 0x3d1f); // looking further draws on its own dice, so nobody else moves
        for (let k = 0; k < (best ? 70 : 260); k++) {
            const any = k < 70 ? roll : more;
            const side = k % 2 ? 1 : -1;
            const b = leg.start + 7 + any() * Math.max(3, leg.stop - leg.start - 6);
            const x = lay.path(b) + side * (phone ? 5.5 : 7) + side * any() * (k < 70 ? 9 : 14);
            const room = Math.min(...[[0, 0], [side * 3, 0.6], [side * 7, 1.6], [side * 11, 2.8]].map(([dx, db]) => (clear(x + dx, b + db, 1.6) ? -5 : lay.shore(x + dx, b + db)))) - Math.abs(lay.height(x, b) - lay.now(b).floor) * 0.5;
            const nearer = room - Math.abs(x - lay.path(b)) * 0.25; // the top of a bank is level, but they should be near enough to see
            if (room >= 0.4 && (!best || nearer > best.nearer) && level(about(side, x, b))) best = { side, b, x, nearer };
        }
        if (!best) return;
        const { side, b: middle, x: across } = best;
        resting('deer', about(side, across, middle));
        for (let k = 0; k < 8; k++) taken(across + side * k * 1.7, middle + k * 0.42, 2.6);
        const size = 1.6;
        const small = Array.from({ length: n }, (_, i) => ({ x: [0, 1.9, -1.2, 2.9][i] * side, z: [0, 1.7, 2.3, -1.3][i], heading: [0.6, 2.2, -0.9, 1.4][i] * side + 0.3, late: [0.15, 0.4, 0, 0.62][i], phase: roll(), size: size * [1.06, 0.9, 0.94, 0.7][i] }));
        const herd = animal('deer').herd(scene, n);
        small.forEach((_, i) => herd.dress(i, pigment(snow ? 0x9a7052 : [0xb37847, 0xa66b40, 0xbb8450, 0xc08a58][i]), pigment(0x4c342a)));
        const stride = strideOf('deer') * size;
        const bounds = Math.max(1, strides);
        acts.push({
            from: middle - 42 - early, to: middle + 5,
            update(beat) {
                small.forEach((d, i) => {
                    const lift = still ? 0 : ease((beat - (middle - 9.2) - d.late * 2) / 0.6);
                    const go = still ? 0 : Math.max(0, beat - (middle - 6.4) - d.late * 1.6);
                    const gone = go * go < 1 ? (go * go) / 2 : go - 0.5; // beats of full running
                    const turn = side * -0.95 + 0.1 * Math.sin(i * 3);
                    let heading = d.heading;
                    heading += Math.atan2(Math.sin(turn - heading), Math.cos(turn - heading)) * ease(go * 1.6);
                    const far = gone * stride * bounds;
                    const x = across + d.x + Math.sin(-turn) * far;
                    const z = -middle * BEAT + d.z - Math.cos(turn) * far;
                    const y = lay.height(x, -z / BEAT);
                    const phase = gone * bounds + d.phase * ease(go * 3);
                    // The bound's own arc: all four feet off the ground, once a stride.
                    const hop = ease(go * 2) * 0.34 * Math.max(0, Math.cos((phase - 0.88) * Math.PI * 2)) * d.size;
                    herd.put(i, go > 0
                        ? { x, y: y + hop, z, heading, size: d.size, clip: RUN, phase, other: LOOK, over: 1 - ease(go * 3.5), ground: y }
                        : { x, y, z, heading, size: d.size, clip: LOOK, phase: beat * 0.05 + d.phase, other: GRAZE, over: 1 - lift });
                });
                herd.commit(n);
            },
            hide: () => herd.commit(0),
        });
    }

    /** Geese on the lake. The first note held while they're in view lifts them: they run on the water, rise and find their V. */
    function geese(leg) {
        const GONE = 14; // seconds from the water till the last of them is out of sight
        const n = phone ? 9 : 13;
        let best = null;
        for (let k = 0; k < 60; k++) {
            const b = leg.start + 4 + roll() * Math.min(4, leg.stop - leg.start - 3);
            const side = k % 3 ? -1 : 1; // the sun's own side, if the water lets them
            const x = lay.path(b) + side * (3.5 + roll() * (phone ? 4 : 7));
            const room = -Math.max(...[[0, 0], [4, 0], [-4, 0], [0, 1.6], [0, -1.2], [side * 5, 3]].map(([dx, db]) => lay.shore(x + dx, b + db)));
            if (!best || room > best.room) best = { side, b, x, room };
        }
        if (best.room < 0.3) return;
        const { side, b: middle, x: across } = best;
        const raft = Array.from({ length: n }, (_, i) => {
            // A skein, not a figure: one arm much the longer, the gaps uneven, each bird further back flying a little over the one ahead, clear of its air.
            const wing = i % 3 === 1 ? -1 : 1;
            const row = i === 0 ? 0 : wing < 0 ? Math.ceil(i / 3) : i - Math.ceil(i / 3);
            return { x: Math.cos(i * 2.4) * Math.sqrt(i + 0.6) * 1.35, z: Math.sin(i * 2.4) * Math.sqrt(i + 0.6) * 1.15, heading: (roll() - 0.5) * 1.6, slot: [wing * row * (1.2 + roll() * 0.45), row * 0.3 + (roll() - 0.5) * 0.7, row * (1.15 + roll() * 0.5)], row, late: i * 0.075 + roll() * 0.12, phase: roll(), rate: 2.55 + roll() * 0.3, own: roll() * 6, size: 1.22 + roll() * 0.14 };
        });
        const herd = animal('goose').herd(scene, n);
        raft.forEach((_, i) => herd.dress(i, pigment(0xf8f1e4), pigment(0x55505c)));
        let since = null; // seconds since they went
        const steps = raft.map(() => 0);
        for (const g of raft) g.clearOf = keeper(U);
        const pace = (1.55 * BEAT) / seconds;
        const wide = phone ? 6.5 : 10; // out to the side as they climb past the rings' height
        acts.push({
            from: middle - 34 - early, to: middle + 40,
            update(beat, dt) {
                const level = lay.water(middle) + 0.02;
                if (since === null && !still && beat > middle - 11 && (listen.held > 0.3 || beat > middle - 3.6)) since = 0;
                if (since !== null) since += dt;
                if (since > GONE) return herd.commit(0);
                // Where the moon hangs over the way, for them to cross once as they go.
                const moon = U.uMoon.value.x / Math.max(0.2, -U.uMoon.value.z);
                raft.forEach((g, i) => {
                    const s = since === null ? -1 : since - g.late;
                    const swim = Math.sin(beat * 0.12 + g.own) * 0.5;
                    if (s <= 0) {
                        herd.put(i, { x: across + g.x + swim, y: level + 0.1 + (still ? 0 : Math.sin(U.uTime.value * 1.3 + g.own) * 0.03), z: -middle * BEAT + g.z, heading: g.heading + (since === null ? 0 : -g.heading * ease(since * 2)), size: g.size, clip: SWIM, phase: beat * 0.1 + g.phase, ground: level });
                        return;
                    }
                    // Three beats of the wings running on the water, then the lift.
                    const away = Math.max(0, s - 6);
                    const far = pace * (s - 0.9 * (1 - Math.exp(-s / 0.9)) + 0.09 * away * away); // and then they leave us behind
                    const up = 0.34 * ease(s / 0.5) + (high * 0.62 + 7 - level) * ease((s - 0.7) / 6.6) ** 1.1;
                    const form = ease((s - 0.8) / 4.5);
                    let x = across + swim * (1 - form) + mix(g.x, g.slot[0], form) + side * wide * ease(s / 5) - (side * wide + across - pathX(middle + 14) + 7) * ease((s - 6.5) / 9);
                    const z = -middle * BEAT + mix(g.z, g.slot[2], form) - far;
                    // The line of them is never still: a bend runs back along it from the first bird, and it breaks a little and closes again.
                    const bend = Math.sin(s * 0.9 - g.row * 0.55);
                    let y = level + up + g.slot[1] * form + (Math.sin(s * 1.1 + g.own) * 0.22 + bend * 0.12 * g.row) * form;
                    x += (Math.cos(s * 0.7 - g.row * 0.5) * 0.14 * g.row + Math.sin(s * 0.8 + g.own) * 0.3) * form;
                    const ahead = U.uPlane.value.z - z;
                    const over = U.uPlane.value.x + ahead * (moon + side * (0.2 - 0.05 * away)) + g.slot[0] * form;
                    x = mix(x, over, ease(away / 5));
                    y += 0.02 * ahead * ease(away / 7);
                    y = mix(y, g.clearOf(eye, x, y, z, g.size * 0.7, dt), ease((s - 0.9) / 1.2));
                    [x, y] = lay.through(x, y, -z / BEAT, 1.4);
                    const climb = (y - (g.y ?? y)) / Math.max(dt, 1 / 120);
                    const slide = (x - (g.at ?? x)) / Math.max(dt, 1 / 120);
                    g.climb = mix(g.climb ?? 0, climb, 0.12);
                    g.slide = mix(g.slide ?? 0, slide, 0.08);
                    [g.y, g.at] = [y, x];
                    const rate = g.rate * (1 + 0.45 * (1 - ease(s / 3)));
                    g.phase += dt * rate;
                    const rest = s > 7 ? ease((Math.sin(s * 0.7 + g.own) - 0.72) / 0.2) : 0; // now and then one glides
                    herd.put(i, { x, y, z, heading: Math.atan2(-g.slide, pace), size: g.size * (1 - ease((s - GONE + 2.2) / 2)), pitch: clamp(g.climb * 0.09, -0.2, 0.5) + 0.05, roll: clamp(-g.slide * 0.09, -0.5, 0.5), clip: FLAP, phase: g.phase, other: s < 0.3 ? SWIM : GLIDE, over: s < 0.3 ? 1 - ease(s / 0.3) : rest, ground: level, shade: 0, dodges: true });
                    if (up < 0.8) {
                        const step = Math.floor(s * 5);
                        if (step !== steps[i]) {
                            steps[i] = step;
                            for (let q = 0; q < 3; q++) air.throw(DROP, [x + (roll() - 0.5) * 0.4, level + 0.05, z + 0.3], [(roll() - 0.5) * 1.8, 1.1 + roll() * 1.4, 1.2 - roll() * 2.4], 0.55, 0.13, 0.05, 6.5);
                            if (step % 2 === i % 2) air.throw(RIPPLE, [x, level + 0.05, z], [0, 0, 0], 2.2, 0.4, 3.2, 0);
                        }
                    }
                });
                herd.commit(n);
            },
            hide: () => herd.commit(0),
        });
    }

    /** Gulls hanging on the sea wind, sliding across each other. */
    function gulls(leg) {
        const n = phone ? 5 : 7;
        const herd = animal('gull').herd(scene, n, { shadow: false });
        const flock = Array.from({ length: n }, (_, i) => ({ side: i % 2 ? 1 : -1, off: 6 + roll() * 9, up: roll() * 5, lead: 5 + roll() * 9, own: roll() * 6, phase: roll(), size: 0.85 + roll() * 0.2 }));
        flock.forEach((_, i) => herd.dress(i, pigment(0xf7f5ef), pigment(0x6f7a88)));
        for (const g of flock) g.clearOf = keeper(U);
        acts.push({
            from: leg.start - 4, to: leg.stop + 2,
            update(beat, dt) {
                const come = ease((beat - leg.start + 4) / 6) * (1 - ease((beat - leg.stop + 3) / 5));
                flock.forEach((g, i) => {
                    const t = still ? 0 : U.uTime.value;
                    const b = beat + g.lead + Math.sin(t * 0.21 + g.own) * 1.6;
                    const slip = Math.sin(t * 0.33 + g.own * 2);
                    const abroad = pathX(b) + g.side * (g.off + (1 - come) * 26) + slip * 2.4;
                    const dive = Math.sin(t * 0.47 + g.own) * 0.9;
                    const [x, y] = lay.through(abroad, g.clearOf(eye, abroad, high * 0.45 + g.up + dive, -b * BEAT, g.size * 0.7, dt), b, 1.3);
                    const work = ease((Math.sin(t * 0.8 + g.own * 3) - 0.35) / 0.4);
                    g.phase += dt * 2.3;
                    herd.put(i, { x, y, z: -b * BEAT, heading: -Math.cos(t * 0.33 + g.own * 2) * 0.35, roll: Math.sin(t * 0.33 + g.own * 2) * 0.42, pitch: Math.cos(t * 0.47 + g.own) * 0.16, size: g.size, clip: FLAP, phase: g.phase, other: GLIDE, over: 1 - work, shade: 0, dodges: true });
                });
                herd.commit(n);
            },
            hide: () => herd.commit(0),
        });
    }

    /** A whale off the coast: its breath, its back, and then, at a phrase's start, all of it out of the sea at once. */
    function whale(leg) {
        const starts = course.phrases.map(([a]) => a).filter((a) => a > leg.start + 4 && a < leg.stop + 2);
        const peak = course.peak.beat;
        const first = peak > leg.start + 4 && peak < leg.stop ? peak : starts[Math.floor(starts.length / 2)] ?? leg.start + Math.max(5, (leg.stop - leg.start) * 0.6);
        // It comes up where the picture's its own: at the song's height or as another line begins, whichever has no words over it.
        const lines = way ? [first, ...starts.filter((a) => a !== first)].slice(0, 7) : [first];
        let best = null;
        for (let k = 0; k < 30 * lines.length; k++) {
            const at = lines[Math.floor(k / 30)];
            const b = at + 8.6;
            const side = k % 2 ? 1 : -1;
            const x = lay.path(b) + side * (phone ? 6.6 + roll() : 8 + roll() * 5);
            const room = -Math.max(...[[0, 0], [5, 0], [-5, 0], [0, 2], [0, -2]].map(([dx, db]) => (clear(x + dx, b + db, 3) ? 5 : lay.shore(x + dx, b + db)))); // and clear of the boats
            const words = way && room >= 1 ? way.waits(() => ({ x, y: lay.water(b) + 1.9, z: -b * BEAT, tall: 6.4, wide: 8 }), at - 0.5 / seconds, at + 2.2 / seconds) + 0.4 * way.waits(() => ({ x: x - side * 4, y: lay.water(b), z: -b * BEAT, tall: 2, wide: 6 }), at - 6.5, at - 1.5) : 0;
            const good = Math.min(room, way ? 2 : Infinity) - 5 * words - (way ? 0.1 * Math.floor(k / 30) : 0);
            if (!best || good > best.good) best = { side, x, room, good, beat0: at };
        }
        if (best.room < 1) return gulls(leg);
        const { side, x, beat0 } = best;
        const b = beat0 + 8.6;
        const herd = animal('whale').herd(scene, 1, { shadow: false });
        herd.dress(0, pigment(0x3c5268), pigment(0x7f97a6));
        const long = 8.6;
        const level = lay.water(b);
        const z = -b * BEAT;
        let since = null;
        let told = 0;
        acts.push({
            from: beat0 - 10, to: b + 3,
            update(beat, dt) {
                if (still) return herd.put(0, { x, y: level - 0.25, z, heading: side * 1.1, size: long, clip: 1, phase: 0.45 }), herd.commit(1);
                const before2 = beat - (beat0 - 6.5);
                if (since === null && beat >= beat0 - 0.5 / seconds && beat < beat0 + 2) since = 0;
                if (since !== null) since += dt;
                if (since === null) {
                    // It rolls at the surface first, and breathes.
                    const u = clamp(before2 / 5);
                    if (u <= 0 || u >= 1) return herd.commit(0);
                    const gone = (u - 0.5) * 9;
                    herd.put(0, { x: x + side * gone * 0.8 - side * 4, y: level - 0.28, z: z + 3 - gone * 0.5, heading: -side * 1.0, size: long, clip: 1, phase: clamp(u, 0, 0.955), ground: level, shade: 0 });
                    if (told < 9 && u > 0.2 + told * 0.012) {
                        told += 1;
                        air.throw(SMOKE, [x + side * gone * 0.8 - side * 6.6, level + 0.6, z + 1.6 - gone * 0.5], [(roll() - 0.5) * 0.7, 4.5 + roll() * 2, 0], 1.9, 0.3, 1.9, -0.2);
                    }
                    herd.commit(1);
                    return;
                }
                const T = 2.7; // slow, because it's huge
                const u = since / T;
                if (u < 1.02) {
                    const y = level + long * (-0.62 + 1.32 * 4 * u * (1 - u) * 0.82);
                    herd.put(0, { x: x + side * (u - 0.5) * 5.5, y, z: z - (u - 0.4) * 1.5, heading: -side * Math.PI / 2 + side * 0.28, size: long, pitch: 1.32 - 1.75 * ease(u * 1.05), roll: side * (0.35 + 1.5 * ease((u - 0.2) / 0.7)), clip: 0, phase: Math.min(0.955, u), ground: level, shade: 0, free: true });
                    herd.commit(1);
                } else herd.commit(0);
                const wash = (n, wide, up, life2) => { for (let q = 0; q < n; q++) { const a = roll() * 6.3; const k = 0.4 + roll() * 0.6; air.throw(DROP, [x + side * (u - 0.5) * 5.5 + Math.cos(a) * wide * 0.7 * roll(), level + 0.1, z + Math.sin(a) * wide * 0.45 * roll()], [Math.cos(a) * wide * k, up * (0.35 + roll() * 0.75), Math.sin(a) * wide * k * 0.8], life2 * (0.7 + roll() * 0.5), 0.16 + roll() * roll() * 0.75, 0.14, 6.4); } };
                if (told < 20 && u > 0.1) { told = 20; wash(phone ? 26 : 46, 2.2, 4.6, 1.3); air.throw(RIPPLE, [x - side * 2, level + 0.06, z], [0, 0, 0], 3, 2, 11, 0); }
                if (told < 40 && u > 0.2 && u < 0.6 && Math.floor(u * 40) !== Math.floor((u - dt / T) * 40)) wash(4, 1.2, 2, 0.9); // water still running off it
                if (told < 60 && u > 0.86) {
                    told = 60;
                    wash(phone ? 60 : 110, 4.6, 8.2, 1.9);
                    for (let q = 0; q < 16; q++) { const a = (roll() - 0.5) * 2; air.throw(SMOKE, [x + side * 2.2 + a * 3.4, level + 0.3, z + (roll() - 0.5) * 2], [a * 3.4, (4.4 + roll() * 3.4) * (1.1 - Math.abs(a) * 0.7), 0], 1.5 + roll() * 0.8, 1.3, 3.4 + roll() * 1.6, -1.1); }
                    for (let q = 0; q < 3; q++) air.throw(RIPPLE, [x + side * 2.2, level + 0.06, z], [0, 0, 0], 4 + q, 3, 15 + q * 6, 0);
                }
            },
            hide: () => herd.commit(0),
        });
    }

    /**
     * Two or three on the widest quiet bank, a doe and her fawn, or sheep and a lamb. They graze, and as the plane comes by they lift their heads and
     * turn to follow it, all of them; and the small one trots a little way after it, and stops, and looks.
     */
    function watchers() {
        const roll = dice(seed ^ 0x2ac5); // their own: whoever else is here stays as they were
        const wild = WILD.includes(world);
        const kind = wild || world === 'mountains' || world === 'highlands' ? 'deer' : 'sheep';
        let best = null;
        for (let k = 0; k < 420; k++) {
            const b = 9 + roll() * (course.beats - 15);
            const side = k % 2 ? 1 : -1;
            const x = lay.path(b) + side * (4.6 + roll() * (phone ? 7 : 10));
            if (acts.some((act) => Math.abs(b - (act.to - 5)) < 4.5)) continue; // one thing to notice at a time
            const spots = [[0, 0], [1.9, 0], [-1.9, 0], [0, 0.5], [0, -0.7]].map(([dx, db]) => [x + dx, b + db]);
            const room = Math.min(2, ...spots.map(([a, c]) => (clear(a, c, 1.8) ? -9 : lay.shore(a, c))));
            const nearer = room - 0.35 * Math.abs(x - lay.path(b)); // near enough to see them look
            if (room >= 0.8 && (!best || nearer > best.nearer) && level([[x, b], [x + side * 1.9, b + 1.1 / BEAT], [x - side * 1.2, b - 1.3 / BEAT]])) best = { b, side, x, nearer };
        }
        if (!best) return;
        const { b: middle, side, x: across } = best;
        taken(across, middle, 3.4);
        resting('watchers', [[across, middle], [across + side * 1.9, middle + 1.1 / BEAT], [across - side * 1.2, middle - 1.3 / BEAT]]);
        const size = kind === 'deer' ? 1.5 : 1.16;
        const three = [[0, 0, 0.7, 1], [side * 1.9, -1.1, -1.5, 0.92], [-side * 1.2, 1.3, 2.1, 0.62]].map(([x, z, heading, k]) => ({ x: across + x, z: -middle * BEAT + z, heading, size: size * k, phase: roll(), late: roll() * 0.5, turned: 0 }));
        const herd = animal(kind).herd(scene, 3);
        three.forEach((_, i) => herd.dress(i, ...(kind === 'deer' ? [[0xb37847, 0xa66b40, 0xc08a58][i], 0x4c342a] : [0xf6efe0, [0x4a4144, 0xd9c9b4][i % 2]]).map(pigment)));
        const stride = strideOf(kind) * size * 0.62;
        acts.push({
            from: middle - 36, to: middle + 5,
            update(beat, dt) {
                const plane = U.uPlane.value;
                const t = still ? 0 : U.uTime.value;
                three.forEach((a, i) => {
                    const small = i === 2;
                    // How far it has run after the plane: a few quick strides, once it's by.
                    const go = still || !small ? 0 : clamp((beat - middle + 1.4) / 2.6);
                    const gone = (go - Math.sin(go * Math.PI * 2) / (Math.PI * 2)) * 4.2;
                    const speed = Math.sin(go * Math.PI);
                    const [x, z] = [a.x - side * gone * 0.12, a.z - gone];
                    const y = lay.height(x, -z / BEAT);
                    const seen = still ? 0 : ease((beat - middle + 5.4 - a.late) / 0.7);
                    const to = Math.atan2(-(plane.x - x), -(plane.z - z));
                    const off = Math.atan2(Math.sin(to - a.heading), Math.cos(to - a.heading));
                    a.turned += (off * seen * (small ? 1 : 0.8) - a.turned) * (1 - Math.exp(-dt * 3.2));
                    herd.put(i, speed > 0.05
                        ? { x, y: y + 0.12 * speed * Math.abs(Math.sin((gone / stride) * Math.PI)), z, heading: a.heading + a.turned, size: a.size, clip: RUN, phase: gone / stride + a.phase, other: LOOK, over: 1 - ease(speed * 2.4), ground: y }
                        : { x, y, z, heading: a.heading + a.turned, size: a.size, clip: LOOK, phase: t * 0.1 + a.phase, other: GRAZE, over: 1 - seen });
                });
                herd.commit(3);
            },
            hide: () => herd.commit(0),
        });
    }

    /** The little train over the viaduct, a chuff to every half beat, wherever the ground has a viaduct to cross. */
    const steams = [];
    function steam(leg) {
        steams.push(leg);
    }

    /** Smoke from the chimneys as evening comes, a thread from each house near enough to see, where the song has been. */
    let chimneys = [];
    const puffs = new Map();
    function hearths(beat, dt) {
        const cold = snow ? 1 : clamp(U.uDusk.value * 1.6 + U.uNight.value - 0.25);
        if (cold < 0.15 || still) return;
        let lit = 0;
        for (const c of chimneys) {
            const ahead = c[3] - beat;
            if (ahead < 1.5 || ahead > 26 || c[4] > 0.72 || (lit += 1) > (phone ? 5 : 9)) continue;
            const t = (puffs.get(c) ?? roll()) + dt * (0.8 + 0.6 * listen.woke(c[3]));
            puffs.set(c, t % 1);
            if (t >= 1) air.throw(SMOKE, [c[0], c[1], c[2]], [(roll() - 0.5) * 0.15, 0.85, 0], 6.5, 0.32, 1.9 + roll() * 0.7, 0.42, 0.35);
        }
    }

    /** A heron off the bank ahead, rowing slowly up the water and away. */
    function heron(leg) {
        const middle = leg.start + Math.min(8, (leg.stop - leg.start) * 0.55);
        const side = leg.side;
        const bank = bankOf(side, middle - 2, middle + 40);
        const herd = animal('heron').herd(scene, 1);
        herd.dress(0, pigment(0xb4bfca), pigment(0x414a5c));
        let phase = 0;
        const clearOf = keeper(U);
        acts.push({
            from: middle - 34, to: middle + 22,
            update(beat, dt) {
                const u = still ? 0 : Math.max(0, beat - (middle - 8.5));
                const gone = u < 2 ? (u * u) / 4 : u - 1; // beats at full speed
                const at = (b) => { const k = ease((b - middle) / 16); return lay.through(bank(b) * (1 - k) + (lay.path(b) - side * 6) * k - side * 0.6 * (1 - k), 0, b, 1.5)[0]; };
                const b = middle + gone * 1.75;
                const x = at(b);
                const slope = (at(b + 0.3) - x) / (0.3 * BEAT);
                const level = Math.max(lay.water(b), lay.height(x, b)) + 0.55;
                phase += dt * (1.5 - 0.35 * ease(u / 5));
                const flown = level + 4.6 * ease(u / 9) + 0.05 * Math.sin(phase * Math.PI * 2);
                herd.put(0, { x, y: mix(flown, clearOf(eye, x, flown, -b * BEAT, 1.2, dt), ease(u / 3)), z: -b * BEAT, heading: Math.atan2(-slope, 1), roll: clamp(slope * -0.6, -0.4, 0.4), pitch: 0.16 * ease(u) * (1 - ease((u - 3) / 6)), size: 1.7, clip: u > 0 ? FLAP : SWIM, phase: u > 0 ? phase : 0.1, other: SWIM, over: u > 0 ? 1 - ease(u / 0.5) : 0, ground: level - 0.55, dodges: u > 0 });
                herd.commit(1);
            },
            hide: () => herd.commit(0),
        });
    }

    /** At the end, a few come down to drink, and are there when the sun finds them: over the water from the little house, if there is one. */
    function morning() {
        const last = lay.dawn;
        if (last.numbers.sea > 0.5) return;
        const kind = WILD.includes(world) || world === 'mountains' || world === 'highlands' ? 'deer' : 'horse';
        const b = course.beats + 11.5;
        const side = (homely ? [-1, 1] : [1, -1]).find((s) => Math.abs(lay.riverAt(b) + s * last.numbers.river - lay.path(b)) < 26) ?? 1;
        const bank = bankOf(side, b - 5, b + (whole ? 14 : 6));
        const own = [0, 0, 0].map(() => roll());
        const standing = (on) => [[0, 1.1, 1.2], [1.1, 2.1, 0.75], [-1, 2.9, 2.3]].map(([db, off, turn], i) => ({ b: b + on + db, x: upFrom(bank(b + on + db) + side * off, b + on + db, side), heading: side * turn, size: (kind === 'deer' ? 1.55 : 1.85) * [1, 0.95, 0.72][i], phase: own[i] })).filter(({ x }) => x !== null);
        // From the eighth book, as far along the bank as they're whole in the last picture on a phone: where it lies wide of the way they'd be half out at its edge.
        const from = course.beats - 3.4;
        const aside = (some) => (some.length < 3 ? 9 : Math.max(...some.map((a) => Math.abs((a.x - lay.path(from)) / ((a.b - from) * BEAT) - Math.tan(faces)))));
        const three = (whole ? [0, 1.5, 3, 4.5, 6, 7.5] : [0]).map(standing).reduce((best, some) => (aside(best) > 0.23 && aside(some) < aside(best) ? some : best));
        if (!three.length) return;
        resting(kind, three.map((a) => [a.x, a.b]));
        for (const a of three) taken(a.x, a.b, 3.4);
        const herd = animal(kind).herd(scene, three.length);
        three.forEach((_, i) => herd.dress(i, ...(kind === 'deer' ? [0xa9734a, 0x4c342a] : COATS[[0, 1, 5][i]]).map(pigment)));
        acts.push({
            from: course.beats - 22, to: 1e6,
            update() {
                const t = still ? 0 : U.uTime.value;
                three.forEach((a, i) => {
                    // One looks up as the light comes.
                    const up = i === 0 ? ease((U.uDawn.value - 0.5) / 0.12) : ease((Math.sin(t * 0.31 + a.phase * 6) - 0.75) / 0.2);
                    herd.put(i, { x: a.x, y: lay.height(a.x, a.b), z: -a.b * BEAT, heading: a.heading, size: a.size, clip: GRAZE, phase: t * 0.11 + a.phase, other: LOOK, over: up });
                });
                herd.commit(three.length);
            },
            hide: () => herd.commit(0),
        });
    }

    const TROUPE = { horses, sheep, deer, geese, heron, gulls, whale, steam };
    castFor(world, journey, busy, today.meet, today.book).forEach((show, i) => {
        const leg = lay.legs[i];
        // A little short of its place's own middle: you see it coming.
        if (show) TROUPE[show]({ ...leg, start: i ? leg.phrase[0] + 4 : leg.start, stop: i ? leg.phrase[1] + 4 : leg.phrase[1], next: lay.legs[i + 1]?.side });
    });
    morning();
    watchers();

    // The sunrise: birds in their V behind the paper plane as it goes home: geese, white egrets, or storks with their black-tipped wings
    // (mornings.js, `cross`). From the eighth book they cross the sky ahead instead, far off and side on: from behind, and near, a bird is only a lump between two wires.
    const home = still || !cross ? null : (() => {
        const wader = cross !== 'geese';
        const n = phone ? 8 : 10;
        const herd = animal(wader ? 'heron' : 'goose').herd(scene, n, { shadow: false, order: 6 });
        const flock = Array.from({ length: n }, (_, i) => ({ row: Math.floor(i / 2) + 1, wing: i % 2 ? -1 : 1, own: roll() * 6, phase: roll(), up: (roll() - 0.5) * 0.25, wide: 0.95 + roll() * 0.15, rate: (wader ? 1.5 : 2.4) + roll() * 0.3 }));
        flock.forEach((_, i) => herd.dress(i, pigment(wader ? 0xfffaf0 : 0xfbf1e2), pigment({ egrets: 0xf3e6d2, storks: 0x2c2733 }[cross] ?? 0x5a5260)));
        const [OFF, HIGH, FULL, TAKES] = [80, 0.17, 1.7, 15]; // how far, how high over the eye as a slope, how big, and the seconds from one side to the other
        const toward = whole && roll() < 0.5 ? -1 : 1;
        let gone = 0;
        let [last, went, on] = [null, null, null]; // where the plane was, the way it was going, and where they are once they've left it
        return {
            herd,
            update(plane, grown, lands, dt) {
                if (whole) {
                    if (!grown || !eye || gone > TAKES) return herd.commit(0);
                    gone += dt;
                    const reach = OFF * (phone ? 0.32 : 0.75) + 3; // from just outside the picture
                    const x = eye.position.x - Math.sin(eye.rotation.y) * OFF + toward * reach * ((2 * gone) / TAKES - 1);
                    flock.forEach((g, i) => {
                        g.phase += dt * g.rate;
                        const t = U.uTime.value;
                        herd.put(i, {
                            x: x - toward * (g.row * 1.75 + (g.wing > 0 ? 0.7 : 0)) * g.wide * FULL, y: eye.position.y + HIGH * OFF + (g.up + g.wing * g.row * 0.24) * FULL + Math.sin(t * 0.9 + g.own) * 0.2, z: eye.position.z - OFF + g.wing * g.row * 1.2,
                            heading: -toward * Math.PI / 2, size: FULL, clip: FLAP, phase: g.phase, other: GLIDE, over: ease((Math.sin(t * 0.6 + g.own) - 0.75) / 0.15), shade: 0, free: true,
                        });
                    });
                    return herd.commit(n);
                }
                if (!grown || !last) {
                    // They come a frame after it: which way it's going isn't known till then, and they'd swing round it.
                    if (grown) last = [plane.x, plane.y, plane.z];
                    return herd.commit(0);
                }
                // It comes down by the water; they go on over the hills as they were going.
                if (lands && went) on ??= { x: last[0], y: last[1], z: last[2], grown };
                const way = on ? went : [(plane.x - last[0]) / Math.max(dt, 1e-3), (plane.y - last[1]) / Math.max(dt, 1e-3), (plane.z - last[2]) / Math.max(dt, 1e-3)];
                last = [plane.x, plane.y, plane.z];
                if (on) {
                    way[1] += (1.6 - way[1]) * Math.min(1, dt);
                    [on.x, on.y, on.z] = [on.x + way[0] * dt, Math.max(on.y + way[1] * dt, lay.height(on.x, -on.z / BEAT) + 4), on.z + way[2] * dt];
                } else if (Math.hypot(way[0], way[2]) < 0.5) way.splice(0, 3, ...(went ?? [0, 0, -8])); // it hangs far off at the last: they keep the way they had, or they'd all fall into one place
                else went = way.slice();
                const { x: ax, y: ay, z: az } = on ?? plane;
                const big = Math.sqrt(on?.grown ?? grown); // half its own growing keeps them clear of its wings, and all in the picture
                const l = Math.hypot(way[0], way[2]) || 1;
                const [fx, fz] = [way[0] / l, way[2] / l];
                const t = U.uTime.value;
                flock.forEach((g, i) => {
                    g.phase += dt * g.rate;
                    const back = (g.row * 1.55 + 0.4) * big;
                    const out = g.wing * g.row * 1.5 * g.wide * big + Math.sin(t * 0.7 + g.own) * 0.14;
                    herd.put(i, { x: ax - fx * back - fz * out, y: ay + (g.up + g.row * 0.3) * big - (way[1] / l) * back * 0.6 + Math.sin(t * 1.1 + g.own) * 0.12, z: az - fz * back + fx * out, heading: Math.atan2(-way[0], -way[2]), pitch: clamp(way[1] / l, -0.3, 0.4), size: 0.92 * big, clip: FLAP, phase: g.phase, other: GLIDE, over: ease((Math.sin(t * 0.6 + g.own) - (cross === 'storks' ? 0.1 : 0.8)) / 0.15), shade: 0, free: true });
                });
                herd.commit(n);
            },
        };
    })();

    let shown = true;
    return {
        air,
        stood,
        /** What was built (build.js): its viaducts, for the train, and its chimneys. */
        settle({ spans, tracks = [], chimneys: list }) {
            chimneys = [...list].sort((a, b) => a[3] - b[3]);
            for (const leg of steams) {
                const span = spans.find((s) => s[4] >= leg.start - 1 && s[4] <= leg.stop + 8);
                if (span) acts.push(train(scene, U, { span, deck: span[2] - 1.2 + lay.water(span[4]), side: leg.side, listen, lay, air, roll, seconds, still, snow, BEAT, keep }));
                else if (tracks.length) { const line = tracks.shift(); acts.push(train(scene, U, { line, side: line.side, listen, lay, air, roll, seconds, still, snow, BEAT, keep })); }
            }
        },
        /** Each frame, after the land's; `full` false on a slow phone, when only what's near is kept. */
        update({ beat, dt, camera = null, plane, full, grown = 0, lands = false }) {
            eye = camera;
            for (const act of acts) {
                const on = beat >= act.from && beat <= act.to;
                if (on) act.update(beat, still ? 0 : dt);
                else if (act.on !== false) act.hide();
                act.on = on;
            }
            if (home && plane) home.update(plane, grown, lands, dt);
            if (full) hearths(beat, dt);
            air.commit();
            if (shown !== full) air.points.visible = shown = full;
        },
    };
}

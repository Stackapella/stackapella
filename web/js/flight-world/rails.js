// Where a railway runs beside the way (docs/fly-worlds-plan.md; Hillel, 2026-12-22: "can we have the train track bend around to the left so
// it makes sense physically"): out of a hillside, down to the bank and along beside you, then round in one wide bend, away from you, into the
// valley's own side, where there's a hill over its tunnel. Pure, unit-tested over many lands and songs (tests/flight-rails.test.js).
//
// It's a line on the ground: `at(u)` gives where it is so far along, and which way it heads. Every rail, arch and carriage asks it, so none
// of them can leave it. Where there's no room for a good one, there's no railway.

const STEP = 0.5; // units between the points it's kept as
export const HALF = 2.05; // half its width
const AIR = 3.2; // from everything that goes by to its middle
export const OVER = 5.6; // its tunnel's crown, over its deck
/** The hills, how wide and how high over the water; and where the middle of each is from its tunnel's mouth: on along the line, and out from the way. */
const HILLS = [[{ r: 20, h: 16, on: 6, off: 8 }, { r: 25, h: 18, on: 13, off: 0 }], [{ r: 17, h: 16, on: 6, off: 8 }, { r: 19, h: 17.5, on: 11, off: 2 }]]; // broad ones, or where the river wants the room, narrower
const [FIRST, LAST] = [13, 3.5]; // beats: never in the first picture, and behind you, tunnel and all, before the sunrise

/** The bends: how far round, in radians, and how wide, the middle of it, in units. */
const [NEAR, FAR] = [{ turn: 0.96, r: 18 }, { turn: 1.12, r: 21 }];
const PAST = { bridge: 3, arch: 4.8 }; // beats past the middle of one that it may come out of its hill: a bridge's own hill, but never by an arch's leg
const SLIVERS = 7 * 2 ** 32; // flights numbered from here on (books.js, the eighth): a hill leaves them the last sliver of a river too. Those before it keep the line they have
const RUNS = [22, 17, 13, 9, 6]; // straight, between the two

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** How far round a bend is, `t` from 0 to 1 along it: eased in and out, as a railway's are. */
const eased = (t) => { const e = 0.25; const all = 1 - e; return (t < e ? (t * t) / (2 * e) : t > 1 - e ? all - ((1 - t) * (1 - t)) / (2 * e) : t - e / 2) / all; };

/** The line's own shape, from its start: `[along, aside, heading]` at each step, `aside` and `heading` toward its own side of the way. */
function shapeOf(run) {
    const [a, c] = [NEAR, FAR].map(({ turn, r }) => (turn * r) / 0.86);
    const long = a + run + c;
    const points = [];
    let [along, aside] = [0, 0];
    for (let i = 0; i <= Math.ceil(long / STEP); i++) {
        const u = (i + 0.5) * STEP;
        const heading = (v) => (v < a ? -NEAR.turn * (1 - eased(Math.max(0, v) / a)) : v < a + run ? 0 : FAR.turn * eased(Math.min(1, (v - a - run) / c)));
        points.push([along, aside, heading(i * STEP)]);
        along += Math.cos(heading(u)) * STEP;
        aside += Math.sin(heading(u)) * STEP;
    }
    const low = Math.min(...points.map((p) => p[1]));
    for (const p of points) p[1] -= low; // 0 where it runs beside you
    return { long: (points.length - 1) * STEP, near: a, run, points };
}
const SHAPES = RUNS.map(shapeOf);

/** The line laid down: `at(u, v)` where it is `u` along and `v` to its right, `[x, z, dx, dz]`; past its ends it goes straight on. */
function laid(shape, { x, z, dx, dz, side }, every = 1) {
    // `aside` is across the way toward its own side.
    const [ax, az] = [-dz * side, dx * side];
    const spots = shape.points.filter((_, i) => i % every === 0).map(([along, aside, heading]) => {
        const [c, s] = [Math.cos(heading), Math.sin(heading)];
        return [x + dx * along + ax * aside, z + dz * along + az * aside, dx * c + ax * s, dz * c + az * s];
    });
    const last = spots.length - 1;
    const at = (u, v = 0) => {
        const f = Math.min(last - 1e-6, Math.max(0, u / STEP));
        const [i, t, past] = [Math.floor(f), f - Math.floor(f), u < 0 ? u : Math.max(0, u - last * STEP)];
        const [p, q] = [spots[i], spots[i + 1]];
        let [hx, hz] = [p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t];
        const l = Math.hypot(hx, hz);
        [hx, hz] = [hx / l, hz / l];
        return [p[0] + (q[0] - p[0]) * t + hx * past - hz * v, p[1] + (q[1] - p[1]) * t + hz * past + hx * v, hx, hz];
    };
    return { spots, at };
}

/**
 * The railway for this land, or null. `wanted`: the beat it's best past by; `clear(x, beat, r)`: whether something stands there already; `housed`, whether that's something built, which no hill may bury.
 * Gives `{ side, long, deck, level, from, to, near, bend, spots, at, hills, cap, box }`: `deck` the top of its arches, `spots` its points, `near` and `bend` where it comes
 * out of its first curve and goes into its last, `hills` for the land to raise and `cap(x, z)` how high the land may be by it.
 */
export function railway({ lay, course, BEAT, wanted, clear = () => false, housed = clear }) {
    if (lay.sea) return null;
    const beatOf = (z) => -z / BEAT;
    const end = course.beats - LAST;
    const found = [];
    for (const shape of SHAPES) {
        const reach = shape.points.at(-1)[0]; // along the way, from end to end
        for (let from = FIRST; from + reach / BEAT <= end; from += 0.5) {
            const to = from + reach / BEAT;
            if (!open(lay, from, to)) continue;
            const [b0, b1] = [shape.near, shape.near + shape.run].map((u) => from + shape.points[Math.round(u / STEP)][0] / BEAT);
            const [x0, x1] = [lay.path(b0), lay.path(b1)];
            const far = Math.hypot(x1 - x0, (b1 - b0) * BEAT);
            const [dx, dz] = [(x1 - x0) / far, (-(b1 - b0) * BEAT) / far];
            for (const side of [-1, 1]) {
                const start = { x: x0 - (dx / -dz) * (b0 - from) * BEAT, z: -from * BEAT, dx, dz, side };
                // As near to the way as everything that goes by on it allows, all along.
                let out = 0;
                for (const [x, z] of laid(shape, start, 5).spots) {
                    const beat = beatOf(z);
                    const { left, right } = lay.needed.sides(beat);
                    out = Math.max(out, (side > 0 ? right - x : x - left) + AIR);
                }
                if (out > 13) continue;
                const cost = out + Math.abs(to + 1 - Math.min(wanted, course.beats)) * 0.35 + (RUNS[0] - shape.run) * 0.12;
                found.push({ shape, from, to, side, out, cost, start: { ...start, x: start.x + side * out } });
            }
        }
    }
    // The land's own hillsides, looked at only for the likeliest: the best of those that are fit to be built.
    let best = null;
    for (const one of found.sort((a, b) => a.cost - b.cost).slice(0, 90)) {
        if (best && one.cost >= best.cost) break;
        const line = fit(one, HILLS[0], { lay, BEAT, clear, housed }) ?? fit({ ...one, cost: one.cost + 1.5 }, HILLS[1], { lay, BEAT, clear, housed });
        if (line && (!best || line.cost < best.cost)) best = line;
    }
    return best;
}

/** Whether the way is open country all along it: nothing to fly through, and no wall of water. */
function open(lay, from, to) {
    if (lay.passes.some((pass) => pass.beat + (PAST[pass.kind] ?? 3.5 + pass.to - pass.beat) > from && pass.from - 5.5 < to)) return false;
    return !lay.lips.some((lip) => lip.up && lip.beat > from - 6 && lip.beat < to + 8);
}

function fit({ shape, from, to, side, cost, start }, sizes, { lay, BEAT, clear, housed }) {
    const { spots, at } = laid(shape, start);
    const { long } = shape;
    const beatOf = (z) => -z / BEAT;
    // One level all the way, over the highest of the water it runs by; where that falls far, it would stand on stilts.
    let [level, lowest] = [-Infinity, Infinity];
    for (let beat = from - 1; beat <= to + 1; beat += 0.5) [level, lowest] = [Math.max(level, lay.water(beat)), Math.min(lowest, lay.water(beat))];
    if (level - lowest > 2.4) return null;
    const deck = level + 2.5;
    for (let i = 0; i < spots.length; i += 6) if (clear(spots[i][0], beatOf(spots[i][1]), 3.4)) return null;
    // The two hills, each in the side of the valley: over its tunnel, and on back till the land's own height takes over.
    const hills = [];
    for (const [u, way, { r, h, on, off }] of [[0, -1, sizes[0]], [long, 1, sizes[1]]]) {
        const [x, z, hx, hz] = at(u);
        const middle = [x + hx * way * on + side * off, z + hz * way * on];
        if (housed(middle[0], beatOf(middle[1]), r)) return null;
        hills.push({ x: middle[0], beat: beatOf(middle[1]), r, h: h + level - lay.water(beatOf(middle[1])), whole: true }); // as high over the line, where the river has fallen
        // And from there to the valley's side: a shoulder of it, never a mound by itself.
        let [px, pz] = middle;
        let own = 0;
        for (let i = 0; i < 4; i++) {
            [px, pz] = [px + side * 15, pz + hz * way * 5];
            const high = lay.height(px, beatOf(pz)) - level;
            if (i === 0) own = high;
            if (high > h) break;
            hills.push({ x: px, beat: beatOf(pz), r: r * 1.05, h: h * (1.02 + 0.04 * i) });
        }
        cost += Math.max(0, h - own) * 0.16; // best where there's a hillside already
    }
    // And the river has its own way past them all, on your side.
    for (let beat = from - 13; beat < to + 13; beat += 1) {
        const { river } = lay.now(beat);
        if (river < 0.5) continue;
        const mid = lay.riverAt(beat);
        let x = side * mid;
        for (const hill of hills) {
            const [reach, off] = [hill.r * 1.24, (beat - hill.beat) * BEAT];
            if (Math.abs(off) < reach) x = Math.min(x, side * hill.x - Math.sqrt(reach * reach - off * off) - 1.5);
        }
        const shut = lay.shore(side * x, beat) > -Math.min(0.9, 0.3 * river);
        if (shut && [-0.6, 0, 0.6].some((k) => lay.shore(mid + k * river, beat) < 0)) return null;
        // A mound in its bed, and what's left of it runs beside that, somewhere: not all of it under a hill, or the river would end there.
        if (shut && lay.flight >= SLIVERS) {
            const wet = Array.from({ length: 49 }, (_, i) => mid + (i / 24 - 1) * (river + 4)).filter((at) => lay.shore(at, beat) < 0);
            if (wet.length && wet.every((at) => hills.some((hill) => Math.hypot(at - hill.x, (beat - hill.beat) * BEAT) <= hill.r * 1.24))) return null;
        }
    }
    const xs = spots.map((p) => p[0]);
    const [z0, z1] = [spots[0][1], spots.at(-1)[1]];
    const box = [Math.min(...xs) - 26, Math.max(...xs) + 26, Math.min(z0, z1) - 12, Math.max(z0, z1) + 12];
    /** How high the land may be by it: a bed for it, a low meadow between it and you, so it's seen, and a cutting where it goes into its hills. */
    const cap = (x, z) => {
        if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return Infinity;
        let [near, i] = [Infinity, 0];
        for (let k = 0; k < spots.length; k += 2) {
            const d = (spots[k][0] - x) ** 2 + (spots[k][1] - z) ** 2;
            if (d < near) [near, i] = [d, k];
        }
        const [px, pz, hx, hz] = spots[i];
        const [u, v] = [(x - px) * hx + (z - pz) * hz, (x - px) * -hz + (z - pz) * hx];
        const past = i === 0 ? -u : i >= spots.length - 2 ? u : 0;
        if (past > 3) return Infinity;
        const off = Math.max(0, Math.abs(v) - 2.5);
        const mouth = 1 - smooth((Math.min(i * STEP, long - i * STEP) - 2) / 13); // 1 at either tunnel
        const lies = 0.16 + 0.9 * mouth;
        return deck - 0.7 + off * lies + Math.max(0, off - 13) * 1.1 + Math.max(0, past) * 1.5;
    };
    return { side, long, deck, level, from, to, near: shape.near, bend: shape.near + shape.run, spots, at, hills, cap, box, cost };
}

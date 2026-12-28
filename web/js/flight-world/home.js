// The little house by the water (docs/fly-worlds-plan.md): crooked, its roof sagging, a warm door, flowers, smoke, and windows that light at
// dusk and shine on the lake. There is one in a flight, and it's where the plane comes home at sunrise: far off at first, lit all through the
// night, and always ahead (Hillel, 2026-12-22: "i dont like that you see the same house twice"). It stands only in lands where people build and
// there's a bank to stand on.

import { frameOf } from '../flight-frame.js';
import { LENS } from './passes.js';

const [PLAIN, LAMP] = [0, 4]; // build.js's own
const [W, D, H, PITCH] = [4.4, 3.8, 2.5, 3.1];
const EAVES = 3; // from its middle to the edge of its roof, before it's drawn larger
const WHOLE = 0.76; // of an upright picture's width, that it stands within
const LIES = 0.0525 * 1.5; // how tall the plane is at rest on it, as a slope, and half that of grass over it: the same however far off (index.js, `mostAt`)
const FOOT = [0.27, 0.22]; // how far down its step may be, as a slope, in an upright picture and a wide one: the foot is at 0.294 and 0.238 while the sky is looked at
const OVER = 3.6; // the eye over the middle of the song, once it has drawn back
const TILES = [0xc4654c, 0xb9583f, 0xd07a58, 0xae5241, 0xc97050];

/** Nothing in it is quite upright: it leans on its good side, spreads a little as it goes up, and its ridge has settled in the middle. */
const crook = ([x, y, z]) => {
    const up = Math.max(0, y);
    return [x * (1 + 0.028 * Math.min(up, H)) + 0.05 * up + 0.012 * up * up, y - 0.2 * Math.max(0, up - H) / PITCH * (1 - (2 * z / D) ** 2) + 0.03 * x * Math.min(1, up / H), z * (1 + 0.012 * up)];
};

/** Its shapes, standing at the origin of `s` with its front to +z: `side` is which hand the water's on. Gives where its lights are, `[x, y, z]`, and its chimney's top. */
export function cottage(s, { side = -1, winter = false } = {}) {
    const face = (corners, hex, kind = PLAIN, seed = 0.77) => s.dress(hex, kind, seed).face(corners.map(crook));
    const box = (x, y, z, w, h, d, hex, kind = PLAIN) => {
        const [l, r, b, t, k, f] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
        face([[l, b, f], [r, b, f], [r, t, f], [l, t, f]], hex, kind);
        face([[r, b, f], [r, b, k], [r, t, k], [r, t, f]], hex, kind);
        face([[l, b, k], [l, b, f], [l, t, f], [l, t, k]], hex, kind);
        face([[l, t, f], [r, t, f], [r, t, k], [l, t, k]], hex, kind);
    };
    const [hw, hd] = [W / 2, D / 2];
    const [cream, stone, wood, teal, white] = [0xfbf0d8, 0xbfae98, 0x8a6048, 0x4f9c96, 0xfffaf0];
    box(0, -2.4, 0, W + 0.24, 2.7, D + 0.24, stone);
    // The walls in a few washes, so none is one flat piece.
    for (const [a, b, hex] of [[-1, -0.25, cream], [-0.25, 0.4, 0xf8e9cc], [0.4, 1, 0xfdf4e0]]) {
        face([[a * hw, 0.2, hd], [b * hw, 0.2, hd], [b * hw, H, hd], [a * hw, H, hd]], hex);
        const top = (u) => H + PITCH * (1 - Math.abs(u));
        const over = a < 0 && b > 0 ? [[b * hw, H, hd], [b * hw, top(b), hd], [0, top(0), hd], [a * hw, top(a), hd]] : [[b * hw, H, hd], [b * hw, top(b), hd], [a * hw, top(a), hd]];
        for (let i = 1; i < over.length - 1; i++) face([over[0], over[i], over[i + 1]], hex);
        face([[a * hw, H, hd], over[0], over.at(-1)], hex);
    }
    face([[hw, 0.2, hd], [hw, 0.2, -hd], [hw, H, -hd], [hw, H, hd]], 0xf3e2c4);
    face([[-hw, 0.2, -hd], [-hw, 0.2, hd], [-hw, H, hd], [-hw, H, -hd]], 0xf3e2c4);
    face([[hw, 0.2, -hd], [-hw, 0.2, -hd], [-hw, H, -hd], [hw, H, -hd]], 0xf3e2c4);
    face([[hw, H, -hd], [-hw, H, -hd], [0, H + PITCH, -hd]], 0xf3e2c4);
    // Its roof, a hat too big for it: patches of tile, curling out at the eaves.
    const [rows, cols, out] = [5, 6, 0.55];
    const slope = (u) => { const w = u * (hw + 0.62); return [w, H + PITCH + 0.12 - (PITCH + 0.62) * (1.22 * u - 0.22 * u * u)]; };
    for (const e of [1, -1]) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const [[x0, y0], [x1, y1]] = [slope(r / rows), slope((r + 1) / rows)];
        const [z0, z1] = [c / cols, (c + 1) / cols].map((t) => (t * 2 - 1) * (hd + out));
        const lift = 0.07; // each row laps the next
        const tile = TILES[(r * 7 + c * 3 + (e > 0 ? 0 : 2)) % TILES.length];
        const corners = [[e * x0, y0 + lift, z1], [e * x1, y1 + lift, z1], [e * x1, y1 + lift, z0], [e * x0, y0 + lift, z0]];
        face(e > 0 ? corners : corners.reverse(), tile);
        const lip = [[e * x1, y1 + lift, z1], [e * x1, y1 - 0.05, z1], [e * x1, y1 - 0.05, z0], [e * x1, y1 + lift, z0]];
        face(e > 0 ? lip : lip.reverse(), 0x96493c);
    }
    // The boards under its front edge.
    for (const e of [1, -1]) for (let r = 0; r < rows; r++) {
        const [[x0, y0], [x1, y1]] = [slope(r / rows), slope((r + 1) / rows)];
        const z = hd + out + 0.02;
        const board = [[e * x0, y0 + 0.08, z], [e * x0, y0 - 0.2, z], [e * x1, y1 - 0.2, z], [e * x1, y1 + 0.08, z]];
        face(e > 0 ? board : board.reverse(), white);
    }
    // The chimney, which has its own idea of up.
    const cx = -side * hw * 0.5;
    const tip = H + PITCH + 1.15;
    for (let i = 0; i < 4; i++) box(cx + 0.05 * i * (i % 2 ? 1 : -0.4), H + 0.9 + i * 0.72, -hd * 0.3, 0.72 - i * 0.03, 0.74, 0.72 - i * 0.03, [0xc9a58c, 0xbd9680, 0xcfae96, 0xb98f7a][i]);
    box(cx, tip, -hd * 0.3, 0.92, 0.16, 0.92, 0x9c7566);
    box(cx, tip + 0.16, -hd * 0.3, 0.34, 0.34, 0.34, 0xc4654c);
    // The door: round-headed, sunny yellow, a step before it and a lamp beside.
    const [dx, z] = [side * 0.72, hd + 0.03];
    const arch = (wide, high, at, hex, kind) => {
        const ring = [[-wide, 0.25], [wide, 0.25], ...Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI; return [Math.cos(a) * wide, high + Math.sin(a) * wide]; })];
        for (let i = 1; i < ring.length - 1; i++) face([ring[0], ring[i], ring[i + 1]].map(([x, y]) => [dx + x, y, at]), hex, kind);
    };
    arch(0.62, 1.32, z, white);
    arch(0.48, 1.32, z + 0.04, 0xf2a531);
    face([[-0.02, 0.3, 0], [0.02, 0.3, 0], [0.02, 1.72, 0], [-0.02, 1.72, 0]].map(([x, y]) => [dx + x, y, z + 0.06]), 0xc97d22);
    box(dx + 0.32, 0.98, z + 0.1, 0.09, 0.09, 0.09, 0x8a5a20);
    box(dx, -0.2, z + 0.5, 1.7, 0.36, 1, 0xcdbda6);
    box(dx + 0.86, 1.62, z + 0.12, 0.2, 0.3, 0.2, 0xe8c98a, LAMP);
    // Windows, panes that glow by night in white frames: one by the door, a round-topped one under the roof, one in each side.
    const lights = [[dx + 0.86, 1.75, z + 0.3, 2.2, 0.16]];
    const pane = (on, x, y, w, h, when) => {
        const f = (l, b, r, t, forward, hex, kind) => face([[l, b], [r, b], [r, t], [l, t]].map(([a, c]) => on(a, c, forward)), hex, kind);
        f(x - w / 2 - 0.1, y - 0.1, x + w / 2 + 0.1, y + h + 0.1, 0.03, white);
        f(x - w / 2, y, x + w / 2, y + h, 0.05, 0x7ea3b0, LAMP);
        f(x - 0.03, y, x + 0.03, y + h, 0.07, white);
        f(x - w / 2, y + h * 0.5 - 0.03, x + w / 2, y + h * 0.5 + 0.03, 0.07, white);
        lights.push([...on(x, y + h / 2, 0.35), 3.4, when]);
        return f;
    };
    const front = (x, y, forward) => [x, y, hd + forward];
    const water = (x, y, forward) => [side * (hw + forward), y, -side * x];
    const wx = -side * 0.98;
    for (const [on, x, y, w, h, when] of [[front, wx, 0.95, 0.95, 1.05, 0.24], [water, 0, 0.95, 1.1, 1.05, 0.34]]) {
        const f = pane(on, x, y, w, h, when);
        for (const e of [-1, 1]) { const at = x + e * (w / 2 + 0.31); f(at - 0.2, y - 0.08, at + 0.2, y + h + 0.08, 0.06, teal); f(at - 0.13, y + 0.1, at + 0.13, y + h - 0.1, 0.075, 0x3f8580); }
        // Its box of flowers.
        const [l, r] = [x - w / 2 - 0.12, x + w / 2 + 0.12];
        f(l, y - 0.36, r, y - 0.12, 0.3, wood);
        face([on(l, y - 0.12, 0.3), on(r, y - 0.12, 0.3), on(r, y - 0.12, 0.02), on(l, y - 0.12, 0.02)], 0x5f7f4a);
        for (let i = 0; i < 9 && !winter; i++) {
            const at = l + ((i + 0.5) / 9) * (r - l);
            const [up, wide] = [0.05 + 0.12 * ((i * 0.618) % 1), 0.09 + 0.04 * ((i * 0.37) % 1)];
            f(at - wide, y - 0.14, at + wide, y + up - 0.06, 0.29, 0x6f9a55);
            f(at - wide, y + up - 0.08, at + wide, y + up + 0.09, 0.32, [0xe8525a, 0xff9fb4, 0xfff4e2, 0xf6b13e][i % 4]);
        }
    }
    pane(front, 0.02, H + 0.62, 0.62, 0.78, 0.5);
    return { lights: lights.map(([x, y, at, size, when]) => [...crook([x, y, at]), size, when]), smoke: crook([cx, tip + 0.6, -hd * 0.3]) };
}

/**
 * The one house of a flight, once the land's shape is known and before it's painted: `w` is build.js's own hands. Gives where the plane comes home to, `{ x, y, z,
 * turn }`, or null in a land with nowhere for one.
 */
export function homeOf(w) {
    const { lay, course, BEAT, morning } = w;
    const [whole, half] = [w.whole && w.aspect < 1, Math.tan((LENS.tall * Math.PI) / 360) * w.aspect]; // half an upright picture, as a slope
    /** The best level place on the right by the water between two beats, its cost `cost(x, beat, d)` (null for never). */
    const look = (from, to, near, far, cost) => {
        let best = null;
        for (let beat = from; beat <= to; beat += 0.5) for (let out = near; out <= far; out += 0.75) {
            const x = lay.path(beat) + out;
            const d = lay.shore(x, beat);
            if (d < (w.whole ? 0 : 3) || d > 7.5) continue; // its own knoll takes the bank out some way
            const c = cost(x, beat, d);
            if (c === null) continue;
            const ys = [[-3, 0], [3, 0], [0, -1], [0, 1]].map(([dx, db]) => lay.height(x + dx, beat + db));
            const all = c + Math.abs(d - 4.4) * 0.5 + (Math.max(...ys) - Math.min(...ys)) * 1.1;
            if (!best || all < best.all) best = { x, beat, all };
        }
        return best;
    };
    const FAR = 74; // from the eye
    const high = frameOf(course).middle + OVER;
    const eye = lay.path(course.beats + 1);
    const aside = w.aspect > 1.2 ? 0.38 : 0.26 * w.aspect; // how far right of the middle, in radians: on a wide screen clear of the end card, or as near to that as the land allows
    const most = w.aspect > 1.2 ? 0.47 : 0.37 * w.aspect; // and how far it may be, plane and all, and still be in the picture
    const [size, turn] = [1.6, -0.3];
    const put = ({ x, beat }) => {
        let [lawn, bare, before] = [0, false, x];
        lay.knoll({ x: x + 0.6, beat, r: 6.4 * size, h: 0.85, level: true });
        if (w.whole) { // and its lawn toward you, where the plane comes down with grass behind it
            const far = (beat - course.beats - 1) * BEAT + 14;
            lawn = Math.min(44, (far * LIES * far) / (Math.max(5, high - lay.height(x, beat)) + LIES * far) + 3); // so far toward you that all of the plane is seen under its step, with grass between
            before = eye + ((x - eye) * (far - lawn)) / far; // right under it in the picture: straight before it, so much nearer, it was out past the side of an upright one
            lay.knoll({ x: before, beat: beat - lawn / BEAT, r: 9, h: 0.85, level: true });
            bare = !w.clear(before, beat - lawn / BEAT, 4);
            w.taken(before, beat - lawn / BEAT, 5); // by the plane alone
        }
        w.lotFor(beat);
        const y = Math.max(lay.height(x, beat), lay.height(x - 1.5, beat - 0.5)) - 0.1;
        const s = w.shapes.at(x, y, -beat * BEAT, turn);
        s.size = size;
        const { lights, smoke } = cottage(s, { side: -1, winter: w.winter });
        s.size = 1;
        const at = ([lx, ly, lz]) => [x + (lx * s.c + lz * s.s) * size, y + ly * size, -beat * BEAT + (-lx * s.s + lz * s.c) * size];
        for (const [lx, ly, lz, big, when] of lights) {
            const [a, b, c] = at([lx, ly, lz]);
            w.lamp(a, b, c, big * size, when);
            w.spill(a, b - 1.4, c, lay.water(beat), when);
        }
        w.chimney([...at(smoke), beat, 0.02]);
        w.taken(x, beat, 5.2 * size);
        // Its jetty, out from the bank below the door, and the boat that's tied there.
        let shore = x;
        const jb = beat - (3.4 * size) / BEAT;
        while (shore > x - 16 && lay.shore(shore, jb) > 0.3) shore -= 0.25;
        const level = lay.water(jb);
        w.shapes.at(shore, level, -jb * BEAT).dress(0xd9b890, PLAIN, 0.3);
        for (let i = 0; i < 9; i++) w.shapes.dress([0xd9b890, 0xcfab82, 0xe2c49e][i % 3], PLAIN, 0.3).box(0.46, 0.12, 1.5, { x: 1.4 - i * 0.52, y: 0.56 + 0.03 * Math.sin(i * 2.3) });
        w.shapes.dress(0x8c6a56, PLAIN, 0.3);
        for (const px of [-2.9, -1.3, 0.4]) for (const pz of [-0.72, 0.72]) w.shapes.box(0.16, 1.55, 0.16, { x: px, y: -0.55, z: pz });
        w.boat(jb + 0.72, { sail: false, near: 0, far: 0, big: 0.85, x: shore - 2.4, turn: 1.3 });
        // A path of flat stones, and the garden: flowers by the wall, a bush, a bit of white fence.
        const ground = (lx, lz) => { const [a, , c] = at([lx, 0, lz]); return [a, lay.height(a, -c / BEAT), c]; };
        for (let i = 0; i < 5; i++) {
            const [a, b, c] = ground(-0.72 - 0.25 * i + 0.16 * Math.sin(i * 2.6), 3 + i * 0.75);
            w.shapes.at(a, b, c, i).dress(0xd8cbb8, PLAIN, 0.4).turned([[0.34, -0.2], [0.33, 0.07], [0, 0.09]], 7, null, 0.2);
        }
        let last = null;
        for (let i = 0; i < 8; i++) {
            const [a, b, c] = ground(0.7 + i * 0.62, 3.9 - i * i * 0.028);
            w.shapes.at(a, b, c, turn).dress(0xfdf6e8, PLAIN, 0.4).box(0.17, 0.95 + 0.06 * Math.sin(i * 3.1), 0.09, { y: -0.12 });
            if (last) for (const up of [0.3, 0.6]) w.shapes.at(0, 0, 0).face([[last[0], last[1] + up, last[2]], [a, b + up, c], [a, b + up + 0.1, c], [last[0], last[1] + up + 0.1, last[2]]]);
            last = [a, b, c];
        }
        if (!w.winter) for (const [lx, lz, kind, tall] of [[1.3, 2.3, 'flora', 0.6], [2.4, 2.4, 'flora', 0.7], [3.2, 2.2, 'bush', 1.3], [-2.9, 0.7, 'flora', 0.7], [-3, -0.8, 'bush', 1.1], [3.9, 3, 'flora', 0.7]]) {
            const [a, , c] = ground(lx, lz);
            w.grow.add(kind, a, -c / BEAT, tall * size, w.roll);
        }
        // The plane's own patch of grass, before the window, or as near it as is dry.
        const spots = [[1, 6], [0.4, 5.6], [0.8, 5.2], [0.2, 4.8], [0.6, 4.3], [0.6, 3.4], [1.8, 3.2], [-1.9, 3.2], [-2.5, 3], [-3.1, 2.7]].map(([lx, lz]) => ground(lx, lz));
        const [a, b, c] = spots.find(([sx, , sz]) => lay.shore(sx, -sz / BEAT) > 1.7 && Math.atan2(sx - eye, (-sz / BEAT - course.beats - 1) * BEAT + 14) - morning.az * 0.47 < most) ?? spots.reduce((best, spot) => (spot[1] > best[1] ? spot : best));
        w.taken(a, -c / BEAT + 0.8, 5); // nobody grazes between it and you
        w.taken(a, -c / BEAT - 1.4, 5);
        return { x: a, y: b, z: c, turn, walls: { x, y, z: -beat * BEAT, half: (W / 2 + 0.2) * size, wide: EAVES * size, high: (H + PITCH) * size, lawn, before, bare, castle: w.stands ?? null } };
    };

    // On the right as the sun comes up: far enough down the lake to be in the picture under the fireworks too, near enough to see its door.
    const home = look(course.beats + 12, course.beats + (w.whole ? 28 : 24), whole ? 0 : 2, 40, (x, beat) => {
        const far = (beat - course.beats - 1) * BEAT + 14;
        const across = Math.atan2(x - eye, far) - morning.az * 0.47;
        if (across < (whole ? 0 : 0.08) || across > most || w.clear(x, beat, 4)) return null;
        if (w.whole && (high - lay.height(x, beat) + 0.8) / (far - 4) > FOOT[w.aspect < 1 ? 0 : 1]) return null; // its step in the picture too
        let hid = 0; // by what already stands between it and you
        for (let k = 0.08; k < 0.6; k += 0.06) if (w.clear(x + (eye - x) * k, beat - (beat - course.beats + 3) * k, 3)) hid += k < 0.3 ? 4 : 1; // a village's house right before it most of all
        if (w.clear(x - 9, beat - 1.5, 3)) hid += 3; // a sail is moored where its jetty would be
        if (w.whole && w.stands) { // nor does it look out from behind the castle, or stand against it
            const [its, half] = [(w.stands.beat - course.beats - 1) * BEAT + 14, w.stands.half];
            if (Math.abs((x - eye) / far - (w.stands.x - eye) / its) < (EAVES * size) / far + half / its) {
                if (beat > w.stands.beat - 3) return null;
                hid += 6;
            }
        }
        // From the eighth book an upright picture has the whole of it, eaves and all, from the first fireworks to the end; and it stands as near the middle as the plane's grass beside it leaves.
        if (whole) {
            const wide = (at) => Math.abs(at) + (EAVES * size) / far;
            if (Math.max(wide(Math.atan2(x - eye, far)), wide(across)) > 0.93 * half) return null; // rather no house than one that's cut
            const out = (at) => Math.max(0, wide(at) - WHOLE * half);
            return (out(Math.atan2(x - eye, far)) + out(across)) * 400 + Math.abs(across - 0.3 * half) * 30 + Math.max(0, FAR - far) * 0.6 + Math.max(0, far - FAR) * 0.08 + hid * 1.5;
        }
        const early = Math.max(0, Math.atan2(x - eye, far) - most); // under the fireworks you look straight on, not yet toward the sun: in the picture then too
        return Math.abs(across - aside) * 40 + early * 90 + Math.max(0, FAR - far) * 0.6 + Math.max(0, far - FAR) * 0.08 + hid * 1.5;
    });
    if (!home) return null;
    const place = put(home);
    // Nothing between it and you.
    for (let k = 0.1; k < 0.62; k += 0.07) w.taken(home.x + (eye - home.x) * k, home.beat - (home.beat - course.beats + 3) * k, 3.2);
    return place;
}

/** Its walls and roof, and the castle's, as the eye has them in the picture: `[left, right, foot, top]` each, as slopes. */
export function wallsSeen(walls, eye) {
    const box = (x, half, low, high, z) => [(x - half - eye.x) / (eye.z - z), (x + half - eye.x) / (eye.z - z), (low - eye.y) / (eye.z - z), (high - eye.y) / (eye.z - z)];
    const { x, y, z, wide, high, castle } = walls;
    return [box(x, wide, y, y + high, z), ...(castle ? [box(castle.x, castle.half, castle.low, castle.high, castle.z)] : [])];
}

/**
 * Where on the grass by its walls (`homeOf`'s) the plane lies, `{ x, z, over }`: beside them or before them, wherever in the picture there's least of a cream wall behind its
 * cream paper, or of the castle's (`over`), and then nearest the door. `size` is the plane's at rest there; `eye`, `turn` and `aspect` as `bankFor`'s; `free(x, z)` says where it's dry, level and in sight, and
 * `beside` how far to one side of it a friend's will lie, of its size, 0 with none: that one's place is as clear and as much in the picture;
 * `tight(x, z)` how little clear grass it has to its sides, 0 with half a plane's width to each to 1. Null where none is.
 */
export function* grassBy(walls, { eye, turn, aspect, size, free, tight = () => 0, beside = 0 }) {
    const reach = Math.tan(((aspect < 1 ? LENS.tall : LENS.wide) * Math.PI) / 360) * aspect * 0.94;
    const seen = (x, y, z) => [(x - eye.x) / (eye.z - z), (y - eye.y) / (eye.z - z)];
    const built = wallsSeen(walls, eye);
    let [best, least] = [null, Infinity];
    for (let toward = 1; toward <= walls.lawn + 8; toward += 2.5) for (let aside = -16; aside <= 16; aside += 1.6) {
        yield;
        const [x, z] = [walls.x + aside, walls.z + toward];
        if (toward < 7 && Math.abs(aside) < walls.half + 0.5 * size) continue; // on its step, or in its wall
        const [across, down] = seen(x, walls.y, z);
        const [wing, tall] = [0.6, 0.32].map((of) => (of * size) / (eye.z - z));
        if (Math.abs(across - turn) + wing > reach || down - tall < -0.42) continue; // by then the eye looks down on the land
        const covers = (air, at = across) => built.reduce((sum, [l, r, f, t]) => sum + Math.max(0, Math.min(r, at + wing + air) - Math.max(l, at - wing - air)) * Math.max(0, Math.min(t, down + 2 * tall + air) - Math.max(f, down - tall - air)), 0) / ((2 * wing + 2 * air) * (3 * tall + 2 * air));
        const over = covers(0);
        let cost = over * 200 + covers(0.6 * wing) * 80 + 0.25 * Math.hypot(aside + 1.2, toward - 6); // clear of the roof as well, with air between them
        if (beside) {
            cost += Math.min(...[-1, 1].map((hand) => {
                const at = across + (hand * beside * size) / (eye.z - z);
                return covers(0, at) * 200 + Math.max(0, Math.abs(at - turn) + wing - reach) * 2000 + (cost + 8 > least || free(x + hand * beside * size, z) ? 0 : 8);
            }));
        }
        if (cost >= least || !free(x, z)) continue;
        cost += 8 * tight(x, z);
        if (cost < least) [best, least] = [{ x, z, over }, cost];
    }
    return best;
}

/**
 * The plane's way home: a curve through four places, from out of the picture past your shoulder, over the water, round, and down at `to`. `yaw` is how far the eye is
 * turned, `wide` half the picture's height as a slope, `card` how much of its width is under one, `free` where that ends. Gives `at(k, into)`, `k` 0 to 1.
 */
export function wayHome({ eye, to, yaw, wide, aspect, card = 0, free = 0 }) {
    const far = eye.z - to.z;
    const edge = wide * aspect;
    // Upright, its second place is past the middle of the picture: with that out of it too, the plane crept along the edge for a second, a sliver of a wing.
    let [ax, bx, cx] = aspect < 1
        ? [eye.x + (yaw - edge - 0.9) * 9, eye.x + (yaw + 0.2 * edge) * far * 0.3, to.x - 0.13 * far]
        : [eye.x + (yaw - Math.max(0.36, edge + 0.2)) * 9, eye.x + (yaw - 0.24) * far * 0.42, to.x - 0.2 * far];
    if (card) [ax, bx, cx] = [eye.x + free * 9, Math.max(bx, eye.x + free * far * 0.3), Math.max(cx, eye.x + free * far * 0.86)]; // over the top of the picture
    const high = eye.y - to.y;
    // It comes on at an even pace and spends its speed at the last.
    const pace = (t) => (t < 0.7 ? 1.12 * t : 0.784 + 0.216 * (1 - Math.max(0, 1 - (t - 0.7) / 0.3) ** 2.3));
    return (k, into, on = 0) => {
        const u = Math.min(1, pace(k) + on);
        const v = 1 - u;
        const [a, b, c, d] = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
        return into.set(a * ax + b * bx + c * cx + d * to.x, to.y + a * (card ? high + wide * 9 * 1.3 : high * 1.02) + b * high * (card ? 0.86 : 0.52) + c * high * (card ? 0.4 : 0.04), eye.z - (a * 9 + b * far * 0.3 + c * far * (card ? 0.86 : 0.62) + d * far));
    };
}

/** The plane's size at rest on a bare bank, for each unit it's away from the eye: as wide in the picture in every song, however far off the dry ground is. */
export const RESTS = 0.1;
/** At rest: its nose, which way it faces and its bank, so it's seen as a plane and never as a sliver of paper. */
export const POSE = [0.46, 0.3, 0.08];
/**
 * Places all over the plane lying at `x`, `y`, `z`, `size` large and leaning `leans`: `[x, y, z]` each, from its nose to just before its tail's edge, where a little grass may stand.
 * What's drawn over any of them is drawn on the paper (trees.js, `covers`).
 */
export function outlineOf({ x, y, z, size, leans = 0 }) {
    const [[cx, cy, cz], [sx, sy, sz]] = [Math.cos, Math.sin].map((of) => [of(POSE[0]), of(POSE[1]), of(POSE[2] + leans)]);
    return [0, 0.2, 0.4, 0.6, 0.75, 0.88].flatMap((back) => (back ? [-1, -0.5, 0, 0.5, 1] : [0]).map((out) => {
        const [a, c] = [0.55 * back * out * size, (-0.95 + 1.37 * back) * size]; // flight-plane.js's own measures
        const [p, q] = [a * cz, a * sz]; // its bank, then its nose up, then the way it faces
        const [up, on] = [q * cx - c * sx, q * sx + c * cx];
        return [x + p * cy + on * sy, y + up, z - p * sy + on * cy];
    }));
}

/** Where its two wings touch the ground, `[x, beat]` each. */
const wingsOn = (x, z, size, BEAT) => [-1, 1].map((wing) => [x + 0.55 * wing * size, -(z + 0.42 * size) / BEAT]);

/** How it lies on the bare ground at `x`, `z`, seen from `eye`: `{ x, y, z, size, leans }`. */
export function liesOn({ lay, eye, x, z, far = eye.z - z, BEAT }) {
    const ground = lay.height(x, -z / BEAT);
    const size = RESTS * Math.hypot(far, eye.y - ground);
    const [left, right] = wingsOn(x, z, size, BEAT).map(([a, b]) => lay.height(a, b));
    return { x, y: Math.max((left + right) / 2 + 0.12 * size, ground + 0.34), z, size, leans: Math.max(-0.3, Math.min(0.3, Math.atan2(right - left, 1.1 * size))) };
}

/**
 * With no house, where on the bank it comes down, to the right of the view and within it: `{ x, y, z, size, leans }`, or null with no dry ground there.
 * It lies on the back of its wings, 0.55 of its size to each side and 0.42 behind (flight-plane.js), and leans as the ground does. `eye` is the camera's
 * place, `turn` how far it looks to the side; `clear` says what stands where (index.js), and `between` which trees do before it (trees.js).
 * There are 270 places to look at, too many for one frame of a phone: `banksFor` stops after each, for whoever has a few frames to look in.
 */
export function bankFor(where) {
    const search = banksFor(where);
    for (;;) {
        const { done, value } = search.next();
        if (done) return value;
    }
}

/** Whether there's dry ground there for `banksFor` to find, and some to spare: seen from a little nearer or further off there still is. */
export function bankIn({ lay, eye, aspect, turn, BEAT }) {
    const reach = (aspect > 1.2 ? 0.5 : 0.37 * aspect) - 0.015;
    return FARS.some((far) => {
        for (let across = 0.06; across < reach; across += 0.015) if (lay.shore(eye.x + Math.tan(across + turn) * far, (far - eye.z) / BEAT) > 2.4) return true;
        return false;
    });
}

const FARS = [40, 46, 54, 62, 72]; // from the eye: with dry ground at none of these, there's no bank
export function* banksFor({ lay, clear, between = () => false, eye, aspect, turn, BEAT }) {
    const reach = aspect > 1.2 ? 0.5 : 0.37 * aspect;
    let [best, most, any] = [null, -Infinity, false];
    for (const far of [46, 43, 40, 50, 54, 58, 62, 67, 72]) for (let across = 0.06; across < reach + 0.02; across += 0.015) {
        yield;
        const [x, z] = [eye.x + Math.tan(across + turn) * far, eye.z - far];
        if (lay.shore(x, -z / BEAT) <= 1.8) continue;
        any ||= across < reach && FARS.includes(far);
        const ground = lay.height(x, -z / BEAT);
        const size = RESTS * Math.hypot(far, eye.y - ground);
        const wings = wingsOn(x, z, size, BEAT);
        // The best has room for both its wings and nobody standing there, and is neither far nor near.
        const room = Math.min(0.8, ...wings.map(([a, b]) => lay.shore(a, b)));
        const good = (stands, hides) => room - (stands ? 3 : 0) - (hides ? 2 : 0) - Math.abs(far - 46) * 0.01 - across * 0.1;
        // What's in the way only takes from it, and is slow to ask: only of a place that would be the best without.
        if (good(false, false) <= most) continue;
        const stands = clear(x, -z / BEAT, 0.7 * size);
        if (good(stands, false) <= most) continue;
        const now = good(stands, between(eye, x, ground, z, 0.5 * size));
        if (now <= most) continue;
        most = now;
        best = liesOn({ lay, eye, x, z, far, BEAT });
    }
    return any ? best : null;
}

/**
 * How it's turned as it flies away into the light where it can't land, `k` of the way: `[x, y, z]` for 'YXZ'. Nose up, as a plane flies: seen from behind and
 * above, so the light falls across its wings. `[x, z]` is the way it's going; it comes in on a turn and is level at the last, with a little sway.
 */
export const awayPose = (k, x, z, still) => [0.5, Math.atan2(-x, -z) * 0.8, 0.75 * Math.max(0, 1 - k) + (still ? 0 : Math.sin(k * 21) * 0.06)];

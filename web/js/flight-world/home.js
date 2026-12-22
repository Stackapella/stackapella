// The little house by the water (docs/fly-worlds-plan.md): crooked, its roof sagging, a warm door, flowers, smoke, and windows that light at
// dusk and shine on the lake. You pass one on the way, and the plane comes home to its own at sunrise. It stands only in lands where people
// build and there's a bank to stand on.

const [PLAIN, LAMP] = [0, 4]; // build.js's own
const [W, D, H, PITCH] = [4.4, 3.8, 2.5, 3.1];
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
 * The houses of a flight, once the land's shape is known and before it's painted: `w` is build.js's own hands. Gives where the plane comes home to, `{ x, y, z,
 * turn }`, or null in a land with nowhere for one.
 */
export function homes(w) {
    const { lay, course, BEAT, morning } = w;
    /** The best level place on the right by the water between two beats, its cost `cost(x, beat, d)` (null for never). */
    const look = (from, to, near, far, cost) => {
        let best = null;
        for (let beat = from; beat <= to; beat += 0.5) for (let out = near; out <= far; out += 0.75) {
            const x = lay.path(beat) + out;
            const d = lay.shore(x, beat);
            if (d < 3 || d > 7.5) continue;
            const c = cost(x, beat, d);
            if (c === null) continue;
            const ys = [[-3, 0], [3, 0], [0, -1], [0, 1]].map(([dx, db]) => lay.height(x + dx, beat + db));
            const all = c + Math.abs(d - 4.4) * 0.5 + (Math.max(...ys) - Math.min(...ys)) * 1.1;
            if (!best || all < best.all) best = { x, beat, all };
        }
        return best;
    };
    const eye = lay.path(course.beats + 1);
    const aside = w.aspect > 1.2 ? 0.38 : 0.26 * w.aspect; // how far right of the middle, in radians: on a wide screen clear of the end card, or as near to that as the land allows
    const most = w.aspect > 1.2 ? 0.47 : 0.37 * w.aspect; // and how far it may be, plane and all, and still be in the picture
    const put = ({ x, beat }, size, along) => {
        lay.knoll({ x: x + 0.6, beat, r: 6.4 * size, h: 0.85, level: true });
        w.lotFor(beat);
        const y = Math.max(lay.height(x, beat), lay.height(x - 1.5, beat - 0.5)) - 0.1;
        const turn = along;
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
        const reach = beat < course.beats ? shore - 4.6 - lay.needed.sides(jb).right : 1; // none where it would lie under your wings
        w.shapes.at(shore, level, -jb * BEAT).dress(0xd9b890, PLAIN, 0.3);
        if (reach > 0) for (let i = 0; i < 9; i++) w.shapes.dress([0xd9b890, 0xcfab82, 0xe2c49e][i % 3], PLAIN, 0.3).box(0.46, 0.12, 1.5, { x: 1.4 - i * 0.52, y: 0.56 + 0.03 * Math.sin(i * 2.3) });
        w.shapes.dress(0x8c6a56, PLAIN, 0.3);
        if (reach > 0) for (const px of [-2.9, -1.3, 0.4]) for (const pz of [-0.72, 0.72]) w.shapes.box(0.16, 1.55, 0.16, { x: px, y: -0.55, z: pz });
        if (reach > 0) w.boat(jb + 0.72, { sail: false, near: 0, far: 0, big: 0.85, x: shore - 2.4, turn: 1.3 });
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
        return { x: a, y: b, z: c, turn };
    };

    const line = w.tracks.find((t) => t.side > 0);
    const passing = look(course.beats * 0.4, course.beats * 0.84, 7, 18, (x, beat, d) => {
        if (x - 4.2 < lay.needed.sides(beat).right || lay.passes.some((pass) => beat > pass.from - 4 && beat < pass.to + 7) || w.clear(x, beat, 5)) return null;
        if (line && beat > line.from - 3 && beat < line.to + 5) return null;
        return Math.abs(x - lay.path(beat) - 10.5) * 0.5 + Math.abs(beat - course.beats * 0.66) * 0.12;
    });
    if (passing) put(passing, 1, -0.42);
    // The plane's own, on the right as the sun comes up: far enough down the lake to be small, near enough to see its door.
    const home = look(course.beats + 10.5, course.beats + 20, 2, 40, (x, beat) => {
        const far = (beat - course.beats - 1) * BEAT + 14;
        const across = Math.atan2(x - eye, far) - morning.az * 0.47;
        if (across < 0.08 || across > most || w.clear(x, beat, 4)) return null;
        let hid = 0; // by what already stands between it and you
        for (let k = 0.12; k < 0.6; k += 0.08) if (w.clear(x + (eye - x) * k, beat - (beat - course.beats + 3) * k, 2)) hid += 1;
        return Math.abs(across - aside) * 40 + Math.abs(far - 62) * 0.08 + hid * 2;
    });
    if (!home) return null;
    const place = put(home, 1.3, -0.3);
    // Nothing between it and you.
    for (let k = 0.1; k < 0.62; k += 0.07) w.taken(home.x + (eye - home.x) * k, home.beat - (home.beat - course.beats + 3) * k, 3.2);
    return place;
}

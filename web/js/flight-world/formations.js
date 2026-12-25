// The Red Canyon's great rock (docs/design-rules.md, "Rock looks like rock: a formation, never a circle"; Hillel, 2026-12-25: "it would look better if you were flying through real looking rock
// formation, rather than rocks shaped as circles"). Drawn after real ones, from the US National Park Service's photographs: Rainbow Bridge and Delicate Arch, the windows and Mesa Arch, Owachomo Bridge, and
// slots with a boulder caught in them. Each is a mass of rock with air worn through it: its weight goes down to the ground, its edge steps in and out with its beds, its underside shows how thick it is, and what
// fell off it lies at its feet. The ring hangs in that air where its note is, and nothing of the rock is made to fit it.

const mix = (a, b, k) => a + (b - a) * k;
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/**
 * Their outlines, as an eye would draw them: `rock` the masses, `air` what's worn through them. `[across, up]`, in a canyon whose walls stand at -6.5 and 8.5, its river at -1.3, and the highest note to be flown by it
 * well under 13; `fit` lays them into the real one. `joint`: where it's cracked, `[across, up, lean]`, if it is; `blocks`: where what fell lies, `[across, size]`; `grows`: where a shrub holds, `[across, size]`, on top; `low`,
 * at its feet; `broken`: it came down not long ago, so its faces are flat and its edges sharp; `caught`, which of its masses fell in from above, its beds on a slant and none of its edges the others'; `slim`, how rough it is where a leg is thin: as rough as the rest, that was a pile of pebbles.
 */
export const FORMATIONS = {
    // After Rainbow Bridge: out of one wall and over the river in one great uneven leap, down onto the far bank; the sky between it and the other wall.
    arch: {
        rock: [[[-12, 24], [-7.4, 20.6], [-5, 18.4], [-2.2, 17.7], [0.4, 17.4], [2.6, 16.6], [4.7, 15], [6.3, 12.6], [7.5, 9.6], [8, 6.4], [8.9, 3.4], [9.5, 0.6], [10.2, -4], [-12, -4]]],
        air: [[[-4.9, -5], [-4.7, -0.6], [-5.2, 2.4], [-4.8, 5.4], [-4.5, 8.4], [-3.6, 11.2], [-2.2, 13], [-0.2, 14.2], [1.5, 14], [3.1, 12.9], [4.3, 10.8], [5.2, 7.9], [5.3, 5], [5.9, 2.2], [5.5, 0], [5.8, -5]]],
        slim: 0.55, joint: [2.9, 13.6, 0.35], blocks: [[-5.4, 1], [-4.3, 0.5], [5.2, 0.7], [4.4, 0.4], [7.2, 1.2], [6.2, 0.55]], grows: [[-4.6, 0.8], [-3.7, 0.45]], low: [[-5, 0.6], [6.6, 0.75], [5, 0.45]],
    },
    // After the North Window and Mesa Arch: a fin of rock across the canyon, a hole worn through it with a sloping sill, and lower down the river's own way out.
    window: {
        rock: [[[-12, 22.5], [-8, 21], [-6, 20.6], [-5.4, 19.2], [-2.6, 18.6], [-1.9, 17.4], [1.4, 17.1], [2.2, 17.8], [4.6, 18.1], [5.2, 19.4], [8, 20], [12, 23], [12, -4], [-12, -4]]],
        air: [
            [[-4.2, 3.9], [-5, 6.2], [-4.7, 8.6], [-3.9, 11.4], [-2.3, 12.9], [0.2, 13.9], [2.2, 13.6], [3.4, 13], [5.4, 12.4], [6.2, 10.2], [6.5, 7.6], [5.7, 5.7], [5.2, 4.3], [3.2, 3.7], [1, 2.9], [-1.4, 3.1], [-2.9, 3.6]],
            [[-3.4, -5], [-3.3, -0.4], [-2.2, 0.5], [0, 0.9], [2, 0.6], [2.9, -0.3], [3.2, -5]],
        ],
        joint: [-2.6, 12.6, -0.3], blocks: [[-3.9, 0.9], [-2.9, 0.5], [3.7, 1.1], [4.9, 0.6], [2.9, 0.45], [6.1, 0.8]], sill: [[-2.4, 0.5], [3.9, 0.7], [2.7, 0.35]], grows: [[-3.6, 0.7], [3.2, 0.6]], low: [[-4.8, 0.7], [5.4, 0.6]],
    },
    // After Owachomo: a long thin deck from wall to wall, thick where it leaves them, and the river running under it.
    bridge: {
        rock: [[[-12, 22], [-8, 20.4], [-5.8, 19.2], [-3.4, 17.5], [-1, 16.6], [1.6, 16], [4, 16.2], [6.4, 16.9], [8.6, 18.2], [12, 19.4], [12, -4], [-12, -4]]],
        air: [[[-4.4, -5], [-4.3, 0.2], [-5, 2.6], [-5.1, 6.2], [-5.7, 8.8], [-4.8, 11.2], [-3.2, 12.6], [-1.4, 13.6], [1.2, 13.9], [3.6, 14.1], [5.6, 13.5], [7.2, 12.2], [8.2, 9.8], [8, 6.8], [8.5, 3.6], [8.1, 0.6], [8.4, -5]]],
        slim: 0.55, joint: [-1.8, 13.4, 0.6], blocks: [[-6, 1.2], [-4.9, 0.6], [7.5, 1.3], [6.5, 0.65], [8.6, 0.8]], grows: [[-4.4, 0.8], [5.6, 0.9], [6.5, 0.55]], low: [[-5.6, 0.7], [7, 0.8]],
    },
    // Two towers that lean together till they nearly touch, and a boulder that fell from the rim and stuck.
    gap: {
        rock: [
            [[-12, 27], [-8, 24.6], [-6.2, 23.4], [-5.2, 21.4], [-4.3, 19.8], [-3.5, 17.9], [-2.4, 16.2], [-2.7, 14.8], [-3.6, 13], [-4.2, 11.6], [-4.3, 9.4], [-5.2, 6.8], [-4.9, 3.6], [-4.3, 1], [-3.9, -4], [-12, -4]],
            [[12, 27], [8.6, 24], [6.8, 22.2], [5.9, 20.6], [4.9, 18.6], [3.2, 16.3], [3.5, 14.8], [4.3, 13.4], [5, 12], [5.6, 10.6], [5.4, 7.6], [6.1, 4.8], [5.7, 1.8], [5.2, 0], [4.8, -4], [12, -4]],
            [[-2.9, 16.3], [-3.1, 18.7], [-1.9, 19.6], [2.2, 20.6], [4.2, 18.6], [3.3, 15.9], [2.1, 15.2], [-0.9, 14.5]],
        ],
        air: [],
        slim: 0.5, caught: 2, blocks: [[-4.2, 0.9], [-3.4, 0.5], [5.1, 1], [4.2, 0.5], [6.2, 0.7]], grows: [[-4.4, 0.8], [5, 0.7]], low: [[-4.7, 0.7], [5.7, 0.8], [4.5, 0.4]],
    },
};

/**
 * The low ones, across the river, that the tune lifts you over (Hillel, 2026-12-25: "make lower rock formations so you need to sing above them"). Drawn the same way, with their top under the way at 4: a fin worn
 * down to a saddle; a slab that fell and lies across two boulders; a shelf that steps down from one wall; and what's left of an arch, its stump and the blocks of its span in the stream.
 */
export const LOWS = {
    saddle: {
        rock: [[[-12, 13], [-8, 10.6], [-6.4, 9.4], [-5.4, 7.2], [-3.8, 5.6], [-2, 4.4], [0.4, 4], [2.4, 4.3], [3.8, 5.1], [5.4, 5.7], [6.4, 8], [8.5, 9.8], [12, 12], [12, -5], [-12, -5]]],
        air: [[[-1.9, -5], [-1.8, -0.4], [-0.7, 0.6], [1.1, 0.9], [2.4, 0.2], [2.9, -5]]],
        joint: [2.6, 3.6, 0.3], blocks: [[-3.6, 0.9], [-2.8, 0.5], [3.8, 1], [4.8, 0.55]], grows: [[-4.9, 0.7], [5.2, 0.6]], low: [[-4.4, 0.7], [5.2, 0.7]],
    },
    slab: {
        rock: [
            [[-7.6, 1.4], [-7, 2.7], [-3, 3.5], [1.5, 4.3], [5.4, 5.5], [6.8, 5.3], [6.3, 4], [2, 2.5], [-2.5, 1.6], [-6, 0.7]],
            [[-9.5, -5], [-8.8, 1], [-7, 1.9], [-4.6, 1.8], [-3.6, 0.4], [-3.1, -5]],
            [[3.1, -5], [3.4, 1], [4.2, 3.6], [6.6, 4.4], [8.8, 2.6], [9.8, -5]],
        ],
        air: [],
        joint: [-1.2, 2.6, -0.5], blocks: [[-4.4, 0.8], [-3.2, 0.5], [3.6, 0.9], [4.8, 0.5], [7.4, 0.9]], grows: [[6, 0.6]], low: [[-5.4, 0.8], [5.8, 0.7]],
    },
    shelf: {
        rock: [[[-12, 12.5], [-8, 10.4], [-6.7, 9.6], [-6.4, 7.6], [-4.8, 7.3], [-4.5, 5.7], [-3.2, 5.5], [-2.9, 4.2], [2.9, 4], [3.2, 2.7], [4.8, 2.5], [5.1, 1.1], [6.4, 0.9], [6.8, -0.4], [7.1, -5], [-12, -5]]],
        air: [[[-0.4, -5], [-0.2, -0.4], [0.9, 0.7], [2.2, 0.5], [3, -0.4], [3.2, -5]]],
        joint: [-2.2, 3.4, 0.2], blocks: [[-1.6, 0.8], [4.2, 0.7], [7.2, 0.8]], grows: [[-4.2, 0.5], [-5.6, 0.8]], low: [[-2.6, 0.6], [6, 0.7]],
    },
    stump: {
        // Where its span broke off either wall, still leaning out over the water, and the longest piece of it lying where it came down, one end in the stream.
        rock: [
            [[-12, 14], [-8, 11.6], [-6.9, 10.6], [-5.7, 8.7], [-4.3, 6.7], [-4.8, 5.4], [-4.7, 4.9], [-5.9, 3.6], [-6.2, 1], [-6, -5], [-12, -5]],
            [[12, 13], [8.8, 11.4], [7.5, 10.4], [6.2, 8.6], [4.9, 7], [5.5, 5.9], [5.3, 5.3], [6.8, 4], [7.3, 0.8], [7.6, -5], [12, -5]],
            [[-5, -5], [-4.8, 0.2], [-3.5, 1.7], [-1.1, 2.8], [1.7, 4.2], [3.3, 4], [3.8, 2.1], [1.2, 0.9], [-1.4, -0.2], [-2.4, -1.5], [-2.6, -5]],
            [[1.4, -5], [1.1, 0.2], [2.2, 1.9], [4.7, 1.5], [5.4, -0.4], [5.2, -5]],
        ],
        air: [], broken: true,
        joint: [0.4, 2.2, -0.45], blocks: [[-3.6, 0.9], [-0.6, 0.75], [0.5, 0.5], [3.4, 1], [6, 0.9]], grows: [[-6.6, 0.8], [7.3, 0.6]], low: [[-5, 0.7], [6.6, 0.8]],
    },
};
const TOP = 4; // where the way goes over them

/** How far inside an outline a place is; under 0, how far outside. */
function within(outline, x, y) {
    let [near, inside] = [Infinity, false];
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
        const [[ax, ay], [bx, by]] = [outline[i], outline[j]];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
        const k = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
        near = Math.min(near, Math.hypot(x - ax - (bx - ax) * k, y - ay - (by - ay) * k));
    }
    return inside ? near : -near;
}

/**
 * One as it stands in its canyon: `solid(x, y)`, how far inside its rock a place of its plane is (under 0, how far out in the air), and where its parts are. `left`, `right`: how far the walls stand from the way,
 * both over 0; `floor` the river; `low` the lowest note sung by it and `high` the height that has to be clear for the plane and its rings; `top`, for a low one, how high its rock may come under the way; `narrow`, a phone held upright; `flip`: the other way round; `noise`, `lie`: its own unevenness.
 */
export function formationAt(kind, { x, left, right, floor, high, low, top = null, narrow, flip, noise, lie }) {
    const shape = FORMATIONS[kind] ?? LOWS[kind];
    const side = flip ? -1 : 1;
    const [toLeft, toRight] = flip ? [right, left] : [left, right]; // its own left and right
    // A narrow picture has the plane near its left edge: there the rock on that hand comes in closer, or you'd never see the half of it.
    const nearer = (d) => (!narrow || top !== null || d > 0 ? d : d > -5.4 ? d * 0.6 : mix(-3.24, -12, (d + 5.4) / -6.6));
    const fitX = (u) => x + nearer(side * (u < 0 ? u * Math.max(0.8, toLeft / 6.5) : u * Math.max(0.8, toRight / 8.5)));
    const fitY = (v) => (top !== null ? (v < TOP ? floor + ((v + 1.3) * (top - floor)) / (TOP + 1.3) : top + v - TOP) : v < 13 ? floor + ((v + 1.3) * (high - floor)) / 14.3 : high + v - 13);
    const laid = (list) => list.map((outline) => outline.map(([u, v]) => [fitX(u), fitY(v)]));
    const [rock, air] = [laid(shape.rock), laid(shape.air)];
    /** How far its beds stand out or are worn back at a height: hard ones and soft, a hand or a yard thick, a little on the slant as the whole canyon's are. */
    const bed = (px, py) => {
        const h = (py + (px - x) * 0.05 + 0.3 * noise(px * 0.16 + lie * 30, 3)) * 0.78;
        const t = h + 0.4 * noise(h * 0.4, 8);
        const i = Math.floor(t);
        const own = (n) => noise(n * 7.31 + lie * 53, 17);
        return 0.9 * mix(own(i), own(i + 1), smooth((t - i - 0.84) / 0.16)); // and one ends in a step, not a slope
    };
    const solid = (px, py) => {
        const rough = shape.broken ? 0.3 * bed(px, py) + 0.16 * noise(px * 0.55 + lie * 37, py * 0.5) : (shape.slim ?? 1) * (0.8 * bed(px, py) + 0.3 * noise(px * 0.33 + lie * 71, py * 0.27) + 0.3 * Math.round(1.6 * noise(px * 0.55 + lie * 37, py * 0.5)) + 0.14 * noise(px * 1.25 + lie * 19, py * 1.1)); // it breaks off in blocks
        let in1 = -Infinity;
        let own = 1;
        rock.forEach((outline, i) => { const far = within(outline, px, py); if (far > in1) [in1, own] = [far, i === shape.caught ? 0.3 : 1]; });
        for (const outline of air) in1 = Math.min(in1, -within(outline, px, py) - 0.12);
        // However rough it is, the way itself is open: the plane's own room, at every height sung there.
        const way = top !== null ? top + Math.max(0, Math.abs(px - x) - 2.7) * 1.4 - py - 0.12 * (1 + noise(px * 0.8 + lie * 11, 3)) : Math.hypot(px - x, py - Math.min(high - 2.4, Math.max(low, py))) - 2.35 - 0.2 * noise(px * 0.9 + lie * 11, py * 0.8);
        return Math.min(way, in1 + rough * (in1 > -4 ? own : 0));
    };
    const crown = Math.max(...rock.flat().map(([, v]) => v));
    /** Which of its masses a place belongs to. */
    const massAt = (px, py) => rock.reduce((best, outline, i) => { const far = within(outline, px, py); return far > best[1] ? [i, far] : best; }, [0, -Infinity])[0];
    const middles = rock.map((outline) => [0, 1].map((k) => outline.reduce((sum, p) => sum + p[k], 0) / outline.length));
    const caughtAt = (px, py) => within(rock[shape.caught], px, py);
    return { shape, solid, massAt, caughtAt, middles, bed, fitX, fitY, top: crown + 1, over: top, bush: fitY(top === null ? 15 : 1.5), from: x - (flip ? right : left) - 3.4, to: x + (flip ? left : right) + 3.4 };
}

/**
 * Built, into its own sheet of triangles (passages.js, `patch` and `shrub`): `at` as `formationAt` gives it, its face at `z`, `wallsAt(y)` where the two walls' faces are at a height, `ground(x)` the land there.
 * What's painted knows by `aExtra.x` how far a place is from its edge, for it to come and go from there inward (build.js).
 */
export function buildFormation({ at, z, floor, noise, lie, roll, wallsAt, ground, fine, patch, shrub, sheet, codes: [ROCK, RIB] }) {
    const { solid, massAt, caughtAt, middles, bed, shape, fitX, fitY, top, from, to } = at;
    const CELL = fine ? 0.44 : 0.56;
    const DEEP = 3.4; // how thick it's seen to be, inside its opening
    const EDGE = 0.3; // how far from its edge its edge counts as, and all the inside of its opening: as it goes the two go together, or a slit of light opens between them
    const [nx, ny] = [Math.ceil((to - from) / CELL), Math.ceil((top - floor + 2.4) / CELL)];
    const field = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: ny + 1 }, (_, j) => solid(from + i * CELL, floor - 2.4 + j * CELL)));
    // A chip that the roughness leaves by itself hangs in the air: only what's joined to a great piece is rock.
    const seen = field.map((column) => column.map(() => false));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
        if (seen[i][j] || field[i][j] <= 0) continue;
        const piece = [[i, j]];
        seen[i][j] = true;
        for (let k = 0; k < piece.length; k++) {
            const [a, b] = piece[k];
            for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (field[c]?.[d] > 0 && !seen[c][d]) { seen[c][d] = true; piece.push([c, d]); }
        }
        if (piece.length < 60) for (const [a, b] of piece) field[a][b] = -0.05;
    }
    // And a pinhole that it leaves in the rock is filled: only the great openings are air.
    const open = field.map((column) => column.map(() => false));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
        if (open[i][j] || field[i][j] > 0) continue;
        const hole = [[i, j]];
        open[i][j] = true;
        for (let k = 0; k < hole.length; k++) {
            const [a, b] = hole[k];
            for (let c = a - 1; c <= a + 1; c++) for (let d = b - 1; d <= b + 1; d++) if (field[c]?.[d] <= 0 && !open[c][d]) { open[c][d] = true; hole.push([c, d]); }
        }
        if (hole.length < 30 && hole.every(([c, d]) => c > 0 && d > 0 && c < nx && d < ny)) for (const [a, b] of hole) field[a][b] = 0.3;
    }
    const inAt = (px, py) => {
        const [a, b] = [Math.min(nx - 0.001, Math.max(0, (px - from) / CELL)), Math.min(ny - 0.001, Math.max(0, (py - floor + 2.4) / CELL))];
        const [i, j] = [Math.floor(a), Math.floor(b)];
        return mix(mix(field[i][j], field[i + 1][j], a - i), mix(field[i][j + 1], field[i + 1][j + 1], a - i), b - j);
    };
    /** How far its face stands toward you: rounded back at its edges as wind and water leave stone, each bed a step of its own, split down its joints, swelling where it leaves a wall and where it stands. */
    const swell = (px, py) => {
        const f = Math.max(0, inAt(px, py));
        const [a, b] = wallsAt(py);
        const wall = smooth((a + 2.6 - px) / 3.2) + smooth((px - b + 2.6) / 3.2);
        const round = 1 - Math.min(1, f / 1.5);
        const joint = Math.abs(noise(px * 0.24 + py * 0.03 + lie * 41, py * 0.02 + 5));
        const stands = 1.5 * smooth(1 - (py - floor) / 4.5) + 2.2 * wall;
        if (shape.broken) {
            // Split, not worn: two or three flat faces that meet in an edge, and its beds only a line along them.
            const i = massAt(px, py);
            const [dx, dy] = [px - middles[i][0], py - Math.max(floor, middles[i][1])];
            const lean = (n) => noise(i * 9.7 + n * 4.3 + lie * 61, 23);
            const faces = [1.9 + (0.45 + 0.2 * lean(1)) * dx + 0.12 * dy, 2 - (0.4 + 0.2 * lean(2)) * dx - 0.2 * dy, 2.1 - 0.55 * dy + 0.15 * lean(3) * dx];
            return Math.max(-0.4, Math.min(f * 2.4, ...faces)) + 0.25 * bed(px, py) + (i < 2 ? stands : 0.9 + 0.8 * lean(4));
        }
        if (massAt(px, py) === shape.caught) { // a great block, split square: three faces and the edges between them
            const [dx, dy] = [px - middles[shape.caught][0], py - middles[shape.caught][1]];
            return Math.min(Math.max(0, caughtAt(px, py)) * 2.6, 2.7 + 0.5 * dx - 0.15 * dy, 2.5 - 0.3 * dx + 0.4 * dy, 2.9 - 0.12 * dx - 0.55 * dy) + 0.7;
        }
        return 1.7 * Math.sqrt(Math.max(0, 1 - round * round)) + 1.25 * bed(px, py) + stands + 0.8 * noise(px * 0.21 + lie * 17, py * 0.06) - (shape.caught === undefined ? 0.7 : 0) * (1 - smooth(joint / 0.16)) * smooth(f / 1.4);
    };
    const corner = (px, py) => {
        const e = shape.broken || (shape.caught !== undefined && massAt(px, py) === shape.caught) ? 0.24 : 0.55; // over more than one cell: a step smaller than that would catch the light as a patch of its own
        const [dx, dy] = [(swell(px + e, py) - swell(px - e, py)) / (2 * e), (swell(px, py + e) - swell(px, py - e)) / (2 * e)];
        const l = Math.hypot(dx, dy, 1);
        return [px, py, z + swell(px, py), -dx / l, -dy / l, 1 / l, Math.max(EDGE, inAt(px, py)), shape.caught !== undefined && massAt(px, py) === shape.caught ? 19 : 9];
    };
    const [jx, jy, lean] = shape.joint ? [fitX(shape.joint[0]), fitY(shape.joint[1]), shape.joint[2]] : [from - 99, top, 0];
    const split = Math.hypot(1, lean);
    const paint = ([px, py]) => { // how far into the wall (there it is the wall), and how far beside its crack and along it
        const [a, b] = wallsAt(py);
        const [du, dv] = [px - jx, py - jy];
        return [smooth(Math.max(a - px, px - b) / 1.6 - 0.35), (du - lean * dv) / split, (dv + lean * du) / split];
    };
    const put = (corners, faces) => patch(sheet, corners, corners.map(paint), ROCK, RIB, faces);
    // Its face: every cell of the plane that's rock, cut off where the rock ends; and back from there, the thickness of it.
    const made = new Map();
    const kept = (px, py) => { const key = `${px.toFixed(3)},${py.toFixed(3)}`; if (!made.has(key)) made.set(key, corner(px, py)); return made.get(key); };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const ring = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => ({ x: from + a * CELL, y: floor - 2.4 + b * CELL, f: field[a][b] }));
        if (ring.every(({ f }) => f <= 0)) continue;
        const [walls] = [wallsAt(ring[0].y)];
        if (ring.every((p) => p.x < walls[0] - 1.8 || p.x > walls[1] + 1.8)) continue; // well inside a wall
        const [shown, edge] = [[], []];
        ring.forEach((p, k) => {
            const q = ring[(k + 1) % 4];
            if (p.f > 0) shown.push([p.x, p.y]);
            if (p.f > 0 !== q.f > 0) { const t = p.f / (p.f - q.f); const cut = [mix(p.x, q.x, t), mix(p.y, q.y, t)]; shown.push(cut); edge.push(cut); }
        });
        const corners = shown.map(([a, b]) => kept(a, b));
        for (let k = 1; k + 1 < corners.length; k += 2) put([corners[0], corners[k], corners[k + 1], corners[Math.min(k + 2, corners.length - 1)]], [0, 0, 1]);
        for (let k = 0; k + 1 < edge.length; k += 2) {
            const [a, b] = [edge[k], edge[k + 1]];
            // Each place has its own way out, the same for both pieces that meet there: no light between them.
            const back = ([px, py], deep, out) => {
                const e = 0.3;
                const [gx, gy] = [inAt(px + e, py) - inAt(px - e, py), inAt(px, py + e) - inAt(px, py - e)];
                const l = Math.hypot(gx, gy) || 1;
                return [px - (gx / l) * out, py - (gy / l) * out, z + swell(px, py) - deep, -gx / l, -gy / l, 0.25, EDGE, 9];
            };
            // Worn hollow: it closes in a little on its way through, then opens.
            put([back(a, 0, 0), back(b, 0, 0), back(b, DEEP * 0.4, 0.16), back(a, DEEP * 0.4, 0.16)]);
            put([back(a, DEEP * 0.4, 0.16), back(b, DEEP * 0.4, 0.16), back(b, DEEP, -0.2), back(a, DEEP, -0.2)]);
        }
    }
    /** What fell from it: a block with flat broken faces, leaning as it settled, a corner of it gone. */
    const block = (px, py, pz, size) => {
        const [turn, tip, tall] = [roll() * 3, (roll() - 0.5) * 0.5, 0.6 + 0.35 * roll()];
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const spot = (x, y, z1) => { const [a, b] = [x * Math.cos(tip) - y * Math.sin(tip), x * Math.sin(tip) + y * Math.cos(tip)]; return [px + (a * c - z1 * s) * size, py + b * size * tall, pz + (a * s + z1 * c) * size]; };
        const ring = [[-1, -1], [0.35, -1], [1, -0.35], [1, 1], [-1, 1]].map(([x, z1]) => [x * (1 + 0.24 * (roll() - 0.5)), z1 * (0.85 + 0.24 * (roll() - 0.5)), 0.72 + 0.2 * roll(), 0.85 + 0.3 * roll()]);
        const foot = ring.map(([x, z1]) => spot(x * 1.12, -0.7, z1 * 1.12));
        const head = ring.map(([x, z1, in1, h]) => spot(x * in1, h, z1 * in1));
        const flat = (...points) => {
            const [a, b, d] = points;
            const [u, v] = [b, d].map((p) => p.map((n, k) => n - a[k]));
            const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const l = Math.hypot(...n) || 1;
            put([...points, ...Array(4 - points.length).fill(points.at(-1))].map((p) => [...p, ...n.map((k) => k / l), 1.2, 9]));
        };
        ring.forEach((_, i) => { const k = (i + 1) % ring.length; flat(foot[k], foot[i], head[i], head[k]); });
        flat(head[2], head[1], head[0]);
        flat(head[3], head[2], head[0], head[4]);
    };
    for (const [u, size] of shape.blocks) { const px = fitX(u); block(px, ground(px) + 0.1, z + 2.5 + roll() * 1.3, size * (0.85 + 0.3 * roll())); }
    const crest = (px, a, b) => { let [lo, hi] = [a, b]; for (let i = 0; i < 40; i++) { const m = mix(lo, hi, i / 40); if (solid(px, m) <= 0) return m; } return hi; };
    for (const [u, size] of shape.sill ?? []) { const px = fitX(u); const y = crest(px, fitY(1.9), fitY(9)); block(px, y - 0.05, z + 0.9, size); }
    for (const [u, size] of shape.grows) { const px = fitX(u); shrub(sheet, [px, crest(px, at.bush, top) - 0.4, z + 0.5], size * (0.9 + 0.4 * roll()), roll, noise); }
    for (const [u, size] of shape.low) { const px = fitX(u); shrub(sheet, [px, ground(px) + 0.05, z + 4.4 + roll()], size * (0.9 + 0.4 * roll()), roll, noise); }
}

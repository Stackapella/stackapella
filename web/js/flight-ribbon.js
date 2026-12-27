// The streamer behind Fly the Song's paper airplane, as a real ribbon (docs/kite-game-plan.md, "The plane"): it keeps its length, the air carries
// it, and the plane tows it, so every move runs down it and is still going at its end after the plane has settled. In a drop it is above the
// plane: it goes round the wings, as the camera sees them, in one easy curve on one side, and never over them.
//
//   const ribbon = flightRibbon(links, { every });       links: its own points, each { p: { x, y, z }, out }; `every`, how many a link counts for
//   ribbon.step({ foot, wings, eye, side, firm, room, pull, life, whip, time, dt })
//       foot: where it's tied; wings: { turn, high }, their roll and how high over the foot their nose shows; eye: the camera's place;
//       side: the way it would rather go round, 1 or -1, `firm` when a friend's wings are on the other; `room`: how far the picture goes on that way, in world units at the wings; pull: 0 to 1, drawn straight by speed; `life`: 0 with no voice, when it sinks a little and is quiet, to 1; whip: how fast the plane is rolling
//       `stream`: 0 to 1 and a little over, blown out long to `side`, level, as it's seen: at the end of a line that's held (flight-world/line-lights.js)
//       `weight`: how much heavier than paper what it carries makes it, 0 for nothing
//   ribbon.rest({ foot, wings, eye, side, bend })        still, for reduced motion: hung straight behind, `bend(back)` the way's own curve
//   ribbon.reset()
//   ribbon.size = 1.25                                  how much larger it's drawn, with the plane that tows it: all of the above in world units still, and it's the same ribbon, only nearer
//
// Pure, no three.js.

const LINK = 0.115; // between two of its points
const WIND = 4.6; // what a flight's air goes by at, world units a second, when the plane itself isn't moving on (over the grass)
const HANG = 1.15; // how fast it would sink on its own
const CARRY = 9; // how soon a point goes with the air: under this it has weight, and swings on
const [WIDE, HIGH, DIP] = [1.25, 0.62, 0.42]; // the curve it takes round the wings: how far out (their tips are at 0.77), half as high at the least, and under them first
const TOP = Math.PI * 0.92; // round as far as over them, never down the other side
const EASE = 0.5; // how far a corner is eased out at each pass
const PASSES = 7;
const WAKE = 0.4; // how much of the plane's own climb the air behind it goes along with: with none, a leap leaves the ribbon hanging under it like a pole
const ROUND = 0.45; // the tightest it's ever seen to turn: a fast drop would fold it into a V where it points at the eye
const BLOWN = 9; // and what blows it out to its side, where it streams
const HAND = 1.6; // links on either side that a drawn point is eased over
const SOON = 22; // how soon what's drawn is where it's towed: a point thrown from one side to the other is seen going there
const SNAKE = 5.2; // and seen upright it winds from side to side, wider toward its end: a straight red line is a pole again

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function flightRibbon(shown, { every = 1 } = {}) {
    const n = shown.length;
    const links = shown.map(() => ({ p: { x: 0, y: 0, z: 0 }, out: 0 })); // as it's towed; `shown` is that, drawn with one easy hand
    const speeds = links.map(() => ({ x: 0, y: 0, z: 0 }));
    const was = links.map(() => ({ x: 0, y: 0, z: 0 }));
    let ready = false;
    let hand = 1; // the side it's going round, kept to while it does
    let size = 1; // everything in here is in units of this
    const own = ({ x, y, z }) => ({ x: x / size, y: y / size, z: z / size });
    const ours = (wings) => ({ turn: wings.turn, high: wings.high / size });

    let heavy = 1; // what's worn on it draws it down (flight-bangles.js)
    const straight = (foot, step, bend = () => 0) => links.forEach(({ p }, i) => {
        const [back, k] = [i * step, i / (n - 1)];
        p.x = foot.x + bend(back);
        p.y = foot.y - back * ((HANG * heavy) / WIND) * (0.6 + 0.4 * k);
        p.z = foot.z + back;
    });

    /** Every point as far from the one before it as it was made, the first one tied. Towed, a point only turns to follow; `whole`, what's behind it goes along, so it can't fold. */
    function tie(foot, step, whole = false) {
        Object.assign(links[0].p, { x: foot.x, y: foot.y, z: foot.z });
        let [sx, sy, sz] = [0, 0, 0];
        for (let i = 1; i < n; i++) {
            const [a, b] = [links[i - 1].p, links[i].p];
            const [x, y, z] = [b.x + sx - a.x, b.y + sy - a.y, b.z + sz - a.z];
            const k = step / (Math.hypot(x, y, z) || 1);
            const [tx, ty, tz] = [a.x + x * k, a.y + y * k, a.z + z * k];
            if (whole) [sx, sy, sz] = [tx - b.x, ty - b.y, tz - b.z];
            [b.x, b.y, b.z] = [tx, ty, tz];
        }
    }

    /**
     * Round the wings: what the camera sees them in is an oval, tied to at its foot. A point seen inside it is brought to its edge, each a little
     * further round than the one before, so it's always one curve on one side. `out` is how far to the side a point has had to go.
     */
    function clear({ foot, wings, eye }) {
        const high = Math.max(HIGH, wings.high * 0.5 + 0.16);
        const [cos, sin] = [Math.cos(wings.turn), Math.sin(wings.turn)];
        const reach = Math.max(1, eye.z - foot.z);
        let round = 0; // how far round the oval, from its foot
        let met = false;
        for (let i = 1; i < n; i++) {
            const { p } = links[i];
            links[i].out = 0;
            // Where it's seen, at the wings' own distance: further behind the plane is nearer the camera, and looks further from the middle.
            const size = reach / Math.max(1, eye.z - p.z);
            const [sx, sy] = [eye.x + (p.x - eye.x) * size - foot.x, eye.y + (p.y - eye.y) * size - foot.y];
            const [u, v] = [(sx * cos + sy * sin) * hand, -sx * sin + sy * cos - 0.02]; // over the wings' own line, a touch over the foot
            const a = u / WIDE;
            const b = (v + DIP * Math.min(1, Math.abs(a)) - high) / high;
            const own = Math.atan2(a, -b); // from its foot, positive on the side it goes
            const out = a * a + b * b;
            if (out >= 1) {
                if (out < 2.5 && own > round) round = Math.min(own, TOP); // free of it, and this far round
                continue;
            }
            const most = round + (LINK * every * size) / Math.min(WIDE, high) * 0.8;
            round = own < 0 || own > most ? most : Math.max(round, own);
            round = Math.min(round, TOP);
            const [tu, tv] = [Math.sin(round) * WIDE * hand, high - Math.cos(round) * high + 0.02 - DIP * Math.sin(round)];
            const [tx, ty] = [tu * cos - tv * sin, tu * sin + tv * cos];
            p.x = eye.x + (foot.x + tx - eye.x) / size;
            p.y = eye.y + (foot.y + ty - eye.y) / size;
            links[i].out = Math.abs(tu);
            met ||= round > 0.15;
        }
        return met;
    }

    /** No corners: every point part of the way to the middle of its two neighbors. */
    function ease(amount) {
        for (let i = 1; i < n - 1; i++) for (const axis of ['x', 'y', 'z']) links[i].p[axis] += ((links[i - 1].p[axis] + links[i + 1].p[axis]) / 2 - links[i].p[axis]) * amount;
        const [a, b, c] = [links[n - 3].p, links[n - 2].p, links[n - 1].p];
        for (const axis of ['x', 'y', 'z']) c[axis] += (2 * b[axis] - a[axis] - c[axis]) * amount * 0.5; // its end goes the way it was going
    }

    /**
     * As it's seen, it never turns tighter than ROUND: a point that would is swung round the one before it, and what's behind goes along. It's
     * kept, so the next moment starts from it and a fold can't begin. Where it points at the eye it's seen short, and turns that much less.
     */
    function supple({ foot, eye }) {
        const reach = Math.max(1, eye.z - foot.z);
        let way = null; // the way it's seen to go, an angle
        let turned = 0; // how far what's behind has been swung
        let [px, py] = [links[0].p.x, links[0].p.y]; // the last point as it was
        for (let i = 1; i < n; i++) {
            const { p } = links[i];
            const { p: q } = links[i - 1];
            const [dx, dy] = [p.x - px, p.y - py];
            [px, py] = [p.x, p.y];
            let [x, y] = [dx * Math.cos(turned) - dy * Math.sin(turned), dx * Math.sin(turned) + dy * Math.cos(turned)];
            // Seen, a step toward the eye also goes out from the middle of the picture.
            const near = (p.z - q.z) / Math.max(1, eye.z - p.z);
            const [ax, ay] = [(q.x - eye.x) * near, (q.y - eye.y) * near];
            const [sx, sy] = [x + ax, y + ay];
            const long = Math.hypot(sx, sy);
            const to = Math.atan2(sy, sx);
            if (way === null) {
                if (long > 0.02) way = to;
            } else {
                const off = Math.atan2(Math.sin(to - way), Math.cos(to - way));
                const most = (long * reach) / Math.max(1, eye.z - p.z) / ROUND;
                const held = clamp(off, -most, most);
                if (held !== off) {
                    const swing = held - off;
                    [x, y] = [sx * Math.cos(swing) - sy * Math.sin(swing) - ax, sx * Math.sin(swing) + sy * Math.cos(swing) - ay];
                    turned += swing;
                }
                way += held;
            }
            p.x = q.x + x;
            p.y = q.y + y;
        }
    }

    function settle(at, step) {
        let met = false;
        for (let pass = 0; pass < PASSES; pass++) {
            ease(EASE);
            if (pass === PASSES - 1) supple(at);
            tie(at.foot, step, true);
            met = clear(at) || met;
        }
        return met;
    }

    // Each drawn point is the middle of its neighbors as they're seen, those past an end mirrored through it, so it stays tied and keeps its length.
    const spread = Math.ceil(HAND / every * 2.2);
    const weights = Array.from({ length: spread * 2 + 1 }, (_, k) => Math.exp(-(((k - spread) * every) ** 2) / (2 * HAND * HAND)));
    const total = weights.reduce((a, b) => a + b, 0);
    const offs = shown.map(() => ({ x: 0, y: 0 }));
    let drawn = false;
    function draw({ foot, eye }, dt) {
        const reach = Math.max(1, eye.z - foot.z);
        const seen = links.map(({ p }) => {
            const size = reach / Math.max(1, eye.z - p.z);
            return [(p.x - eye.x) * size + eye.x - foot.x, (p.y - eye.y) * size + eye.y - foot.y];
        });
        const soon = drawn && dt > 0 ? 1 - Math.exp(-dt * SOON) : 1;
        for (let i = 0; i < n; i++) {
            let [x, y] = [0, 0];
            for (let k = -spread; k <= spread; k++) {
                const j = i + k;
                const w = weights[k + spread] / total;
                const [a, b] = j < 0 ? seen[-j].map((v) => -v) : j < n ? seen[j] : [0, 1].map((e) => 2 * seen[n - 1][e] - seen[2 * n - 2 - j][e]);
                x += a * w;
                y += b * w;
            }
            offs[i].x += (x - offs[i].x) * soon;
            offs[i].y += (y - offs[i].y) * soon;
            const { z } = links[i].p;
            const near = reach / Math.max(1, eye.z - z);
            Object.assign(shown[i].p, { x: (eye.x + (offs[i].x + foot.x - eye.x) / near) * size, y: (eye.y + (offs[i].y + foot.y - eye.y) / near) * size, z: z * size });
            shown[i].out = links[i].out * size;
        }
        drawn = true;
    }

    return {
        step({ foot, wings, eye, side = 1, firm = false, room = Infinity, pull = 0, life = 1, whip = 0, weight = 0, stream = 0, time, dt }) {
            heavy = 1 + weight;
            const step = LINK * every * (1 + 0.35 * pull);
            [foot, eye, wings, room] = [own(foot), own(eye), ours(wings), room / size];
            const at = { foot, wings, eye };
            if (!ready) {
                straight(foot, step);
                if (firm) hand = side;
                speeds.forEach((v) => Object.assign(v, { x: 0, y: 0, z: 0 }));
                ready = true;
            }
            if (!(dt > 0)) return draw(at, 0);
            const from = { ...links[0].p };
            const going = clamp((from.z - foot.z) / dt, 0, 30); // how fast the plane goes on
            const carried = 1 - Math.exp(-dt * CARRY);
            const rising = clamp((foot.y - from.y) / dt, 0, 16) * WAKE;
            const end = links[n - 1].p;
            const upright = clamp((Math.abs(end.y - from.y) / (step * (n - 1)) - 0.2) / 0.4, 0, 1);
            // High over the eye it would only be seen end on, under the wings: the wind takes it out to its side there, or in from the picture's edge.
            const cross = side * clamp((room - 1.3) / 1.4, -0.4, 1) * clamp(((foot.y - eye.y) / Math.max(1, eye.z - foot.z)) * WIND - HANG + 0.6, 0, 1.2) * 3.4;
            for (let i = 1; i < n; i++) {
                const { p } = links[i];
                const v = speeds[i];
                const k = i / (n - 1);
                Object.assign(was[i], { x: p.x, y: p.y, z: p.z });
                // The air it's in: still, but for the eddies behind the plane, which run down it, wider toward its end, and never twice alike.
                const loose = k * (1 - 0.4 * pull) * (0.3 + 0.7 * life);
                const [a, b] = [time * 5.2 - i * every * 0.42, time * 3.1 - i * every * 0.27];
                const air = {
                    x: (Math.sin(a) * 0.75 + Math.sin(b + 1) * 0.55) * loose * 1.7 + Math.sin(time * 6.4 - i * every * 0.36) * SNAKE * (0.25 + 0.75 * life) * upright * Math.min(1, k * 1.8) + cross * k - whip * 0.3 * (1 - k),
                    y: (Math.cos(a * 0.83) * 0.5 + Math.sin(b * 1.3) * 0.4) * loose * 1.1 - HANG * heavy * (1 - 0.6 * pull) * (1.5 - 0.5 * life) + rising * (1 - 0.5 * k),
                    z: Math.max(0, WIND - going) * (1 - 0.8 * Math.min(1, stream)),
                };
                if (stream) {
                    const calm = 1 - 0.65 * Math.min(1, stream);
                    air.x = air.x * calm + side * BLOWN * stream;
                    air.y = air.y * calm + 0.5 * stream;
                }
                for (const axis of ['x', 'y', 'z']) {
                    v[axis] += (air[axis] - v[axis]) * carried;
                    p[axis] += v[axis] * dt;
                }
            }
            tie(foot, step);
            // How fast each really went, towed: what it swings on with. What the wings pushed aside doesn't count, or it would fly off them.
            for (let i = 1; i < n; i++) for (const axis of ['x', 'y', 'z']) speeds[i][axis] = clamp((links[i].p[axis] - was[i][axis]) / dt, -14, 14) * 0.9;
            // Free of the wings, it would go round on the side it's already on; hanging straight, on the way's.
            if (!settle(at, step)) {
                const lies = links[n >> 1].p.x - foot.x;
                hand = Math.abs(lies) > (firm && lies * side < 0 ? 0.6 : 0.12) ? Math.sign(lies) : side;
            }
            draw(at, dt);
        },
        rest({ foot, wings, eye, side = 1, weight = 0, bend }) {
            heavy = 1 + weight;
            hand = side;
            [foot, eye, wings] = [own(foot), own(eye), ours(wings)];
            straight(foot, LINK * every, (back) => bend(back * size) / size);
            settle({ foot, wings, eye }, LINK * every);
            drawn = false;
            draw({ foot, eye }, 0);
        },
        /** Another size keeps the shape it's in, from where it's tied. */
        set size(to) {
            if (to === size) return;
            const { x, y, z } = links[0].p;
            const moved = size / to - 1;
            for (const { p } of links) [p.x, p.y, p.z] = [p.x + x * moved, p.y + y * moved, p.z + z * moved];
            size = to;
        },
        reset() {
            ready = drawn = false;
        },
    };
}

// Two voices in harmony, as Fly the Song draws it: the two planes' streamers come together under the lower plane and wind round each other
// from there down (docs/fly-replay-plan.md, "Singing freely"). Everything is laid out as the camera sees it, so neither ever lies over a wing:
// each hangs from its own plane, reaches the place where they meet, below both, and goes on down round one line they share. Nothing here asks
// which plane is the higher, so they change places without a jump.
//
//   const twine = flightTwine({ still });
//   twine.step({ feet, eye, on, dt })          each frame, once both have flown: where the two are tied, the camera's place, and how much they
//                                              sing in harmony, 0 to 1
//   twine.size = 1.25                          how much larger the streamers are drawn, and so this
//   twine.on                                   how much they are wound now, 0 to 1: it comes and goes softly
//   twine.weave(which)                         for a plane's trail: `(k, p, moved) => under`, moves `p`, [x, y, z] at `k` of the way down its
//                                              streamer (`moved`, the voice's own wave in it) to where it's wound, and gives how far it is under the other there, 0 to 1
//
// Pure, no three.js.

const [COMES, GOES] = [7, 4]; // how soon they find each other and let go, a spring's second
const UNDER = 0.55; // how far below the lower plane they meet
const LONG = 2; // how much of them is wound
const TURNS = 4.6; // radians a unit down
const SPINS = 1.7; // and a second: the turns run slowly down them
const ROUND = 0.2; // how far each goes to a side
const WIDTH = 0.19; // of a streamer, near enough
const FAR = [7, 8.5]; // so far apart in height they begin to let go, and have: past that it would be a line across the picture

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

export function flightTwine({ still = false } = {}) {
    const feet = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
    const meet = { x: 0, y: 0 };
    const lag = { x: 0, y: 0 }; // where the line's end still is: it follows, as anything towed does
    const wound = { x: 0, v: 0 };
    let [eye, reach, time, begun] = [{ x: 0, y: 0, z: 1 }, 1, 0, false];
    let much = 0;
    let size = 1; // everything in here is in units of this

    /** The line they share, `s` down from where they meet: a gentle bend, and its end a little behind each move. */
    function line(s) {
        const u = s / LONG;
        return [
            meet.x + clamp(lag.x, -0.8, 0.8) * u * u + (still ? 0 : 0.13 * u * Math.sin(time * 1.6 - s * 1.4)),
            meet.y - s + clamp(lag.y, -0.5, 0.45) * LONG * u * u * 0.8,
        ];
    }

    const twine = {
        on: 0,
        step({ feet: tied, eye: from, on, dt }) {
            eye = { x: from.x / size, y: from.y / size, z: from.z / size };
            const z = (tied[0].z + tied[1].z) / 2 / size;
            reach = Math.max(1, eye.z - z);
            tied.forEach((foot, i) => {
                const near = reach / Math.max(1, eye.z - foot.z / size);
                feet[i].x = eye.x + (foot.x / size - eye.x) * near;
                feet[i].y = eye.y + (foot.y / size - eye.y) * near;
            });
            const [a, b] = feet;
            const gap = a.y - b.y;
            meet.y = (a.y + b.y - Math.hypot(gap, 0.3)) / 2 - UNDER;
            meet.x = (a.x + b.x) / 2 + (a.x - b.x) * 0.14 * Math.tanh(gap); // nearer the higher one's fall, clear of the other's wing
            const n = Math.max(1, Math.ceil(dt * 120));
            for (let i = 0; i < n && dt > 0; i++) {
                const omega = on > wound.x ? COMES : GOES;
                wound.v += ((on - wound.x) * omega * omega - 2 * omega * wound.v) * (dt / n);
                wound.x += wound.v * (dt / n);
            }
            if (still) wound.x = on;
            time += dt;
            // What it's behind by goes out of it: the place itself moves on.
            if (begun) {
                const kept = Math.exp(-dt * 4.5);
                lag.x = (lag.x + begun.x - meet.x) * kept;
                lag.y = (lag.y + begun.y - meet.y) * kept;
            }
            begun = { x: meet.x, y: meet.y };
            much = smooth(wound.x) * smooth((FAR[1] - Math.abs(gap) * size) / (FAR[1] - FAR[0]));
            twine.on = much;
        },
        weave: (which) => (k, p, [mx, my] = [0, 0]) => {
            if (much < 0.005) return 0;
            const foot = feet[which];
            const down = Math.hypot(foot.x - meet.x, foot.y - meet.y) * 1.05;
            const at = k * (down + LONG);
            const s = Math.max(0, at - down);
            const turn = s * TURNS - (still ? 0 : time * SPINS) + which * Math.PI;
            const wide = ROUND * (0.3 + 0.7 * smooth(s / 0.5));
            let [x, y] = line(s);
            const [nx, ny] = line(s + 0.05);
            const long = Math.hypot(nx - x, ny - y) || 1;
            const across = Math.cos(turn) * wide;
            [x, y] = [x - ((ny - y) / long) * across, y + ((nx - x) / long) * across];
            if (at < down) {
                // From its plane straight down, and into the line from over it.
                const t = at / down;
                const v = 1 - t;
                const lead = Math.max(0.2, (foot.y - meet.y) * 0.45);
                const [a, b, c, d] = [v * v * v, 3 * v * v * t, 3 * v * t * t, t * t * t];
                const bow = still ? 0 : 0.05 * Math.min(2, down) * Math.sin(Math.PI * t) * Math.sin(time * 2 - t * 4 + which);
                const end = y;
                y = a * foot.y + b * (foot.y - lead) + c * (y + Math.min(lead, 0.5)) + d * y;
                // Over to the line only at the last, however far it hangs: past the other's wing tip, not across it.
                const over = Math.min(1, (y - end) / Math.min(1.1, Math.max(0.01, foot.y - end)));
                x += (foot.x - x) * smooth(over) + bow;
            }
            // The voice's own wave, all of it in the open and a little of it in the turns.
            const own = at < down ? 0.8 * Math.sin(Math.PI * Math.min(0.5, at / down)) * (1 - 0.7 * smooth((at / down) * 1.6 - 0.6)) : 0.24;
            [x, y] = [x + (mx * own) / size, y + (my * own) / size];
            const near = reach / Math.max(1, eye.z - p[2] / size);
            p[0] += ((eye.x + (x - eye.x) / near) * size - p[0]) * much;
            p[1] += ((eye.y + (y - eye.y) / near) * size - p[1]) * much;
            return Math.sin(turn) < 0 && s > 0.05 ? much * smooth((WIDTH * 1.5 - Math.abs(Math.cos(turn)) * 2 * wide) / (WIDTH * 0.5)) : 0;
        },
        set size(to) {
            if (to !== size) begun = false;
            size = to;
        },
        reset() {
            Object.assign(wound, { x: 0, v: 0 });
            Object.assign(lag, { x: 0, y: 0 });
            begun = false;
            much = twine.on = 0;
        },
    };
    return twine;
}

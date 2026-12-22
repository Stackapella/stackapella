// The life in Fly the Song's paper airplane (docs/kite-game-plan.md, "The plane"; Hillel, 2026-12-22: "give a bit more 'life' to the plane"): how
// a folded sheet sits on real air. Its shape, paper and size stay as they are, and so does its place: its height is the pitch that's sung, so
// everything here is in its attitude and in the flex of its wings.
//
// It noses toward the next note and into every move, goes a little past and settles; its wings give under a climb and ease at the top; each tip
// makes small corrections of its own; a caught ring lifts it, a wobble in the voice flutters it, a long note rocks it slowly, and when the voice
// stops it tips from side to side like a leaf. On the grass the wind gets under one wing, then the other. Nothing of it repeats: the air is rolled
// as it goes. Pure, no three.js; with reduced motion the plane only banks and noses, as steadily as before.
//
//   const air = flightAir({ still, roll })                      `roll()` a number from 0 to 1, the flight's own dice
//   air.step({ speed, lead, next, voice, wanted, held, shake, turn, rest, dt })
//   air.nose, .lean, .swing                                     where its nose, wings and tail want to be, in radians: the plane goes there with `give`
//   air.left, .right                                            how far each wing's tip is lifted, in the plane's own units
//   air.breeze                                                  the wind at its edge on the grass, -1 to 1, the side it's on
//   air.caught()                                                through a ring

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** A spring that goes a little past and settles (`damp` under 1), in steps small enough for a slow phone's frame. */
export function give(s, target, omega, damp, dt) {
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
        s.v += ((target - s.x) * omega * omega - 2 * damp * omega * s.v) * h;
        s.x += s.v * h;
    }
    return s.x;
}
const at = () => ({ x: 0, v: 0 });

/** Air that wanders: a new place to lean every so often, never the same wait or the same way twice, and eased to. */
function wander(roll, [soonest, latest], omega) {
    const s = at();
    let [left, to] = [0, 0];
    return (dt) => {
        left -= dt;
        if (left <= 0) {
            left = soonest + (latest - soonest) * roll();
            const size = 0.35 + 0.65 * roll();
            to = to > 0 ? -size : size; // to the other side, so it never piles up on one
        }
        return give(s, to, omega, 0.8, dt);
    };
}

const FLEX = 0.1; // the most a climb bends the wings, on a half span of 0.55
const MOST = 0.15; // and all of it together
const DROOP = -0.07; // they hang less than they lift: folded paper is stiff that way

export function flightAir({ still = false, roll = Math.random } = {}) {
    const [load, leaf, long] = [at(), at(), at()];
    const tips = [at(), at()];
    const airs = [wander(roll, [0.35, 1.3], 7), wander(roll, [0.4, 1.5], 7)];
    const slow = wander(roll, [1.5, 2.8], 1.9); // the bob of a long glide
    const loll = wander(roll, [1.2, 2.6], 2.4);
    const gust = { wait: 0.6, side: 0, age: 9, long: 1, size: 1 };
    let time = 0;
    let quiet = 0;
    let hand = roll() < 0.5 ? -1 : 1; // which wing goes down into the next move
    let moving = false;
    const now = { nose: 0, lean: 0, swing: 0, left: 0, right: 0, breeze: 0 };
    return Object.assign(now, {
        /**
         * `speed` its own, up; `lead` how far the voice is ahead of it, up; `next` how far the note about to come is, up (0 till it's nearly time);
         * `voice` whether there's one and `wanted` whether there should be; `held` steady on a note; `shake` how much the voice wobbles, 0 to 1;
         * `turn` how the way bends, right positive; `rest` on the grass, 1, to in the air, 0.
         */
        step({ speed = 0, lead = 0, next = 0, voice = false, wanted = false, held = false, shake = 0, turn = 0, rest = 0, dt }) {
            if (still || !dt) return now;
            time += dt;
            quiet = voice || !wanted ? 0 : quiet + dt;
            const flying = 1 - rest;

            // Into each move: the nose goes first, a wing dips, on one side and then the other (into the way's bend where there is one).
            const go = clamp(speed / 14, -1, 1);
            if (!moving && Math.abs(go) > 0.16) {
                moving = true;
                hand = Math.abs(turn) > 0.008 ? Math.sign(turn) : -hand;
            } else if (moving && Math.abs(go) < 0.05) moving = false;
            const dip = moving ? -hand * Math.abs(go) * (go < 0 ? 0.24 : 0.13) : 0; // more in a dive, or only its paper's edge would show

            // The wings: bent up by the pull of a climb, let down as it tops out; each tip with air of its own.
            give(load, clamp(speed / 16, -0.7, 1) * FLEX, 15, 0.38, dt);
            give(leaf, quiet > 0.25 ? 1 : 0, quiet ? 2.4 : 10, 1, dt);
            give(long, held ? 1 : 0, 1.6, 1, dt);
            const air = airs.map((one) => one(dt) * (0.017 + 0.006 * long.x) * flying);
            const flutter = [Math.sin(time * 23), Math.sin(time * 19.3 + 1)].map((s) => s * 0.03 * clamp(shake, 0, 1) * flying);

            // The wind at a wing's edge while it waits: now one, now the other, a lift and a quick tremble, and quiet again.
            gust.age += dt;
            gust.wait -= dt;
            if (gust.wait <= 0) Object.assign(gust, { wait: 1.3 + 2.4 * roll(), side: roll() < 0.35 ? gust.side : 1 - gust.side, age: 0, long: 0.7 + 0.6 * roll(), size: 0.6 + 0.4 * roll() });
            const blown = gust.age < gust.long ? Math.sin((Math.PI * gust.age) / gust.long) ** 2 * gust.size * rest : 0;
            const edge = blown * (0.085 + 0.022 * Math.sin(time * 31));

            tips.forEach((tip, i) => give(tip, load.x + air[i] + flutter[i] + (gust.side === i ? edge : edge * 0.15), 26, 0.6, dt));
            [now.left, now.right] = tips.map((tip) => clamp(tip.x, DROOP, MOST));

            const rock = Math.sin(time * 2.7 + 0.5 * Math.sin(time * 1.1)) * leaf.x;
            now.nose = clamp(speed * 0.045 + lead * 0.09 + next * 0.07, -0.34, 0.5) + slow(dt) * (0.012 + 0.05 * long.x) * flying - 0.16 * leaf.x;
            now.lean = dip + loll(dt) * 0.045 * flying + (now.left - now.right) * -0.9 * flying + rock * 0.24;
            now.swing = Math.cos(time * 2.7) * 0.1 * leaf.x - dip * 0.3;
            now.breeze = (gust.side ? 1 : -1) * blown;
            return now;
        },
        /** Through a ring: the air of it lifts both wings, and lets them down. */
        caught() {
            if (still) return;
            tips.forEach((tip) => (tip.v += 1.5));
        },
    });
}

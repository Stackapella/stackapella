// How flying feels in Fly the Song (docs/kite-game-plan.md, "The camera"; Hillel, 2026-12-22: "there should be some camera movement as the
// plane goes up/down ... make it feel like you're flying with your voice"). The eye goes a part of the way with the plane, a moment after it,
// and the shifted lens (flight-frame.js) takes that back at the plane's own distance: a pitch stays on its line, while everything further off
// slides behind it. So the plane is what flies, the valley opens under a climb and closes round a dive, and the notes hold still.
//
// All of it answers the pitch that's sung, never how loud (voice care). Pure, no three.js; with reduced motion nothing of it moves.
//
//   const feel = flightFeel({ reach, strength, still });
//   feel.step({ height, speed, held, turn, dt });    the plane's height over the frame's middle, and what the singer does
//   feel.eye, feel.wider, feel.bank      the eye's height over its rest, degrees of lens, and the picture's roll
//   feel.air, feel.rise                  the wind it makes, 0 to 1, and which way it streams, in radians

/** How much of it there is, one number: 1 is the one chosen, 0 a still camera. Tried from gentle (0.5) to bold (1.7). */
export const STRENGTH = 1;

const RIDES = 0.24; // how much of the plane's height the eye goes with it, so the horizon moves this much of what the plane does
const PAST = 1.15; // a voice beyond the song's own notes takes the eye no further than this, of the frame's reach
const AFTER = 3; // how soon after the plane: its spring, a second
const [CLIMB, DIVE, HOLD] = [1.4, 2.6, 3]; // degrees of lens: narrower up a leap, wider down one, and slowly wider under a held note
const BANK = 0.8; // the picture's roll into the way's turns
const MOST = 0.045; // and never more, in radians
const AIR = 0.55; // the wind it makes
const BREATH = 0.05; // on a held note, in world units

/** How far the eye ever goes over and under its own rest, in world units: what flies past it is kept clear of all of it (flight-world/passes.js). */
export const eyeReach = (reach, strength = STRENGTH) => (RIDES * PAST * reach + BREATH) * strength;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** One step of a critically damped spring: no overshoot, the same path at any frame rate. */
function spring(s, target, omega, dt) {
    const x = s.x - target;
    const e = Math.exp(-omega * dt);
    const c = s.v + omega * x;
    s.x = target + (x + c * dt) * e;
    s.v = (s.v - omega * c * dt) * e;
    return s.x;
}
const at = (x = 0) => ({ x, v: 0 });

export function flightFeel({ reach, strength = STRENGTH, still = false }) {
    const S = still ? 0 : strength;
    const rides = RIDES * S;
    const [eye, rush, hold, bank, wind, slope] = [at(), at(), at(), at(), at(), at()];
    let time = 0;
    const now = { eye: 0, wider: 0, bank: 0, air: 0, rise: 0 };
    return Object.assign(now, {
        /**
         * `height` the plane's, over the frame's middle; `speed` its own, up; `held` whether the note is held steady; `turn` how the way
         * bends (positive to the right).
         */
        step({ height, speed, held = false, turn = 0, dt }) {
            if (still || !dt) return now;
            time += dt;
            spring(eye, rides * clamp(height, -reach * PAST, reach * PAST), AFTER, dt);
            // How far the plane has got from where the eye thinks it is: large in a leap, gone as the eye arrives.
            const gap = rides ? clamp((height - eye.x / rides) / reach, -1, 1) : 0;
            spring(rush, gap > 0 ? -CLIMB * S * gap : -DIVE * S * gap, 4.5, dt);
            spring(hold, held ? 1 : 0, held ? 1.3 : 2.2, dt);
            spring(bank, clamp(turn * BANK * S, -MOST, MOST), 2.2, dt);
            spring(wind, clamp(Math.abs(speed) / 9, 0, 1), Math.abs(speed) / 9 > wind.x ? 16 : 3.2, dt);
            spring(slope, clamp(speed * 0.12, -0.7, 0.7), 12, dt);
            now.eye = eye.x + Math.sin(time * 0.95) * BREATH * S * hold.x;
            now.wider = rush.x + HOLD * S * hold.x;
            now.bank = bank.x;
            now.air = wind.x * AIR * S;
            now.rise = slope.x;
            return now;
        },
    });
}

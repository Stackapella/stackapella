// How flying feels in Fly the Song (js/flight-camera.js; docs/kite-game-plan.md, "The camera").
import { eyeReach, flightFeel, STRENGTH } from '/js/flight-camera.js';
import { assert, test } from './harness.js';

const REACH = 4.75;
/** A plane flown for `seconds` by `at(t)`, which gives what a step is told; every step's feel is handed to `see`. */
const fly = (options, seconds, at, see = () => {}, dt = 1 / 60) => {
    const feel = flightFeel({ reach: REACH, ...options });
    for (let t = dt; t <= seconds + 1e-9; t += dt) see(feel.step({ height: 0, speed: 0, dt, ...at(t) }), t);
    return feel;
};
const near = (a, b, by, what) => assert(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

test('flight camera: the eye goes a small part of the way with the plane, both ways, and starts within a tenth of a second', () => {
    for (const height of [REACH, -REACH]) {
        const seen = [];
        const feel = fly({}, 6, () => ({ height }), (now, t) => seen.push([t, now.eye]));
        const share = feel.eye / height;
        assert(share > 0.05 && share < 0.35, `the plane stays the biggest thing that moves: ${share}`);
        const soon = seen.find(([t]) => t >= 0.1)[1];
        assert(Math.sign(soon) === Math.sign(height) && Math.abs(soon) > 0.02, `on its way at once: ${soon}`);
        assert(seen.every(([, eye]) => Math.abs(eye) <= Math.abs(feel.eye) + 1e-6), 'and never past where it settles');
    }
});

test('flight camera: it never goes past what the land is told to keep clear, whatever is sung', () => {
    for (const strength of [0.5, STRENGTH, 1.7]) {
        const wild = (t) => ({ height: 30 * Math.sin(t * 1.3), speed: 39 * Math.cos(t * 1.3), held: t % 3 > 1, turn: 0.1 * Math.sin(t) });
        fly({ strength }, 60, wild, (now) => {
            assert(Math.abs(now.eye) <= eyeReach(REACH, strength) + 1e-6, `${strength}: ${now.eye}`);
            assert(Math.abs(now.bank) < 0.05, `no roll past three degrees: ${now.bank}`);
            assert(Math.abs(now.wider) < 6 * strength, `nor much lens: ${now.wider}`);
        });
    }
});

test('flight camera: the same flight at any frame rate', () => {
    const [fast, slow] = [1 / 120, 1 / 30].map((dt) => fly({}, 2, () => ({ height: 3 }), undefined, dt));
    near(fast.eye, slow.eye, 0.01, 'the eye');
    near(fast.wider, slow.wider, 0.1, 'the lens');
});

test('flight camera: a held note opens the view slowly', () => {
    assert(fly({}, 0.3, () => ({ held: true })).wider < 0.5 && fly({}, 4, () => ({ held: true })).wider > 2, 'the lens');
});

test('flight camera: with reduced motion, or no strength, nothing moves', () => {
    for (const options of [{ still: true }, { strength: 0 }]) fly(options, 3, (t) => ({ height: 4 * Math.sin(t), speed: 4, held: t < 1, turn: 0.02 }), (now) => {
        for (const key of ['eye', 'wider', 'bank', 'air']) assert(Math.abs(now[key]) < 1e-12, `${key}: ${now[key]}`);
    });
});

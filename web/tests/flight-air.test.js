// The life in Fly the Song's paper airplane (js/flight-air.js; docs/kite-game-plan.md, "The plane").
import { flightAir, give } from '/js/flight-air.js';
import { assert, test } from './harness.js';

/** The same dice each time, so a test is one flight. */
const dice = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const SUNG = { voice: true, wanted: true };
/** Flies for `seconds`, `at(t)` what each step is told, and gives every step's `{ nose, lean, swing, left, right, breeze }`. */
const fly = (seconds, at, { still = false, seed = 7, dt = 1 / 60 } = {}) => {
    const air = flightAir({ still, roll: dice(seed) });
    const seen = [];
    for (let t = dt; t <= seconds + 1e-9; t += dt) {
        const { nose, lean, swing, left, right, breeze } = air.step({ ...SUNG, ...at(t), dt });
        seen.push({ t, nose, lean, swing, left, right, breeze });
    }
    return seen;
};
const most = (seen, key) => Math.max(...seen.map((now) => Math.abs(now[key])));

test('flight air: up always reads as up, and down as down, whatever the air does', () => {
    for (let seed = 1; seed < 40; seed++) for (const way of [1, -1]) {
        const seen = fly(4, () => ({ speed: way * 8, held: true }), { seed });
        assert(seen.every((now) => now.nose * way > 0.15), `seed ${seed}: the nose goes the way it flies`);
    }
});

test('flight air: the wings bend up in a climb, go a little past, and ease at the top', () => {
    const seen = fly(3, (t) => ({ speed: t < 1 ? 14 : 0 }));
    const both = seen.map((now) => (now.left + now.right) / 2);
    const [early, held, after] = [Math.max(...both.slice(0, 30)), both[59], Math.min(...both.slice(61, 100))];
    assert(early > held && held > 0.05, `past it, then settled: ${early}, ${held}`);
    assert(after < 0.01, `let down at the top: ${after}`);
});

test('flight air: a bit of life, never a flap', () => {
    for (let seed = 1; seed < 20; seed++) {
        const seen = fly(20, (t) => ({ speed: 30 * Math.sin(t * 2) ** 3, lead: 3 * Math.sin(t * 5), next: 3 * Math.cos(t), shake: (t % 4) / 4, turn: 0.02 * Math.sin(t / 3), held: t % 5 > 3, voice: t % 7 < 5 }), { seed });
        for (const key of ['left', 'right']) assert(seen.every((now) => now[key] <= 0.15 && now[key] >= -0.07), `${key} stays paper`);
        assert(most(seen, 'lean') < 0.62 && most(seen, 'nose') < 0.75, 'and never on its side or its tail');
    }
});

test('flight air: gliding on one note, the tips move on their own, slowly, and never the same twice', () => {
    const seen = fly(12, () => ({ held: true }));
    const late = seen.slice(120);
    assert(late.some((now) => Math.abs(now.left - now.right) > 0.01), 'each its own');
    const turns = late.filter((now, i) => i > 1 && (now.left - late[i - 1].left) * (late[i - 1].left - late[i - 2].left) < 0).length / 10;
    assert(turns < 5, `no jitter: ${turns} turns a second`);
    const again = fly(12, () => ({ held: true }), { seed: 11 });
    assert(seen.some((now, i) => Math.abs(now.left - again[i].left) > 0.01), 'another flight, other air');
});

test('flight air: when the voice stops it tips from side to side; in a breath between phrases it is only held', () => {
    const [lost, breath] = [true, false].map((wanted) => fly(4, () => ({ voice: false, wanted })));
    assert(most(lost, 'lean') > 0.18, 'a leaf');
    assert(most(breath, 'lean') < 0.12, 'held by the wind');
});

test('flight air: on the grass only the wind at its edge moves it, and it is quiet in between', () => {
    const seen = fly(20, () => ({ rest: 1, voice: false }));
    assert(most(seen, 'breeze') > 0.5 && most(seen, 'left') > 0.04 && most(seen, 'right') > 0.04, 'one wing, and the other');
    assert(seen.filter((now) => Math.abs(now.breeze) < 0.01).length > seen.length * 0.25, 'and waits');
});

test('flight air: with reduced motion nothing of it moves', () => {
    const seen = fly(4, (t) => ({ speed: 10, lead: 2, next: 2, shake: 1, turn: 0.02, held: t > 2, rest: t < 1 ? 1 : 0, voice: t < 3 }), { still: true });
    for (const key of ['nose', 'lean', 'swing', 'left', 'right', 'breeze']) assert(most(seen, key) === 0, key);
});

test('flight air: a spring that gives lands in the same place on a slow phone', () => {
    const ends = [1 / 120, 1 / 60, 1 / 20].map((dt) => {
        const s = { x: 0, v: 0 };
        for (let i = 0; i < Math.round(0.4 / dt); i++) give(s, 1, 14, 0.58, dt);
        return s.x;
    });
    assert(Math.max(...ends) - Math.min(...ends) < 0.02, ends.join(', '));
});

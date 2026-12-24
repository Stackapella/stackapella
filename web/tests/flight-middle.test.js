// The plane itself says flat or sharp (js/flight-middle.js): in the middle of its ring near the note, at its rim where the ring stops counting, and plainly outside past that.
import { flightMiddle, fromMiddle, KEEPS, ROOM } from '/js/flight-middle.js';
import { CLOSEST, WIDEST } from '/js/flight-reach.js';
import { assert, test } from './harness.js';

const far = (off, reach = CLOSEST, radius = reach) => fromMiddle(off, { reach, radius, plain: Math.abs(off), unit: 1 }) / radius;
const NOTE = {};
/** The heights it's drawn at, `sing(at)` semitones off the note, over `long` seconds. */
const flown = (sing, long = 2, middle = flightMiddle({ heightOf: (midi) => midi, unit: 1 }), note = NOTE, midi = 60) =>
    Array.from({ length: Math.round(long * 60) }, (_, i) => middle.at({ sung: midi + sing(i / 60), midi, note, reach: { up: CLOSEST, down: CLOSEST }, radius: CLOSEST, dt: 1 / 60 }) - midi);
const most = (all) => Math.max(...all.map(Math.abs));
const steepest = (all) => Math.max(...all.slice(1).map((y, i) => Math.abs(y - all[i])));

test('flight middle: close to the note is the middle, a little off is most of the way to the rim, and the rim is where the ring stops counting', () => {
    assert(far(0) === 0 && far(0.3) === 0 && far(-ROOM) === 0, 'close');
    assert(Math.abs(far(0.7) - 0.6) < 0.01 && far(-0.7) === far(0.7), `a little off: ${far(0.7)}`);
    assert(Math.abs(far(CLOSEST) - 1) < 1e-9 && far(1.5) > 1.2 && far(2) > 1.6, 'the rim, and past it');
    assert(Math.abs(far(WIDEST, WIDEST, 1.7) - 1) < 1e-9 && Math.abs(far(0.7, WIDEST, 1.7) - 0.6) < 0.01 && far(1.2, WIDEST, 1.7) < 0.95, 'a new singer\'s wide ring too, however small it\'s drawn');
});

test('flight middle: one smooth way out, never a jump and never back in', () => {
    for (const [reach, radius] of [[CLOSEST, CLOSEST], [WIDEST, 1.7]]) {
        const all = Array.from({ length: 401 }, (_, i) => far(i / 100, reach, radius) * radius);
        assert(all.every((y, i) => !i || y >= all[i - 1] - 1e-9), `further off is never nearer, at ${reach}`);
        assert(steepest(all) < 0.05, `a hundredth of a semitone moves it ${steepest(all)}`);
    }
});

test('flight middle: a voice on the edge of the room stays in it, and a vibrato never moves the plane', () => {
    assert(most(flown((at) => (at < 0.5 ? 0 : ROOM + 0.07 * Math.sin(at * 9)))) < 0.03, 'on the edge');
    assert(most(flown((at) => 0.3 * Math.sin(at * 34))) < 0.01, 'a vibrato of 30 cents');
    assert(most(flown(() => KEEPS + 0.25).slice(60)) > 0.5, 'and further off it leaves');
    const wavers = flown((at) => -0.6 - 0.15 * Math.sin(at * 19)).slice(60);
    assert(Math.max(...wavers) - Math.min(...wavers) < 0.5, `a voice that wavers three times a second moves it ${Math.max(...wavers) - Math.min(...wavers)}`);
});

test('flight middle: held, it sinks as the voice does and comes back up with it; and the next note begins where the last one left it', () => {
    const held = flown((at) => -0.9 * Math.max(0, Math.min(1, at < 2 ? at - 0.5 : 3.5 - at)), 4);
    assert(held[20] === 0 && held[115] < -0.6 && Math.abs(held[235]) < 0.01, `${held[20]}, ${held[115]}, ${held[235]}`);
    const middle = flightMiddle({ heightOf: (midi) => midi, unit: 1 });
    const before = flown(() => 0.3, 1, middle).at(-1) + 60;
    const after = flown(() => -0.7, 1, middle, {}, 61);
    assert(Math.abs(after[0] + 61 - before) < 0.15 && steepest(after) < 0.12, 'no step between two rings');
});

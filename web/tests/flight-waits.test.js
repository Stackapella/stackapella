// The song waits for the singer where a line begins (js/flight-waits.js).
import { STEP } from '/js/flight-ears.js';
import { trying } from '/js/flight-trials.js';
import { mend, waiter } from '/js/flight-waits.js';
import { courseFrom, flight, result, step } from '/js/kite-game.js';
import { assert, close, test } from './harness.js';

// Three lines of three notes and a beat's rest, a second a beat.
const LINES = [[60, 62, 64], [67, 65, 64], [60, 64, 60]];
const notes = LINES.flatMap((line, i) => line.map((pitch, j) => ({ beat: i * 4 + j, length: 1, pitch, lyric: 'la' })));
const song = { id: 'three', tempo: 60, timeSignature: '4/4', chords: [{ beat: 0, root: 0, quality: 'maj' }], sections: [{ phrases: [[0, 4], [4, 8], [8, 12]] }], parts: [{ key: 'soprano', melody: true, range: [55, 72], guide: { notes } }] };
const course = () => courseFrom(song, { tolerance: 1 });

/** Each line sung from its own time in the take, `hold` its last note's length: `sing(at)` a pitch or null. */
const singer = (from, hold = 1) => (at) => {
    for (const [i, start] of from.entries()) {
        const n = Math.floor(at - start + 1e-6);
        const last = n >= 2 && at - start < 2 + hold;
        if (at >= start && (n < 2 || last) && !(from[i + 1] <= at)) return LINES[i][Math.min(n, 2)];
    }
    return null;
};
function flown(sing, { waiting = true } = {}) {
    const track = course();
    const waits = waiter(track);
    const state = flight(track);
    const fed = [];
    let taken = -1;
    for (; !state.done && taken < 90; taken += STEP) {
        for (const one of waiting ? waits.hear(taken, sing(taken)) : [{ at: taken, midi: sing(taken) }]) {
            fed.push(one.at);
            step(state, track, { beat: one.at, midi: one.midi, dt: STEP });
        }
    }
    return { waits, state, fed, taken, ...result(state) };
}

test('flight waits: one who sings in time is never waited for', () => {
    const { waits, stars, rings } = flown(singer([0.05, 4.1, 8]));
    assert(waits.cuts.length === 0, JSON.stringify(waits.cuts));
    assert(stars === rings, `${stars} of ${rings}`);
});
test('flight waits: one who comes in late has every ring, each line from where they began it, and none without the wait', () => {
    const late = singer([1, 6.5, 12]);
    const { waits, stars, rings, fed } = flown(late);
    assert(stars === rings, `${stars} of ${rings}`);
    [1, 1.5, 1.5].forEach((seconds, i) => close(waits.cuts[i].seconds, seconds, 0.04));
    assert(fed.every((at, i) => !i || Math.abs(at - fed[i - 1] - STEP) < 1e-6), 'the rules step evenly, nothing twice');
    assert(flown(late, { waiting: false }).stars < rings / 2, 'without the wait');
});
test('flight waits: a last note held on is let finish, and one sung straight into the next line is not a wait', () => {
    const held = flown(singer([0, 6], 4)); // held to the very moment the next line is sung
    close(held.waits.cuts[0].seconds, 2, 0.04);
    assert(flown(singer([0, 4, 8], 4)).waits.cuts.length === 0);
});
test('flight waits: one who takes no breath has the song go on with them, and the take has its rest again', () => {
    const { waits, stars, rings, fed } = flown(singer([0, 3.2, 6.4]));
    assert(stars === rings, `${stars} of ${rings}`);
    waits.cuts.forEach(({ seconds }) => close(seconds, -0.8, 0.04));
    assert(waits.cuts.length === 2 && fed.every((at, i) => !i || Math.abs(at - fed[i - 1] - STEP) < 0.01), 'the rules step evenly');
    const rate = 1000;
    const sung = Float32Array.from({ length: 6 * rate }, (_, i) => (i < 3000 ? 0.5 : i >= 3200 ? 0.25 : 0));
    const out = mend(sung, rate, [{ from: 3.2, seconds: -0.8 }]);
    close(out.findIndex((x) => x === 0.25) / rate, 4, 0.03);
    assert(out.length === 6800);
});
test('flight waits: nobody singing is waited for once, and the song ends', () => {
    const { waits, state } = flown(() => null);
    assert(state.done && waits.cuts.length === 1, JSON.stringify(waits.cuts));
    close(waits.cuts[0].seconds, 6, 0.04);
});
test('flight waits: the picture stops short of the ring, never jumps or goes back, and is where the song is again', () => {
    const waits = waiter(course());
    const sing = singer([1, 7, 11]);
    let was = null;
    let most = 0;
    let stood = 0;
    for (let taken = -1; taken < 13; taken += STEP) {
        waits.hear(taken, sing(taken));
        const now = waits.show(taken);
        if (was !== null) {
            assert(now >= was, 'back');
            most = Math.max(most, now - was);
            if (waits.waiting && now - was < 1e-4) stood = now;
        }
        was = now;
    }
    assert(most < 3 * STEP, `${most / STEP}`);
    assert(stood > 3.7 && stood < 4, `${stood}`);
    close(was, 13 - STEP - waits.cuts.reduce((sum, { seconds }) => sum + seconds, 0), 0.05);
});
test('flight waits: the take is as long as the song again, each line in its place', () => {
    const rate = 1000;
    const samples = Float32Array.from({ length: 12 * rate }, (_, i) => (i >= 1000 && i < 4000 ? 0.5 : i >= 6500 && i < 9500 ? 0.25 : 0));
    const out = mend(samples, rate, [{ from: 0, seconds: 1 }, { from: 5, seconds: 1.5 }]);
    const began = (level) => out.findIndex((x, i) => x === level && out[i + 100] === level) / rate;
    close(began(0.5), 0, 0.03);
    close(began(0.25), 4, 0.03);
    close(out.length / rate, 9.5, 0.13);
    assert(mend(samples, rate, []) === samples, 'no wait, the take as it was');
});
test('flight waits: gone on with from a line, it waits there again and for nothing before it, and each recording is mended by its own clock', () => {
    const waits = waiter(course(), { from: 4 });
    const sing = singer([0, 5, 9.5]); // the third line half a second later than the breath after the second
    const fed = [];
    for (let taken = 4 - STEP; taken < 13; taken += STEP) fed.push(...waits.hear(taken, sing(taken)));
    assert(waits.cuts.length === 2, JSON.stringify(waits.cuts));
    close(waits.cuts[0].from, 4, 0.03);
    [1, 0.5].forEach((seconds, i) => close(waits.cuts[i].seconds, seconds, 0.04));
    assert(fed.every(({ at }, i) => !i || Math.abs(at - fed[i - 1].at - STEP) < 1e-6), 'even steps');
    // Recorded from half a second before that line.
    const rate = 1000;
    const samples = Float32Array.from({ length: 9 * rate }, (_, i) => (i >= 1500 && i < 4500 ? 0.5 : i >= 6000 ? 0.25 : 0));
    const out = mend(samples, rate, waits.cuts, 3.5);
    const began = (level) => 3.5 + out.findIndex((x, i) => x === level && out[i + 100] === level) / rate;
    close(began(0.5), 4, 0.05);
    close(began(0.25), 8, 0.05);
});
test('flight waits: sung freely, any voice goes on and none takes the song ahead', () => {
    const waits = waiter({ ...course(), free: true });
    const sing = singer([0, 3.2, 9]);
    for (let taken = -1; taken < 12; taken += STEP) waits.hear(taken, sing(taken));
    assert(waits.cuts.length === 1, JSON.stringify(waits.cuts));
    close(waits.cuts[0].seconds, 1, 0.04);
});
test('flight trials: on from the link that asks until it says off, and off for anyone else', () => {
    assert(!trying('testing', '') && !trying('testing', '?song=x'));
    assert(trying('testing', '?song=x&testing') && trying('testing', '?song=y') && trying('testing', ''), 'whatever comes next');
    assert(!trying('testing', '?testing=off') && !trying('testing', ''));
});

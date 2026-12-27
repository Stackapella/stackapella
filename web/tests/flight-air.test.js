// The life in Fly the Song's paper airplane (js/flight-air.js; docs/kite-game-plan.md, "The plane").
import { flightAir, give, movesTo, nearRing, TILT } from '/js/flight-air.js';
import { assert, test } from './harness.js';

/** The same dice each time, so a test is one flight. */
const dice = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const SUNG = { voice: true, wanted: true };
/** The plane's own height after `aim`: the rules ease it, and the plane goes there on a spring (flight-plane.js, AFTER). */
const after = () => {
    let [eased, height] = [null, null];
    return (aim, dt) => {
        eased ??= aim;
        height ??= { x: aim, v: 0 };
        eased += (aim - eased) * (1 - Math.exp(-dt / 0.08));
        give(height, eased + (aim - eased) * 0.35, 22, 1, dt);
        return { from: height.x, speed: height.v };
    };
};
/** Flies for `seconds`, `at(t)` what each step is told, and gives every step's `{ nose, lean, swing, left, right, breeze }`. */
const fly = (seconds, at, { still = false, seed = 7, dt = 1 / 60 } = {}) => {
    const air = flightAir({ still, roll: dice(seed) });
    const follow = after();
    const seen = [];
    for (let t = dt; t <= seconds + 1e-9; t += dt) {
        const { nose, lean, swing, left, right, breeze } = air.step({ ...SUNG, ...follow(at(t).aim ?? 0, dt), ...at(t), dt });
        seen.push({ t, nose, lean, swing, left, right, breeze });
    }
    return seen;
};
const most = (seen, key) => Math.max(...seen.map((now) => Math.abs(now[key])));

test('flight air: up always reads as up, and down as down, whatever the air does', () => {
    for (let seed = 1; seed < 40; seed++) for (const way of [1, -1]) {
        const seen = fly(4, (t) => ({ aim: way * 10 * t, speed: way * 10, held: true }), { seed }).slice(40);
        assert(seen.every((now) => now.nose * way > 0.03), `seed ${seed}: the nose goes the way it flies`);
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
        const seen = fly(20, (t) => ({ aim: 5 + 5 * Math.sin(t * 2) ** 3 + 2 * Math.sin(t * 5), speed: 30 * Math.sin(t * 2) ** 3, shake: (t % 4) / 4, turn: 0.02 * Math.sin(t / 3), held: t % 5 > 3, voice: t % 7 < 5 }), { seed });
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

const UNIT = 0.72; // world units a semitone, as in a song of an octave and a bit
/** The nose for a note that changes by `by` semitones at one second, less the air's own small bob. */
const moved = (by, { seed = 7, slide = 0.06 } = {}) => {
    const flown = (of) => fly(3, (t) => ({ aim: 5 + of * UNIT * Math.max(0, Math.min(1, (t - 1) / slide)) }), { seed });
    const [changed, level] = [flown(by), flown(0)];
    return changed.map((now, i) => ({ t: now.t - 1, nose: now.nose - level[i].nose }));
};

test("flight air: the nose is the pitch's own move, more for a leap than for a step, eased in and out", () => {
    for (const way of [1, -1]) {
        const peaks = [1, 2, 4, 7, 12].map((by) => {
            const seen = moved(by * way).map(({ t, nose }) => ({ t, up: nose * way }));
            const peak = seen.reduce((a, b) => (b.up > a.up ? b : a));
            assert(seen.find((now) => now.up > 0.1 * peak.up).t < 0.09, `${by * way}: it begins with the note`);
            assert(peak.t > 0.12 && peak.t < 0.32, `${by * way}: gathers, never a snap (${peak.t})`);
            assert(seen.every((now) => now.t > 0.25 || now.up > -0.004), `${by * way}: and never the other way`);
            assert(seen.filter((now) => now.t > 0.95).every((now) => now.up < 0.15 * peak.up), `${by * way}: level again`);
            const quickest = Math.max(...seen.map((now, i) => (i ? Math.abs(now.up - seen[i - 1].up) : 0)));
            assert(quickest < 0.07, `${by * way}: no jump from one frame to the next (${quickest})`);
            return peak.up;
        });
        assert(peaks.every((peak, i) => !i || peak > peaks[i - 1] * 1.07), `each interval its own: ${peaks.map((p) => p.toFixed(2))}`);
        assert(peaks[1] < 0.12, `a step barely tips it (${peaks[1]})`);
        if (way < 0) assert(peaks[4] < 0.34, `and its underside is never shown (${peaks[4]})`); // level is 0.4 (flight-plane.js, LEVEL)
    }
});

test("flight air: a beginner's wavering note keeps it calm, and a wobble isn't seen in a move", () => {
    const calm = fly(4, () => ({ aim: 5 }));
    const wavers = fly(4, (t) => ({ aim: 5 + 0.4 * UNIT * Math.sin(2 * Math.PI * 1.6 * t) + 0.15 * UNIT * Math.sin(2 * Math.PI * 4.3 * t) }));
    const off = Math.max(...wavers.map((now, i) => Math.abs(now.nose - calm[i].nose)));
    assert(off < 0.05 && off < 0.6 * Math.max(...moved(2).map((now) => now.nose)), `less than a step's: ${off}`);
    const air = flightAir({ roll: dice() });
    let shaken = 0;
    const follow = after();
    for (let i = 0; i < 60; i++) shaken = Math.max(shaken, air.step({ ...SUNG, ...follow(i < 20 ? 5 : 9, 1 / 60), aim: i < 20 ? 5 : 9, shake: i < 20 || i > 38 ? 0 : 1, dt: 1 / 60 }).shaken);
    assert(shaken === 0, 'a leap is no wobble');
    for (let i = 0; i < 60; i++) air.step({ ...SUNG, aim: 9, shake: 1, dt: 1 / 60 });
    assert(air.shaken === 1, 'a wobble is');
});

test('flight air: a ring caught on a held note is seen in the nose, gone in half a second, and quick rings never make it nod', () => {
    /** How far the nose is from where it would have been, with a ring caught at each of `times`. */
    const lifted = (times) => {
        const [air, calm] = [1, 2].map(() => flightAir({ roll: dice(7) }));
        const seen = [];
        for (let i = 1; i < 300; i++) {
            if (times.some((t) => Math.abs(t * 60 - i) < 0.5)) air.caught();
            const told = { ...SUNG, aim: 3, from: 3, held: true, dt: 1 / 60 };
            seen.push({ t: i / 60, by: air.step(told).nose - calm.step(told).nose });
        }
        return seen;
    };
    const one = lifted([1]);
    const peak = one.reduce((a, b) => (b.by > a.by ? b : a));
    assert(peak.by > 0.045 && peak.by < 0.08 && peak.t < 1.2, `${peak.by} at ${peak.t}`);
    assert(one.filter((now) => now.t > 1.6).every((now) => Math.abs(now.by) < 0.005), 'and it settles');
    const quick = lifted([1, 1.25, 1.5, 1.75, 2, 2.25, 2.5]);
    assert(quick.filter((now) => now.t > 1.6).every((now) => Math.abs(now.by) < 0.01), 'a run of quick rings is one lift');
});

test('flight air: a drop points the nose down and never so far that the plane is only an edge', () => {
    for (const [far, least] of [[5, 0.09], [8, 0.13], [14, 0.17]]) {
        const low = Math.min(...fly(2, (t) => ({ aim: t < 1 ? 14 : 14 - far })).slice(60, 100).map((now) => now.nose));
        assert(low < -least && low > -0.3, `down ${far}: ${low}`);
    }
});

test('flight air: on the grass only the wind at its edge moves it, and it is quiet in between', () => {
    const seen = fly(20, () => ({ rest: 1, voice: false }));
    assert(most(seen, 'breeze') > 0.5 && most(seen, 'left') > 0.04 && most(seen, 'right') > 0.04, 'one wing, and the other');
    assert(seen.filter((now) => Math.abs(now.breeze) < 0.01).length > seen.length * 0.25, 'and waits');
});

test('flight air: with reduced motion nothing of it moves', () => {
    const seen = fly(4, (t) => ({ aim: 9 * t, speed: 10, shake: 1, turn: 0.02, held: t > 2, rest: t < 1 ? 1 : 0, voice: t < 3 }), { still: true });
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

test("flight air: the wind sways it, slowly, both ways evenly and the same each time; the pitch never does", () => {
    const flown = (aim, near = 0, seed = 7) => {
        const air = flightAir({ roll: dice(seed) });
        const follow = after();
        return Array.from({ length: 60 * 60 }, (_, i) => {
            const { lean, drift, nose, left, right } = air.step({ ...SUNG, ...follow(aim(i / 60), 1 / 60), aim: aim(i / 60), song: i / 60, near, dt: 1 / 60 });
            return { lean: lean + (left - right) * 0.25, drift, nose };
        });
    };
    const calm = flown(() => 5);
    const mean = calm.reduce((sum, now) => sum + now.lean, 0) / calm.length;
    assert(most(calm, 'lean') < 0.07 && most(calm, 'lean') > 0.03, `a few degrees (${most(calm, 'lean')})`);
    assert(Math.abs(mean) < 0.006, `as much one way as the other (${mean})`);
    const turns = calm.filter((now, i) => i > 1 && (now.lean - calm[i - 1].lean) * (calm[i - 1].lean - calm[i - 2].lean) < 0).length;
    assert(turns < 36, `slow (${turns} in a minute)`);
    assert(JSON.stringify(calm) === JSON.stringify(flown(() => 5)), 'watched again, the same');
    const [up, down] = [1, -1].map((way) => flown((t) => 5 + way * 5 * (Math.floor(t / 2) % 2)));
    assert(up.every((now, i) => Math.abs(now.lean) <= Math.abs(calm[i].lean) + 0.012 && Math.abs(now.lean - down[i].lean) < 0.02), 'a leap up or down leaves it be');
    const ring = flown(() => 5, 1).slice(120); // a moment to settle
    assert(most(ring, 'lean') < 0.5 * most(calm, 'lean') && most(ring, 'drift') < 0.5 * most(calm, 'drift'), 'quiet in a ring');
});

/** A part of its own: its notes as [beat, midi], a beat each, half a second to a beat. */
const partOf = (notes, lift = 0) => ({ lift, course: { secondsPerBeat: 0.5, notes: notes.map(([beat, midi]) => ({ beat, midi, length: 1 })) } });

test('flight air: in a round, a plane still waiting to come in is level, and tips toward its own first notes, never the one that leads', () => {
    const [leads, waits] = [partOf([[0, 60], [1, 64], [2, 67]]), partOf([[4, 60], [5, 64]])];
    for (const soon of [undefined, null]) for (let beat = 0; beat < 3.5; beat += 0.05) {
        assert(movesTo({ ahead: 0, from: 60, heard: null, soon, part: waits, beat }) === 0, `level at ${beat}`);
        assert(nearRing(waits, beat) < 1e-9 || beat > 3.4, `no ring of its own near at ${beat}`);
    }
    // On its note, with the next just coming: a little toward its own, and nothing at the moment the other one moves.
    const [low, high] = [partOf([[0, 60], [1, 55]]), partOf([[0, 60], [1, 67]])];
    const live = { ahead: 0, from: 60, heard: 60, soon: undefined, beat: 0.9 };
    assert(movesTo({ ...live, part: low }) < -0.5 && movesTo({ ...live, part: high }) > 0.5, 'each its own way');
    assert(movesTo({ ...live, part: partOf([[0, 60], [3, 67]]) }) === 0, 'while it holds and the other moves on, it holds');
    assert(movesTo({ ...live, part: leads, beat: 0.5 }) === 0, 'and not before the ring is near');
    // Drawn an octave from where it was sung, it goes by where it's drawn.
    assert(movesTo({ ...live, from: 72, part: partOf([[0, 60], [1, 67]], 12) }) === movesTo({ ...live, part: high }), 'lifted, the same');
});

test('flight air: flown again it is level through its own ring, then goes to the note coming; sung freely it goes by the voice alone', () => {
    const part = partOf([[0, 60], [1, 67]]);
    const again = { ahead: 0, from: 60, heard: 60, soon: 67, part };
    assert(movesTo({ ...again, beat: 0.3 }) === 0, 'level till the ring is behind it');
    assert(movesTo({ ...again, beat: 0.8 }) === 7, 'then the whole move');
    assert(movesTo({ ...again, ahead: 2, beat: 0.8 }) === 2, 'one move to its end first');
    assert(movesTo({ ahead: 1.5, from: 60, heard: 61.5, soon: undefined, part: null, beat: 0.9 }) === 1.5 && nearRing(null, 0.5) === 0, 'no part known: the voice, and no ring');
    assert(nearRing(part, 0.5) === 1 && nearRing(part, 1) === 0.5, 'at its ring, and half a beat from one');
});

test('flight air: while it waits, its wings rock slowly, 3 to 4 degrees, and are quiet again once there is a voice', () => {
    const waiting = fly(12, () => ({ voice: false, wanted: false })).filter(({ t }) => t > 3);
    const degrees = (most(waiting, 'lean') * 180) / Math.PI;
    assert(degrees > 2.8 && degrees < 7, `${degrees.toFixed(1)} degrees`);
    let turns = 0;
    for (let i = 1; i < waiting.length; i++) if (waiting[i].lean * waiting[i - 1].lean < 0) turns++;
    assert(turns >= 5 && turns <= 12, `${turns} times over the middle in 9 seconds`);
    const resting = fly(6, () => ({ voice: false, wanted: false, rest: 1 }));
    assert(most(resting, 'lean') < 0.02, 'on the grass it stands');
});

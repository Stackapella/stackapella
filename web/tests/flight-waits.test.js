// The song waits for the singer where a line begins (js/flight-waits.js).
import { STEP } from '/js/flight-ears.js';
import { stillWide } from '/js/flight-reach.js';
import { tried } from '/js/flight-trials.js';
import { mend, placesToWait, waiter } from '/js/flight-waits.js';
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
    [1, 1.5, 1.5].forEach((seconds, i) => close(waits.cuts[i].seconds, seconds, 0.1));
    assert(fed.every((at, i) => !i || Math.abs(at - fed[i - 1] - STEP) < 1e-6), 'the rules step evenly, nothing twice');
    assert(flown(late, { waiting: false }).stars < rings / 2, 'without the wait');
});
test('flight waits: a last note held on is let finish, and one sung straight into the next line is not a wait', () => {
    const held = flown(singer([0, 6], 4)); // held to the very moment the next line is sung
    close(held.waits.cuts[0].seconds, 2, 0.1);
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
    const sing = singer([1, 7, 10.9]);
    let was = null;
    let most = 0;
    let stood = 0;
    let least = 1;
    for (let taken = -1; taken < 13; taken += STEP) {
        waits.hear(taken, sing(taken));
        const now = waits.show(taken);
        if (was !== null) {
            assert(now >= was, 'back');
            most = Math.max(most, now - was);
            if (waits.waiting && !sing(taken)) {
                stood = Math.max(stood, now);
                least = Math.min(least, now - was);
            }
        }
        was = now;
    }
    assert(most < 3 * STEP, `${most / STEP}`);
    assert(stood > 3.5 && stood < 3.8 && least > 0.02 * STEP, `short of the ring at ${stood}, and drifting: ${least / STEP}`);
    close(was, 13 - STEP - waits.cuts.reduce((sum, { seconds }) => sum + seconds, 0), 0.05);
});
test('flight waits: for one who came in as the last line began the picture goes on up to the ring, and for one who was late it stops short of it', () => {
    const before = (late) => {
        const waits = waiter(course());
        const sing = singer([late, 99]);
        let shown = 0;
        for (let taken = -2; taken < 4 + (late > 0.4 ? late : 0) + 0.001; taken += STEP) {
            shown = waits.show(taken);
            waits.hear(taken, taken < 4 + late ? sing(taken) : null);
        }
        return 4 - shown;
    };
    assert(before(0.1) < 0.03, `in time: ${before(0.1)} s short of the ring as it comes`);
    assert(before(0.8) > 0.15, `late: ${before(0.8)} s short of it`);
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
    [1, 0.5].forEach((seconds, i) => close(waits.cuts[i].seconds, seconds, 0.1));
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
    close(waits.cuts[0].seconds, 1, 0.1);
});
test('flight trials: a link turns one on or off for the tab, over the switch, and one that asks nothing leaves it to the switch', () => {
    assert(tried('testing', '') === null && tried('testing', '?song=x') === null);
    assert(tried('testing', '?song=x&testing') === true && tried('testing', '?song=y') === true && tried('testing', '') === true, 'whatever comes next');
    for (const off of ['?testing=0', '?testing=off']) assert(tried('testing', off) === false && tried('testing', '') === false, off);
});
test('flight waits: for rings still open wide, never a good singer\'s nor a flight with none', () => {
    assert(stillWide(2.5) && stillWide(1.54) && !stillWide(1.5) && !stillWide(1.1) && !stillWide(null) && !stillWide(undefined));
});
test('flight waits: a wait without a sound is told once, never at the last line, and with a sound not at all', () => {
    const track = course();
    const told = (sing, { patient = true, until = 40 } = {}) => {
        const waits = waiter(track, { patient });
        const heard = [];
        for (let taken = -1; taken < until; taken += STEP) {
            waits.hear(taken, sing(taken));
            if (waits.unheard !== null && heard.at(-1) !== waits.unheard) heard.push(waits.unheard);
        }
        return { heard: heard.join(), waited: waits.cuts.length };
    };
    assert(told(() => null).heard === '0', 'the first line');
    assert(told(singer([0])).heard === '4', 'sung, and then no more');
    const two = told(singer([0, 4]));
    assert(two.heard === '' && two.waited === 1, 'only the last left: the end says it');
    assert(told((at) => (at > 2 && at < 2.05 ? 71 : null)).heard === '', 'some sound: it goes on by itself');
    const after = told(() => null, { patient: false });
    assert(after.heard === '' && after.waited === 0, 'waited for in vain just before: not again until something is sung');
    assert(told(singer([0, 6]), { patient: false }).waited >= 1, 'and then it waits');
});
test('flight waits: in time, and a noise breaks in on the first word: the song isn\'t held back for it', () => {
    const sing = singer([0.03, 4.03, 8.03]);
    const { waits, stars, rings } = flown((at) => (at > 4.18 && at < 4.6 ? 71 - 9 * (at - 4.18) : sing(at)));
    assert(!waits.cuts.length && stars === rings, `${stars} of ${rings}, ${JSON.stringify(waits.cuts)}`);
});

/** Row's own kind of song: three lines with no rest between them, the second with a long note in its middle. */
const running = courseFrom({ ...song, tempo: 120, sections: [{ phrases: [[0, 4], [4, 12], [12, 16]] }], parts: [{ ...song.parts[0], guide: { notes: [[0, 60], [1, 62], [2, 64], [3, 65], [4, 67], [5, 65, 3], [8, 64], [9, 62], [10, 60], [11, 62], [12, 64], [13, 62], [14, 60, 2]].map(([beat, pitch, length = 1]) => ({ beat, length, pitch, lyric: beat === 9 ? 'dream-' : beat === 10 ? 'ing' : 'la' })) } }] }, { tolerance: 1 });
test('flight waits: at every line, with a rest before it or none, and at the first word after a long held note, never in the middle of a word', () => {
    const notes = running.notes.flatMap((ring) => ring.sung ?? [ring]);
    const at = (phrases, seconds = 0.5) => placesToWait(phrases, notes, seconds).map((i) => notes[i].beat).join();
    assert(at(running.phrases) === '0,4,8,12', at(running.phrases));
    assert(at([[0, 9], [9, 16]]) === '0,8,9', 'a line of its own');
    assert(at(running.phrases, 0.35) === '0,4,12', 'no note is long in a quick song');
});
test('flight waits: one a little slow has every ring of a song that never rests, and one a little quick loses none by the wait', () => {
    const sing = (tempo, waits) => {
        const state = flight(running);
        const notes = running.notes.flatMap((ring) => ring.sung ?? [ring]);
        const starts = running.phrases.map(([beat]) => beat);
        let [line, from] = [0, 0.1];
        for (let taken = -1; !state.done && taken < 60; taken += STEP) {
            const beat = starts[line] + (taken - from) / 0.5 / tempo;
            if (starts[line + 1] !== undefined && beat >= starts[line + 1]) [line, from] = [line + 1, taken + 0.3]; // a breath
            const note = taken >= from ? notes.findLast((one) => one.beat <= starts[line] + (taken - from) / 0.5 / tempo) : null;
            const midi = note && starts[line] + (taken - from) / 0.5 / tempo < note.beat + note.length - 0.1 ? note.midi : null;
            for (const one of waits ? waits.hear(taken, midi) : [{ at: taken, midi }]) step(state, running, { beat: one.at / 0.5, midi: one.midi, dt: STEP });
        }
        return result(state).stars;
    };
    const rings = running.notes.length;
    assert(sing(1.15, waiter(running)) === rings && sing(1.15) < rings, `slow: ${sing(1.15, waiter(running))} of ${rings}, ${sing(1.15)} without`);
    assert(sing(0.93, waiter(running)) >= sing(0.93), `quick: ${sing(0.93, waiter(running))}, ${sing(0.93)} without`);
});
test('flight waits: one far behind in a line is no less in tune for it: Row a quarter slower has more rings with every line waited for', async () => {
    const row = courseFrom(await (await fetch('/templates/row-row-row.json')).json(), {});
    const sung = row.notes.flatMap((ring) => ring.sung ?? [ring]);
    const lines = row.phrases.map(([from, to]) => sung.filter(({ beat }) => beat >= from - 0.01 && beat < to - 0.01)).filter((line) => line.length);
    const sing = (waits) => {
        const state = flight(row);
        let [line, from] = [0, 0.1];
        for (let taken = -1; !state.done && taken < 150; taken += STEP) {
            const [first, last] = [lines[line]?.[0], lines[line]?.at(-1)];
            const beat = first ? first.beat + (taken - from) / row.secondsPerBeat / 1.25 : 0;
            if (last && beat >= last.beat + last.length) [line, from] = [line + 1, Math.max(taken + 0.35, (lines[line + 1]?.[0].beat ?? 0) * row.secondsPerBeat + (waits?.cuts ?? []).reduce((sum, { seconds }) => sum + seconds, 0))];
            const note = first && taken >= from ? lines[line]?.findLast((one) => one.beat <= beat) : null;
            const midi = note && beat < note.beat + note.length - 0.05 ? note.midi : null;
            for (const one of waits ? waits.hear(taken, midi) : [{ at: taken, midi }]) step(state, row, { beat: one.at / row.secondsPerBeat, midi: one.midi, dt: STEP });
        }
        return result(state).stars;
    };
    const [waited, never] = [sing(waiter(row)), sing(null)];
    assert(waited >= 42 && waited > never + 10, `${waited} of 54 rings, ${never} without`);
});

test('flight waits: words sung very short, on the line\'s own notes one after another, begin it where the first of them was', () => {
    const sing = singer([1, 7, 13]);
    const short = (at) => ([1, 7, 13].some((from) => at >= from && at < from + 3 && (at - from) % 1 < 0.075) ? sing(at) : null);
    const { waits } = flown(short);
    waits.cuts.forEach(({ seconds }, i) => close(seconds, [1, 2, 2][i], 0.12));
    assert(waits.cuts.length === 3, JSON.stringify(waits.cuts));
});
test('flight waits: a noise while it waits, and another in their first word: the line begins where they did', () => {
    const sing = singer([0.03, 5, 8.03]);
    const { waits, stars, rings } = flown((at) => (at > 4.3 && at < 4.5 ? 76 - 9 * (at - 4.3) : at > 5.25 && at < 5.6 ? 71 - 9 * (at - 5.25) : sing(at)));
    assert(stars === rings, `${stars} of ${rings}, ${JSON.stringify(waits.cuts)}`);
    close(waits.cuts[0].seconds, 1, 0.12);
});

/** A room round a singer: `noise(at)` { midi, loudness } or null, heard whenever they're silent. */
const inRoom = (sing, noise) => (at) => (sing(at) === null ? noise(at) : { midi: sing(at), loudness: -20 });
function flownIn(room, { level = -20 } = {}) {
    const track = course();
    const waits = waiter(track, { level });
    const state = flight(track);
    let taken = -3;
    for (; !state.done && taken < 90; taken += STEP) {
        const { midi, loudness } = room(taken) ?? { midi: null, loudness: -70 };
        for (const one of waits.hear(taken, midi, loudness)) step(state, track, { beat: one.at, midi: one.midi, dt: STEP });
    }
    return { waits, state, ...result(state) };
}
const late = singer([1.5, 7.5, 13.5]);

test('flight waits: a clatter, a glide of talk or a voice far off never starts a line, and the singer still does', () => {
    const rooms = {
        'a cup put down': (at) => (at > 0.6 && at < 0.7 ? { midi: 60.3, loudness: -15 } : null),
        'a word spoken': (at) => (at > 0.5 && at < 0.9 ? { midi: 62 - 14 * (at - 0.5), loudness: -20 } : null),
        'a television far off, on the very note': (at) => ({ midi: at < 4 ? 60 : 67, loudness: -36 }),
    };
    for (const [name, noise] of Object.entries(rooms)) {
        const { waits, stars, rings } = flownIn(inRoom(late, noise));
        assert(stars === rings, `${name}: ${stars} of ${rings}`);
        close(waits.cuts[0].seconds, 1.5, 0.06);
    }
});
test('flight waits: a dish rings on the line\'s own note in a breath: struck, not sung, so the song doesn\'t go ahead with it', () => {
    const dish = (from) => (at) => (at > from && at < from + 0.6 ? { midi: 67, loudness: -16 - 30 * (at - from) } : null);
    const { waits } = flownIn(inRoom(singer([0.03, 6.03, 12.03]), dish(5.2)));
    assert(!waits.cuts.some(({ seconds }) => seconds < 0), JSON.stringify(waits.cuts));
});
test('flight waits: with somebody else talking all the time the song flies as it always did, and never stops', () => {
    const talk = (at) => (Math.sin(at * 5) > -0.3 ? { midi: 55 + 4 * Math.sin(at * 11), loudness: -22 } : null);
    const { waits, state } = flownIn(inRoom(late, talk));
    assert(state.done && !waits.cuts.length, JSON.stringify(waits.cuts));
    const inTime = flownIn(inRoom(singer([0.05, 4.1, 8]), talk));
    assert(inTime.stars === inTime.rings && !inTime.waits.cuts.length, `in time: ${inTime.stars} of ${inTime.rings}`);
});
test('flight waits: the clicks and the starting note of the count, out of a speaker, are nobody else in the room; somebody talking is', () => {
    // How long after they begin, 1.5 s late, the song goes on with them, with `count(at)` in the mic before the first note.
    const believed = (count) => {
        const waits = waiter(course(), { level: -20 });
        for (let at = -4; at < 4; at += STEP) {
            const midi = at < 0 ? count(at) : at >= 1.5 ? 60 : null;
            waits.hear(at, midi, midi === null ? -60 : -25);
            if (at >= 1.5 && !waits.waiting) return at - 1.5;
        }
        return Infinity;
    };
    const click = (at) => ((at + 4) % 1 > 0.02 && (at + 4) % 1 < 0.08 ? 78.3 : null);
    const quiet = believed(() => null);
    assert(quiet < 0.2 && believed(click) === quiet, `clicks: ${believed(click)}, and ${quiet} without`);
    const note = believed((at) => click(at) ?? (at < -1 ? 60 : null));
    assert(note === quiet, `with the starting note: ${note}`);
    const talk = believed((at) => (at < -3.5 ? 78 + 5 * Math.sin(at * 9) : null)); // half a second of it
    assert(talk > quiet + 0.1, `somebody talking: ${talk}`);
});

test('flight waits: a voice far softer than it hummed is waited for once, and never again', () => {
    const lines = singer([6.05, 10.1, 14.1]);
    const soft = (at) => (at > 0.1 && at < 5 ? 60 : lines(at)); // begun, and not heard: then the song goes on, and so do they
    const { waits, state } = flownIn((at) => (soft(at) === null ? null : { midi: soft(at), loudness: -45 }));
    assert(state.done && waits.cuts.filter(({ seconds }) => seconds > 5.9).length === 1 && waits.cuts.length === 1, JSON.stringify(waits.cuts));
});

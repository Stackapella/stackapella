// How far a ring reaches (js/flight-reach.js; docs/fly-easy-plan.md): open for a new singer, closing in as they catch more, never as far as the
// notes beside it, and scored so that flights compare. What each kind of singer catches is by made voices (made-singers.js).
import { after, CLOSEST, openFor, openOf, outside, reachOf, WIDEST, widestOf, worthOf } from '/js/flight-reach.js';
import { nowNext } from '/js/flight-next.js';
import { courseFrom, flight, level, marksAt, step, wayTo } from '/js/kite-game.js';
import { assert, close, test } from './harness.js';
import { flown, oneNote, SINGERS } from './made-singers.js';

/** Twinkle, Twinkle, Little Star: a first song's shape, whatever the library's own arrangement. */
const LINES = [[60, 60, 67, 67, 69, 69, 67], [65, 65, 64, 64, 62, 62, 60], [67, 67, 65, 65, 64, 64, 62], [67, 67, 65, 65, 64, 64, 62], [60, 60, 67, 67, 69, 69, 67], [65, 65, 64, 64, 62, 62, 60]];
const star = { id: 'x', key: 'C', tempo: 92, timeSignature: '4/4', sections: [{ phrases: LINES.map((_, i) => [i * 8, i * 8 + 8]) }], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 69 }, guide: { notes: LINES.flatMap((line, i) => line.map((pitch, j) => ({ beat: i * 8 + j, length: j === 6 ? 2 : 1, pitch, lyric: 'la' }))) } }] };
const course = (open) => courseFrom(star, { open });
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const flights = (open, singer, what = 'share', n = 30) => mean(Array.from({ length: n }, (_, i) => flown(course(open), singer, i * 77 + 1)[what]));

test('flight reach: open wide, a ring still stops short of the notes beside it, and is never closer than the game always had it', () => {
    const { up, down } = reachOf(course(WIDEST), 0, WIDEST);
    assert(up === WIDEST && down === WIDEST, 'do, with so far over it: open both ways');
    const la = reachOf(course(WIDEST), 2, WIDEST); // la, a tone over the sol either side of it
    close(la.down, 1.8, 1e-9, 'short of the sol');
    assert(la.up === WIDEST, 'and open over it');
    const mi = reachOf(course(WIDEST), 5, WIDEST); // mi, a half step under fa
    assert(mi.up === CLOSEST && mi.down === 1.8, `a half step is as it always was: ${JSON.stringify(mi)}`);
    assert(course(WIDEST).notes.every((_, i) => { const r = reachOf(course(WIDEST), i, CLOSEST); return r.up === CLOSEST && r.down === CLOSEST; }), 'closed, every ring is the game\'s own');
    assert(widestOf(course(CLOSEST), 2).up === WIDEST && widestOf(course(null), 2).up === CLOSEST, 'the land keeps clear of the most it may reach, however it starts');
    assert(outside(la, -1.7) === 0 && outside(la, 2.4) === 0, 'in it');
    close(outside(la, -2), 0.2, 1e-9, 'or how far out');
});

test('flight reach: caught rings close the next ones in a little, missed ones open them, and each keeps the size it came with', () => {
    assert(after(WIDEST, true) < WIDEST && after(WIDEST, true) > WIDEST - 0.05, 'a step nobody sees');
    assert(after(CLOSEST, true) === CLOSEST && after(WIDEST, false) === WIDEST, 'between the closest and the widest');
    const flying = course(WIDEST);
    const state = flight(flying);
    const { shownFrom } = nowNext(flying);
    const seen = new Map();
    for (let beat = -4; beat < 20; beat += 0.02) {
        const at = flying.notes.findLast((note) => beat >= note.beat);
        step(state, flying, { beat, midi: at?.midi ?? null, dt: 0.02 * flying.secondsPerBeat });
        flying.notes.forEach((_, i) => {
            if (beat < shownFrom[i]) return;
            const now = JSON.stringify(state.rings[i].reach);
            assert((seen.get(i) ?? now) === now, `ring ${i} changed size in the picture`);
            seen.set(i, now);
        });
    }
    assert(state.open < 2.2 && state.rings[8].reach.up < WIDEST, `sung true they close in: ${state.open}`);
    // Not a word sung: that says nothing of the voice.
    const silent = flight(flying);
    for (let beat = -4; beat < 20; beat += 0.02) step(silent, flying, { beat, midi: null, dt: 0.02 * flying.secondsPerBeat });
    assert(silent.open === WIDEST && flown(course(1.5), oneNote(53)).state.open > 1.5, 'silence leaves them, a voice far off opens them');
});

test('flight reach: in a ring there\'s no "Higher", and the strip\'s bars are as tall as the rings', () => {
    const flying = course(WIDEST);
    const at = (off) => {
        const state = flight(flying);
        state.rings[0].near = -9; // held, not caught, to see what's said
        for (let beat = 0; beat < 0.9; beat += 0.02) step(state, flying, { beat, midi: 60 + off, dt: 0.02 * flying.secondsPerBeat });
        return { level: level(state, flying, 0, 0.9), way: wayTo(state, flying, 0.9).way, reach: marksAt(state, flying, 0.9)[0].reach };
    };
    assert(at(-2).level && at(-2).way === null && at(-2).reach.down === WIDEST, 'two semitones flat of an open ring: in it');
    assert(!at(-3).level && at(-3).way === 'higher' && at(3).way === 'lower', 'out of it: which way');
});

test('flight reach: a new singer catches most of a first flight, one note held through few, and a good singer\'s rings close in two', () => {
    const before = flights(null, SINGERS.beginner);
    const now = flights(WIDEST, SINGERS.beginner);
    assert(now > before + 0.1 && now >= 0.7 && now <= 0.9, `a beginner: ${before.toFixed(2)}, and now ${now.toFixed(2)}`);
    assert(flights(null, SINGERS.flat) < 0.75 && flights(WIDEST, SINGERS.flat) > 0.85, 'the tune\'s shape, sung flat, is most of the way there');
    assert(flights(WIDEST, SINGERS.middling) > 0.93 && flights(WIDEST, SINGERS.good) > 0.99, 'and nobody catches fewer');
    const next = flown(course(WIDEST), SINGERS.good, 1).state.open;
    assert(next < 1.7 && flown(course(next), SINGERS.good, 2).state.open < 1.2, `the rings close in on a good singer in two short flights: ${next}`);
    const comfortable = 60 + 0.4 * 9; // where the key puts the singer's own note (keyFromNote)
    assert(flown(course(WIDEST), oneNote(comfortable)).share < 0.4, 'their own note held all through');
    for (let midi = 59; midi <= 70; midi += 0.5) assert(flown(course(WIDEST), oneNote(midi)).share < 0.55, `${midi} held all through`);
});

test('flight reach: scores compare, however open the rings were', () => {
    assert(worthOf({ up: CLOSEST, down: CLOSEST }) === 1 && worthOf({ up: 2.2, down: 2.2 }) === 0.5, 'a ring twice as easy counts half');
    const score = (open, singer) => flights(open, singer, 'score', 12);
    assert(score(WIDEST, SINGERS.good) < score(CLOSEST, SINGERS.good), 'a good singer scores no more for easier rings');
    assert(score(WIDEST, SINGERS.beginner) < score(WIDEST, SINGERS.middling) && score(WIDEST, SINGERS.beginner) < score(CLOSEST, SINGERS.middling), 'and singing better always scores more');
    assert(score(CLOSEST, SINGERS.good) === score(null, SINGERS.good), 'closed, a flight is what it always was');
});

test('flight reach: a shared flight says how open its rings were only when one was wider than the closest', () => {
    const at = (open, singer) => openOf(flown(course(open), singer).state, course(open));
    assert(at(WIDEST, SINGERS.good) === WIDEST && at(CLOSEST, SINGERS.beginner) === CLOSEST, 'opened on the way counts too');
    assert(at(CLOSEST, SINGERS.good) === null && at(null, SINGERS.beginner) === null, 'the closest all the way: nothing to say');
});

test('flight reach: a flight starts where the last one ended, or by what the app knows', () => {
    assert(openFor() === WIDEST, 'nothing known: open');
    assert(openFor({ kept: 1.6, lessons: [20] }) === 1.6 && openFor({ kept: 9 }) === WIDEST && openFor({ kept: 0 }) === CLOSEST, 'the last flight');
    assert(openFor({ lessons: [90, 95, 100] }) === 1.5 && openFor({ lessons: [40, null, 55] }) === WIDEST, 'the lessons');
    assert(openFor({ lessons: [77] }) === Math.round(openFor({ lessons: [77] }) * 100) / 100, 'a number a share can carry');
});

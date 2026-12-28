// The song comes to a singer who has lost its key (js/flight-key.js, docs/kite-game-plan.md): one who sings the tune right in another key catches it again from the next line on, nobody else is
// moved for, never while a word is due, and a flight kept or shared makes the same move at the same moment.
import { besideBest } from '/js/flight-better.js';
import { between, frameOf, heightIn, heightsOf, viewOf } from '/js/flight-frame.js';
import { asSung, BY_KEY, inKey, keyAt, keyOf, mayFollow } from '/js/flight-key.js';
import { flightLine, fly, movesIn, packLine, unpackLine } from '/js/flight-line.js';
import { clefOf, staffOf } from '/js/flight-staff.js';
import { courseFlown, courseFrom, everyNote, flight, result, RULES, step } from '/js/kite-game.js';
import { assert, close, test } from './harness.js';
import { oneNote, singing, SINGERS } from './made-singers.js';

const song = (id) => fetch(`/templates/${id}.json`).then((r) => r.json());
const STEP = 1 / 60;
const courseOf = (template, rules = BY_KEY) => courseFrom(template, { open: 2.5, rules });

/** Sung live, `off(seconds)` semitones from the tune: the state, the line that's kept, and the plane's height and the key a step at a time. */
function sung(course, off, singer = { late: 0.05, wander: 0.2 }) {
    const [state, ear, spb] = [flight(course), flightLine(course), course.secondsPerBeat];
    const sing = singing(course, singer, 3);
    const seen = [];
    for (let seconds = -course.countIn * spb; !state.done; seconds += STEP) {
        const midi = seconds < 0 ? null : sing(seconds);
        step(state, course, { beat: seconds / spb, midi: ear.hear(seconds, midi === null ? null : midi + off(seconds)), dt: STEP });
        seen.push({ beat: seconds / spb, y: state.y, key: state.key, heard: state.heard });
    }
    return { state, seen, line: ear.line, caught: result(state).stars / result(state).rings };
}
const from = (course, line, by) => (seconds) => (seconds >= course.phrases[line][0] * course.secondsPerBeat - 0.1 ? by : 0);

test('flight key: it is off, and on only for one alone on a speaker with the rings still wide', () => {
    assert(!mayFollow({ speaker: true, open: 2.5 }) && !mayFollow({ speaker: true, open: 2.5, on: false }), 'never unless the switch says so');
    assert(mayFollow({ speaker: true, open: 2.5, on: true }), 'a first flight on a speaker');
    assert([{ speaker: false }, { open: 1.2 }, { open: null }, { alone: false }].every((but) => !mayFollow({ speaker: true, open: 2.5, on: true, ...but })), 'and nobody else');
});

test('flight key: one who slips a fourth down, or a third up, catches the tune again from the next rest on', async () => {
    const template = await song('amazing-grace');
    for (const by of [-5, 4]) {
        const [now, was] = [courseOf(template), courseOf(template, RULES)];
        const [comes, stays] = [sung(now, from(now, 1, by)), sung(was, from(was, 1, by))];
        assert(stays.state.moves.length === 0 && stays.state.key === 0 && stays.caught < 0.5, `by the rules before it, lost: ${stays.caught}`);
        assert(comes.caught > stays.caught + 0.3, `${by}: ${stays.caught} and now ${comes.caught}`);
        assert(comes.state.moves.length === 1 && comes.state.moves[0].by === by, `once, by all of it: ${JSON.stringify(comes.state.moves)}`);
    }
});

test('flight key: where the lines are too short to say it one by one, the ones before a rest say it together', async () => {
    const course = courseOf(await song('row-row-row'));
    for (const [line, since] of [[0, 0], [4, 16]]) {
        const { state, caught } = sung(course, from(course, line, -5));
        assert(caught > 0.6 && state.moves.length === 1 && state.moves[0].by === -5, `from line ${line + 1}: ${caught}, ${JSON.stringify(state.moves)}`);
        close(state.moves[0].since, since, 0.01, 'from the first of them');
    }
    const half = sung(course, from(course, 1, -5)).state.moves[0]; // lost in the second of the two: said once both of a pair are
    assert(half.by === -5 && half.since >= course.phrases[1][0] - 0.01, `never put down to a line sung true: ${JSON.stringify(half)}`);
});

test('flight key: the move is all in the rest, with no word due, and the plane is carried, never thrown', async () => {
    const course = courseOf(await song('amazing-grace'));
    const { state, seen } = sung(course, from(course, 1, -5));
    const [{ from: begins, to, since }] = state.moves;
    const due = everyNote(course.notes.flatMap((ring) => ring.sung ?? [ring])).filter(({ beat, length }) => beat < to && beat + length > begins + 0.01);
    assert(due.length === 0, `no note is due from ${begins} to ${to}: ${JSON.stringify(due)}`);
    assert((to - begins) * course.secondsPerBeat >= 0.29, 'never in a blink');
    close(since, course.phrases[1][0], 0.6, 'known to be there from the line it was heard in');
    const way = seen.filter(({ beat }) => beat >= begins - 0.05 && beat <= to + 0.05);
    assert(way.every(({ y }, i) => !i || Math.abs(y - way[i - 1].y) < 0.6), 'a glide');
    close(way.at(-1).key, 5, 1e-9, 'and it is there before the next word');
});

test('flight key: sung true, badly, on one note or hardly at all, nothing moves, and a flight is what the rules before gave', async () => {
    for (const id of ['twinkle-twinkle-little-star', 'amazing-grace']) {
        const template = await song(id);
        const [now, was] = [courseOf(template), courseOf(template, RULES)];
        const some = { true: SINGERS.good, middling: SINGERS.middling, flat: SINGERS.flat, 'one note': oneNote(now.notes[0].midi), 'one low note': oneNote(now.notes[0].midi - 6) };
        for (const [who, singer] of Object.entries(some)) {
            const [a, b] = [sung(now, () => 0, singer).state, sung(was, () => 0, singer).state];
            assert(a.moves.length === 0, `${id}, ${who}: stays`);
            assert(a.score === b.score && a.y === b.y && JSON.stringify(a.rings) === JSON.stringify(b.rings), `${id}, ${who}: the same flight`);
        }
    }
});

test('flight key: which lines say a key', () => {
    const tune = [60, 62, 64, 65, 67, 64, 60];
    const line = (off) => tune.map((midi, i) => ({ midi, off: off(i) }));
    assert(keyOf(line(() => -5.2)) === -5 && keyOf(line((i) => 4 + 0.3 * (i % 2))) === 4, 'the tune, in another');
    assert(keyOf(line(() => -1.6)) === 0, 'only flat');
    assert(keyOf(line((i) => 58 - tune[i])) === 0 && keyOf(line((i) => 2 * (60 - tune[i]) - 4)) === 0, 'one note, or the tune upside down');
    assert(keyOf(line(() => -5).slice(0, 5)) === 0, 'too little of it');
    assert(keyOf([60, 60, 61, 60, 61, 60, 60].map((midi) => ({ midi, off: -5 }))) === 0, 'a line that hardly moves could be any');
});

test('flight key: kept or shared, it makes the same move again, and older flights are flown as they were', async () => {
    const template = await song('amazing-grace');
    const course = courseOf(template);
    const { state, line } = sung(course, from(course, 1, -5));
    const kept = unpackLine(packLine(line));
    const again = courseFlown(template, { open: 2.5, rules: BY_KEY }, null);
    const state2 = flight(again);
    fly(state2, again, kept).until(Infinity);
    assert(JSON.stringify(state2.moves) === JSON.stringify(state.moves) && JSON.stringify(state2.rings) === JSON.stringify(state.rings) && state2.score === state.score, 'the same');
    const [known] = movesIn(again, kept);
    assert(known.by === -5, 'and it is known before it is flown');
    for (const when of ['from', 'to', 'since']) close(known[when], state.moves[0][when], 1e-6, when);
    for (const rules of [1, 2, 3]) assert(movesIn(courseFlown(template, { open: 2.5, rules }, null), kept).length === 0, `version ${rules} never moves`);
});

test('flight key: the staff is true in the new key, the rings keep their places on it, and all of it is in the picture on the way', async () => {
    const course = courseOf(await song('amazing-grace'));
    const moved = inKey(course, -5);
    assert(course.second.length && moved.second.every(({ midi, beat }, i) => midi === course.second[i].midi - 5 && beat === course.second[i].beat), 'the second tune its rings play is in it too');
    assert(moved.key !== course.key && staffOf(moved).signature.length !== staffOf(course).signature.length && clefOf(moved) === clefOf(course), 'its own signature, the same clef');
    const [at, there] = [heightsOf(course), heightsOf(moved)];
    for (const { midi } of everyNote(course.notes)) close(at(midi), there(midi - 5), 1e-9, 'one height in both keys');
    for (const [width, height, lens] of [[390, 844, 54], [844, 390, 40], [1440, 900, 40]]) {
        const screen = { width, height, lens };
        const ends = [[0, course], [1, moved]].map(([u, one]) => [between(course, course, moved, u).view(screen).center, viewOf(frameOf(one), screen).center]);
        for (const [a, b] of ends) close(a, b, 1e-9, 'it begins and ends as each key is hung');
        for (const u of [0, 0.25, 0.5, 0.75, 1]) {
            const way = between(course, course, moved, u);
            const view = way.view(screen);
            const heights = [...way.frame.lines, way.frame.low, way.frame.high].map((y) => heightIn(view, way.frame, y));
            assert(heights.every((y) => y > 0 && y < height), `${width} px, ${u} of the way: ${heights}`);
        }
        const own = between(course, course, moved, 1).staff;
        for (const note of everyNote(course.notes)) close(own.stepOf(note.midi), staffOf(moved).stepOf(note.midi - 5), 1e-9, 'a note is asked for as the flight has it, and stands where it is sung');
    }
});

test('flight key: the piano plays each line in the key it was sung in, its chords with it', async () => {
    const template = await song('amazing-grace');
    const course = courseOf(template);
    const { state, line } = sung(course, from(course, 1, -5));
    const { template: heard, course: flown } = asSung(template, course, state.moves);
    const { since } = state.moves[0];
    assert(flown.shift === course.shift - 5, 'in the key most of it was in');
    template.parts[0].guide.notes.forEach(({ beat, pitch }, i) => {
        const now = heard.parts[0].guide.notes[i].pitch + flown.shift;
        assert(!Number.isFinite(pitch) || now === pitch + course.shift + keyAt(state.moves, beat, true), `the note at ${beat}`);
    });
    const pc = (n) => ((n % 12) + 12) % 12;
    const chordAt = (chords, beat) => chords.findLast((chord) => chord.beat <= beat + 0.01) ?? chords[0];
    for (const beat of [0, since, since + 6]) assert(pc(chordAt(heard.chords, beat).root + flown.shift) === pc(chordAt(template.chords, beat).root + course.shift + keyAt(state.moves, beat, true)), `the chord at ${beat}`);
    assert(asSung(template, course, []).template === template, 'and one that never moved is left alone');
    assert(line.heard.some((reading) => reading), 'it was sung');
});

test('flight key: a score with the key moved is never told as better or worse than one without', () => {
    const own = { stars: 20, rings: 24, plain: 4000, score: 4600 };
    const had = besideBest(own).best;
    assert(had.by === RULES, 'as before');
    const more = besideBest({ ...own, stars: 23, score: 6000, moved: true }, had);
    assert(!more.newBest && !more.better && more.best.stars === 23 && more.best.by === BY_KEY, 'the one with more rings is kept, and nothing is said');
    assert(besideBest({ ...own, stars: 12, score: 6000, moved: true }, had).best.stars === 20, 'one with fewer takes no best away');
    const next = besideBest({ ...own, stars: 23, score: 7000, moved: true }, more.best);
    assert(next.newBest && next.better, 'like with like');
});

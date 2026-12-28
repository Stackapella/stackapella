// The one thing to do better, said on the line offered again (js/flight-advice.js): right when the flight plainly shows it, and nothing at all for everybody else.
import { againFor, betterFor } from '/js/flight-advice.js';
import { STEP } from '/js/flight-ears.js';
import { flightLine } from '/js/flight-line.js';
import { courseFrom, everyNote, flight, step } from '/js/kite-game.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, test } from './harness.js';
import { oneNote, SINGERS, singing } from './made-singers.js';

const songs = () => Promise.all(FREE_SONGS.map((id) => fetch(`/templates/${id}.json`).then((answer) => answer.json())));

/** `sing` flown over the course, as the rules and the kept line have it. */
function flew(course, sing) {
    const state = flight(course);
    const ear = flightLine(course);
    for (let at = -course.countIn * course.secondsPerBeat; !state.done; at += STEP) step(state, course, { beat: at / course.secondsPerBeat, midi: ear.hear(at, at < 0 ? null : sing(at)), dt: STEP });
    return { state, line: ear.line };
}
/** What's said of it, of the whole song and of its notes from `from` to `to`. */
function said(course, sing, [from, to] = []) {
    const { state, line } = flew(course, sing);
    return betterFor(course, line, { octave: state.octave, ...(to ? { from, to } : {}) });
}
/** And the line it's offered again on, after three stars. */
function offered(course, sing, stars = 3) {
    const { state, line } = flew(course, sing);
    return againFor(state, course, line, { stars });
}
/** Somebody who sings well, but for `fault(note, before, share)`: semitones off that note, that far through it. */
function faulty(course, seed, fault) {
    const fine = singing(course, { late: 0.05, slide: 0.04, wander: 0.15, jitter: 0.05 }, seed);
    const notes = everyNote(course.notes.flatMap((ring) => ring.sung ?? [ring]));
    return (at) => {
        const midi = fine(at);
        const beat = (at - 0.05) / course.secondsPerBeat;
        const i = notes.findLastIndex((note) => beat >= note.beat);
        return midi === null || i < 0 ? midi : midi + fault(notes[i], notes[i - 1], (beat - notes[i].beat) / notes[i].length);
    };
}
const nth = (course, share) => {
    const heights = everyNote(course.notes.flatMap((ring) => ring.sung ?? [ring])).map(({ midi }) => midi).sort((a, b) => a - b);
    return heights[Math.floor(heights.length * share)];
};

test('flight advice: high notes sung low and low notes sung high are told, only of a line that has them, and of a small miss nothing', async () => {
    const told = { high: 0, low: 0 };
    const all = await songs();
    for (const [n, song] of all.entries()) {
        const course = courseFrom(song);
        const [top, foot] = [nth(course, 0.7), nth(course, 0.3)];
        const high = said(course, faulty(course, n + 1, (note) => (note.midi >= top ? -1.2 : 0)));
        const low = said(course, faulty(course, n + 1, (note) => (note.midi <= foot ? 1.2 : 0)));
        assert(high === 'high' || high === null, `${song.id}, high notes low: ${high}`);
        assert(low === 'low' || low === null, `${song.id}, low notes high: ${low}`);
        told.high += high === 'high';
        told.low += low === 'low';
        assert(said(course, faulty(course, n + 1, (note) => (note.midi >= top ? -0.3 : 0))) === null, `${song.id}: a third of a semitone is nothing to say`);
    }
    assert(told.high >= all.length * 0.6 && told.low >= all.length * 0.6, `told: ${JSON.stringify(told)} of ${all.length}`);
    const course = courseFrom(all.find(({ id }) => id === 'twinkle-twinkle-little-star'));
    const top = nth(course, 0.7);
    const without = course.notes.findIndex((_, i) => course.notes.slice(i, i + 3).every(({ midi }) => midi < top));
    const sing = () => faulty(course, 1, (note) => (note.midi >= top ? -1.2 : 0));
    assert(said(course, sing()) === 'high' && said(course, sing(), [without, without + 3]) === null, 'never of a line with no such note in it');
});

test('flight advice: whoever is fine, off all over, a little flat, late, shaky, breathy or on one note is told nothing', async () => {
    const singers = { ...SINGERS, late: { late: 0.35, wander: 0.2 }, shaky: { wander: 0.6, jitter: 0.35, carry: 0.2 }, 'flat all through': { bias: -0.8, wander: 0.15 }, breathy: { breathy: 0.06, wander: 0.2 } };
    for (const song of await songs()) {
        const course = courseFrom(song);
        for (const [who, singer] of Object.entries({ ...singers, 'on one note': oneNote(course.notes[0].midi) })) {
            const words = said(course, singing(course, singer, song.id.length));
            assert(words === null, `${song.id}, ${who}: ${words}`);
        }
        assert(said(course, () => null) === null, 'silence');
    }
});

test('flight advice: a flight that went well but plainly shows one thing is offered the line with most of it, and one that shows nothing no line', async () => {
    let told = 0;
    const all = await songs();
    for (const [n, song] of all.entries()) {
        const course = { ...courseFrom(song), open: 2.5 };
        const top = nth(course, 0.7);
        const line = offered(course, faulty(course, n + 1, (note) => (note.midi >= top ? -1 : 0)));
        if (line?.well) {
            told += 1;
            const [b, a] = [course.notes.slice(line.from, line.to), course.notes].map((notes) => notes.filter(({ midi }) => midi >= top).length / notes.length);
            assert(line.advice === 'high' && line.to - line.from >= 3 && b >= a, `${song.id}: ${JSON.stringify(line)}: a line with fewer high notes than the song`);
        }
        assert(offered(course, singing(course, SINGERS.good, n + 1)) === null, `${song.id}: sung well, and a line all the same`);
        assert(offered(course, singing(course, { ...SINGERS.good, bias: -0.8 }, n + 1))?.well !== true, `${song.id}: a little flat all through is no one thing`);
    }
    assert(told >= all.length * 0.6, `told: ${told} of ${all.length}`);
    // A line that did go badly is still the one offered, whatever else there is to say.
    const course = { ...courseFrom(all.find(({ id }) => id === 'twinkle-twinkle-little-star')), open: 2.5 };
    const [a, b] = course.phrases[1];
    const rough = offered(course, faulty(course, 1, (note) => (note.beat >= a && note.beat < b ? 5 : 0)), 2);
    assert(rough.well === false && course.notes[rough.from].beat >= a && course.notes[rough.to - 1].beat < b, JSON.stringify(rough));
});

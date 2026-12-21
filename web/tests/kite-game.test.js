// Evening Kite's rules (js/kite-game.js; docs/kite-game-plan.md): Amazing Grace's melody as its rings, moved into the
// singer's range; the tune sung on its beats flies through every ring; silence sinks the kite and flies through none; a
// low voice an octave down flies the same tune, and a first reading an octave out doesn't lock the wrong octave.
import { courseFrom, flight, result, ringBeat, step, wordsAt, DRIFT } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const grace = () => fetch('/templates/amazing-grace.json').then((r) => r.json());
const FPS = 60;

/** Flies the whole course, `sing(beat)` giving the reading at each frame (a MIDI number, or null for silence). */
function fly(course, sing) {
    const state = flight(course);
    const dt = 1 / FPS;
    for (let seconds = -course.beatsPerBar * course.secondsPerBeat; !state.done; seconds += dt) {
        const beat = seconds / course.secondsPerBeat;
        step(state, course, { beat, midi: sing(beat), dt });
    }
    return state;
}

/** The melody at `beat` (its notes held to the next), `lag` beats late, as a singer a moment behind the beat. */
const tune = (course, { shift = 0, lag = 0.08 } = {}) => (beat) => {
    const at = beat - lag;
    const note = [...course.notes].reverse().find((n) => at >= n.beat);
    return note && at < course.beats ? note.midi + shift : null;
};

test('kite: Amazing Grace is 32 rings in its own key with no range, moved into a low voice\'s range when it\'s known', async () => {
    const template = await grace();
    const course = courseFrom(template);
    assert(course.notes.length === 32 && course.shift === 0, `32 notes, as written: ${course.notes.length}, ${course.shift}`);
    assert(course.low === 59 && course.high === 77 && course.beatsPerBar === 3 && course.secondsPerBeat === 0.75, JSON.stringify(course));
    assert(ringBeat(course.notes[0]) === 0.5 && ringBeat(course.notes[2]) === 3.25, 'a ring hangs inside its note');
    const low = courseFrom(template, { range: { low: 43, high: 60 } });
    assert(Math.min(...low.notes.map((n) => n.midi)) >= 43 && Math.max(...low.notes.map((n) => n.midi)) <= 60, `in a baritone's range: ${low.shift}`);
});

test('kite: the tune sung on its beats flies through every ring; silence sinks the kite and flies through none', async () => {
    const course = courseFrom(await grace());
    const sung = fly(course, tune(course));
    const done = result(sung);
    assert(done.through === 32 && done.rings === 32 && done.best === 32, JSON.stringify(done));
    assert(done.steadySeconds > 15 && done.score > 32 * 100, `held steady, it scores: ${JSON.stringify(done)}`);
    assert(sung.trail.length > 500, 'the trail is kept for the end');

    const silent = fly(course, () => null);
    assert(result(silent).through === 0 && silent.y === course.low, `silent: ${result(silent).through}, ${silent.y}`);
    // Waiting through the count-in at the first note, then sinking DRIFT semitones a second.
    const state = flight(course);
    step(state, course, { beat: -1, midi: null, dt: 0.5 });
    assert(state.y === 62, 'the count-in waits');
    step(state, course, { beat: 0.5, midi: null, dt: 0.5 });
    assert(Math.abs(state.y - (62 - DRIFT * 0.5)) < 1e-9, `then it sinks: ${state.y}`);
});

test('kite: an octave down flies the same tune; a first reading an octave out never locks the wrong octave', async () => {
    const course = courseFrom(await grace());
    assert(result(fly(course, tune(course, { shift: -12 }))).through === 32, 'an octave down');
    const singer = tune(course);
    let first = true;
    const glitch = fly(course, (beat) => {
        const midi = singer(beat);
        if (midi !== null && first) {
            first = false;
            return midi + 12; // the onset's one reading an octave up
        }
        return midi;
    });
    assert(result(glitch).through === 32 && glitch.octave === 0, `${result(glitch).through}, octave ${glitch.octave}`);
});

test('kite: a wrong tune misses its rings and breaks the run; the words show the phrase with the sung word lit', async () => {
    const course = courseFrom(await grace());
    const wrong = fly(course, (beat) => (beat > 12 && beat < 24 ? 60 : tune(course)(beat)));
    const done = result(wrong);
    assert(done.through < 32 && done.best < 32 && wrong.rings.some((ring) => ring.state === 'missed'), JSON.stringify(done));
    const words = wordsAt(course, 1.2);
    assert(words.map((w) => w.text).join(' ') === 'Amazing grace, how sweet the sound', words.map((w) => w.text).join(' '));
    assert(words.find((w) => w.now)?.text === 'Amazing', 'the word being sung is lit');
    assert(wordsAt(course, -2)[0].text === 'Amazing', 'the first line shows through the count-in');
});

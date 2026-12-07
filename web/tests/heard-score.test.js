// A step that only listens for a voice (`score: "heard"`, Your first song's part lessons; js/lesson-scores.js heardTake):
// any take we hear passes, at any pitch, with no percent; silence, or a cough, doesn't.
import { layout, scorePlayTake } from '/js/components/exercise.js';
import { HEARD_SECONDS, heardTake } from '/js/lesson-scores.js';
import { RATE, sing } from './fixtures/singer.js';
import { assert, test } from './harness.js';

const EXERCISE = { tempo: 60, score: 'heard', notes: [{ beat: 0, length: 4, step: 0 }, { beat: 4, length: 4, step: 2 }] };

/** The step's take scored as the lesson does, sung as `o` says (fixtures/singer.js), over `seconds`. */
function scored(o = {}, exercise = EXERCISE) {
    const laid = layout(exercise, 57, 'play');
    const end = laid.end + 1;
    return { laid, ...scorePlayTake({ track: sing(laid.target, 1, end, o), laid, exercise, beatSeconds: 1, strictness: 'relaxed' }) };
}

test('heard: a take in tune, a fourth flat or on the wrong octave all pass, with no percent', () => {
    for (const o of [{}, { offset: -500 }, { octave: -1 }, { per: () => 300 }]) {
        const take = scored(o);
        assert(take.sounded === true, `heard, sung ${JSON.stringify(o)}`);
        assert(take.percent === null, `no percent, sung ${JSON.stringify(o)}: ${take.percent}`);
    }
});

test('heard: one note of the two is enough; silence is not', () => {
    assert(scored({ silent: [1] }).sounded === true, 'one note sung');
    const none = scored({ silent: [0, 1] });
    assert(none.sounded === false && none.percent === null, 'nothing sung');
});

test('heard: half a second of voice in the turn, not a cough, and not a sound outside it', () => {
    const target = [{ start: 4, end: 8, pitch: 57 }];
    const track = (from, seconds) => {
        const hz = new Float32Array(12 * RATE);
        hz.fill(220, Math.round(from * RATE), Math.round((from + seconds) * RATE));
        return { hz, rate: RATE };
    };
    assert(heardTake(track(5, HEARD_SECONDS), target), 'half a second');
    assert(!heardTake(track(5, HEARD_SECONDS / 2), target), 'a cough');
    assert(heardTake(track(3.6, 0.6), target), 'a little early');
    assert(!heardTake(track(0, 3), target), 'before the turn');
    assert(!heardTake(track(9, 2), target), 'after the turn');
});

test('heard: every other step keeps its percent, and says nothing of heard', () => {
    const take = scored({}, { ...EXERCISE, score: undefined });
    assert(take.sounded === null && take.percent > 0, `a scored step: ${take.percent}`);
});

// Listen, then your turn (js/turns.js, Hillel's 8a): which steps have it, the words it opens with, and a turn sung on its own
// scored just as it was inside the whole run.
import { layout, placedAt, scorePlayTake } from '/js/components/exercise.js';
import { SING2 } from '/js/sing2.js';
import { onTheBeat, titleAndLine, TURNS_SONGS, TURNS_UNIT_1, turnsOn } from '/js/turns.js';
import { assert, test } from './harness.js';

const step = (exercise) => ({ kind: 'play', exercise: { turn: true, ...exercise } });

test('turns: every listen-then-sing step, song courses too, with unit 1 and song courses each by its switch', () => {
    assert(turnsOn(step(), { unit: 1 }) && turnsOn(step(), { course: { id: 'folk' }, unit: 0 }), "the beginner course's unit 2, and an extra course's first");
    assert(turnsOn(step(), { unit: 0 }) === (TURNS_UNIT_1 || SING2) && turnsOn(step(), { course: { id: 'x' }, song: true }) === TURNS_SONGS, 'unit 1 and song courses: their switches');
    assert(TURNS_SONGS === true, 'song courses in turns, since 2026-12-29');
    assert(!turnsOn(step({ turn: false }), { unit: 2 }) && !turnsOn({ kind: 'try', exercise: { turn: true } }, { unit: 2 }) && !turnsOn(step({ score: 'heard' }), { unit: 2 }) && !turnsOn(null, {}), 'sung along, waited for, or only heard');
    assert(onTheBeat({ answer: [] }) && onTheBeat({ rhythm: 'swing' }) && !onTheBeat({ drone: {} }) && !onTheBeat(null), 'an answer or a rhythm comes in on the beat');
});

test("turns: a step's words as a title and a line, none of them made up", () => {
    const both = (text, headline) => JSON.stringify(Object.values(titleAndLine(text, headline)));
    assert(both('Now three notes. Listen to all three, then sing them back.') === '["Now three notes","Listen to all three, then sing them back."]');
    assert(both('Listen, then sing it back.') === '["Listen, then sing it back.",""]', 'one sentence is its title');
    assert(both('Now on "ee." On the top note, let it turn.') === '["Now on \\"ee.\\"","On the top note, let it turn."]', 'a quoted end');
    assert(both(`${'Very '.repeat(14)}long. Then sing.`).endsWith(',""]'), 'a long first sentence is no title');
    assert(both('Listen, then sing them back.', 'Three notes in a row') === '["Three notes in a row","Listen, then sing them back."]', "the course's own headline first");
    assert(both(undefined) === '["",""]');
});

test('turns: your turn sung on its own scores as it did inside the whole run', () => {
    const exercise = { tempo: 72, turn: true, notes: [{ beat: 0, length: 2, step: 0 }, { beat: 3, length: 2, step: 2 }, { beat: 6, length: 2, step: -3 }] };
    const laid = layout(exercise, 60);
    const beatSeconds = 60 / 72;
    const rate = 100; // the pitch track's frames a second
    const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
    const sung = (from) => Float32Array.from({ length: Math.ceil((laid.end * beatSeconds - from) * rate) }, (_, i) => {
        const beat = (from + i / rate) / beatSeconds;
        const note = laid.target.find((n) => beat >= n.beat && beat < n.beat + n.length);
        return note ? hz(note.pitch + (note === laid.target[2] ? 0.9 : 0.05)) : 0; // the third a semitone out
    });
    const turnFrom = laid.turnFrom * beatSeconds;
    const score = (track) => scorePlayTake({ track: { hz: track, rate, loudness: track.map((v) => (v ? 0.2 : 0)) }, laid, exercise, beatSeconds, strictness: 'relaxed' });
    const whole = score(sung(0));
    const alone = score(placedAt(sung(turnFrom), Math.round(turnFrom * rate)));
    assert(whole.percent !== null && whole.percent === alone.percent, `${whole.percent} and ${alone.percent}`);
    const lit = (r) => r.score.notes.map((n) => n.level).join();
    assert(lit(whole) === lit(alone) && whole.score.notes.filter((n) => n.level === 'lit').length === 2, lit(whole));
});

// Singing freely with a shared flight (js/flight-together.js): the sky answers a harmony and never says a word about anything else.
import { STEP } from '/js/flight-ears.js';
import { flightLine } from '/js/flight-line.js';
import { drawnLine, flyFree, foldFor, freeFlight, meeting, sangLast, soar, sungBy } from '/js/flight-together.js';
import { courseFrom, wayTo } from '/js/kite-game.js';
import { assert, close, test } from './harness.js';

const notes = [[0, 4, 60], [4, 4, 64], [8, 3, 67], [12, 4, 60]].map(([beat, length, pitch]) => ({ beat, length, pitch, lyric: 'la' }));
const song = { id: 'long', tempo: 60, timeSignature: '4/4', chords: [{ beat: 0, root: 0, quality: 'maj' }], sections: [{ phrases: [[0, 16]] }], parts: [{ key: 'tune', melody: true, range: { low: 60, high: 67 }, guide: { notes } }] };
const course = courseFrom(song);
const tuneAt = (beat) => notes.find((note) => beat >= note.beat && beat < note.beat + note.length)?.pitch ?? null;

/** What a voice `pitchAt(beat)` leaves, as flight-line.js keeps it. */
function lineOf(pitchAt) {
    const ear = flightLine();
    for (let at = -4; at < 17.5; at += STEP) ear.hear(at, pitchAt(at));
    return ear.line;
}
const theirs = lineOf(tuneAt);

/** A friend singing `pitchAt(beat)` with the tune: the state after it, and the most each answer came to. */
function together(pitchAt) {
    const state = freeFlight(course);
    const other = sungBy(theirs);
    const most = { close: 0, braid: 0, light: 0 };
    const heights = [];
    for (let at = -4; !state.done; at += STEP) {
        soar(state, course, { seconds: at, midi: pitchAt(at), dt: STEP, theirs: other });
        for (const name of Object.keys(most)) most[name] = Math.max(most[name], state.sky[name]);
        heights.push([at, state.y]);
    }
    return { state, most, heights };
}

test('flight together: how two voices meet', () => {
    const chord = [0, 4, 7];
    assert(meeting(60, 60.3, chord) === 'close', 'the same note, nearly');
    assert(meeting(48.2, 60, chord) === 'close', 'an octave under');
    for (const [name, up] of [['a minor third', 3], ['a third', 4], ['a fourth', 5], ['a fifth', 7], ['a minor sixth', 8], ['a sixth', 9], ['a tenth', 16], ['a third under', -4]]) assert(meeting(60 + up, 60, null) === 'braid', name);
    for (const [name, up] of [['a second', 1], ['a whole tone', 2], ['a tritone', 6], ['a seventh', 10], ['between a second and a third', 2.5]]) assert(meeting(60 + up, 60, null) === null, name);
    assert(meeting(62, 60, [2, 7, 11]) === 'light', 'a second that belongs to the chord');
    assert(meeting(64.2, null, chord) === 'light', 'a note of the chord while they breathe');
    assert(meeting(65, null, chord) === null, 'one that is not');
    assert(meeting(null, 60, chord) === null, 'silence');
});

test('flight together: thirds braid and leave a star each, never a miss', () => {
    const { state, most } = together((beat) => (tuneAt(beat) === null ? null : tuneAt(beat) + 4));
    assert(most.braid === 1 && most.close === 0, JSON.stringify(most));
    assert(state.sky.stars.length === 4, `a star for each of four held notes: ${state.sky.stars.length}`);
    assert(state.sky.stars.every((star) => star.kind === 'braid'), 'all of them harmonies');
    assert(state.score === 0 && state.rings.every((ring) => ring.state === 'other'), 'no score and no rings');
    assert(state.events.every((event) => event.type === 'harmony'), 'nothing said of a miss');
});

test('flight together: a low voice on the tune flies with it, warm vibrato and all', () => {
    const { state, most, heights } = together((beat) => (tuneAt(beat) === null ? null : tuneAt(beat) - 12 + 0.5 * Math.sin(2 * Math.PI * 5.5 * beat)));
    assert(most.close === 1 && most.braid === 0, JSON.stringify(most));
    assert(state.sky.stars.length === 4, `stars: ${state.sky.stars.length}`);
    assert(heights.every(([, y]) => y >= course.low - 0.5 && y <= course.high + 0.5), 'in the picture all the way');
});

test('flight together: a note that meets nothing is only a note', () => {
    const { state, most } = together((beat) => (tuneAt(beat) === null ? null : tuneAt(beat) + 1.5));
    assert(Math.max(most.close, most.braid, most.light) === 0, JSON.stringify(most));
    assert(state.sky.stars.length === 0 && state.events.length === 0 && !state.glow, 'nothing said');
    assert(state.sky.sung.flat().length > 20, 'and its line is kept for the end');
    const quiet = together(() => null);
    assert(quiet.state.done && quiet.heights.every(([, y]) => y === quiet.heights[0][1]), 'a silent friend flies level to the end');
});

test('flight together: a brush with a harmony never flickers', () => {
    const { most } = together((beat) => 61.5 + (beat > 0 && (beat + 0.5) % 1 < 0.2 ? 2.5 : 0)); // a fifth of a second on a harmony at a time
    assert(most.braid === 0 && most.close === 0, JSON.stringify(most));
});

test('flight together: the octave stays through a high note and moves only for a voice gone out of the picture', () => {
    assert(foldFor(course, 40) === 24 && foldFor(course, 63) === 0, `${foldFor(course, 40)}`);
    const up = together((beat) => (beat < 8 ? 48 : beat < 8.3 ? 62 : 48));
    assert(up.state.sky.fold === 12, 'a short leap out and back');
    const gone = together((beat) => (beat < 6 ? 48 : 72));
    const jumps = gone.heights.slice(1).map(([, y], i) => Math.abs(y - gone.heights[i][1]));
    assert(gone.state.sky.fold !== 12 && gone.heights.at(-1)[1] < course.high, 'a voice that stays there is brought back');
    assert(Math.max(...jumps) < 5, 'without a jump');
});

test('flight together: watched again it is the same flight', () => {
    const pitchAt = (beat) => (tuneAt(beat) === null ? null : tuneAt(beat) + (beat < 6 ? 4 : -5) + 0.1 * Math.sin(beat * 9));
    const ear = flightLine();
    const live = freeFlight(course);
    const other = sungBy(theirs);
    for (let at = -4; !live.done; at += STEP) soar(live, course, { seconds: at, midi: ear.hear(at, pitchAt(at)), dt: STEP, theirs: other });
    const again = freeFlight(course);
    const film = flyFree(again, course, JSON.parse(JSON.stringify(ear.line)), theirs);
    for (let t = -1; !again.done; t += 1 / 13) film.until(t);
    assert(JSON.stringify(again.sky.stars) === JSON.stringify(live.sky.stars) && live.sky.stars.length > 0, JSON.stringify(again.sky.stars));
    close(again.y, live.y, 1e-9, 'at the same height');
});

test('flight together: a first reading an octave out never sets where a voice is drawn', () => {
    const blip = together((beat) => (beat < 0 ? null : beat < 0.03 ? 78 : 66));
    assert(blip.state.sky.fold === foldFor(course, 66), `drawn ${blip.state.sky.fold} away`);
    const points = blip.state.sky.sung.flat().map(({ midi }) => midi);
    assert(points.length > 10 && points.slice(3).every((midi) => Math.abs(midi - 66 - blip.state.sky.fold) < 1), 'and its line at the end has no spike');
});

test('flight together: no word of higher or lower when singing freely', () => {
    const { state } = together(() => 50);
    assert(wayTo({ ...state, offFor: 9 }, course, 1) !== null && wayTo({ ...state, offFor: 9 }, { ...course, free: true }, 1) === null, 'only a song with its own notes to sing says so');
});

test('flight together: the line drawn at the end is a curve, with no slips in it', () => {
    const run = (from, pitches) => pitches.map((midi, i) => ({ beat: from + i * 0.1, midi }));
    const sung = [run(0, [...Array(12).fill(60), ...Array(12).fill(64)]), run(3, [75, 75, 75]), []];
    const [line, ...more] = drawnLine({ sung });
    assert(more.length === 0, 'a slip is no line');
    for (const [got, want] of [[line[0].beat, 0], [line[0].midi, 60], [line.at(-1).beat, 2.3], [line.at(-1).midi, 64]]) close(got, want, 1e-6);
    assert(line.slice(1).every(({ midi }, i) => Math.abs(midi - line[i].midi) < 2.5), JSON.stringify(line));
});

test('flight together: the last note is made by the voice that sang it, never by silence or a breath into it', () => {
    const last = course.notes.at(-1);
    const sang = (heardAt) => {
        const held = { sung: 0 };
        let made = false;
        for (let beat = last.beat - 2; beat < last.beat + last.length + 2; beat += 0.02) {
            made = sangLast(held, course, { beat, heard: heardAt((beat - last.beat) / last.length) ? last.midi : null, dt: 0.02 * course.secondsPerBeat });
        }
        return made;
    };
    assert(!sang(() => false), 'silence');
    assert(!sang((k) => k < 0.1), 'the note before, held a moment too long');
    assert(!sang((k) => k > 1), 'singing on after the song');
    assert(sang((k) => k > 0 && k < 1), 'held to its end');
    assert(sang((k) => k > 0.3), 'come to late, and held');
});

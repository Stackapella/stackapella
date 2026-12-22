// Where a pitch is in Fly the Song's picture (js/flight-frame.js; docs/kite-game-plan.md, "Reading the height").
import { distanceOf, frameOf, heightIn, NEAREST, shiftOf, unitOf, viewOf } from '/js/flight-frame.js';
import { assert, test } from './harness.js';

const course = (...pitches) => ({ low: Math.min(...pitches) - 3, forks: [], notes: pitches.map((midi, i) => ({ beat: i, length: 1, midi })) });
const SCREENS = [[390, 844, 60], [360, 640, 60], [844, 390, 48], [1440, 900, 48]];

test('flight frame: the whole song is in the picture, its lowest note low and its highest high, each semitone the same step', () => {
    for (const song of [course(62, 74), course(55, 76), course(60, 61, 63), course(60)]) for (const [width, height, lens] of SCREENS) {
        const frame = frameOf(song);
        const view = viewOf(frame, { width, height, lens });
        const at = (midi) => heightIn(view, frame, (midi - song.low) * unitOf(song));
        const pitches = song.notes.map((note) => note.midi);
        const [low, high] = [at(Math.min(...pitches)), at(Math.max(...pitches))];
        assert(high >= 75.99 && low <= height - (height < 500 ? 84 : 150) + 0.01 && low >= high, `${width} by ${height}: ${high} to ${low}`);
        assert(Math.abs(at(60) - at(61) - (at(70) - at(71))) < 1e-9 && at(60) - at(61) > 10, `${width} by ${height}: a step is a step`);
        assert(view.sinks > low + 10 && view.sinks <= height - 64, 'a voice under the song has somewhere to go, off the words');
        assert(view.distance >= NEAREST - 1e-9, 'never in close-up');
    }
});

test('flight frame: a narrow song takes bigger steps, never so big that a semitone is a leap', () => {
    assert(unitOf(course(55, 76)) === 0.7 && unitOf(course(60, 63)) === 1.2 && unitOf(course(60)) === 1.2, 'between its least and its most');
    assert(Math.abs(unitOf(course(62, 74)) * 12 - 9.5) < 1e-9, 'an octave is as high as a wide song');
    assert(unitOf({ ...course(62, 69), forks: [{ beat: 0, length: 1, midi: 52 }] }) === 0.7, 'the harmony counts');
});

test('flight frame: a note is drawn on one line, however high the eye and however wide the lens', () => {
    const song = course(55, 76);
    const frame = frameOf(song);
    const view = viewOf(frame, { width: 390, height: 844, lens: 60 });
    for (const eye of [frame.middle - 3, frame.middle + 1.1, frame.middle + 6]) for (const lens of [54, 60, 62.5]) for (const y of [frame.low, frame.middle, frame.high]) {
        // A level camera's own picture of it, moved up by the shift.
        const seen = (y - eye) / distanceOf(view, lens) / Math.tan((lens * Math.PI) / 360) + shiftOf(view, frame, eye);
        assert(Math.abs(((1 - seen) / 2) * 844 - heightIn(view, frame, y)) < 1e-6, `eye ${eye}, lens ${lens}, height ${y}`);
    }
});

// The tune under the singer (js/flight-guide.js) and a line flown again (js/flight-again.js); docs/fly-easy-plan.md.
import { lineCourse, lineWords, roughLine } from '/js/flight-again.js';
import { guideFor, HEARD, nearestKey, NEIGHBOR } from '/js/flight-guide.js';
import { harmonyFor, harmonyKeys } from '/js/flight-harmony.js';
import { nowNext } from '/js/flight-next.js';
import { countNow, courseFrom, flight, keyFromNote, marksAt, reachFrom, step } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const WORDS = ['Twin-', 'kle,', 'twin-', 'kle,', 'lit-', 'tle', 'star,', 'How', 'I', 'won-', 'der', 'what', 'you', 'are!'];
const TUNE = [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60];
const star = { id: 'x', key: 'C', tempo: 90, timeSignature: '4/4', chords: [], sections: [{ phrases: [[0, 8], [8, 16]] }], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 69 }, guide: { notes: TUNE.map((pitch, i) => ({ beat: i < 7 ? i : i + 1, length: i % 7 === 6 ? 2 : 1, pitch, lyric: WORDS[i] })) } }] };
/** Flown from `from` to its end, `sing(note)` the pitch at each note. */
function flown(course, sing, from = -4) {
    const state = flight(course);
    for (let beat = from; !state.done; beat += 0.02) {
        const note = course.notes.findLast((one) => beat >= one.beat);
        step(state, course, { beat, midi: note ? sing(note, course.notes.indexOf(note)) : null, dt: 0.02 * course.secondsPerBeat });
    }
    return state;
}

test('flight guide: the tune is heard while the rings are open, fades as they close, and is gone for a good singer', () => {
    assert(guideFor(2.5) === HEARD && guideFor(2) === HEARD, 'a new singer: all of it');
    assert(guideFor(1.6) > 0 && guideFor(1.6) < HEARD, 'then less');
    assert(guideFor(1.3) === 0 && guideFor(1.1) === 0 && guideFor(null) === 0, 'then none');
});

test('flight guide: a key a real voice sang in, when it is near the one asked for and in reach', () => {
    const part = { low: 60, high: 69 };
    const keys = [0, -3, -6, 3]; // C, A, F sharp, E flat
    assert(nearestKey(-4, keys, { part }) === -3 && nearestKey(1, keys, { part }) === 0 && nearestKey(-1, [0], { part }) === 0, 'the nearest');
    for (let wanted = -20; wanted < 8; wanted += 1) assert(Math.abs(nearestKey(wanted, keys, { part }) - wanted) <= 1, `four keys: ${wanted} is a half step away at most`);
    assert(nearestKey(-15, [0, -3], { part }) === -15 && nearestKey(-14, [0, -3], { part }) === -15, 'a low voice: the same key, an octave down');
    assert(nearestKey(-5, [0], { part }) === -5 && nearestKey(-5, [], { part }) === -5, 'too far, or no voice: the key they asked for');
    assert(nearestKey(-2, [0], { part, range: { low: 55, high: 67 } }) === -2, 'never up past what they can sing');
    assert(nearestKey(-2, [0], { part, range: { low: 55, high: 70 } }) === 0, 'in reach, it moves');
});

test('flight guide: with no tune under them, the note they hum or the one beside it, where a singer can sing with them', () => {
    // Twinkle's reach, its alto sung in the song's own key and three half steps up; the tune, sung in another, is no harmony for someone singing the tune.
    const template = { parts: [{ ...star.parts[0] }, { key: 'alto', range: { low: 55, high: 64 } }] };
    const part = star.parts[0].range;
    const keys = harmonyKeys(template, 'soprano', [{ partKey: 'soprano', transpose: 5 }, { partKey: 'alto', transpose: 0 }, { partKey: 'alto', transpose: 3 }]);
    assert(keys.join() === '0,3', `the harmony's keys: ${keys}`);
    const startsOn = (sung, range = null) => 60 + nearestKey(keyFromNote(template, sung, { range }), keys, { part, range: range ?? reachFrom(sung), most: NEIGHBOR });
    assert(startsOn(60) === 60 && startsOn(48) === 48 && startsOn(51) === 51, 'hummed on a key she sang in, or an octave from it: there');
    assert(startsOn(59) === 60 && startsOn(61) === 60 && startsOn(62) === 63, `beside one: that one, ${[59, 61, 62].map((sung) => startsOn(sung))}`);
    assert(startsOn(57) === 57 && startsOn(53) === 53, 'none beside it: the note they hummed');
    for (let sung = 41; sung <= 60; sung++) assert(Math.abs(startsOn(sung) - (60 + keyFromNote(template, sung))) <= 1, `never more than a half step: ${sung}`);
    assert(startsOn(62, { low: 55, high: 71 }) === 62, 'a half step up would pass what they can sing: left where it is');
    assert(nearestKey(-1, harmonyKeys(template, 'alto', [{ partKey: 'alto', transpose: 0 }]), { part, most: NEIGHBOR }) === -1, 'nobody recorded what would go behind them: never moved');
});

test('flight guide: Amazing Grace with its tune and alto sung in G and in E: who can have her behind them', () => {
    const line = (key, first, low, high) => ({ key, melody: key === 'soprano', range: { low, high }, guide: { notes: [first, high, low].map((pitch, beat) => ({ beat, length: 1, pitch })) } });
    const template = { parts: [line('soprano', 62, 62, 74), line('alto', 59, 59, 71)] };
    const voices = [0, -3].flatMap((transpose) => ['soprano', 'alto'].map((partKey) => ({ partKey, transpose, recording: { id: `${partKey} ${transpose}` } })));
    /** The hums, of A2 to D5, that end with her behind them when no tune is under them, and never more than a half step from where the note alone would start. */
    const offered = (sung, from) => {
        const part = template.parts.find(({ key }) => key === sung).range;
        return Array.from({ length: 30 }, (_, i) => 45 + i).filter((hum) => {
            const asked = keyFromNote(template, hum, { part: sung });
            const key = nearestKey(asked, harmonyKeys(template, sung, from), { part, range: reachFrom(hum), most: NEIGHBOR });
            assert(Math.abs(key - asked) <= 1, `${sung}, ${hum}: moved ${key - asked}`);
            return harmonyFor(template, sung, key, from);
        }).join(' ');
    };
    assert(offered('soprano', voices) === '46 47 48 49 50 51 59 60 61 62 63 64 65 66 70 71 72 73 74', offered('soprano', voices)); // B flat 2 to E flat 3, B3 to F sharp 4, and from B flat 4
    assert(offered('soprano', voices.slice(0, 2)) === '49 50 51', `in G alone, a low hum only: ${offered('soprano', voices.slice(0, 2))}`);
    assert(offered('alto', voices).startsWith('45 46 47 48 55 56 57 59 60'), offered('alto', voices));
});

test('flight again: the line that went worst, only when it went badly and was sung at', () => {
    const course = courseFrom(star, {});
    assert(roughLine(flown(course, (note) => note.midi), course) === null, 'sung true: none');
    const second = roughLine(flown(course, (note, i) => note.midi + (i > 3 ? 4 : 0)), course);
    assert(second.from === 4 && second.to === 8 && second.words === 'How I wonder what', JSON.stringify(second));
    assert(roughLine(flown(course, (note) => note.midi + 4), course).words === 'Twinkle, twinkle, little'.slice(0, 16), 'both: the first, as many words as fit');
    assert(roughLine(flown(course, () => null), course) === null, 'silence is no line gone wrong');
});

test('flight again: that line alone, from a bar before it: its rings, its count, its words, and the end', () => {
    const whole = courseFrom(star, {});
    const course = lineCourse(whole, { from: 4, to: 8 }); // two syllables to a ring, and the last word's own
    assert(course.starts === 8 && course.ends === 17 && whole.only === undefined, 'the song is as it was');
    assert(countNow(course, 3.9) === null && countNow(course, 4) === 1 && countNow(course, 7.9) === 4 && countNow(course, 8) === null, 'a bar counted in');
    assert(nowNext(course).at(4).map(({ index }) => index).join() === '4', 'the first ring waits in the count-in, nothing of the line before');
    assert(nowNext(course).at(14.5).map(({ index }) => index).join() === '7', 'and nothing of a line after');
    const state = flown(course, (note) => note.midi, 4);
    assert(state.rings.slice(0, 4).every((ring) => ring.state === 'other') && state.rings.slice(4).every((ring) => ring.state === 'through'), state.rings.map((ring) => ring.state[0]).join(''));
    const waiting = flight(course);
    step(waiting, course, { beat: 4.5, midi: null, dt: 1 });
    assert(waiting.y === 65 && marksAt(waiting, course, 4.5).filter((mark) => mark.kind === 'next').length === 1, 'the plane waits at its first note');
    const sheet = lineWords(course);
    assert(sheet.notes.length === 4 && sheet.phrases.length === 1 && sheet.phrases[0][0] === 8, 'its words alone');
    const first = lineCourse(whole, { from: 0, to: 4 });
    assert(nowNext(first).at(7.5).map(({ index }) => index).join() === '3' && lineWords(first).phrases.length === 1, 'the first line stops at its own end');
});

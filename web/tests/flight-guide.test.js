// The tune under the singer (js/flight-guide.js) and a line flown again (js/flight-again.js); docs/fly-easy-plan.md.
import { astrayLine, firstGo, lineCourse, lineWords, nextGo, roughLine, wordsFor } from '/js/flight-again.js';
import { guideFor, HEARD, leadFor, LED, nearestKey, NEIGHBOR } from '/js/flight-guide.js';
import { astray } from '/js/flight-praise.js';
import { harmonyFor, harmonyKeys } from '/js/flight-harmony.js';
import { nowNext } from '/js/flight-next.js';
import { countNow, courseFrom, flight, keyFromNote, marksAt, reachFrom, result, step } from '/js/kite-game.js';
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
    assert(guideFor(2) === HEARD && guideFor(2.2) === HEARD, 'rings well open: all of it');
    assert(guideFor(2.5) > HEARD * 1.35 && guideFor(2.5) < HEARD * 1.45 && guideFor(2.35) < guideFor(2.5) && guideFor(2.35) > HEARD, 'a new singer: 3 dB more, less with each ring caught');
    assert(guideFor(1.6) > 0 && guideFor(1.6) < HEARD, 'then less');
    assert(guideFor(1.3) === 0 && guideFor(1.1) === 0 && guideFor(null) === 0, 'then none');
    for (const open of [2.5, 1.8, 1.5]) assert(guideFor(open, true) > guideFor(open) && guideFor(open, true) < 0.5, `a harmony over a voice they hear, ${open}: a little more, and still under it`);
    assert(guideFor(1.3, true) === 0 && guideFor(null, true) === 0, 'and gone when the tune would be');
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
    assert(second.from === 4 && second.to === 8 && second.words === 'How I wonder what you are', JSON.stringify(second));
    assert(roughLine(flown(course, (note) => note.midi + 4), course).words === 'Twinkle, twinkle, little star', 'both: the first, by all its words');
    const long = { ...course, notes: course.notes.map((note) => ({ ...note })) };
    assert(wordsFor(long, 0, long.notes.length) === 'Twinkle, twinkle…', `too long to name whole: ${wordsFor(long, 0, long.notes.length)}`);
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

test('flight again: short of three stars the hardest line is offered, though most of it was caught', () => {
    const course = courseFrom(star, {});
    const near = flown(course, (note, i) => note.midi + (i === 5 ? 6 : 0));
    assert(roughLine(near, course) === null, 'all its stars: none');
    const line = roughLine(near, course, { stars: 2 });
    assert(line.from === 4 && line.to === 8 && line.caught === 3, JSON.stringify(line));
    assert(roughLine(flown(course, (note) => note.midi), course, { stars: 2 }) === null, 'every ring caught: none');
    assert(roughLine(flown(course, () => null), course, { stars: 0 }) === null, 'silence: none');
});

test('flight again: with little in tune the line furthest off comes next, though the rings were caught; never from a voice nothing is known of', () => {
    const course = { ...courseFrom(star, {}), open: 2.5 };
    const wide = flown(course, (note, i) => note.midi - (i > 3 ? 1.6 : 1.4));
    const { stars, rings, tune } = result(wide);
    assert(stars >= rings - 1 && astray(tune), `${stars} of ${rings}, ${tune}`);
    assert(roughLine(wide, course) === null, 'by its rings, no line went badly');
    const line = astrayLine(wide, course);
    assert(line.from === 4 && line.to === 8 && line.words === 'How I wonder what you are', JSON.stringify(line));
    assert(!astray(result(flown(course, (note) => note.midi)).tune) && !astray(0.25) && !astray(null), 'in tune, a quarter, and not known');
    assert(astrayLine(flown(course, () => null), course) === null, 'silence: none');
});

test('flight again: of lines as far off as each other it is always the earlier, whatever a few cents say', () => {
    const course = { ...courseFrom(star, {}), open: 2.5 };
    const off = (first, second) => astrayLine(flown(course, (note, i) => note.midi - (i > 3 ? second : first)), course).from;
    assert([[1.5, 1.5], [1.48, 1.5], [1.5, 1.48], [1.46, 1.5], [5, 1.5], [1.49, 5]].every(([a, b]) => off(a, b) === 0), 'as far off');
    assert(off(1.3, 5) === 4 && off(5, 1.3) === 0, 'and the one that is really further');
});

test('flight again: three goes at the most, the tune softer and then gone, and only a better one is told', () => {
    const how = (caught, more = {}) => ({ caught, rings: 7, sung: true, alone: false, ...more });
    const first = firstGo({ caught: 2 });
    assert(first.at === 1 && first.of === 3 && first.loud === 1, JSON.stringify(first));
    const second = nextGo(first, how(5));
    assert(second.at === 2 && second.loud === 0.5 && second.more === 3, JSON.stringify(second));
    const third = nextGo(second, how(4));
    assert(third.at === 3 && third.loud === 0 && third.more === 0 && third.best === 5, JSON.stringify(third));
    const end = nextGo(third, how(6, { alone: true }));
    assert(end.over && end.best === 6 && end.flight === 2, JSON.stringify(end));
    const all = nextGo(first, how(7));
    assert(!all.over && all.at === 2 && all.of === 2 && all.loud === 0, 'every ring with the tune: once more without it');
    assert(nextGo(all, how(7, { alone: true })).over && nextGo(first, how(7, { alone: true })).over, 'every ring by themselves: done');
    assert(nextGo(first, how(0, { sung: false })).over, 'nobody singing: it doesn\'t go round for nobody');
});

test('flight guide: who wavered is offered a real singer in the key they flew, as loud as the tune ever is, and not twice running', () => {
    const voices = [{ transpose: 0, recording: { id: 'a' } }, { transpose: -3, recording: { id: 'b' } }];
    assert(leadFor(voices, 0).id === 'a' && leadFor(voices, -3).id === 'b' && leadFor(voices, 9).id === 'b', 'in their key, an octave away or not');
    assert(leadFor(voices, 2) === null && leadFor([], 0) === null && leadFor(voices, 0, { had: true }) === null, 'nobody in it, nobody at all, or had already');
    assert([null, 1, 1.5, 2, 2.5, 4].every((open) => guideFor(open) <= LED) && LED < 0.5, `${LED}`);
});

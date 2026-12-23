// Which written part a friend sings beside a shared flight (js/flight-parts.js): the key stays, so the part and its octave fit the voice.
import { courseBeside, partToFollow } from '/js/flight-parts.js';
import { ensemble } from '/js/flight-beside.js';
import { frameOf } from '/js/flight-frame.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const part = (key, pitches, more = {}) => ({ key, range: { low: Math.min(...pitches), high: Math.max(...pitches) }, guide: { notes: pitches.map((pitch, beat) => ({ beat, length: 1, pitch })) }, ...more });
const song = { parts: [part('soprano', [67, 69, 72, 74], { melody: true }), part('alto', [60, 62, 64, 65]), part('tenor', [55, 57, 59, 60]), part('bass', [43, 45, 48, 50])] };
const said = (got) => JSON.stringify(got);

test('a friend’s part: the one that sits in their voice, never one that’s taken', () => {
    const offer = (sung, taken = ['soprano']) => partToFollow(song, { shift: 0, taken, sung });
    assert(offer(62).part === 'alto' && offer(62).octave === 0 && offer(62).fits, said(offer(62)));
    assert(offer(46).part === 'bass' && offer(46).octave === 0, said(offer(46)));
    assert(offer(60).part === 'alto', 'a voice both would suit is offered the harmony the game offers anywhere');
    assert(offer(62, ['alto']).part !== 'alto' && offer(66, ['alto']).part === 'soprano', 'the tune, when the friend sang the alto');
    for (const held of [67.7, 68, 68.3]) assert(offer(held).part === 'alto' && offer(held).octave === 0, 'a part that only just goes low enough comes before another moved up an octave');
    assert(offer(62, ['soprano', 'alto']).part !== 'alto', 'the alto is sung already');
    assert(partToFollow(song, { shift: 0, taken: ['soprano', 'alto', 'tenor', 'bass'], sung: 60 }) === null, 'none left, none offered');
});

test('a friend’s part: moved by octaves only, in the key the flight was sung in', () => {
    const only = { parts: [part('alto', [60, 62, 64, 65])] };
    const low = partToFollow(only, { shift: 0, sung: 50 });
    assert(low.octave === -12 && low.fits, said(low));
    const moved = partToFollow(only, { shift: 5, sung: 55 });
    assert(moved.octave === -12 && moved.fits, said(moved));
});

test('a friend’s part: one that doesn’t fit is still offered, and says so', () => {
    const wide = (...pitches) => partToFollow({ parts: [part('bass', pitches)] }, { shift: 0, sung: 52 });
    const high = wide(45, 50, 60, 64, 66);
    assert(high.part === 'bass' && !high.fits && high.leans === 'high', said(high));
    const low = wide(38, 40, 50, 52, 60);
    assert(low.part === 'bass' && !low.fits && low.leans === 'low', said(low));
});

test('a friend’s part: with no note, the range the app knows; with neither, as written', () => {
    assert(partToFollow(song, { shift: 0, taken: ['soprano'], range: { low: 40, high: 55 } }).part === 'bass', 'by the range');
    const plain = partToFollow(song, { shift: 0, taken: ['soprano'] });
    assert(plain.octave === 0 && plain.part === 'alto', said(plain));
});

test('a friend’s part: an instrument’s line is never offered', () => {
    const band = { parts: [part('bass', [43, 45], { kind: 'instrument' }), part('alto', [60, 62])] };
    assert(partToFollow(band, { shift: 0, sung: 45 }).part === 'alto', 'a voice’s part');
});

const whole = { id: 'four', tempo: 80, timeSignature: '4/4', chords: [], sections: [{ phrases: [[0, 4]] }], parts: song.parts };
const flown = (part, more = {}) => ({ v: 2, octave: 0, open: null, part, fork: null, from: 0, line: '', rings: '', forks: null, ...more });
const met = ensemble(whole, 2, [flown('soprano')]);

test('a friend’s part: its rings in their key, with the line it goes with in the same picture', () => {
    const { course, lifts } = courseBeside(whole, met, 'alto');
    assert(lifts.join() === '0' && course.notes.map((n) => n.midi).join() === '62,64,66,67' && !course.free, course.notes.map((n) => n.midi).join());
    assert(course.beside.map((n) => n.midi).join() === '69,71,74,76', course.beside.map((n) => n.midi).join());
    assert(course.low === 59 && course.high === 79, `${course.low} to ${course.high}`);
    const alone = frameOf(courseFrom(whole, { shift: 2, line: 'alto' }));
    const both = frameOf(course);
    assert(both.reach > alone.reach, 'the picture has room for both');
});

test('a friend’s part: a bass under a soprano, brought near enough to be seen with it', () => {
    const { course, lifts } = courseBeside(whole, met, 'bass');
    assert(lifts.join() === '-12', lifts.join());
    assert(course.notes[0].midi === 45 && course.beside[0].midi === 57, 'the bass where it is written, the tune an octave nearer');
});

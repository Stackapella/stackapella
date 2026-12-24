// A note held (js/flight-hold.js): what a singer gives after the ring is caught, seen for the picture alone. Kind as an ear is, and never read by the rules.
import { beatsApart, MOVES, strengthOf } from '/js/flight-held.js';
import { flightHold } from '/js/flight-hold.js';
import { flightSign } from '/js/flight-sign.js';
import { courseFrom, flight, step } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = (notes) => courseFrom({ id: 'x', key: 'C', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 72 }, guide: { notes: notes.map(([beat, length, pitch, lyric = 'la']) => ({ beat, length, pitch, lyric })) } }] });
/** Every 60th of a second of `course` (a beat is a second here) sung by `sing(beat)`: what the hold said, the rules' result, and the sign. */
function sung(course, sing, { watched = true, to = course.beats + 1 } = {}) {
    const state = flight(course);
    const hold = flightHold(course);
    const sign = flightSign();
    const seen = [];
    for (let beat = 0; beat < to; beat += 1 / 60) {
        step(state, course, { beat, midi: sing(beat), dt: 1 / 60 });
        if (watched) hold.hear(state, beat, 1 / 60);
        seen.push({ beat, note: hold.note?.beat ?? null, on: hold.on, grown: hold.grown, ended: hold.ended, through: hold.through?.beat ?? null, way: sign.at(state, course, beat, watched ? hold : null)?.way ?? null });
    }
    return { seen, state };
}
const at = (seen, beat) => seen.find((one) => one.beat >= beat);

test('flight hold: caught, a note is alive for as long as it is sung, and always growing', () => {
    const { seen } = sung(song([[0, 4, 64], [6, 1, 64]]), (beat) => (beat < 4 ? 64 : null));
    assert(at(seen, 0.6).note === 0 && at(seen, 0.6).on > 0.8, 'lit within half a second of singing');
    for (const beat of [1, 2, 3]) assert(at(seen, beat + 0.9).grown > at(seen, beat).grown + 0.01, `still growing at ${beat}`);
    assert(at(seen, 3.9).grown < 0.97, 'and never quite done');
    const ended = seen.filter((one) => one.ended);
    assert(ended.length === 1 && ended[0].beat > 4 && ended[0].beat < 4.5 && ended[0].ended.grown > 0.8, 'its end comes once, soon after the voice, with all it had');
});

test('flight hold: the song moved to their own key at lift-off, a note is held at its height there, and sung there it is in tune', () => {
    const course = song([[0, 4, 64], [6, 1, 64]]);
    const hold = flightHold(course); // the scene is built while the first note is hummed
    Object.assign(course, song([[0, 4, 59], [6, 1, 59]]));
    const state = flight(course);
    for (let beat = 0; beat < 2; beat += 1 / 60) {
        step(state, course, { beat, midi: 59, dt: 1 / 60 });
        hold.hear(state, beat, 1 / 60);
    }
    assert(hold.note && hold.midi === 59 && Math.abs(hold.off) < 0.1 && hold.on > 0.9, `held at ${hold.midi}, off by ${hold.off}, lit ${hold.on}`);
});

test('flight hold: sung on into a rest it goes on, and letting go early ends it and nothing more', () => {
    const course = song([[0, 1, 64], [4, 1, 64]]);
    assert(at(sung(course, () => 64).seen, 2.4).note === 0, 'on through the rest');
    const early = sung(course, (beat) => (beat < 0.6 ? 64 : null));
    assert(at(early.seen, 1.2).note === null && early.state.rings[0].state === 'through', 'let go, the ring is still caught');
});

test('flight hold: let go a moment early for a breath, a note was sung through; let go in the middle or off it, not', () => {
    const course = song([[0, 2, 64], [4, 1, 64]]);
    const breath = sung(course, (beat) => (beat < 1.5 ? 64 : null)).seen;
    assert(at(breath, 1.4).through === null && at(breath, 1.8).through === 0 && at(breath, 2.05).through === null, 'till its time is up');
    for (const [why, sing] of [['in the middle', (beat) => (beat < 0.9 ? 64 : null)], ['off it', (beat) => (beat < 0.6 ? 64 : beat < 1.6 ? 61 : null)]]) assert(sung(course, sing).seen.every(({ through }) => through !== 0), why);
});

test('flight hold: a voice a little sharp, wavering or with a vibrato is lit too, and one a tone off is not', () => {
    const course = song([[0, 4, 64]]);
    const lit = (sing) => { const { seen } = sung(course, sing, { to: 4 }); return seen.filter((one) => one.on > 0.5).length / 60; };
    assert(lit(() => 64.4) > 2.8, 'forty cents sharp all through');
    assert(lit((beat) => 64 + 0.4 * Math.sin(beat * 2 * Math.PI * 5.5)) > 2.8, 'a vibrato');
    assert(lit((beat) => 64.2 + 0.4 * Math.sin(beat * 7)) > 2.2, 'a wavering voice');
    assert(lit((beat) => (beat < 1 ? 64 : 62)) < 1.4, 'and not a whole tone under');
});

test('flight hold: off the note it eases, and back on it, it is there again at once with all it had', () => {
    const { seen } = sung(song([[0, 5, 64]]), (beat) => (beat > 1.5 && beat < 2.5 ? 62.2 : 64));
    assert(at(seen, 1.75).on > 0.4, 'gently');
    assert(at(seen, 2.45).on < 0.25, 'but it does ease');
    assert(at(seen, 2.45).grown >= at(seen, 1.5).grown, 'nothing earned is taken');
    assert(at(seen, 3.1).on > 0.8, 'and soon back');
});

test('flight hold: quick notes are only caught, and the rules never know it was watched', () => {
    const quick = song([[0, 0.5, 64], [0.5, 0.5, 65], [1, 0.5, 67]]);
    assert(sung(quick, (beat) => [64, 65, 67][Math.min(2, Math.floor(beat * 2))]).seen.every((one) => one.note === null), 'nothing begins in a run');
    const course = song([[0, 2, 64], [2, 2, 67], [4, 3, 60]]);
    const sing = (beat) => (beat < 2 ? 64.3 : beat < 4 ? 66 : 60 + 0.5 * Math.sin(beat * 9));
    const [one, two] = [true, false].map((watched) => { const { state } = sung(course, sing, { watched }); return JSON.stringify([state.score, state.rings, state.streamers, state.y]); });
    assert(one === two, 'the same score, rings and height');
});

test('flight hold: a caught note lost for a while is told the way back, and the next note due is told its own', () => {
    const lost = sung(song([[0, 4, 64]]), (beat) => (beat < 1.2 ? 64 : 61.5)).seen;
    assert(at(lost, 1.4).way === null, 'a slip is left alone');
    assert(at(lost, 2.4).way === 'higher', 'then it says which way');
    const course = song([[0, 2, 67], [2, 3, 60]]);
    const on = (watched) => sung(course, () => 67, { watched }).seen.find((one) => one.beat > 2 && one.way)?.beat;
    assert(on(true) !== undefined && Math.abs(on(true) - on(false)) < 0.02, `with the light of the last one still there the next note's sign comes no later: ${on(true)} and ${on(false)}`);
});

test('flight hold: a held note still off as the next one starts hands over to it, whichever way that one is', () => {
    for (const [next, want] of [[67, 'higher'], [57, 'lower']]) {
        const { seen } = sung(song([[0, 3, 64], [3, 3, next]]), (beat) => (beat < 1.2 ? 64 : 61.5));
        assert(at(seen, 2.9).way === 'higher', `${next}: the way back to the held one, to its end`);
        assert(at(seen, 4).way === want, `${next}: then the way to the next, ${at(seen, 4).way}`);
        assert(seen.filter((one) => one.beat > 3 && one.beat < 3.3).every((one) => one.way === null || one.way === want), `${next}: and never the last one's way for it`);
    }
});

test('flight held: its pulse is never quicker than two a second, strongest on the bar\'s first beat, and gone with reduced motion', () => {
    for (const tempo of [40, 80, 119, 121, 180, 240]) assert((beatsApart(60 / tempo) * 60) / tempo >= 0.499, `at ${tempo}`);
    assert(beatsApart(0.75) === 1, 'on the beat where there is time');
    assert([1, 2, 3, 4].map((beat) => strengthOf(beat, { beats: 3, from: 1 })).join() === '1,0.45,0.45,1', 'in three, after a pickup');
    assert([0, 1, 2, 3].map((beat) => strengthOf(beat, { beats: 4, from: 0 })).join() === '1,0.4,0.7,0.4', 'in four');
    assert(Object.values(MOVES.none).every((much) => much === 0), 'still, nothing moves');
});

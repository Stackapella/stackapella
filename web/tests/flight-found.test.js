// Between the note that sets the key and the count (js/flight-found.js): the count waits for quiet, and never for ever.
import { foundNote, isHum, mayCount, singsOn, spanOf, startAnyway, tip, waitOn } from '/js/flight-found.js';
import { hear, listener } from '/js/listen.js';
import { assert, test } from './harness.js';

/** Seconds until the count may begin, singing for the first `sung` of them. */
function counted(sung, first = false) {
    const state = foundNote({ first });
    for (let i = 0; i < 1000; i++) {
        if (mayCount(state)) return state.waited;
        waitOn(state, { voiced: state.waited < sung, dt: 1 / 60 });
    }
    return Infinity;
}
const near = (a, b) => Math.abs(a - b) < 0.05;

test('flight found: the count comes 0.4 s after they stop, and a first flight has time to read', () => {
    assert(near(counted(0), 0.4), `one who knows the game: ${counted(0)}`);
    assert(near(counted(1), 1.4), `still humming for a second: ${counted(1)}`);
    assert(near(counted(0, true), 2), `a first flight: ${counted(0, true)}`);
    assert(near(counted(5.3), 5.7), `the song's first line, sung to its end: ${counted(5.3)}`);
    assert(near(counted(60), 8), `a voice that never stops: ${counted(60)}`);
});

test('flight found: singing on, they are told only to wait', () => {
    const state = foundNote();
    for (let i = 0; i < 60; i++) waitOn(state, { voiced: true, dt: 1 / 60 });
    assert(!singsOn(state), 'the end of the hum itself says nothing');
    for (let i = 0; i < 20; i++) waitOn(state, { voiced: true, dt: 1 / 60 });
    assert(singsOn(state), 'singing on');
    for (let i = 0; i < 30; i++) waitOn(state, { voiced: false, dt: 1 / 60 });
    assert(singsOn(state), 'stopped: the same words stay until the count');
    const brief = foundNote({ first: true });
    for (let i = 0; i < 120; i++) waitOn(brief, { voiced: i < 30, dt: 1 / 60 });
    assert(!singsOn(brief), 'one who stopped in time is never told so');
});

test('flight found: a tune sung instead asks for one long note, and silence for a voice nearer', () => {
    const about = { needs: 0.8, after: 4 };
    assert(tip({ held: 0.2, voicedFor: 2 }, { ...about, waited: 2.2 }) === 'long', 'a tune');
    assert(tip({ held: 0.6, voicedFor: 2 }, { ...about, waited: 2.2 }) === null, 'nearly there');
    assert(tip({ held: 0, voicedFor: 0 }, { ...about, waited: 5 }) === 'close', 'nothing heard');
    assert(tip({ held: 0, voicedFor: 0 }, { ...about, waited: 1 }) === null, 'not yet');
});

/** Whether `hz(t)` (0 for no pitch) is taken for a hum within `seconds`. */
function hummed(hz, seconds = 8) {
    let state = listener();
    let span = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
        const was = state.held;
        state = hear(state, { hz: hz(t), loudness: -20 }, 1 / 60);
        span = spanOf(span, { was, held: state.held, dt: 1 / 60 });
        if (isHum(state, { needs: 0.8, span })) return true;
    }
    return false;
}

test('flight found: a hum is taken, claps that ring on one pitch and talking are not', () => {
    assert(hummed(() => 262, 1), 'a hum');
    assert(hummed((t) => (t % 0.5 < 0.05 ? 0 : 262), 1.2), 'a hum a poor mic drops for a moment');
    assert(!hummed((t) => (t % 0.25 < 0.13 ? 262 : 0)), 'four claps a second in a ringing room');
    assert(!hummed((t) => 180 * 2 ** (Math.sin(t * 9) * 0.35)), 'talking: up and down all the time');
    assert(hummed((t) => (t < 2 ? (t % 0.25 < 0.13 ? 262 : 0) : t < 2.4 ? 0 : 262), 3.4), 'claps, then a hum');
});

test('flight found: a mic that hears nothing starts after 8 s, talking does not', () => {
    assert(startAnyway({ voicedFor: 0, gap: 0 }, 8.1), 'nothing heard');
    assert(!startAnyway({ voicedFor: 6, gap: 0.2 }, 12), 'talking');
    assert(startAnyway({ voicedFor: 6, gap: 8.1 }, 15), 'talked, then nothing');
    assert(startAnyway({ voicedFor: 9, gap: 0.1 }, 20.1), 'a voice that never holds still is not kept for ever');
});

test('found: a part named for them is there long enough to choose another, and the count never waits for ever', () => {
    const named = foundNote({ first: true, read: 4 });
    for (let at = 0; at < 3.9; at += 0.1) waitOn(named, { voiced: false, dt: 0.1 });
    assert(!mayCount(named), 'still there to be read');
    waitOn(named, { voiced: false, dt: 0.2 });
    assert(mayCount(named), 'then off');
    const sung = foundNote({ first: true, read: 4 });
    for (let at = 0; at < 8.1; at += 0.1) waitOn(sung, { voiced: true, dt: 0.1 });
    assert(mayCount(sung), 'singing on');
});

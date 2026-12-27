// A flight watched again (js/flight-replay.js): fed the pitch it was sung with, it catches the rings it caught, whatever the frames did.
import { FINE, fly, flightLine, packLine, ringLetters, unpackLine } from '/js/flight-line.js';
import { STEP } from '/js/flight-ears.js';
import { courseFrom, flight, result, step } from '/js/kite-game.js';
import { soundtrack } from '/js/flight-replay.js';
import { assert, close, test } from './harness.js';

const notes = [60, 62, 64, 65, 67, 65, 64, 62, 60, 64, 67, 72].map((pitch, i) => ({ beat: i, length: 1, pitch, lyric: 'la' }));
const song = { id: 'scale', tempo: 90, timeSignature: '4/4', chords: [{ beat: 0, root: 0, quality: 'maj' }], sections: [{ phrases: [[0, 12]] }], parts: [{ key: 'tune', melody: true, range: { low: 60, high: 72 }, guide: { notes } }] };

/** Sung a bit flat, with a wobble, breaths and a few lost readings: near the edge of the rings, where a rounding would show. */
function sung(course, octave) {
    const state = flight(course, { octave });
    const ear = flightLine();
    let n = 0;
    for (let at = -2.6667; !state.done; at += STEP) {
        const beat = at / course.secondsPerBeat;
        const note = course.notes.find((x) => beat >= x.beat && beat < x.beat + x.length * 0.8);
        n += 1;
        const flat = course.tolerance * (0.6 + 0.13 * (course.notes.indexOf(note) % 5)); // from well inside a ring to just outside it
        const midi = note && n % 23 ? note.midi - 12 - flat + 0.04 * Math.sin(n / 5.3) : null;
        step(state, course, { beat, midi: ear.hear(at, midi), dt: STEP });
        state.events.length = 0;
    }
    return { state, line: ear.line };
}

test('flight replay: a flight watched again is the flight that was sung, ring by ring', () => {
    const course = courseFrom(song, { tolerance: 0.8 });
    const live = sung(course, 12);
    const stars = result(live.state).stars;
    assert(stars > 0 && stars < notes.length, `a flight with some caught and some missed: ${stars}`);
    // Sent as JSON, and drawn at 13 frames a second.
    const line = JSON.parse(JSON.stringify(live.line));
    const again = flight(course, { octave: 12 });
    const film = fly(again, course, line);
    for (let t = -1; !again.done; t += 1 / 13) film.until(t);
    assert(JSON.stringify(result(again)) === JSON.stringify(result(live.state)), `${JSON.stringify(result(again))} for ${JSON.stringify(result(live.state))}`);
    assert(again.rings.map((r) => r.state).join() === live.state.rings.map((r) => r.state).join(), 'the same rings');
    assert(again.y === live.state.y, 'at the same height');
});

test('flight replay: the line keeps 5 cents, silence, and a gap as silence', () => {
    const ear = flightLine();
    assert(ear.hear(1, 60.02) === 60 && ear.hear(1 + STEP, null) === null, 'rounded before the rules see it');
    close(ear.hear(1 + 5 * STEP, 61.234), 61.25, 1e-9, 'to the nearest');
    assert(ear.line.from === 1 && ear.line.heard.join() === [60 * FINE, 0, 0, 0, 0, 61.25 * FINE].join(), ear.line.heard.join());
});

test('flight replay: a line that stops early still comes to the end of the song', () => {
    const course = courseFrom(song, {});
    const state = flight(course);
    fly(state, course, { from: 0, heard: [1200, 1200] }).until(60);
    assert(state.done && result(state).stars === 0, 'silence to the end');
});

test('flight replay: a line comes back from a share as it went, and its rings as letters', () => {
    const line = { from: -1.6, heard: [0, 480, 60 * FINE + 1, 2540, 0] };
    const sent = JSON.parse(JSON.stringify(packLine(line)));
    assert(JSON.stringify(unpackLine(sent)) === JSON.stringify(line), JSON.stringify(sent));
    assert(sent.line === 'AADgAbEE7AkAAA==', `the little end first, as the server reads it: ${sent.line}`);
    assert(ringLetters([{ state: 'through' }, { state: 'missed' }, { state: 'other' }, { state: 'ahead' }]) === 'cmom', 'a letter each');
});

test('flight replay: the nose is told the note that is coming, past a consonant, and never a stray octave', () => {
    const heard = [...new Array(60).fill(70 * FINE), ...new Array(6).fill(0), ...new Array(40).fill(65 * FINE), ...new Array(40).fill(0)];
    heard[30] = 82 * FINE;
    const state = { octave: 0, done: false };
    const told = [];
    const flown = fly(state, null, { from: 0, heard }, () => told.push(state.soon));
    flown.until(heard.length / 60);
    assert(told.slice(0, 45).every((midi) => midi === 70), 'the stray one is left out');
    const turns = told.findIndex((midi) => midi === 65);
    assert(turns > 45 && turns < 60, `before the note it leaves is over (${turns})`);
    assert(told.slice(turns, 90).every((midi) => midi === 65), 'and through the consonant');
    assert(told[110] === null, 'nothing where nothing is sung');
});

test('flight replay: voices that sing on after the flight fade there, and music that ends with the line rings out', async () => {
    const rate = 8000;
    const level = async (voice, from = 0) => {
        const ctx = new OfflineAudioContext(1, 8 * rate, rate);
        soundtrack(ctx, [{ samples: Float32Array.from({ length: 8 * rate }, (_, i) => Math.sin(i / 3) * 0.3), sampleRate: rate, at: 0, under: true, ready: true, ...voice }], { fades: 2 }).play(from, 0);
        const heard = (await ctx.startRendering()).getChannelData(0);
        return (at) => heard.slice((at - from) * rate, (at - from + 0.2) * rate).reduce((most, x) => Math.max(most, Math.abs(x)), 0);
    };
    const [sings, closes, late] = [await level({}), await level({ closes: true }), await level({}, 3)];
    assert(sings(1.5) > 0.1 && sings(3.2) < sings(1.5) * 0.75 && sings(3.2) > 0.05 && sings(7.5) < 0.01, `${[1.5, 3.2, 7.5].map(sings)}`);
    assert(closes(6) > closes(1.5) * 0.8, 'its own ring is left alone');
    assert(late(3.2) < sings(1.5) * 0.75 && late(7.5) < 0.01, 'gone on with in the middle of it: from where it was');
});

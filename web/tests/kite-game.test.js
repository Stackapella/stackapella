// Fly the Song's rules (js/kite-game.js; docs/kite-game-plan.md): the key from the singer's own note, Amazing Grace's
// melody as its rings, the tune sung on its beats catching every one, silence sinking the plane inside a phrase but never
// in a breath between phrases, streamers that a miss thins and a near miss keeps, the kind "a little high", harmony forks
// after a first flight, and a catch chime that never sounds the note being sung.
import { chimePitch, courseFrom, DRIFT, flight, inBreath, keyFromNote, MAX_STREAMERS, result, ringBeat, step, STEADY, WINDS, wordsAt } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const grace = () => fetch('/templates/amazing-grace.json').then((r) => r.json());
const FPS = 60;

/** Flies the whole course, `sing(beat)` giving the reading at each frame (a MIDI number, or null for silence). */
function fly(course, sing) {
    const state = flight(course);
    const dt = 1 / FPS;
    for (let seconds = -course.beatsPerBar * course.secondsPerBeat; !state.done; seconds += dt) {
        const beat = seconds / course.secondsPerBeat;
        step(state, course, { beat, midi: sing(beat), dt });
    }
    return state;
}

/** The melody (or a line) at `beat`, its notes held to the next, `lag` beats late, as a singer a moment behind the beat. */
const tune = (notes, { shift = 0, lag = 0.08, end = 48 } = {}) => (beat) => {
    const at = beat - lag;
    const note = [...notes].reverse().find((n) => at >= n.beat);
    return note && at < end ? note.midi + shift : null;
};

test('flight: the key comes from the singer\'s own note, 40% up the tune, kept in a saved range', async () => {
    const template = await grace(); // the melody D4 to D5 (62 to 74)
    assert(keyFromNote(template, 66.8) === 0, 'a note 40% up the tune: its own key');
    assert(keyFromNote(template, 55) === -12, 'a low voice: the tune an octave down');
    assert(74 + keyFromNote(template, 79) <= 79 + 4, 'a very high note: the top at most 4 over it');
    const range = { low: 48, high: 64 };
    const shift = keyFromNote(template, 57, { range });
    assert(62 + shift >= 48 && 74 + shift <= 64, `inside the saved range: ${shift}`);
    const nervous = keyFromNote(template, 70, { range });
    assert(74 + nervous <= 64, `a nervous high note far from the range: the range wins (${nervous})`);
});

test('flight: the tune sung on its beats catches all 32 rings; silence sinks the plane, but never in a breath', async () => {
    const course = courseFrom(await grace());
    assert(course.notes.length === 32 && course.tolerance === WINDS.breezy, 'a first flight is breezy');
    assert(ringBeat(course.notes[0]) === 0.5, 'a ring hangs inside its note');
    const sung = fly(course, tune(course.notes));
    const done = result(sung);
    assert(done.stars === 32 && done.rings === 32 && done.best === MAX_STREAMERS, JSON.stringify(done));
    assert(sung.streamers === MAX_STREAMERS, 'streamers top out at eight');

    const silent = fly(course, () => null);
    assert(result(silent).stars === 0 && silent.y === course.low, `silent: ${result(silent).stars}, ${silent.y}`);
    const state = flight(course);
    step(state, course, { beat: -1, midi: null, dt: 0.5 });
    assert(state.y === 62, 'the count-in waits');
    step(state, course, { beat: 0.5, midi: null, dt: 0.5 });
    assert(Math.abs(state.y - (62 - DRIFT * 0.5)) < 1e-9, `inside a phrase it sinks: ${state.y}`);
    const [from] = course.gaps[0];
    assert(inBreath(course, from + 0.1), `a breath between phrases at ${from}`);
    const y = state.y;
    step(state, course, { beat: from + 0.1, midi: null, dt: 0.5 });
    assert(state.y === y, 'in a breath the wind holds it');
});

test('flight: a miss loses one streamer, a near miss none; held steady but high, it says so', async () => {
    const course = courseFrom(await grace());
    const line = tune(course.notes);
    // Rings in beats 6 to 10 sung a fifth under: misses. Beat 12's ring 1.6 over: a near miss.
    const off = fly(course, (beat) => (beat >= 6 && beat < 10 ? line(beat) - 7 : beat >= 12 && beat < 13 ? line(beat) + 1.6 : line(beat)));
    const events = off.events.map((e) => e.type);
    assert(events.filter((e) => e === 'miss').length >= 2 && events.includes('near'), events.join(' '));
    assert(off.best === MAX_STREAMERS && off.streamers === MAX_STREAMERS, 'thinned, never reset: back to eight by the end');
    const still = courseFrom(await grace(), { tolerance: WINDS.still });
    const state = flight(still);
    for (let t = 0; t < 1.2; t += 1 / FPS) step(state, still, { beat: 1.1 + t / still.secondsPerBeat, midi: 67.9, dt: 1 / FPS });
    assert(state.hint === 'high', `held steady 0.9 over G: ${state.hint}`);
});

test('flight: harmony forks after a first flight; flying the alto catches its rings as stars worth more', async () => {
    const template = await grace();
    const course = courseFrom(template, { harmony: true });
    assert(course.part === 'alto' && course.forks.length > 0, `${course.part}, ${course.forks.length} forks`);
    assert(course.forks.every((f) => Math.abs(f.midi - course.notes[f.pair].midi) >= 3), 'only where the alto is 3 or more away');
    // Sing the alto wherever it forks, else the tune.
    const harmony = (beat) => {
        const at = beat - 0.08;
        const fork = course.forks.find((f) => at >= f.beat && at < f.beat + f.length);
        return fork ? fork.midi : tune(course.notes)(beat);
    };
    const flown = fly(course, harmony);
    const done = result(flown);
    // Every fork flown (a fork can go to the tune when the alto's note starts where the tune already was).
    assert(done.harmony >= Math.max(1, course.forks.length - 2) && done.stars === 32, `${JSON.stringify(done)} of ${course.forks.length} forks`);
    assert(!flown.rings.some((r) => r.state === 'missed'), 'the tune\'s rings where you sang the alto aren\'t missed');
    const plain = result(fly(course, tune(course.notes)));
    assert(done.score > plain.score, 'harmony rings count more');
});

test('flight: the chime is a chord tone, never the note sung or the next; the words show the phrase', async () => {
    const course = courseFrom(await grace());
    for (const beat of [1.2, 4.5, 13.5, 25.2]) {
        for (let s = 0; s < 8; s++) {
            const pitch = chimePitch(course, beat, s);
            if (pitch === null) continue;
            const at = course.notes.findIndex((n) => beat < n.beat + n.length);
            const avoid = [course.notes[at], course.notes[at + 1]].filter(Boolean).map((n) => n.midi % 12);
            assert(!avoid.includes(pitch % 12) && pitch > course.high, `beat ${beat}, ${s}: ${pitch}`);
        }
    }
    const words = wordsAt(course, 1.2);
    assert(words.map((w) => w.text).join(' ') === 'Amazing grace, how sweet the sound', words.map((w) => w.text).join(' '));
    assert(words.find((w) => w.now)?.text === 'Amazing', 'the word being sung is lit');
});

test('flight: a real vibrato is steady (its centre is judged); the boost comes on long held notes, found from the song', async () => {
    const course = courseFrom(await grace());
    const me = course.notes.find((n) => n.beat === 19);
    assert(me.boost === 'full' && course.notes.at(-1).boost === 'full', 'the long high note and the last get the full boost');
    assert(course.notes.find((n) => n.beat === 1).boost === 'small' && course.notes[0].boost === null, '2-beat notes the small one; short ones none');
    assert(course.peak.beat === 19, `the high point is "me." at beat 19: ${course.peak.beat}`);
    // A 5.5 Hz vibrato 0.4 semitones either side of D5 (wider than STEADY): steady, and boosting.
    const state = flight(course);
    const dt = 1 / 60;
    for (let t = 0; t < 1.5; t += dt) step(state, course, { beat: 19.1 + t / course.secondsPerBeat, midi: 74 + 0.4 * Math.sin(2 * Math.PI * 5.5 * t), dt });
    assert(0.4 > STEADY && state.glow && state.boost === 'full', `vibrato steady: ${state.glow}, ${state.boost}`);
    // A note drifting flat isn't.
    const drifting = flight(course);
    for (let t = 0; t < 1.5; t += dt) step(drifting, course, { beat: 19.1 + t / course.secondsPerBeat, midi: 74 - t * 0.8, dt });
    assert(drifting.boost === null, 'a drifting note never boosts');
});

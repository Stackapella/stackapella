// Fly the Song's rules (js/kite-game.js; docs/kite-game-plan.md): the key from the singer's own note, Amazing Grace's
// melody as its rings, the tune sung on its beats catching every one, silence sinking the plane inside a phrase but never
// in a breath between phrases, streamers that a miss thins and a near miss keeps, the kind "a little high", harmony forks
// after a first flight, and a catch chime that never sounds the note being sung.
import { countInBeats, countNow, courseFlown, courseFrom, DRIFT, flight, GONE_SECONDS, everyNote, inBreath, isCaught, isNews, keyFromNote, marksAt, midiAt, octaveFor, octaveFrom, tuneOf, MAX_STREAMERS, reachFrom, result, ringBeat, startsAway, step, STEADY, WAY_SECONDS, wayTo, WINDS } from '/js/kite-game.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, test } from './harness.js';
import { flown, SINGERS, singing } from './made-singers.js';

const grace = () => fetch('/templates/amazing-grace.json').then((r) => r.json());
const FPS = 60;

/** Flies the whole course, `sing(beat)` giving the reading at each frame (a MIDI number, or null for silence). */
function fly(course, sing) {
    const state = flight(course);
    const dt = 1 / FPS;
    for (let seconds = -course.countIn * course.secondsPerBeat; !state.done; seconds += dt) {
        const beat = seconds / course.secondsPerBeat;
        step(state, course, { beat, midi: sing(beat), dt });
    }
    return state;
}

/** The melody (or a line) at `beat`, its notes held to the next, `lag` beats late, as a singer a moment behind the beat. */
const tune = (notes, { shift = 0, lag = 0.08, end = 48 } = {}) => (beat) => {
    const at = beat - lag;
    const note = everyNote(notes).findLast((n) => at >= n.beat);
    return note && at < end ? note.midi + shift : null;
};

// A tune's first, lowest and highest notes, as keyFromNote sees them.
const tuneFrom = (first, low, high) => ({ parts: [{ key: 'soprano', melody: true, range: { low, high }, guide: { notes: [first, high, low].map((pitch, beat) => ({ beat, length: 1, pitch })) } }] });
const TUNES = { twinkle: tuneFrom(60, 60, 69), grace: tuneFrom(62, 62, 74), sleeping: tuneFrom(63, 58, 72) }; // the last starts a fourth over its lowest note
const startOf = (tune, sung, options) => tune.parts[0].guide.notes[0].pitch + keyFromNote(tune, sung, options);

test('flight: the song starts on the note they hummed', () => {
    for (const [who, sung] of [['a low man', 43], ['a man', 48], ['a higher man', 53], ['a woman', 57]]) {
        for (const [name, tune] of Object.entries(TUNES)) {
            if (who === 'a low man' && name === 'sleeping') continue; // under what a voice reaches: see below
            assert(startOf(tune, sung) === sung, `${who} hums ${sung}: ${name} starts on ${startOf(tune, sung)}`);
        }
    }
    assert(startOf(TUNES.twinkle, 62) === 62 && startOf(TUNES.sleeping, 62) === 62 && startOf(TUNES.grace, 62) === 60, 'a child: the same, and Amazing Grace a whole step down, its top on C5');
    assert(startOf(TUNES.twinkle, 56.6) === 57, 'a voice a few cents off');
    assert(startOf(TUNES.grace, 57) === 57 && reachFrom(57).high >= 69, "a woman's A3: Amazing Grace starts on A3, its top on A4");
    for (let sung = 48; sung <= 60; sung++) assert(startOf(TUNES.grace, sung) === sung, `a song of an octave starts on every hum from C3 to C4, not on ${startOf(TUNES.grace, sung)} for ${sung}`);
});

test('flight: a nervous high hum or a growl never sets a song out of reach', () => {
    for (const [name, tune] of Object.entries(TUNES)) {
        const { low, high } = tune.parts[0].range;
        for (let sung = 33; sung <= 86; sung += 0.5) {
            const shift = keyFromNote(tune, sung);
            const reach = reachFrom(sung);
            assert(high + shift <= reach.high && low + shift >= reach.low, `${name} from ${sung}: ${low + shift} to ${high + shift}, reach ${JSON.stringify(reach)}`);
            assert(high + shift <= 72 && low + shift >= 41, `${name} from ${sung}: C5 at most, F2 at least`);
        }
    }
    assert(startOf(TUNES.twinkle, 72) === 60 && startOf(TUNES.grace, 72) === 60, 'C5 hummed: the same note an octave down, not a strange one');
    assert(startOf(TUNES.sleeping, 43) === 46, 'a low man in a song that goes under its start: up as little as it can');
});

test('flight: a saved range is stronger than the hum', async () => {
    const template = await grace(); // D4 to D5 (62 to 74)
    const range = { low: 48, high: 64 };
    for (const sung of [41, 50, 57, 70, 79]) {
        const shift = keyFromNote(template, sung, { range });
        assert(62 + shift >= 48 && 74 + shift <= 64, `${sung}: inside it, ${shift}`);
    }
    assert(62 + keyFromNote(template, 50, { range }) === 50, 'a hum it has room for: there');
    const narrow = keyFromNote(template, 57, { range: { low: 55, high: 62 } });
    assert(Number.isInteger(narrow), `too narrow for the song: still a key (${narrow})`);
});

test('flight: a song that has a key keeps it, whatever is hummed: only the octave is theirs', async () => {
    const template = await grace();
    for (const shift of [-14, -7, -3, 0, 2, 5]) {
        for (let sung = 36; sung <= 84; sung++) {
            const octave = octaveFrom(template, sung, shift);
            assert(Number.isInteger(octave / 12), `${sung} in a song moved ${shift}: ${octave} is not octaves`);
            const course = courseFrom(template, { shift, octave });
            assert(course.shift === shift && course.notes[0].midi === 62 + shift, 'its rings are where they were');
        }
    }
    assert(octaveFrom(template, 50, 0) === 12 && octaveFrom(template, 62, 0) === 0, 'a man an octave under it, a child in it');
    assert(startsAway(courseFrom(template, { shift: 0 }), 12, 50) === null, 'the same note: nothing to say');
    assert(startsAway(courseFrom(template, { shift: 0 }), 12, 54) === 'lower' && startsAway(courseFrom(template, { shift: 0 }), 0, 58) === 'higher', 'else where it starts');
    assert(startsAway(courseFrom(template, { shift: 0 }), 0, 60) === null, 'a whole step is near enough');
});

test("flight: how long a note is held is the singer's own choice: let go early, nothing is lost and the plane glides on", async () => {
    const course = courseFrom(await grace());
    const sing = (share) => {
        const state = flight(course);
        let dip = 0;
        for (let beat = 0; !state.done; beat += 1 / FPS / course.secondsPerBeat) {
            const note = course.notes.find((n) => beat >= n.beat && beat < n.beat + n.length);
            const on = note && beat < note.beat + Math.max(0.4 / course.secondsPerBeat, note.length * share);
            const from = state.y;
            step(state, course, { beat, midi: on ? midiAt(note, beat) : null, dt: 1 / FPS });
            if (note && !on) dip = Math.max(dip, from - state.y);
        }
        return { ...result(state), dip };
    };
    const [whole, short] = [sing(1), sing(0.5)];
    assert(short.stars === whole.stars && short.stars === course.notes.length, `every ring: ${short.stars}, ${whole.stars}`);
    assert(short.plain === whole.plain, `and the same for them: ${short.plain}, ${whole.plain}`);
    const most = sing(0.75); // right on the note asks for half its length (rightOn), and no more is gained by holding on
    assert(most.right >= 0.8 * whole.right, `right on: ${most.right}, ${whole.right}`);
    assert(short.dip === 0, `and it never dips: ${short.dip}`);
});

test('flight: the tune sung on its beats catches all 28 rings; silence sinks the plane, but never in a breath', async () => {
    const course = courseFrom(await grace());
    assert(course.notes.length === 28 && course.tolerance === WINDS.breezy, 'a first flight is breezy');
    assert(ringBeat(course.notes[0]) === 0.5, 'a ring hangs inside its note');
    const sung = fly(course, tune(course.notes));
    const done = result(sung);
    assert(done.stars === 28 && done.rings === 28 && done.best === MAX_STREAMERS, JSON.stringify(done));
    assert(sung.streamers === MAX_STREAMERS, 'streamers top out at eight');

    const silent = fly(course, () => null);
    assert(result(silent).stars === 0 && silent.y === course.low, `silent: ${result(silent).stars}, ${silent.y}`);
    const state = flight(course);
    step(state, course, { beat: -1, midi: null, dt: 0.5 });
    assert(state.y === 62, 'the count-in waits');
    step(state, course, { beat: 3, midi: null, dt: 0.5 }); // past the breath before the first note (tests/flight-rules.test.js)
    assert(Math.abs(state.y - (62 - DRIFT * 0.5)) < 1e-9, `inside a phrase it sinks: ${state.y}`);
    const [from] = course.gaps[0];
    assert(inBreath(course, from + 0.1), `a breath between phrases at ${from}`);
    const y = state.y;
    step(state, course, { beat: from + 0.1, midi: null, dt: 0.5 });
    assert(state.y === y, 'in a breath the wind holds it');
});

test('flight: a word that slides through quick notes is one ring, judged along its slide; a held note and a long run keep theirs', async () => {
    const template = await grace();
    const course = courseFrom(template);
    const once = course.notes.find((n) => n.lyric === 'once');
    const was = course.notes[course.notes.indexOf(once) + 1];
    assert(once.slide.map((n) => n.midi).join(' ') === '74 71' && once.length === 2, `once: ${JSON.stringify(once)}`);
    assert(was.slide.map((n) => n.midi).join(' ') === '74 71' && was.midi === 74, `was: ${JSON.stringify(was)}`);
    assert(course.notes[course.notes.indexOf(was) + 1].lyric === 'lost,', 'then lost');
    assert(everyNote(course.notes).length === 35, 'no note is lost');
    assert(midiAt(once, 25) === 74 && midiAt(once, 26.6) === 71, 'the pitch asked for follows the slide');
    // Its first note held on through the slide: off the note there, and told which way.
    const state = flight(course);
    for (let beat = 25; beat < 26.4; beat += 1 / 45) step(state, course, { beat, midi: 74, dt: 1 / 60 });
    assert(state.rings[course.notes.indexOf(once)].state === 'through', 'caught on its first note');
    // Every song: nothing sung is lost, each ring's notes follow on, and never more than four to one.
    const run = (lyrics, length, up = 1) => courseFrom({ ...template, parts: [{ ...template.parts[0], melody: true, guide: { notes: lyrics.map((lyric, i) => ({ beat: i * length, length, pitch: 60 + (i % 5) * up, ...(lyric ? { lyric } : {}) })) } }] });
    assert(run(['Glo-', ...Array(9).fill(null)], 0.5).notes.map((n) => n.slide?.length ?? 1).join(' ') === '4 4 2', 'a long run: a ring every four notes');
    assert(run(['oh', null, null], 2).notes.length === 3, 'held notes on one word are a ring each');
    assert(run(['dm', null, null], 0.5, 0).notes.map((n) => n.slide?.length ?? 1).join() === '1', 'the same note again is one ring, and no slide');
    assert(run(['a', 'b', 'c'], 0.5).notes.length === 3, 'quick syllables at their own pitches are a ring each');
});

test('flight: syllables sung straight on at one pitch are one ring and one bar, judged over them all; never past two beats, a rest, a breath or a line', () => {
    const song = (notes, { tempo = 80, phrases = [[0, 64]] } = {}) => ({ id: 'x', key: 'C', tempo, timeSignature: '4/4', sections: [{ phrases }], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 69 }, guide: { notes: notes.map(([beat, length, pitch, lyric = 'la', br = false]) => ({ beat, length, pitch, lyric, ...(br ? { br } : {}) })) } }] });
    const rings = (...args) => courseFrom(song(...args)).notes.map(({ beat, length }) => `${beat}+${length}`).join(' ');
    const twinkle = [[0, 1, 60, 'Twin-', true], [1, 1, 60, 'kle,'], [2, 1, 67, 'twin-'], [3, 1, 67, 'kle,'], [4, 1, 69, 'lit-'], [5, 1, 69, 'tle'], [6, 1, 67, 'star,']];
    assert(rings(twinkle) === '0+2 2+2 4+2 6+1', rings(twinkle));
    const four = [[0, 1, 60], [1, 1, 60], [2, 1, 60], [3, 1, 60]];
    assert(rings(four) === '0+2 2+2', 'two beats at the most');
    assert(rings(four, { tempo: 50 }) === '0+1 1+1 2+1 3+1' && rings(four, { tempo: 60 }) === '0+2 2+2', 'nor two seconds, in a slow song');
    assert(rings([[0, 1, 60], [1.5, 0.5, 60]]) === '0+1 1.5+0.5', 'a rest between');
    assert(rings([[0, 1, 60, 'star.'], [1, 1, 60]]) === '0+1 1+1' && rings([[0, 1, 60], [1, 1, 60, 'How', true]]) === '0+1 1+1' && rings([[0, 1, 60], [1, 1, 60]], { phrases: [[0, 1], [1, 2]] }) === '0+1 1+1', 'a stop, a new line, a new phrase: a breath');
    // Found only on the second syllable, it's caught; the ring still hangs where the first is.
    const course = courseFrom(song(twinkle));
    const state = flight(course);
    for (let beat = 0; beat < 2; beat += 0.02) step(state, course, { beat, midi: beat < 1.2 ? 55 : 60, dt: 0.015 });
    assert(state.rings[0].state === 'through' && ringBeat(course.notes[0]) === 0.5, state.rings[0].state);
    // A last syllable that slides on takes its slide with it, and nothing sung is lost.
    const slid = courseFrom(song([[0, 0.5, 60, 'a-'], [0.5, 0.5, 60, 'way'], [1, 0.5, 62, null], [1.5, 1, 64, 'now']])).notes;
    assert(slid.length === 2 && slid[0].length === 1.5 && slid[0].slide.map(({ midi }) => midi).join() === '60,62' && everyNote(slid.flatMap((ring) => ring.sung ?? [ring])).length === 4, JSON.stringify(slid));
    // A flight from before, by its own rings.
    assert(courseFlown(song(twinkle), {}, 'ttttttt').notes.length === 7 && courseFlown(song(twinkle), {}, 'tttt').notes.length === 4, 'as many rings as it was flown with');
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

test('flight: harmony forks when asked for; flying the alto catches its rings as stars worth more', async () => {
    const template = await grace();
    const course = courseFrom(template, { harmony: true });
    assert(course.part === 'alto' && course.forks.length > 0, `${course.part}, ${course.forks.length} forks`);
    assert(course.forks.every((f) => Math.abs(f.midi - course.notes[f.pair].midi) >= 3), 'only where the alto is 3 or more away');
    // Sing the alto wherever it forks, else the tune.
    const harmony = (beat) => {
        const at = beat - 0.08;
        const fork = course.forks.find((f) => at >= f.beat && at < f.beat + f.length);
        return fork ? midiAt(fork, at) : tune(course.notes)(beat);
    };
    const flown = fly(course, harmony);
    const done = result(flown);
    // Every fork flown (a fork can go to the tune when the alto's note starts where the tune already was).
    assert(done.harmony >= Math.max(1, course.forks.length - 2) && done.stars === 28, `${JSON.stringify(done)} of ${course.forks.length} forks`);
    assert(!flown.rings.some((r) => r.state === 'missed'), 'the tune\'s rings where you sang the alto aren\'t missed');
    const plain = result(fly(course, tune(course.notes)));
    assert(done.score > plain.score, 'harmony rings count more');
});

test('flight: a ring sung right on its note for long enough adds to the score, once, and nothing else is changed by it', async () => {
    const song = await grace();
    const course = courseFrom(song);
    const spb = course.secondsPerBeat;
    /** Every ring sung `off` semitones from its note: what came of it, and by the rules before (2) too. */
    const sung = (off, voice = (midi) => midi) => [courseFrom(song, { rules: 2 }), course].map((one) => {
        const state = flight(one);
        const said = [];
        const sing = tune(one.notes, { shift: off });
        for (let at = -one.countIn * spb; !state.done; at += 1 / FPS) {
            const midi = sing(at / spb);
            step(state, one, { beat: at / spb, midi: midi === null ? null : voice(midi, at), dt: 1 / FPS });
            said.push(...state.events.splice(0));
        }
        return { ...result(state), said, state, path: state.trail.map(({ y }) => y).join() };
    });
    for (const [off, least, most] of [[0, 1, 1], [0.2, 1, 1], [-0.2, 1, 1], [0.45, 0, 0.15], [-0.8, 0, 0.15]]) {
        const [before, now] = sung(off);
        const told = now.said.filter(({ type }) => type === 'right');
        assert(now.right >= least * now.rings && now.right <= most * now.rings && told.length === now.right, `${off} off: ${now.right} of ${now.rings}`);
        assert(new Set(told.map(({ index }) => index)).size === told.length && told.every(({ index }) => now.state.rings[index].state === 'through'), 'once each, on a ring caught');
        assert(now.stars === before.stars && now.plain === before.score && now.best === before.best && now.path === before.path && now.state.open === before.state.open, `${off} off: the rings, the streamers and the plane's way are what they were`);
        assert(before.right === 0 && before.score === before.plain && now.score - now.plain === 50 * now.right, `${off} off: ${now.score}, ${now.plain}`);
    }
    assert(sung(0, (midi, at) => midi + 0.5 * Math.sin(2 * Math.PI * 5.5 * at))[1].right >= 0.9 * course.notes.length, 'a vibrato round the note is right on it');
    // Right on for less of it is a ring as good as it always was.
    const one = course.notes.find((note) => note.length * spb >= 1 && !note.slide);
    const index = course.notes.indexOf(one);
    for (const [share, is] of [[0.3, false], [0.7, true]]) {
        const state = flight(course);
        state.y = one.midi;
        for (let at = 0; at < one.length * spb; at += 1 / FPS) step(state, course, { beat: one.beat + at / spb, midi: at < share * one.length * spb ? one.midi : one.midi - 0.9, dt: 1 / FPS });
        assert(state.rings[index].state === 'through' && state.rings[index].right === is, `${share} of it: ${state.rings[index].right}`);
    }
});

test('flight: every ring can be sung right on, quick or sliding, in the free songs and every short one, and somebody who is off hardly ever has one by luck', async () => {
    const paths = [...(await (await fetch('/tests/templates.json')).json()).map((id) => `/tests/templates/${id}.json`), ...FREE_SONGS.map((id) => `/templates/${id}.json`)];
    const perfect = { late: 0, slide: 0.02, jitter: 0.03 };
    let [lucky, all] = [0, 0];
    for (const path of paths) {
        const song = await (await fetch(path)).json();
        const course = courseFrom(song);
        if (!FREE_SONGS.includes(song.id) && course.beats * course.secondsPerBeat > 45) continue; // the long ones have the same notes in them
        const done = flown(course, perfect, 2);
        assert(done.right === done.rings, `${song.id}: ${done.right} of ${done.rings}, not ${done.state.rings.flatMap((ring, i) => (ring.right ? [] : [i])).join()}`);
        if (!FREE_SONGS.includes(song.id)) continue;
        for (const singer of [SINGERS.flat, SINGERS.beginner]) {
            const off = flown(course, singer, 3);
            [lucky, all] = [lucky + off.right, all + off.rings];
        }
    }
    assert(all > 300 && lucky / all < 0.1, `by luck: ${lucky} of ${all}`);
});

test("flight: a quick note's ring is told as soon as enough of it was sung, once, and counted when it always was", async () => {
    const ids = (await (await fetch('/tests/templates.json')).json()).filter((id) => ['oy-chanukah', 'the-twelve-days-of-christmas', 'wade-in-the-water', 'deck-the-halls'].includes(id)); // the ones with the most quick notes
    let [told, rings] = [0, 0];
    for (const id of ids) {
        const song = await (await fetch(`/tests/templates/${id}.json`)).json();
        for (const [rules, late] of [[1, 0.15], [2, 0.15], [3, 0.15], [3, 0.3]]) {
            const course = courseFrom(song, { rules });
            const state = flight(course);
            const sing = singing(course, { ...SINGERS.good, late }, 5);
            const at = new Map();
            for (let seconds = -course.countIn * course.secondsPerBeat; !state.done; seconds += 1 / FPS) {
                step(state, course, { beat: seconds / course.secondsPerBeat, midi: seconds < 0 ? null : sing(seconds), dt: 1 / FPS });
                for (const event of state.events) {
                    const { index, fork } = event;
                    if (!isNews(event) || fork) continue;
                    assert(!at.has(index), `${id}: ring ${index} told twice`);
                    at.set(index, seconds);
                    const ring = state.rings[index];
                    assert(isCaught(ring), `${id}: ring ${index} told, and not shown`);
                    if (ring.state === 'through') continue;
                    const counted = result(state).stars;
                    assert(counted === state.rings.filter(({ state: is }) => is === 'through').length && !ring.right, `${id}: ring ${index} counted early`);
                    const { beat, length } = course.notes[index];
                    if (seconds < (beat + length) * course.secondsPerBeat) told += 1;
                }
                state.events.length = 0;
            }
            assert(at.size === result(state).stars && state.rings.every((ring) => !ring.told || ring.state === 'through'), `${id}, rules ${rules}: ${at.size} told, ${result(state).stars} counted`);
            rings += at.size;
        }
    }
    assert(rings > 200 && told > 20, `told before its note was over: ${told} of ${rings}`);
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

test('flight: a part flown as the main path has its own rings and key, no forks, and every one is caught when it is sung', async () => {
    const template = await grace();
    const alto = template.parts.find((p) => p.key === 'alto');
    const course = courseFrom(template, { line: 'alto', harmony: true });
    assert(course.notes.length === alto.guide.notes.length && course.notes[0].midi === alto.guide.notes[0].pitch, `${course.notes.length} rings`);
    assert(course.forks.length === 0 && course.part === null, 'the part all the way: no harmony paths');
    const done = result(fly(course, tune(course.notes)));
    assert(done.stars === course.notes.length, JSON.stringify(done));
    assert(alto.guide.notes[0].pitch + keyFromNote(template, 57, { part: 'alto' }) === 57, "the alto's own first note is the one they hummed");
    assert(courseFrom(template, { line: 'no-such-part' }).notes.length === 28, 'a part the song has not: the tune');
});

test('flight: the tune can be any part, and never forks into itself', () => {
    const part = (key, pitch, melody = false) => ({ key, name: key, melody, range: { low: pitch, high: pitch + 4 }, guide: { notes: [0, 1, 2, 3].map((beat) => ({ beat, length: 1, pitch: pitch + beat })) } });
    const template = { timeSignature: '4/4', tempo: 100, sections: [], parts: [part('soprano', 72), part('alto', 64, true), part('tenor', 55)] };
    assert(tuneOf(template).key === 'alto', 'the alto carries the tune (Deep River)');
    const course = courseFrom(template, { harmony: true });
    assert(course.notes[0].midi === 64 && course.part === 'tenor' && course.forks.length > 0, `forks into ${course.part}`);
});

test('flight: the wind holds the plane in every rest, and before a part that comes in late', () => {
    const template = { timeSignature: '4/4', tempo: 60, sections: [], parts: [{ key: 'bass', name: 'Bass', melody: true, range: { low: 48, high: 50 }, guide: { notes: [{ beat: 8, length: 2, pitch: 48 }, { beat: 12, length: 2, pitch: 50 }] } }] };
    const course = courseFrom(template);
    const state = flight(course);
    for (let beat = 0; beat < 8; beat += 0.1) step(state, course, { beat, midi: null, dt: 0.1 });
    assert(state.y === 48, `waiting for its entry it holds: ${state.y}`);
    assert(inBreath(course, 11) && !inBreath(course, 9), 'a rest inside the phrase, and not a note');
});

test('flight: the count-in counts up with its clicks, never down', () => {
    const shown = (countIn) => { const seen = []; for (let beat = -countIn - 1; beat < 1; beat += 0.05) { const n = countNow({ countIn }, beat); if (n !== seen.at(-1)) seen.push(n); } return seen.filter(Boolean).join(' '); };
    assert(shown(3) === '1 2 3', shown(3));
    assert(shown(4) === '1 2 3 4', shown(4));
    assert(countNow({ countIn: 4 }, -4) === 1 && countNow({ countIn: 4 }, -0.01) === 4 && countNow({ countIn: 4 }, 0) === null && countNow({ countIn: 4 }, -4.3) === null, 'on the clicks');
});

test('flight: the count-in is a bar of the meter, and a kept key sets only the octave', () => {
    assert([['3/4', 3], ['4/4', 4], ['6/8', 4], ['2/4', 4], ['9/8', 3], ['12/8', 4]].every(([meter, beats]) => countInBeats(meter) === beats), 'as Sing counts in');
    assert(octaveFor(-12, 0) === 12, 'a low voice under a song kept in its own key: heard an octave up');
    assert(octaveFor(0, -5) === 0 && octaveFor(3, -9) === -12, 'a few semitones off is the key, not the octave');
});

test('flight: from the side, one note is next until it is caught or gone, a caught one is held, and one gone by fades at once', async () => {
    const course = courseFrom(await grace());
    const kinds = (state, beat) => marksAt(state, course, beat).map((m) => m.kind);
    const state = flight(course);
    assert(kinds(state, -2).join(' ') === 'next later', 'before the song: the first note next, the one after it, and no more');
    const held = course.notes[1]; // "-maz-", two beats: its ring hangs half a beat in
    const sing = (from, to, midi) => {
        for (let beat = from; beat < to; beat += 1 / FPS / course.secondsPerBeat) step(state, course, { beat, midi, dt: 1 / FPS });
    };
    sing(0, 1, course.notes[0].midi);
    sing(1, 2.4, held.midi - 3);
    const mark = marksAt(state, course, 2.4).find((m) => m.note === held);
    assert(ringBeat(held) < 2.4 && mark.kind === 'next', 'its ring is behind the plane, and it can still be caught: still next');
    sing(2.4, 2.8, held.midi);
    assert(marksAt(state, course, 2.8).find((m) => m.note === held).kind === 'caught', 'caught, and still held');
    assert(marksAt(state, course, 2.8).find((m) => m.kind === 'next').note === course.notes[2], 'the one after it is next');
    const end = held.beat + held.length;
    const half = marksAt(state, course, end + GONE_SECONDS / 2 / course.secondsPerBeat).find((m) => m.note === held);
    assert(Math.abs(half.alpha - 0.5) < 1e-6, `fading: ${half.alpha}`);
    assert(!marksAt(state, course, end + (GONE_SECONDS + 0.01) / course.secondsPerBeat).some((m) => m.note === held), 'gone');
    const missed = flight(course);
    for (let beat = 0; beat < 1.02; beat += 0.02) step(missed, course, { beat, midi: null, dt: 0.015 });
    const after = marksAt(missed, course, 1.02);
    assert(after[0].kind === 'gone' && after[1].kind === 'next', 'one that was missed goes at its end, and the eye moves on');
});

test('flight: off the note a voice is told which way; never in silence, a rest or a glide', async () => {
    const course = courseFrom(await grace());
    const sung = (midi, seconds, beat = 1.05) => {
        const state = flight(course);
        for (let t = 0; t < seconds; t += 1 / FPS) step(state, course, { beat: beat + t / course.secondsPerBeat, midi, dt: 1 / FPS });
        return wayTo(state, course, beat + seconds / course.secondsPerBeat);
    };
    const { midi } = course.notes[1];
    assert(sung(midi - 2, WAY_SECONDS + 0.2).way === 'higher', 'a little under');
    assert(sung(midi + 6, WAY_SECONDS + 0.2).way === 'lower', 'far over');
    assert(sung(midi - 2, WAY_SECONDS - 0.1).way === null, 'a glide between notes says nothing');
    assert(sung(midi + 0.8, 1).way === null, 'inside the ring says nothing');
    assert(sung(null, 1).way === null, 'silence says nothing');
    const [from] = course.gaps[0];
    assert(sung(midi - 5, 0.5, from + 0.05).way === null, 'nor a rest');
    assert(wayTo(flight(course), course, 99) === null, 'after the last note');
});

test('kite game: a held last note\'s gold is seen by itself before the flight is over, however short it was, and nobody waits for one that was missed', () => {
    const quick = (last) => courseFrom({ id: 'x', key: 'C', tempo: 180, timeSignature: '4/4', sections: [{ phrases: [[0, 2 + last]] }], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 72 }, guide: { notes: [[0, 1, 60], [1, 1, 62], [2, last, 64]].map(([beat, length, pitch]) => ({ beat, length, pitch, lyric: 'la' })) } }] });
    const over = (course, until = Infinity, midi = 0) => {
        const state = flight(course);
        let beat = -course.countIn;
        for (; !state.done && beat < 100; beat += 1 / 60 / course.secondsPerBeat) step(state, course, { beat, midi: beat < 0 || beat > until ? null : midiAt(course, beat) + midi, dt: 1 / 60 });
        return { waits: (beat - course.beats) * course.secondsPerBeat, last: state.rings.at(-1).state };
    };
    const held = quick(6);
    const sung = over(held);
    assert(sung.last === 'through' && sung.waits > 0.7 && sung.waits < 0.85, `held: ${JSON.stringify(sung)}`);
    const beat = held.secondsPerBeat;
    assert(over(held, 4).waits < beat + 0.05, 'let go early, it has been seen by then');
    const missed = over(held, 1.9);
    assert(missed.last !== 'through' && missed.waits < beat + 0.05, `missed: ${JSON.stringify(missed)}`);
    const short = over(quick(2)).waits;
    assert(short > 0.7 && short < 0.85, `a short one has as long: ${short}`);
});

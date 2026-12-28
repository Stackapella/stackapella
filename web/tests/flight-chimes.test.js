// What a ring caught rings (js/flight-chimes.js): the alto's next note, or a tone that goes with what the piano is really playing, never the note sung nor the next, hardly ever the same bar twice, and hardly
// ever none. The songs are flown by somebody who catches every ring, as a music judge measured it on 2026-12-27: 1,325 chimes a half step from the music, and 30% the same as the last.
import { CHIME_TOP, chimesOf, everyChime } from '/js/flight-chimes.js';
import { arrange } from '/js/flight-music-score.js';
import { courseFrom, everyNote, flight, step } from '/js/kite-game.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, test } from './harness.js';

const library = async () => Promise.all([...(await (await fetch('/tests/templates.json')).json()).map((id) => `/tests/templates/${id}.json`), ...FREE_SONGS.map((id) => `/templates/${id}.json`)].map(async (path) => (await fetch(path)).json()));
const free = async (id) => (await fetch(`/templates/${id}.json`)).json();
const pitch = (midi) => ((midi % 12) + 12) % 12;
const half = (a, b) => [1, 11].includes(pitch(a - b));

/** The music under a flight, as flight-music.js says what sounds, on the song's own beats. */
function musicOf(template, course, more = {}) {
    const spb = course.secondsPerBeat;
    const { notes, chords } = arrange(template, { shift: course.shift, part: course.line, count: course.countIn, ...more });
    return { notes: notes.map(({ pitch: midi, beat, length }) => ({ pitch: midi, from: beat * spb, to: (beat + length) * spb })), chords: chords.map(({ beat, tones }) => ({ from: beat * spb, tones })) };
}
/** Every ring caught and sung right: `heard({ type, beat })` as each is. */
function flyWell(course, heard) {
    const state = flight(course);
    const notes = everyNote(course.notes);
    for (let beat = -1; !state.done; beat += 1 / 25 / course.secondsPerBeat) {
        const note = notes.findLast((one) => one.beat <= beat && one.beat + one.length > beat);
        step(state, course, { beat, midi: note?.midi ?? null, dt: 1 / 25 });
        for (const { type } of state.events) if (['catch', 'right'].includes(type)) heard({ type, beat });
        state.events.length = 0;
    }
}
const nearOf = (course, beat) => {
    const at = course.notes.findIndex((note) => beat < note.beat + note.length);
    return everyNote([course.notes[at], course.notes[at + 1]].filter(Boolean)).map(({ midi }) => pitch(midi));
};

test('chimes: in every song each goes with what is played, hardly one is the last again, and nearly every ring has its own', async () => {
    let [rings, silent, again, rights, plain] = [0, 0, 0, 0, 0];
    const wrong = [];
    for (const template of await library()) {
        const course = courseFrom(template);
        const music = musicOf(template, course);
        if (!music.notes.length) continue;
        const chimes = chimesOf(course);
        let last = null;
        flyWell(course, ({ type, beat }) => {
            const at = beat * course.secondsPerBeat;
            const midi = type === 'catch' ? chimes.ring(beat, [music])[0]?.midi ?? null : chimes.right(beat, [music]);
            if (midi !== null) {
                const with_ = music.notes.find(({ pitch: other, from, to }) => from <= at + 0.25 && to > at + 0.03 && half(other, midi));
                if (with_) wrong.push(`${template.id} at ${at.toFixed(1)} s: ${midi} with ${with_.pitch}`);
                if (nearOf(course, beat).includes(pitch(midi))) wrong.push(`${template.id} at ${at.toFixed(1)} s: ${midi} is sung`);
                if (midi > CHIME_TOP || midi <= Math.min(course.high, 83)) wrong.push(`${template.id} at ${at.toFixed(1)} s: ${midi} is out of its place`);
            }
            if (type === 'right') return void (midi === null ? plain++ : rights++);
            rings++;
            if (midi === null) silent++;
            else if (midi === last) again++;
            last = midi;
        });
    }
    assert(rings > 15000 && !wrong.length, `${rings} rings, ${wrong.length} wrong: ${wrong.slice(0, 8).join('; ')}`);
    assert(silent <= rings / 500, `${silent} of ${rings} silent`);
    assert(again <= rings / 50, `${again} of ${rings} the same as the last`);
    assert(plain <= rings / 100, `${plain} sung right with no second note`);
});

test('chimes: Row\'s "life is but a" rings with the G7 under it, never a C over its B', async () => {
    const template = await free('row-row-row');
    const course = courseFrom(template);
    const music = musicOf(template, course);
    const chimes = chimesOf(course);
    const over = [];
    flyWell(course, ({ type, beat }) => {
        if (type !== 'catch') return;
        const [{ midi }] = chimes.ring(beat, [music]);
        if (music.chords.findLast(({ from }) => from <= beat * course.secondsPerBeat).tones.includes(pitch(11 + course.shift))) over.push(pitch(midi - course.shift));
    });
    assert(over.length >= 6 && !over.includes(0), `over the G7: ${over}`);
});

test('chimes: caught in order they are the alto\'s own line where it moves, but for what the rules leave out', async () => {
    for (const [id, least] of [['twinkle-twinkle-little-star', 0.8], ['amazing-grace', 0.7], ['row-row-row', 0.7]]) {
        const template = await free(id);
        for (const shift of [0, -3]) {
            const course = courseFrom(template, { shift });
            const music = musicOf(template, course);
            const chimes = chimesOf(course);
            const alto = template.parts.find(({ key }) => key === 'alto').guide.notes.filter((note) => Number.isFinite(note.pitch));
            let [moves, own, before] = [0, 0, null];
            const ups = new Set();
            flyWell(course, ({ type, beat }) => {
                if (type !== 'catch') return;
                const at = beat * course.secondsPerBeat;
                const midi = chimes.ring(beat, [music])[0]?.midi ?? null;
                const its = alto.findLast((note) => note.beat <= beat + 0.12 / course.secondsPerBeat && note.beat + note.length > beat);
                if (!its || its.pitch === before) return;
                before = its.pitch;
                moves++;
                const wanted = its.pitch + shift;
                if (midi !== null && pitch(midi) === pitch(wanted)) {
                    own++;
                    return void ups.add(midi - wanted);
                }
                const clashes = music.notes.some(({ pitch: other, from, to }) => from < at + 0.3 && to > at - 0.03 && half(other, wanted));
                assert(clashes || nearOf(course, beat).includes(pitch(wanted)), `${id} in ${shift}: ${wanted} could have rung at ${beat.toFixed(1)}, not ${midi}`);
            });
            assert(own >= least * moves, `${id} in ${shift}: ${own} of ${moves}`);
            assert(ups.size === 1 && [12, 24, 36].includes([...ups][0]), `${id}: all of it as far up, ${[...ups]}`);
        }
    }
});

test('chimes: the other part is never one that is sung beside the flight, and under another part it is the tune', async () => {
    const template = await free('amazing-grace');
    const line = (key) => template.parts.find((part) => part.key === key).guide.notes.filter((note) => Number.isFinite(note.pitch)).map(({ beat, length, pitch: midi }) => ({ beat, length, midi }));
    const same = (course, key) => JSON.stringify(course.second) === JSON.stringify(line(key));
    assert(same(courseFrom(template), 'alto') && same(courseFrom(template, { line: 'alto' }), 'soprano'), 'alone');
    assert(same(courseFrom(template, { beside: line('alto') }), 'tenor'), 'an alto beside it');
    assert(same(courseFrom(template, { line: 'alto', beside: line('soprano') }), 'tenor'), 'the tune beside it');
    assert(courseFrom({ ...template, parts: template.parts.slice(0, 1) }).second.length === 0, 'a song of one part');
});

test('chimes: with no music there to say, they go by the song\'s chords and by a voice beside it; with none of those it is silence', async () => {
    const template = await free('amazing-grace');
    const course = courseFrom(template);
    const beside = everyNote(course.notes).map((note) => ({ ...note, midi: note.midi - 5 }));
    const joined = courseFrom(template, { beside });
    let rung = 0;
    const [one, two] = [chimesOf(course), chimesOf(joined)];
    flyWell(course, ({ type, beat }) => {
        if (type !== 'catch') return;
        assert(JSON.stringify(one.ring(beat)) === JSON.stringify(chimesOf(course).ring(beat)) || rung, 'the same each time');
        const [tone] = two.ring(beat);
        const other = beside.find((note) => note.beat <= beat && note.beat + note.length > beat);
        if (tone) assert(!other || !half(tone.midi, other.midi), `${tone.midi} beside ${other?.midi} at ${beat}`);
        rung += !!tone;
    });
    assert(rung > course.notes.length * 0.9, `${rung} of ${course.notes.length}`);
    const none = chimesOf(courseFrom({ ...template, chords: [] }));
    assert(!none.ring(4).length && none.right(4) === null, 'nothing to go by');
});

test('chimes: with a rare moment there a ring rings up to three, one way, each with the music, and the one it would have had is among them', async () => {
    for (const line of [undefined, 'bass']) {
        const template = await free('amazing-grace');
        const course = courseFrom(template, { line });
        const music = musicOf(template, course);
        for (const way of [-1, 1]) {
            const [plain, more] = [chimesOf(course), chimesOf(course)];
            let many = 0;
            flyWell(course, ({ type, beat }) => {
                if (type !== 'catch') return;
                const at = beat * course.secondsPerBeat;
                const tones = more.ring(beat, [music], way);
                plain.ring(beat, [music]);
                many += tones.length > 1;
                assert(tones.length <= 3 && tones.every(({ midi }) => midi <= CHIME_TOP && !nearOf(course, beat).includes(pitch(midi))), `${tones.map(({ midi }) => midi)}`);
                assert(tones.every(({ midi, after }) => !music.notes.some(({ pitch: other, from, to }) => from <= at + after + 0.25 && to > at + after + 0.03 && half(other, midi))), `${tones.map(({ midi }) => midi)} at ${at}`);
                assert(tones.slice(1).every((tone, i) => (tone.midi - tones[i].midi) * way > 0 && tone.after > tones[i].after), 'one way');
                assert((tones.at(-1)?.after ?? 0) <= 0.2, 'over in a moment');
            });
            assert(many > course.notes.length / 2, `${many} with more than one`);
        }
    }
});

test('chimes: sung right on, a ring has a second note, near the first and never a half step from it', async () => {
    const template = await free('twinkle-twinkle-little-star');
    const course = courseFrom(template);
    const music = musicOf(template, course);
    const chimes = chimesOf(course);
    assert(chimes.right(1, [music]) === null, 'none before the first');
    let first = null;
    let seconds = 0;
    flyWell(course, ({ type, beat }) => {
        if (type === 'catch') return void (first = chimes.ring(beat, [music])[0]?.midi ?? null);
        const second = chimes.right(beat, [music]);
        assert(second === null || (second !== first && Math.abs(second - first) <= 12 && !half(second, first)), `${second} after ${first}`);
        seconds += second !== null;
    });
    assert(seconds >= course.notes.length * 0.9, `${seconds} of ${course.notes.length}`);
});

test('chimes: the bars they are struck on are made before the first is caught', async () => {
    for (const id of FREE_SONGS) {
        const template = await free(id);
        const course = courseFrom(template);
        const music = musicOf(template, course);
        const chimes = chimesOf(course);
        const rung = [];
        flyWell(course, ({ type, beat }) => rung.push(type === 'catch' ? chimes.ring(beat, [music])[0]?.midi : chimes.right(beat, [music])));
        const made = everyChime(course);
        const heard = rung.filter((midi) => Number.isFinite(midi));
        const ready = heard.filter((midi) => made.includes(midi)).length;
        assert(ready > 0.95 * heard.length && made.length <= 24, `${id}: ${ready} of ${heard.length}, ${made.length} made`);
    }
});

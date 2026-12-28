// Somebody who was heard in a flight is never told that nobody was, keeps every ring they caught through any pause, and what they sang stays in the take
// (js/flight-pause.js, js/flight-unheard.js, js/flight-waits.js, js/patch.js). The flight here is put together as views/kite.js does it, with no page and no sound.
import { pacer, STEP } from '/js/flight-ears.js';
import { flightLine, heardAgain, ringLetters } from '/js/flight-line.js';
import { inSeconds, lineAt, listensFrom } from '/js/flight-pause.js';
import { praiseFor, unheard } from '/js/flight-praise.js';
import { linesUnheard, wasHeard, whenSilent } from '/js/flight-unheard.js';
import { waiter } from '/js/flight-waits.js';
import { joinOn } from '/js/patch.js';
import { courseFrom, flight, result, step } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const templates = {};
const courseOf = async (id, part) => courseFrom((templates[id] ??= await (await fetch(`/templates/${id}.json`)).json()), part ? { part } : {});
const caught = (state) => ringLetters(state.rings).split('').flatMap((ring, i) => (ring === 'c' ? [i] : []));

/**
 * A flight whose singer sings `sings(beat)` (a pitch, or null) till the beat `falls` of the song, and then no more. `taps`: the beats they stop it at themself. `loudness(midi)`: how loud each reading is, dBFS, and `level` their hum. Each pause is gone on
 * with. `enters(line)`: how they come in after a pause (`line` null: before any), or null: silent from the beat `quiet` on, and in again
 * at the beat `from`, `by` seconds after the song is there; from then on it's for the song to wait for them. Gives the pauses, `[{ how, line, had }]`, the rings at the end and what the end card would say.
 */
function flying(course, { sings, loudness = null, level = null, falls = Infinity, waiting, taps = [], enters = () => null }) {
    const spb = course.secondsPerBeat;
    const begin = (line, patient) => (waiting ? waiter(course, { from: line ? line.sings * spb : 0, level, patient }) : null);
    let [state, ear, line, heard, asked, silence] = [flight(course), flightLine(course), null, false, false, null];
    const lines = linesUnheard(course);
    const pauses = [];
    const left = [...taps];
    let waits = begin(null, true);
    let steps = pacer();
    let gone = false; // they've stopped singing
    let vain = false; // the pause before was a wait's, and nobody had come
    let to = -Infinity; // heard up to there already
    const waitedAt = []; // the first beat the song stood still at for them after each pause
    for (let round = 0; round < 40 && !state.done; round += 1) {
        let how = null;
        let held = 0;
        const comes = enters(line);
        let behind = null; // their own clock, once the song is where they come in
        for (let now = line ? line.beat * spb - 1 : -2.0037; !how && !state.done; now += 1 / 47) {
            const beat = (now - held) / spb;
            gone ||= beat >= falls;
            let quiet = null;
            for (const at of line && now < line.sings * spb ? [] : steps.due(now)) {
                const there = waits?.waiting ? waits.at / spb : (at - held) / spb; // where the song is, still or not
                if (comes && behind === null && there >= comes.from - 0.02) behind = held + comes.by;
                const own = behind === null ? there : (at - behind) / spb;
                const midi = gone || (comes && own >= comes.quiet && own < comes.from - 0.01) || (behind !== null && own < comes.from - 0.01) ? null : sings(own);
                if (!waits && !asked && !heard) quiet ??= lines.hear(at / spb, midi !== null);
                for (const one of waits ? waits.hear(at, midi, loudness?.(midi) ?? null) : [{ at, midi }]) if (one.at >= to + STEP / 2) step(state, course, { beat: one.at / spb, midi: ear.hear(one.at, one.midi), dt: STEP });
                held = waits ? waits.cuts.reduce((sum, { seconds }) => sum + seconds, 0) : 0;
            }
            if (line && waits?.waiting) waitedAt[pauses.length] ??= waits.at / spb; // the first place
            heard ||= wasHeard(state);
            if ((waits?.unheard ?? null) !== null && waits.unheard !== silence) [silence, quiet] = [waits.unheard, waits.unheard / spb];
            const waited = waits?.waiting ? waits.at / spb : null;
            if (quiet !== null) how = whenSilent({ heard, asked, waited: !!waits, again: vain && !!line && Math.abs(quiet - line.sings) < 0.01 });
            if (how) {
                asked ||= how === 'unheard';
                if (!line || quiet >= line.sings - 0.01) line = lineAt(course, quiet, { state, waited: how === 'pause' ? quiet : null });
            } else if (left.length && beat >= left[0]) {
                left.shift();
                how = 'tap';
                if (!line || (waited ?? beat) >= line.sings - 0.01) line = lineAt(course, beat, { state, waited });
            }
        }
        if (!how) break;
        const had = caught(state);
        pauses.push({ how, line, had });
        state = flight(course);
        if (line) {
            const from = listensFrom(ear, line, spb);
            to = from.to;
            steps = pacer(from.at);
            heardAgain(state, ear.line, (at, midi) => step(state, course, { beat: at / spb, midi, dt: STEP }));
            state.from = line.sings;
        } else [steps, ear] = [pacer(), flightLine(course)];
        assert(JSON.stringify(caught(state)) === JSON.stringify(had), `a ring was taken away by going on: ${had} then ${caught(state)}, on from ${JSON.stringify(line)}`);
        vain = how === 'pause';
        waits = begin(line, how === 'tap' || heard);
        silence = null;
    }
    const done = { ...result(state), heard };
    const again = flight(course);
    heardAgain(again, ear.line, (at, midi) => step(again, course, { beat: at / spb, midi, dt: STEP }));
    assert(ringLetters(again.rings) === ringLetters(state.rings), 'watched, the same rings');
    return { pauses, waitedAt, rings: caught(state), unheard: unheard(done), done };
}
const onTune = (course) => (beat) => course.notes.find((note) => beat >= note.beat && beat < note.beat + note.length * 0.9)?.midi ?? null;
/** The beat each line begins on. */
const linesOf = (course) => course.phrases.map(([from]) => course.notes.find((note) => note.beat >= from - 0.01).beat);

// What's flown: alone, another part over a friend's flight, and a song that's a round.
const FLIGHTS = [['alone', 'amazing-grace', null], ['alone', 'twinkle-twinkle-little-star', null], ['a friend\'s other part', 'amazing-grace', 'alto'], ['a round', 'row-row-row', null]];

for (const waiting of [true, false]) {
    const how = waiting ? 'on a speaker, waited for' : 'with headphones, or not waited for';
    for (const [where, at] of [['the first line', 0], ['the second', 1], ['the last', -1]]) {
        test(`flight heard: silent from the middle of ${where}, ${how}: the rings stay, and nothing says nobody was heard`, async () => {
            for (const [what, id, part] of FLIGHTS) {
                const course = await courseOf(id, part);
                const begins = linesOf(course).at(at);
                const inLine = course.notes.filter((note) => note.beat >= begins - 0.01);
                const falls = inLine[2].beat + inLine[2].length; // three notes into it
                const sung = course.notes.filter((note) => note.beat + note.length <= falls + 0.01).length;
                const flown = flying(course, { sings: onTune(course), falls, waiting });
                const about = `${id}, ${what}`;
                assert(!flown.pauses.some((pause) => pause.how === 'unheard') && !flown.unheard, `${about}: told that nobody was heard`);
                assert(flown.rings.length >= sung - 1 && flown.rings.length <= sung + 1, `${about}: ${flown.rings.length} rings for ${sung} notes sung`);
                // The last line's end is the song's: a wait only at a long held note inside it.
                assert(at === -1 ? flown.pauses.length <= Number(waiting) : flown.pauses.length === Number(waiting), `${about}: stopped ${flown.pauses.length} times`);
                if (flown.pauses.length) assert(flown.pauses[0].line.sings >= falls - 0.01, `${about}: on from ${flown.pauses[0].line.sings}, and they sang to ${falls}`);
            }
        });
    }
    test(`flight heard: nobody at all, ${how}: said once, by the first line long enough to tell, and at the end`, async () => {
        for (const [, id, part] of FLIGHTS) {
            const flown = flying(await courseOf(id, part), { sings: () => null, waiting });
            assert(flown.pauses.map((pause) => pause.how).join() === 'unheard', `${id}: ${JSON.stringify(flown.pauses)}`);
            assert(flown.unheard && !flown.rings.length, `${id}: the end says it`);
        }
    });
    test(`flight heard: stopped by hand anywhere, ${how}: no caught ring is ever taken away, and none is out of reach`, async () => {
        for (const [, id, part] of FLIGHTS) {
            const course = await courseOf(id, part);
            const { beat, length } = course.notes.at(-1);
            for (const taps of [[1.3, 1.4, 5.7], [beat * 0.3, beat * 0.31, beat * 0.62], [beat + length * 0.6], course.notes.slice(0, 12).map((note) => note.beat + note.length * 0.5)]) {
                const flown = flying(course, { sings: onTune(course), taps, waiting });
                assert(flown.pauses.length === taps.length, `${id}: ${flown.pauses.length} of ${taps.length}`);
                assert(flown.rings.length === course.notes.length, `${id}, stopped at ${taps}: ${flown.rings.length} of ${course.notes.length}`);
            }
        }
    });
}

test('flight heard: five notes of Amazing Grace, then silence on a speaker: it goes on from the word it waited at, with the five', async () => {
    const course = await courseOf('amazing-grace');
    const falls = course.notes[4].beat + course.notes[4].length;
    const flown = flying(course, { sings: onTune(course), falls, waiting: true });
    assert(flown.pauses.length === 1 && flown.pauses[0].how === 'pause', JSON.stringify(flown.pauses));
    assert(flown.rings.join() === '0,1,2,3,4' && !flown.unheard, `${flown.rings}`);
});

test('flight heard: a voice that caught no ring is a voice, one moment of a noise is not', async () => {
    const course = await courseOf('twinkle-twinkle-little-star');
    const off = (beat) => (onTune(course)(beat) ?? 0) + 6 || null;
    for (const waiting of [true, false]) {
        const flown = flying(course, { sings: (beat) => (onTune(course)(beat) === null ? null : off(beat)), falls: course.phrases[1][0], waiting });
        assert(!flown.pauses.some(({ how }) => how === 'unheard') && !flown.unheard, `${waiting}: ${JSON.stringify(flown.pauses)}`);
    }
    const state = flight(course);
    assert(!wasHeard(state) && !wasHeard({ ...state, sung: 0.2 }) && wasHeard({ ...state, sung: 0.6 }), 'half a second');
    assert(whenSilent({ heard: true, asked: false, waited: false }) === null, 'the song goes on where it never waits');
    const quiet = { stars: 0, rings: 24, tune: null, longest: 0 };
    assert(praiseFor(quiet) !== praiseFor({ ...quiet, heard: true }), 'and the end card has another line for them');
});

test('flight heard: gone on with and nobody singing, what was sung before the pause is still in the take', () => {
    const rate = 48000;
    const hum = (from, to, loud) => ({ samples: Float32Array.from({ length: Math.round((to - from) * rate) }, (_, i) => loud(from + i / rate) * Math.sin(2 * Math.PI * 220 * (from + i / rate))), sampleRate: rate, from });
    const level = (take, from, to) => Math.sqrt(take.samples.subarray((from - take.from) * rate, (to - take.from) * rate).reduce((sum, x) => sum + x * x, 0) / ((to - from) * rate));
    const sung = hum(0, 6, () => 0.3);
    const nobody = joinOn(sung, hum(3.7, 12, () => 0.001), { sings: 4 });
    assert(nobody.samples.length === 12 * rate && level(nobody, 4.2, 5.9) > 0.2 && level(nobody, 6.5, 11) < 0.01, 'the singing to its end, then the room');
    const later = joinOn(sung, hum(3.7, 12, (at) => (at > 7 ? 0.3 : 0.001)), { sings: 4 });
    assert(level(later, 4.2, 5.9) > 0.2 && level(later, 7.2, 11) > 0.2, 'and one who comes in later has both');
    const short = joinOn(sung, hum(3.7, 5, () => 0.001), { sings: 4 });
    assert(short.samples.length === 6 * rate, 'stopped again before then: nothing lost');
    const again = joinOn(sung, hum(3.7, 12, (at) => (at > 4 ? 0.15 : 0.001)), { sings: 4 });
    assert(Math.abs(level(again, 4.5, 5.9) - 0.15 / Math.SQRT2) < 0.01, 'sung again, softer: the new one, as ever');
    const start = joinOn(sung, hum(0, 12, () => 0.001), { sings: 0 });
    assert(start.samples.length === 12 * rate && level(start, 0.2, 5.9) > 0.2, 'from the song\'s start too');
});

test('flight heard: a note stopped in its middle is sung again whole, its ring still caught; one that was over is not', async () => {
    const course = await courseOf('twinkle-twinkle-little-star');
    const state = flight(course);
    const [third, fourth] = course.notes.slice(2, 4); // "Twin-kle, twin-kle"
    for (const [i, note] of course.notes.slice(0, 3).entries()) Object.assign(state.rings[i], { state: 'through', at: note.beat + 0.3 });
    const middle = lineAt(course, third.beat + 0.5, { state });
    assert(middle.sings === third.beat && middle.hears > third.beat + 0.3, JSON.stringify(middle));
    const over = lineAt(course, fourth.beat + 0.1, { state });
    assert(over.sings <= fourth.beat && over.hears >= over.sings, JSON.stringify(over));
});

/** Stopped in the middle of each note in turn, a little after its ring was caught, by a singer who then `enters`; against the same one who doesn't stop. */
async function cutOff(enters, each, every = 1) {
    for (const [who, id, part] of FLIGHTS) {
        const course = await courseOf(id, part);
        for (const [i, note] of course.notes.entries()) {
            const comes = enters(course, i);
            if (!comes || i % every) continue;
            const singer = { sings: onTune(course), waiting: true };
            const f = flying(course, { ...singer, taps: [note.beat + note.length * 0.7], enters: (line) => (line ? comes(line) : null) });
            const without = flying(course, { ...singer, enters: (line) => (comes(line)?.from > note.beat + 0.01 ? comes(line) : null) });
            const lost = without.rings.filter((ring) => !f.rings.includes(ring));
            each({ f, lost, note, course, said: `${who}, ${id}, stopped in note ${i}: on from ${f.pauses[0]?.line?.sings}, waited at ${f.waitedAt[1]}, pauses ${f.pauses.map(({ how }) => how)}, rings ${f.rings}, and without a pause ${without.rings}` });
        }
    }
}

/** The first beat of the line after `beat`, or none after the last. */
const nextLine = (course, beat) => linesOf(course).find((begins) => begins > beat + 0.01);
// Late with the same note, with the next one (that one sung again in its time), or silent from there to the next line: `[in words, enters]`.
const LATELY = [
    ['the same note', (by) => () => (line) => ({ quiet: Infinity, from: line?.sings ?? Infinity, by })],
    ['the next note', (by) => (course, i) => (course.notes[i + 1] ? () => ({ quiet: Infinity, from: course.notes[i + 1].beat, by }) : null)],
    ['the next line', (by) => (course, i) => (nextLine(course, course.notes[i].beat) ? () => ({ quiet: course.notes[i].beat + course.notes[i].length, from: nextLine(course, course.notes[i].beat), by }) : null)],
];
for (const [what, enters] of LATELY) {
    test(`flight heard: stopped in the middle of a note, then late with ${what}: the song waits, and no ring is lost by the pause`, async () => {
        for (const [by, every] of what === 'the same note' ? [[1.5, 2], [0.5, 5]] : [[1.5, 4]]) {
            await cutOff(enters(by), ({ f, lost, said }) => {
                const [{ how, line, had }] = f.pauses;
                assert(how === 'tap' && (f.pauses.length === 1 || what === 'the next line'), `${by} s late: ${said}`); // silent for a line, the song may have stopped for them once more
                assert(!line || what !== 'the same note' || Math.abs(f.waitedAt[1] - line.sings) < 0.01, `not waited for, ${by} s late: ${said}`);
                assert(had.every((ring) => f.rings.includes(ring)) && lost.length === 0, `${lost} lost, ${by} s late: ${said}`);
            }, every);
        }
    });
}

test('flight heard: silent after a pause in the middle of a note, it is an ordinary pause and that note again, its ring still caught', async () => {
    const course = await courseOf('amazing-grace');
    for (const [i, note] of course.notes.entries()) {
        const f = flying(course, { sings: onTune(course), waiting: true, taps: [note.beat + note.length * 0.7], falls: note.beat + note.length * 0.7 });
        const [tap, wait] = f.pauses;
        assert(tap.how === 'tap' && tap.had.includes(i) && f.rings.join() === tap.had.join() && !f.unheard, `note ${i}: ${JSON.stringify(f.pauses)}, ${f.rings}`);
        assert(!wait || (wait.how === 'pause' && wait.line.sings === tap.line.sings), `note ${i}: on from ${JSON.stringify(wait?.line)} after ${JSON.stringify(tap.line)}`);
    }
});

test('flight heard: silent for a whole wait, then gone on with and late: waited for at that very word once more, and no ring is lost by it', async () => {
    let rounds = 0;
    const enters = (line) => {
        rounds = line ? rounds + 1 : 0;
        return rounds === 0 ? null : rounds === 1 ? { quiet: line.sings - 0.01, from: Infinity, by: 0 } : { quiet: Infinity, from: line.sings, by: 1.5 };
    };
    await cutOff(() => enters, ({ f, lost, course, said }) => {
        const last = linesOf(course).at(-1);
        if (f.pauses[0].line?.sings >= last - 0.01 || f.pauses.length < 2) return; // in the last line the end says it
        assert(f.pauses.map(({ how }) => how).join() === 'tap,pause' && lost.length === 0, `${lost} lost: ${said}`);
        assert(Math.abs(f.waitedAt[2] - f.pauses[1].line.sings) < 0.01, `not waited for again: ${f.waitedAt}, ${said}`);
    }, 4);
});

test('flight heard: silent for good, it stops for them once, waits where they went on from once more, and flies to its end', async () => {
    for (const [, id, part] of FLIGHTS) {
        const course = await courseOf(id, part);
        const falls = course.notes[3].beat + course.notes[3].length;
        const f = flying(course, { sings: onTune(course), waiting: true, falls });
        assert(f.pauses.map(({ how }) => how).join() === 'pause' && Math.abs(f.waitedAt[1] - f.pauses[0].line.sings) < 0.01, `${id}: ${JSON.stringify(f.pauses)}, waited at ${f.waitedAt}`);
        assert(f.done && !f.unheard && f.pauses[0].had.join() === f.rings.join(), `${id}: ${f.rings}`);
    }
});

test('flight heard: where it goes on begins a word, and is never before the song', async () => {
    const course = await courseOf('amazing-grace'); // "A-ma-zing grace"
    const state = flight(course);
    state.rings[0].state = 'through';
    state.rings[0].at = course.notes[0].beat + 0.4;
    const line = lineAt(course, course.notes[1].beat + 0.2, { state });
    assert(line.sings === course.notes[0].beat && line.hears > state.rings[0].at, `the word again, listened to from where its ring was caught: ${JSON.stringify(line)}`);
    const { seconds, early } = inSeconds(course, line);
    assert(seconds - early >= 0, 'nothing is recorded before the song');
});

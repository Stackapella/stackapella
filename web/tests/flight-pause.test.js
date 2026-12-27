// A flight stopped while it's sung and gone on with (js/flight-pause.js, docs/design-rules.md "What plays is stopped and started by touching it"): where it
// goes on from, the rules standing as they did when that line began, and one take of the pieces (js/patch.js, joinOn), its samples where the song says.
import { isTap } from '/js/components/flight-watch.js';
import { countNow, courseFrom, flight, step } from '/js/kite-game.js';
import { pacer, STEP } from '/js/flight-ears.js';
import { flightHold } from '/js/flight-hold.js';
import { flightLine, heardAgain, ringLetters } from '/js/flight-line.js';
import { nowNext } from '/js/flight-next.js';
import { inSeconds, lineAt, wayBack } from '/js/flight-pause.js';
import { flightWords } from '/js/flight-words.js';
import { FADE_SECONDS, joinOn } from '/js/patch.js';
import { assert, test } from './harness.js';

const songs = {};
const courseOf = async (id) => courseFrom((songs[id] ??= await (await fetch(`/templates/${id}.json`)).json()));
const SR = 48000;

test('pause: it goes on from the start of the line being sung, never a word', async () => {
    for (const id of ['twinkle-twinkle-little-star', 'amazing-grace']) {
        const course = await courseOf(id);
        const starts = course.phrases.map(([from]) => course.notes.find((note) => note.beat >= from - 0.01).beat);
        assert(lineAt(course, -2) === null && lineAt(course, starts[0] + 1) === null, `${id}: the first line is the song's own start`);
        starts.slice(1).forEach((sings, i) => {
            const last = course.notes.findLast((note) => note.beat < sings);
            const inside = lineAt(course, sings + 0.7);
            assert(inside.sings === sings, `${id}: stopped in line ${i + 2}, at its first note: ${inside.sings} for ${sings}`);
            assert(inside.beat === Math.floor(sings) && course.countIn >= 2, `${id}: counted to a beat of the song: ${inside.beat}`);
            if (last.beat + last.length < sings - 0.1) assert(lineAt(course, sings - 0.05).sings === sings, `${id}: in the rest before it, that line too`);
            const before = lineAt(course, last.beat + last.length / 2);
            assert((before?.sings ?? starts[0]) === starts[i], `${id}: on the last note of line ${i + 1}, that one again`);
        });
        assert(lineAt(course, course.beats + 0.5).sings === starts.at(-1), `${id}: after the last note, the last line`);
        assert(lineAt({ ...course, only: [3, 8] }, 20) === null, 'a line for practice, all of it');
    }
});

test('pause: its count is the song\'s own, up to the line', async () => {
    const course = await courseOf('amazing-grace');
    const line = lineAt(course, course.phrases[1][0] + 3);
    const said = Array.from({ length: course.countIn + 2 }, (_, i) => countNow(course, line.beat - course.countIn - 1 + i + 0.1, line.beat));
    assert(JSON.stringify(said) === JSON.stringify([null, ...Array.from({ length: course.countIn }, (_, i) => i + 1), null]), `counted ${said}`);
    const { early } = inSeconds(course, line);
    assert(early > 0.2 && early < course.secondsPerBeat - 0.1, `nothing of the count's last click is recorded: ${early}`);
});

test('pause: in the count, the rings and the words are the line to come', async () => {
    const wide = (words, size = 26) => words.length * size * 0.5;
    for (const id of ['twinkle-twinkle-little-star', 'amazing-grace']) {
        const course = await courseOf(id);
        const line = lineAt(course, course.phrases[2][0] + 3);
        const mine = course.notes.findIndex((note) => note.beat === line.sings);
        const state = { ...flight(course), from: line.sings };
        state.rings.slice(0, mine).forEach((ring) => (ring.state = 'missed'));
        for (let beat = line.beat - course.countIn; beat < line.sings; beat += 0.25) {
            const [first] = nowNext(course).toSing(state, beat);
            assert(first?.index === mine && first.rank === 0, `${id}: at ${beat} the ring to sing is ${first?.index}, for ${mine}`);
            assert(Math.abs(first.wait - (line.sings - beat) * course.secondsPerBeat) < 1e-6, `${id}: and as far off as it is`);
        }
        const words = flightWords(course, { wide, line });
        const view = { width: 390, height: 844, heightOf: (midi) => 900 - midi * 8, xOf: () => 100, ring: 41 };
        const there = words.look(line.sings - 0.001, view).filter(({ word }) => !word.n);
        assert(there.length && there.every(({ word, to }) => word.beat >= line.sings - 0.01 && to < 1), `${id}: the line's own words are there, none sung yet`);
    }
});

test('pause: the way back is one gentle move, and none with less motion', () => {
    const way = wayBack(30, 12);
    const at = Array.from({ length: 101 }, (_, i) => way.at((i / 100) * way.seconds));
    assert(at[0] === 30 && at[100] === 12 && at.every((x, i) => !i || x <= at[i - 1]), 'from here to there, never forward');
    assert(way.seconds > 0.8 && way.seconds < 2, `${way.seconds} s`);
    assert(wayBack(30, 12, true).seconds === 0 && wayBack(30, 12, true).at(0) === 12, 'at once');
});

/** A flight sung as `sings(beat)` says (null for silence), from `from` seconds to `to`, a step at a time. */
function sing(state, course, ear, steps, sings, from, to) {
    for (let now = from; now <= to; now += 1 / 47) for (const at of steps.due(now)) {
        step(state, course, { beat: at / course.secondsPerBeat, midi: ear.hear(at, sings(at / course.secondsPerBeat)), dt: STEP });
    }
}
const onTune = (course) => (beat) => course.notes.find((note) => beat >= note.beat && beat < note.beat + note.length * 0.9)?.midi ?? null;

test('pause: rings of earlier lines keep what became of them, and the line\'s own are to be flown again', async () => {
    const course = await courseOf('twinkle-twinkle-little-star');
    const spb = course.secondsPerBeat;
    const ear = flightLine();
    const right = onTune(course);
    const wrong = (beat) => (beat >= course.phrases[1][0] ? (right(beat) ?? 0) + 5 || null : right(beat));
    const live = flight(course);
    const third = course.phrases[2][0];
    sing(live, course, ear, pacer(), wrong, -course.countIn * spb, (third + 3.3) * spb);
    const was = ringLetters(live.rings);
    const line = lineAt(course, third + 3.3);
    const mine = course.notes.findIndex((note) => note.beat === line.sings);

    // Twice, to the same line: it's the same place each time.
    let state;
    let steps;
    for (let i = 0; i < 2; i++) {
        steps = pacer(ear.back(line.sings * spb));
        state = flight(course);
        heardAgain(state, ear.line, (at, midi) => step(state, course, { beat: at / spb, midi, dt: STEP }));
        assert(state.rings.slice(0, mine).map((r) => r.state).join() === live.rings.slice(0, mine).map((r) => r.state).join(), 'what was sung is as it was');
        assert(state.rings.slice(mine).every((r) => r.state === 'ahead') && !state.events.length, 'and the line is all there to be sung');
        sing(state, course, ear, steps, right, line.sings * spb, (line.sings + 2) * spb);
    }
    sing(state, course, ear, steps, right, (line.sings + 2) * spb, (course.beats + 2) * spb);
    assert(was.slice(0, mine).includes('m') && ringLetters(state.rings).slice(mine).split('').every((x) => x === 'c'), `sung right this time: ${ringLetters(state.rings)}`);
    // The line kept is one line: a step every 60th of a second from its first, and it flies the same flight again.
    const long = (ear.line.heard.length - 1) * STEP;
    assert(Math.abs(ear.line.from + long - (course.beats + 1) * spb) < 1.1 * spb, `no gap and nothing twice: to ${ear.line.from + long}`);
    const again = flight(course);
    heardAgain(again, ear.line, (at, midi) => step(again, course, { beat: at / spb, midi, dt: STEP }));
    assert(ringLetters(again.rings) === ringLetters(state.rings), 'watched, the same rings');
});

test('pause: a ring caught before it is not caught again by what is held', async () => {
    const course = await courseOf('twinkle-twinkle-little-star');
    const hold = flightHold(course);
    const state = flight(course);
    state.rings[0].state = 'through';
    state.rings[1].state = 'through';
    Object.assign(state, { heard: course.notes[1].midi, recent: [{ t: 0, midi: course.notes[1].midi }] });
    hold.hear(state, course.notes[1].beat, 1 / 60);
    assert(hold.note, 'held');
    const back = flight(course);
    back.rings[0].state = 'through';
    Object.assign(back, { heard: 60, recent: [{ t: 0, midi: 60 }] });
    hold.back(back);
    hold.hear(back, course.notes[1].beat - 1, 1 / 60);
    assert(hold.ended && !hold.note, 'let go of once, and the ring before it stays caught');
    back.rings[1].state = 'through';
    back.heard = course.notes[1].midi;
    hold.hear(back, course.notes[1].beat, 1 / 60);
    assert(hold.note === course.notes[1], 'and that one can be held again');
});

// ---- The take

/** A song's worth of singing: each beat its own steady pitch, so any stretch says where it's from; a breath before every fourth. */
const BEAT = 0.5;
const hzAt = (beat) => 220 * 2 ** (((beat * 7) % 24) / 12);
function voice(from, to, { gain = 0.3, noise = 0.0004, seed = 3, silent = null } = {}) {
    let r = seed;
    const random = () => ((r = (r * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const out = new Float32Array(Math.round((to - from) * SR));
    for (let i = 0; i < out.length; i++) {
        const t = from + i / SR;
        const beat = Math.floor(t / BEAT + 1e-9);
        const into = t - beat * BEAT;
        const long = beat % 4 === 3 ? BEAT * 0.55 : BEAT;
        const env = Math.max(0, Math.min(1, into / 0.02, (long - into) / 0.03));
        const sounds = beat >= 0 && !(silent && t < silent);
        out[i] = noise * random() + (sounds ? gain * env * Math.sin(2 * Math.PI * hzAt(beat) * into) : 0);
    }
    return { samples: out, sampleRate: SR, from };
}
/** The most two samples next to each other differ, which is what a click is. */
const jump = (samples, from = 0, to = samples.length) => {
    let most = 0;
    for (let i = Math.max(1, from); i < Math.min(to, samples.length); i++) most = Math.max(most, Math.abs(samples[i] - samples[i - 1]));
    return most;
};
/** How alike two stretches are, 1 the same. */
const alike = (a, b) => {
    let [xy, xx, yy] = [0, 0, 0];
    for (let i = 0; i < a.length; i++) [xy, xx, yy] = [xy + a[i] * b[i], xx + a[i] ** 2, yy + b[i] ** 2];
    return xy / Math.sqrt(xx * yy);
};

test('pause: two pieces are one take, every sample where the song says and no click at the join', () => {
    const [sings, early] = [8 * BEAT, 0.3];
    const before = voice(0, sings + 1.37);
    const after = voice(sings - early, 20 * BEAT, { seed: 11, silent: sings });
    const take = joinOn(before, after, { sings });
    assert(take.from === 0 && take.sampleRate === SR && take.samples.length === 20 * BEAT * SR, `as long as one sung through: ${take.samples.length / SR} s`);
    assert(take.joined > sings - early && take.joined <= sings, `joined in the breath before the line: ${take.joined}`);
    const at = Math.round(take.joined * SR);
    const half = Math.round((FADE_SECONDS * SR) / 2) + 1;
    assert(take.samples.subarray(0, at - half).every((x, i) => x === before.samples[i]), 'before the join, the first untouched');
    const shift = Math.round((sings - early) * SR);
    assert(take.samples.subarray(at + half).every((x, i) => x === after.samples[at + half - shift + i]), 'after it, the second untouched and in its place');
    const first = Math.round(sings * SR);
    assert(alike(take.samples.subarray(first, first + SR * 0.4), voice(sings, sings + 0.4).samples) > 0.99, 'the line\'s first note sounds where it starts in the song');
    assert(jump(take.samples) <= jump(voice(0, 20 * BEAT).samples) * 1.05, `no click: ${jump(take.samples)}`);
    assert(jump(take.samples, at - half, at + half) < 0.002, `it's in a silence: ${jump(take.samples, at - half, at + half)}`);
});

test('pause: sung right through the line\'s start, it still joins with no click and no hole', () => {
    // Held over from the last line on the first, and coming in early on the second: nowhere is quiet.
    const sings = 8 * BEAT;
    const hum = (from, to, hz) => ({ samples: Float32Array.from({ length: Math.round((to - from) * SR) }, (_, i) => 0.3 * Math.sin(2 * Math.PI * hz * (from + i / SR))), sampleRate: SR, from });
    const take = joinOn(hum(0, sings + 1, 196), hum(sings - 0.3, sings + 3, 246.9), { sings });
    const at = Math.round(take.joined * SR);
    assert(jump(take.samples) <= 1.5 * jump(hum(0, 1, 246.9).samples), 'no click');
    const power = (from) => Math.sqrt(take.samples.subarray(from, from + SR * 0.02).reduce((sum, x) => sum + x * x, 0) / (SR * 0.02));
    for (let i = -10; i <= 10; i++) assert(power(at + i * 0.01 * SR) > 0.1, `no hole at ${i * 10} ms from it: ${power(at + i * 0.01 * SR)}`);
});

test('pause: several times in one flight, and a piece cut off by a call', () => {
    const lines = [8, 12, 12, 16].map((beat) => beat * BEAT);
    let take = voice(0, 8 * BEAT + 1);
    for (const [i, sings] of lines.entries()) take = joinOn(take, voice(sings - 0.3, sings + (i === 3 ? 4 * BEAT : 2.4), { seed: 5 + i, silent: sings }), { sings });
    const whole = voice(0, 20 * BEAT);
    assert(take.samples.length === whole.samples.length && take.from === 0, 'one take, as long as the song');
    for (let beat = 0; beat < 20; beat++) {
        const from = Math.round(beat * BEAT * SR);
        assert(alike(take.samples.subarray(from, from + 0.25 * SR), whole.samples.subarray(from, from + 0.25 * SR)) > 0.99, `beat ${beat} is where it was sung`);
    }
    assert(jump(take.samples) <= jump(whole.samples) * 1.05, `no click anywhere: ${jump(take.samples)}`);

    const short = voice(0, 8 * BEAT - 0.9); // a call took the mic before the line it had got to
    const on = joinOn(short, voice(8 * BEAT - 0.3, 10 * BEAT, { silent: 8 * BEAT }), { sings: 8 * BEAT });
    assert(on.samples.length === 10 * BEAT * SR && jump(on.samples) <= jump(whole.samples) * 1.05, 'let down softly, silence, and on');
});

test('pause: a mic that came back at another rate keeps the song\'s time', () => {
    const sings = 8 * BEAT;
    const first = voice(0, sings + 1);
    const slow = Float32Array.from({ length: Math.round(((sings + 1) * 44100)) }, (_, i) => first.samples[Math.round((i * SR) / 44100)] ?? 0);
    const take = joinOn({ samples: slow, sampleRate: 44100, from: 0 }, voice(sings - 0.3, sings + 2, { silent: sings }), { sings });
    assert(take.sampleRate === SR && take.samples.length === (sings + 2) * SR, 'one rate, the length right');
    const from = Math.round(5 * BEAT * SR);
    assert(alike(take.samples.subarray(from, from + 0.4 * SR), first.samples.subarray(from, from + 0.4 * SR)) > 0.97, 'the first piece where it was');
});

test('start: only a tap on the picture starts it, never a drag, a resting finger, or the moment a sheet closed', () => {
    const down = { x: 100, y: 200, at: 5000 };
    const up = (more = {}) => ({ ...down, at: 5080, ...more });
    assert(isTap(down, up(), 1000), 'a tap');
    assert(isTap(down, up({ x: 106, y: 195 }), 1000), 'a finger is never quite still');
    assert(!isTap(down, up({ y: 160 }), 1000), 'a drag');
    assert(!isTap(down, up({ at: 6000 }), 1000), 'a finger resting there');
    assert(!isTap(down, up(), 4700), 'the start only just there');
    assert(!isTap(null, up(), 1000), 'a press that began elsewhere');
});

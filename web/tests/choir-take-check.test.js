// The check a choir's take has before it's sent goes by the renderer's own rule for its level and its room (js/choir-take-check.js): the same takes, made
// alike here and in voices/tests/test_choir_takes.py, are measured alike and refused for the same thing, and the tune is found in the same ones
// (js/choir-take-tune.js; fixtures/choir-takes.json).
import { takeChecks, takeRoom } from '/js/choir-take-check.js';
import { phrasesOf, takeTune } from '/js/choir-take-tune.js';
import { assert, close, test } from './harness.js';

const RATE = 24000; // as the renderer hears it
const shared = await fetch('/tests/fixtures/choir-takes.json').then((r) => r.json());
const { notes, beatSeconds, seconds } = shared;
const at = { notes, beatSeconds, startSeconds: 0 };

/** White noise, -1 to 1, by place (mulberry32), as Python makes it. */
function hiss(i, seed = 7) {
    const a = (seed + Math.imul(i + 1, 0x6d2b79f5)) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 31 - 1;
}
/** The room a take was sung in, at sample `i`, its own level 1. */
const ROOMS = {
    hiss: (i) => hiss(i) * Math.sqrt(3),
    hum: (i) => [50, 100, 150].reduce((sum, hz) => sum + Math.sin((2 * Math.PI * hz * i) / RATE), 0) * Math.sqrt(2 / 3),
    talk: (i) => hiss(i) * Math.sqrt(3) * (Math.floor(i / RATE / 0.17) % 2 === 1 ? 1.3 : 0.55),
};

function made({ hold, breath, level, room, under }) {
    const samples = new Float64Array(Math.floor(seconds * RATE));
    const lines = [];
    for (const note of notes) {
        const [start, end] = [note.beat * beatSeconds, (note.beat + note.length) * beatSeconds];
        if (!lines.length || start - lines.at(-1).at(-1).end > 0.05) lines.push([]);
        lines.at(-1).push({ start, end, pitch: note.pitch });
    }
    let [sum, count] = [0, 0];
    for (const line of lines) {
        line.at(-1).end = Math.min(line.at(-1).end + hold, seconds);
        const [a, b] = [Math.round(line[0].start * RATE), Math.min(samples.length, Math.round(line.at(-1).end * RATE))];
        for (const { start, end, pitch } of line) {
            const step = (2 * Math.PI * 440 * 2 ** ((pitch - 69) / 12)) / RATE;
            for (let i = Math.round(start * RATE); i < Math.min(samples.length, Math.round(end * RATE)); i++) {
                const edge = Math.min(1, Math.min(i - a, b - 1 - i) / (0.04 * RATE));
                samples[i] = edge * [1, 2, 3, 4].reduce((all, k) => all + Math.sin(step * k * i) / k, 0);
                sum += samples[i] ** 2;
            }
        }
        count += b - a;
    }
    const own = Math.sqrt(sum / count);
    const breathed = new Map();
    if (breath !== null) {
        const long = Math.round(0.35 * RATE);
        for (const line of lines.slice(1)) for (let k = 0, i = Math.round((line[0].start - 0.05) * RATE) - long; k < long; k++, i++) breathed.set(i, 10 ** (-breath / 20) * 2 * hiss(i) * Math.sin((Math.PI * k) / long) ** 2);
    }
    return Float32Array.from(samples, (x, i) => Math.max(-1, Math.min(1, 10 ** (level / 20) * (x / own + (breathed.get(i) ?? 0) + 10 ** (-under / 20) * ROOMS[room](i)))));
}

test('choir take check: what it says of each take is what the renderer says, and as near', () => {
    for (const take of shared.takes) {
        const said = takeRoom(made(take), RATE, phrasesOf(notes, at));
        assert(said.problem === take.says, `${take.name}: ${said.problem}, the renderer ${take.says} (${JSON.stringify(said)})`);
        close(said.belowDb, take.belowDb, shared.withinDb, `${take.name}: the room under the singing`);
        assert(said.cleaned === take.cleaned, `${take.name}: a steady noise turned down ${said.cleaned}, the renderer ${take.cleaned}`);
    }
});

test('choir take check: a noisy take says what to try, and only a room that was quiet as recorded has the tick', async () => {
    const phrases = [[0, 12], [12, 24], [24, 36]];
    const check = (name) => takeChecks(made(shared.takes.find((take) => take.name === name)), RATE, { ...at, phrases });
    const quiet = await check('a quiet room, sung to the page');
    assert(quiet.clear && quiet.whole && quiet.quiet && quiet.problem === null, JSON.stringify(quiet));
    const fan = await check('a hiss with rests enough to turn it down');
    assert(fan.problem === null && !fan.quiet, `it will do, but it wasn't quiet: ${JSON.stringify(fan)}`);
    assert((await check('people talking')).problem === 'noisy', 'somewhere quieter');
    assert((await check('sung softly beside a fan')).problem === 'noisyQuiet', 'closer to the mic');
    assert((await check('a little too soft')).problem === 'quiet' && (await check('clipped')).problem === 'clipped');
});

/** The pitch a take of the tune sang, as Python makes it (voices/tests/test_choir_takes.py, pitch). */
function pitch({ key, late, pace, wrong, pitches }) {
    const hz = new Float32Array(Math.floor(seconds / 0.02 + 1e-6));
    for (const [i, note] of notes.entries()) {
        const [start, end] = [note.beat, note.beat + note.length].map((beat) => beat * beatSeconds * pace + late);
        const midi = pitches ? pitches[i % pitches.length] : note.pitch + (wrong && i % wrong === 0 ? 3 : 0);
        for (let f = Math.ceil((start - 1e-6) / 0.02); f < Math.min(hz.length, Math.ceil((end - 1e-6) / 0.02)); f++) hz[f] = 440 * 2 ** ((midi + key - 69) / 12);
    }
    return { rate: 50, hz };
}

test('choir take check: the tune is found where the renderer finds it, in any key, a little late, at their own pace; other notes are not', () => {
    for (const tune of shared.tunes) {
        const said = takeTune(pitch(tune), { ...at, seconds });
        const what = `${tune.name}: ${JSON.stringify({ ...said, lines: undefined })}`;
        assert(said.found === tune.found, what);
        assert(!!said.moved === !!tune.moved && (!tune.moved || (said.moved.key === tune.moved.key && Math.abs(said.moved.late - tune.moved.late) < 0.1)), what);
        if (tune.found && !tune.moved) close(said.fit, tune.fit, shared.withinFit, `${tune.name}: its fit`);
    }
});

test('choir take check: a take without the tune says so before its room or its level', async () => {
    const phrases = [[0, 12], [12, 24], [24, 36]];
    const other = notes.map((note, i) => ({ ...note, pitch: i % 2 ? 64 : 67 })); // what they were asked for: not what's in the take
    for (const name of ['a quiet room, sung to the page', 'people talking', 'sung softly beside a fan', 'a little too soft', 'clipped']) {
        const said = await takeChecks(made(shared.takes.find((take) => take.name === name)), RATE, { ...at, notes: other, phrases });
        assert(said.problem === 'tune', `${name}: ${JSON.stringify(said)}`);
    }
    const nobody = await takeChecks(Float32Array.from({ length: seconds * RATE }, (_, i) => 0.001 * hiss(i)), RATE, { ...at, phrases });
    assert(nobody.problem === 'quiet', `nobody singing: ${JSON.stringify(nobody)}`);
});

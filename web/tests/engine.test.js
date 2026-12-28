// The engine over loopback: what is played goes straight into the recorder, so every timing must
// come out exact to the sample. Needs a browser that may start audio without a tap (tool/test.sh).
import { joinOn } from '/js/patch.js';
import { Engine, joinInTurns } from '/engine/engine.js';
import { analyzeTrain, clickTrain } from '/js/dsp.js';
import { assert, close, test } from './harness.js';
import { FADE_SECONDS, trimmedSamples } from '/js/trim.js';
import { harmonyPart } from './fixtures.js';

const engine = new Engine();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function untilAudioTime(seconds) {
    while (engine.ctx.currentTime < seconds) {
        await pause(20);
    }
}

function worstDifference(actual, expected) {
    let worst = 0;
    for (let i = 0; i < expected.length; i++) {
        worst = Math.max(worst, Math.abs(actual[i] - expected[i]));
    }
    return worst;
}

const mix = { volume: 1, pan: 0, audible: true, offsetSeconds: 0 };

test('engine: starts, with the recorder fed by loopback', async () => {
    await engine.unlock();
    engine.setLoopback(true);
    assert(engine.ctx.state === 'running', engine.ctx.state);
});

test('engine: calibration over loopback finds a zero round trip', async () => {
    const sr = engine.sampleRate;
    const train = clickTrain(sr);
    const recording = await engine.measure(train.signal, { captureLength: train.signal.length + sr });
    const result = analyzeTrain(recording, train, { maxLag: sr });
    assert(result.detected === 8, `found ${result.detected} of 8`);
    close(result.lagFrames, 0, 0.01, 'lag');
});

test('engine: a part knows which samples it is a copy of: those, a view of the same stretch, and no others', async () => {
    const sr = engine.sampleRate;
    const all = new Float32Array(1000).fill(0.1);
    engine.setPart('known', all.subarray(100, 600), sr, mix);
    assert(engine.holds('known', all.subarray(100, 600), sr), 'the same stretch, seen again');
    assert(!engine.holds('known', all, sr) && !engine.holds('known', all.subarray(101, 601), sr) && !engine.holds('known', all.slice(100, 600), sr) && !engine.holds('known', all.subarray(100, 600), sr / 2), 'another stretch, another recording, another rate');
    engine.replaceBuffer('known', all, sr);
    assert(engine.holds('known', all, sr), 'the new one');
    engine.removePart('known');
    assert(!engine.holds('known', all, sr), 'a part that is gone holds nothing');
});

test('engine: a take recorded over two parts equals their mix, sample for sample', async () => {
    const sr = engine.sampleRate;
    const a = harmonyPart(sr, { notes: [60, 65], bpm: 120 });
    const b = harmonyPart(sr, { notes: [64, 69], bpm: 120 });
    engine.setPart('a', a, sr, mix);
    engine.setPart('b', b, sr, { ...mix, volume: 0.5, offsetSeconds: 101 / sr });
    const playing = engine.play({ fromSeconds: 0, bpm: 120, countInBeats: 4, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 1.2);
    const take = (await engine.stop()).samples;
    assert(take.length > sr, `take is ${take.length} frames`);
    // Centre pan is equal-power: each side carries the part at cos(pi/4).
    const expected = new Float32Array(take.length).map((_, i) => ((a[i] ?? 0) + 0.5 * (b[i - 101] ?? 0)) * Math.SQRT1_2);
    close(worstDifference(take, expected), 0, 1e-5, 'worst sample difference');
    engine.removePart('a');
    engine.removePart('b');
});

test('engine: a silent take (no headphones) hears its count-in and starting note, then nothing from the first sung beat', async () => {
    // The AI choir's take without headphones (the coordinator's fix, 2026-12-19): the cue sounds under the count-in and stops
    // a beat before the singing; from the first sung beat the parts are silent, so no backing reaches the mic. The capture
    // starts two beats early here (a negative latency) to hear the cue's end of the count-in too.
    const sr = engine.sampleRate;
    const saved = { ...engine.clicks };
    engine.clicks.accent = engine.clicks.normal = engine.toBuffer(new Float32Array(1), sr); // silent clicks: only the cue sounds
    engine.setPart('a', harmonyPart(sr, { notes: [60, 65], bpm: 120 }), sr, mix);
    const beat = Math.round((sr * 60) / 120);
    const cue = { samples: new Float32Array(sr * 3).fill(0.25), sampleRate: sr };
    try {
        const playing = engine.play({ fromSeconds: 0, bpm: 120, countInBeats: 4, record: true, latencyFrames: -2 * beat, silent: true, cue });
        await untilAudioTime(playing.startTime + 1.2);
        const take = (await engine.stop()).samples;
        assert(take.length > 3 * beat, `take is ${take.length} frames`);
        const loudest = (from, to) => take.subarray(from, to).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        assert(loudest(100, beat - 100) > 0.2, `the starting note under the count-in (${loudest(100, beat - 100)})`);
        close(loudest(2 * beat, take.length), 0, 1e-6, 'nothing from the first sung beat, the part playing');
        assert(engine.playBus.gain.value === 1, 'the sound back once stopped');
    } finally {
        Object.assign(engine.clicks, saved);
        engine.removePart('a');
    }
});

test('engine: a stop still waiting for its take, replaced by a new recording, ends quietly and the new run plays on', async () => {
    // Sentry JAVASCRIPT-D: a lesson's exercise left mid-take (its stop waits for the take's end) and the next one started
    // recording first; the old take's promise rejected with nothing catching it, and its stop would have stopped the new run.
    const sr = engine.sampleRate;
    engine.setPart('a', new Float32Array(sr * 4).fill(0.1), sr, mix);
    const first = engine.play({ fromSeconds: 0, bpm: 120, record: true, latencyFrames: 0 });
    await untilAudioTime(first.startTime + 0.3);
    const stopping = engine.stop();
    const second = engine.play({ fromSeconds: 0, bpm: 120, record: true, latencyFrames: 0 });
    let outcome;
    try {
        outcome = await stopping;
    } catch (error) {
        outcome = error;
    }
    assert(outcome === null, `the old stop: ${outcome?.message ?? outcome}`);
    assert(engine.playing === second && engine.capture, 'the new run and its recording go on');
    const take = await engine.stop();
    assert(take?.samples?.length >= 0, 'the new run still ends with its take');
    engine.removePart('a');
});

test('engine: what sounded stops with the take\'s end; a note begun while the end was on its way in plays on', async () => {
    const sr = engine.sampleRate;
    engine.setPart('a', new Float32Array(sr * 4).fill(0.1), sr, mix);
    const playing = engine.play({ fromSeconds: 0, bpm: 120, record: true, latencyFrames: Math.round(sr * 0.2) }); // a slow way round
    await untilAudioTime(playing.startTime + 0.3);
    const before = [...engine.scheduled];
    const stopping = engine.stop();
    engine.preview(new Float32Array(sr).fill(0.1), sr);
    const note = engine.scheduled.at(-1);
    const take = await stopping;
    assert(take?.samples.length > 0.25 * sr, `the take is whole: ${take?.samples.length}`);
    assert(before.length > 0 && !before.some((source) => engine.scheduled.includes(source)), 'the song has stopped');
    assert(engine.scheduled.includes(note), 'the note plays on');
    engine.stopSources();
    assert(!engine.scheduled.length, 'and stops with everything else');
    engine.removePart('a');
});

test('engine: recording from a later position lines up with the project timeline', async () => {
    const sr = engine.sampleRate;
    const a = harmonyPart(sr, { notes: [60, 62, 64], bpm: 120 });
    engine.setPart('a', a, sr, { ...mix, offsetSeconds: 0.25 });
    const from = 0.75; // half a second into part a
    const playing = engine.play({ fromSeconds: from, bpm: 120, countInBeats: 2, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 1);
    const take = (await engine.stop()).samples;
    const skip = Math.round((from - 0.25) * sr);
    const expected = new Float32Array(take.length).map((_, i) => (a[i + skip] ?? 0) * Math.SQRT1_2);
    close(worstDifference(take, expected), 0, 1e-5, 'worst sample difference');
    engine.removePart('a');
});

test('engine: a take stopped and gone on with from the start of a line is one take, every sample where the song says (js/patch.js, joinOn)', async () => {
    const sr = engine.sampleRate;
    const song = harmonyPart(sr, { notes: [60, 64, 67, 65, 62], bpm: 120 });
    engine.setPart('a', song, sr, mix);
    const saved = { ...engine.clicks };
    engine.clicks.accent = engine.clicks.normal = engine.toBuffer(new Float32Array(1), sr);
    try {
        const first = engine.play({ fromSeconds: 0, bpm: 120, countInBeats: 1, record: true, latencyFrames: 0 });
        await untilAudioTime(first.startTime + 1.3);
        const sung = await engine.stop();
        const line = 1; // seconds: its third note
        const early = 0.3;
        const second = engine.play({ fromSeconds: line, bpm: 120, countInBeats: 2, record: true, latencyFrames: 0, earlySeconds: early });
        await untilAudioTime(second.startTime + 0.9);
        const next = await engine.stop();
        const { samples, joined } = joinOn({ ...sung, from: 0 }, { ...next, from: line - early }, { sings: line });
        close(samples.length, Math.round((line - early) * sr) + next.samples.length, 0, 'as long as both say');
        assert(samples.length > 1.8 * sr && joined > line - early && joined <= line, `${samples.length / sr} s, joined at ${joined}`);
        const [from, to] = [-0.011, 0.011].map((off) => Math.round((joined + off) * sr));
        const expected = new Float32Array(samples.length).map((_, i) => (song[i] ?? 0) * Math.SQRT1_2);
        close(worstDifference(samples.subarray(0, from), expected.subarray(0, from)), 0, 1e-5, 'before the join');
        // From the line on, the part sounds again; in the count before it nothing plays, so there the second is silent.
        const after = Math.max(line * sr, to) + 2;
        close(worstDifference(samples.subarray(after), expected.subarray(after)), 0, 1e-5, 'the line, in its place');
    } finally {
        Object.assign(engine.clicks, saved);
        engine.removePart('a');
    }
});

test('engine: a measured latency shifts the take by exactly that many frames', async () => {
    const sr = engine.sampleRate;
    const a = harmonyPart(sr, { notes: [60, 67], bpm: 120 });
    engine.setPart('a', a, sr, mix);
    const playing = engine.play({ fromSeconds: 0, record: true, latencyFrames: 300 });
    await untilAudioTime(playing.startTime + 1);
    const take = (await engine.stop()).samples;
    // The recorder starts 300 frames late, so the take holds the part from frame 300 on.
    const expected = new Float32Array(take.length).map((_, i) => (a[i + 300] ?? 0) * Math.SQRT1_2);
    close(worstDifference(take, expected), 0, 1e-5, 'worst sample difference');
    engine.removePart('a');
});

test('engine: parts stay silent during the count-in', async () => {
    const sr = engine.sampleRate;
    engine.setPart('a', new Float32Array(sr * 3).fill(0.25), sr, mix);
    engine.clicks.accent = engine.toBuffer(new Float32Array(1), sr); // silent clicks, so only parts could sound
    engine.clicks.normal = engine.clicks.accent;
    const playing = engine.play({ fromSeconds: 1, bpm: 120, countInBeats: 4 });
    const countIn = await engine.startCapture(Math.round(playing.countInStart * sr), Math.round(playing.startTime * sr), null);
    await engine.stop();
    assert(countIn.samples.every((v) => v === 0), 'a part sounded during the count-in');
    engine.removePart('a');
});

test('engine: a lead part starts in the lead before beat 0, to the frame; any other part waits for beat 0', async () => {
    const sr = engine.sampleRate;
    engine.clicks.accent = engine.toBuffer(new Float32Array(1), sr); // silent clicks, so only parts could sound
    engine.clicks.normal = engine.clicks.accent;
    try {
        // A reading line's drone: one second before beat 0 (inside a two-second count-in), then on into the line.
        engine.setPart('drone', new Float32Array(sr * 2).fill(0.25), sr, { ...mix, offsetSeconds: -1, lead: true });
        let playing = engine.play({ fromSeconds: 0, bpm: 120, countInBeats: 4 });
        let countIn = await engine.startCapture(Math.round(playing.countInStart * sr), Math.round(playing.startTime * sr), null);
        await engine.stop();
        const level = countIn.samples[Math.round(sr * 1.5)]; // the part through its centre pan
        assert(level > 0.1, `the lead part was silent in its second before beat 0 (${level})`);
        assert(countIn.samples.slice(0, sr).every((v) => v === 0), 'the lead part sounded before its own start');
        assert(countIn.samples.slice(sr).every((v) => Math.abs(v - level) < 1e-6), 'the lead part didn\'t start on its frame, or wavered');
        // A long lead (a reading line's look of seconds, past the engine's three-second horizon): sounding from
        // the count-in's first frame, never cut short by the segment being queued late.
        engine.setPart('drone', new Float32Array(sr * 6).fill(0.25), sr, { ...mix, offsetSeconds: -4, lead: true });
        playing = engine.play({ fromSeconds: 0, bpm: 120, countInBeats: 4, leadSeconds: 3.5 });
        countIn = await engine.startCapture(Math.round(playing.countInStart * sr), Math.round(playing.startTime * sr), null);
        await engine.stop();
        assert(countIn.samples.every((v) => Math.abs(v - level) < 1e-6), 'a long lead was cut short');
        // The same part without `lead`: as before, nothing before beat 0.
        engine.setPart('drone', new Float32Array(sr * 2).fill(0.25), sr, { ...mix, offsetSeconds: -1 });
        playing = engine.play({ fromSeconds: 0, bpm: 120, countInBeats: 4 });
        countIn = await engine.startCapture(Math.round(playing.countInStart * sr), Math.round(playing.startTime * sr), null);
        await engine.stop();
        assert(countIn.samples.every((v) => v === 0), 'a part without lead sounded during the count-in');
    } finally {
        engine.removePart('drone');
    }
});

test('engine: a loop plays its stretch end to end, every part in step, sample for sample', async () => {
    const sr = engine.sampleRate;
    const a = harmonyPart(sr, { notes: [60, 64, 67], bpm: 120 });
    const b = harmonyPart(sr, { notes: [55, 59], bpm: 120 });
    engine.setPart('a', a, sr, mix);
    engine.setPart('b', b, sr, { ...mix, offsetSeconds: 0.5 }); // starts partway into the loop
    const loop = { startSeconds: 0.25, endSeconds: 0.875 };
    const playing = engine.play({ loop });
    const loopFrames = Math.round(loop.endSeconds * sr) - Math.round(loop.startSeconds * sr);
    const start = Math.round(playing.startTime * sr);
    const captured = await engine.startCapture(start, start + 2 * loopFrames, null);
    await engine.stop();
    const from = Math.round(loop.startSeconds * sr);
    const once = Float32Array.from({ length: loopFrames }, (_, i) => ((a[from + i] ?? 0) + (b[from + i - Math.round(0.5 * sr)] ?? 0)) * Math.SQRT1_2);
    close(worstDifference(captured.samples.subarray(0, loopFrames), once), 0, 1e-5, 'first time round');
    close(worstDifference(captured.samples.subarray(loopFrames), once), 0, 1e-5, 'second time round');
    engine.removePart('a');
    engine.removePart('b');
});

test('engine: a run started at a loop\'s end takes over there, sample for sample, the pass before it played out (the tempo ladder)', async () => {
    const sr = engine.sampleRate;
    const slow = harmonyPart(sr, { notes: [60, 64], bpm: 100 });
    const fast = harmonyPart(sr, { notes: [62, 65], bpm: 120 });
    engine.setPart('a', slow, sr, mix);
    const before = { startSeconds: 0.25, endSeconds: 1.0 };
    const after = { startSeconds: 0.2, endSeconds: 0.8 }; // the same phrase, a faster speed: shorter
    try {
        const playing = engine.play({ loop: before });
        const start = Math.round(playing.startTime * sr);
        const passFrames = Math.round(before.endSeconds * sr) - Math.round(before.startSeconds * sr);
        const nextFrames = Math.round(after.endSeconds * sr) - Math.round(after.startSeconds * sr);
        const capturing = engine.startCapture(start, start + passFrames + nextFrames, null);
        // Once the pass is heard (the clock less the output's latency, which a busy machine makes long),
        // well before it ends.
        await untilAudioTime(playing.startTime);
        let end = engine.passEnd();
        while (end === null && engine.ctx.currentTime < playing.startTime + 0.6) {
            await pause(20);
            end = engine.passEnd();
        }
        assert(end === start + passFrames, `the first pass ends at ${start + passFrames}, not ${end}`);
        // The faster guide in place of the slow one; the pass heard now keeps its own (already scheduled).
        assert(engine.replaceBuffer('a', fast, sr), 'the part is there to replace');
        engine.play({ loop: after, startFrame: end });
        const captured = (await capturing).samples;
        const was = Math.round(before.startSeconds * sr);
        const now = Math.round(after.startSeconds * sr);
        const first = Float32Array.from({ length: passFrames }, (_, i) => slow[was + i] * Math.SQRT1_2);
        const second = Float32Array.from({ length: nextFrames }, (_, i) => fast[now + i] * Math.SQRT1_2);
        close(worstDifference(captured.subarray(0, passFrames), first), 0, 1e-5, 'the slow pass, to its end');
        close(worstDifference(captured.subarray(passFrames, passFrames + nextFrames), second), 0, 1e-5, 'the fast pass from the next frame, nothing doubled');
    } finally {
        await engine.stop();
        engine.removePart('a');
    }
});

test('engine: listen, then repeat plays the phrase, a cue beat, then your turn without your guide', async () => {
    const sr = engine.sampleRate;
    const guide = harmonyPart(sr, { notes: [64, 65], bpm: 120 });
    const other = harmonyPart(sr, { notes: [57, 59], bpm: 120 });
    engine.setPart('g', guide, sr, mix);
    engine.setPart('o', other, sr, mix);
    const phrase = { startSeconds: 0.5, endSeconds: 1.25 };
    const playing = engine.play({ bpm: 120, repeat: { phrases: [phrase], mute: ['g'], cueBeats: 1 } });
    const len = Math.round(phrase.endSeconds * sr) - Math.round(phrase.startSeconds * sr);
    const cue = Math.round(sr / 2); // one beat at 120 bpm
    const start = Math.round(playing.startTime * sr);
    const captured = (await engine.startCapture(start, start + 2 * len + cue, null)).samples;
    // Wait for the run to finish, then check the engine says so.
    while (!engine.positionInfo()?.done) await pause(50);
    await engine.stop();
    const from = Math.round(phrase.startSeconds * sr);
    const both = Float32Array.from({ length: len }, (_, i) => (guide[from + i] + other[from + i]) * Math.SQRT1_2);
    const otherOnly = Float32Array.from({ length: len }, (_, i) => other[from + i] * Math.SQRT1_2);
    close(worstDifference(captured.subarray(0, len), both), 0, 1e-5, 'the phrase, everyone');
    close(worstDifference(captured.subarray(len, len + cue), new Float32Array(cue)), 0, 1e-6, 'the cue beat (silent clicks in this test)');
    close(worstDifference(captured.subarray(len + cue), otherOnly), 0, 1e-5, 'your turn, without your guide');
    engine.removePart('g');
    engine.removePart('o');
});

test('engine: the position follows the segments, with the turn phase reported', async () => {
    const sr = engine.sampleRate;
    engine.setPart('g', new Float32Array(sr), sr, mix);
    const playing = engine.play({ bpm: 120, repeat: { phrases: [{ startSeconds: 0.2, endSeconds: 0.6 }], mute: ['g'], cueBeats: 1, cycle: true } });
    const phases = new Set();
    while (engine.ctx.currentTime < playing.startTime + 1.8) {
        const info = engine.positionInfo();
        if (info.phase !== 'count-in') {
            phases.add(info.phase);
            assert(info.position >= 0.2 - 1e-6 && info.position <= 0.6 + 1e-6, `position ${info.position} outside the phrase`);
        }
        await pause(15);
    }
    await engine.stop();
    assert(phases.has('listen') && phases.has('cue') && phases.has('turn'), [...phases].join());
    engine.removePart('g');
});

test('engine: the export renders the audible parts in stereo, panned', async () => {
    const sr = engine.sampleRate;
    const a = harmonyPart(sr, { notes: [60], bpm: 120 });
    engine.setPart('a', a, sr, mix);
    engine.setPart('b', a, sr, mix);
    const rendered = await engine.render([{ id: 'a', volume: 1, pan: -1, audible: true }, { id: 'b', volume: 1, pan: 0, audible: false }], a.length / sr);
    const [left, right] = rendered.channels;
    close(worstDifference(left, a), 0, 1e-5, 'left is part a');
    close(worstDifference(right, new Float32Array(a.length)), 0, 1e-6, 'right is silent');
    engine.removePart('a');
    engine.removePart('b');
});

test('engine: a trimmed part plays and renders only its kept stretch, at its own time, to the frame', async () => {
    const sr = engine.sampleRate;
    const a = harmonyPart(sr, { notes: [60, 64, 67], bpm: 120 });
    const offset = 0.25;
    const trims = { start: 4801, end: 9599 };
    // As the session places it: the kept stretch, from where it always sat (js/stores/session.js voiceMix).
    engine.setPart('a', trimmedSamples(a, sr, trims), sr, { ...mix, offsetSeconds: offset + trims.start / sr });
    const lengthSeconds = offset + a.length / sr + 0.1;
    const [left] = (await engine.render([{ id: 'a', volume: 1, pan: -1, audible: true }], lengthSeconds)).channels;
    const at = Math.round(offset * sr);
    const fade = Math.round(FADE_SECONDS * sr);
    const first = at + trims.start;
    const last = at + a.length - trims.end; // one past the last kept frame
    assert(left.subarray(0, first).every((v) => v === 0), 'silent before the start trim');
    assert(left.subarray(last).every((v) => Math.abs(v) < 1e-7), 'silent after the end trim');
    const middle = left.subarray(first + fade, last - fade);
    const expected = a.subarray(trims.start + fade, a.length - trims.end - fade);
    close(worstDifference(middle, expected), 0, 1e-5, 'the kept stretch is the take, where it was');
    // Playback over loopback: the same frames, from a later position.
    const playing = engine.play({ fromSeconds: 0, bpm: 120, countInBeats: 2, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + lengthSeconds + 0.1);
    const take = (await engine.stop()).samples;
    close(worstDifference(take.subarray(first + fade, last - fade), expected.map((v) => v * Math.SQRT1_2)), 0, 1e-5, 'played the same, sample for sample');
    assert(take.subarray(0, first).every((v) => Math.abs(v) < 1e-7), 'played nothing before the trim');
    engine.removePart('a');
});

// ---- M0: real devices (docs/roadmap.md): the mic's settle, interruptions, a new sample rate ----

test('engine: a longer lead places the first click that far ahead on the audio clock', async () => {
    const before = engine.ctx.currentTime;
    const playing = engine.play({ bpm: 120, countInBeats: 2, leadSeconds: 0.8 });
    await engine.stop();
    assert(playing.countInStart - before >= 0.8 - 1e-3, `first click ${playing.countInStart - before} s ahead`);
});

test('engine: an interruption mid-take keeps the take up to it, still exact to the sample', async () => {
    const sr = engine.sampleRate;
    const a = harmonyPart(sr, { notes: [60, 64, 67, 72], bpm: 120 });
    engine.setPart('a', a, sr, mix);
    const reasons = [];
    engine.onInterrupt = (reason) => reasons.push(reason);
    const playing = engine.play({ fromSeconds: 0, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 0.8);
    await engine.ctx.suspend(); // what a call or a locked screen does to the context
    await pause(50);
    const take = await engine.stop();
    await engine.ctx.resume();
    engine.onInterrupt = null;
    assert(reasons.includes('audio'), `told the app: ${reasons}`);
    assert(take && take.interrupted, 'the take is marked interrupted');
    assert(take.samples.length >= 0.5 * sr && take.samples.length <= 1.2 * sr, `kept ${take.samples.length / sr} s`);
    const expected = new Float32Array(take.samples.length).map((_, i) => (a[i] ?? 0) * Math.SQRT1_2);
    close(worstDifference(take.samples, expected), 0, 1e-5, 'worst sample difference');
    engine.removePart('a');
});

test('engine: a stop already waiting when the context stops still returns the take', async () => {
    const sr = engine.sampleRate;
    engine.setPart('a', harmonyPart(sr, { notes: [62, 65], bpm: 120 }), sr, mix);
    const playing = engine.play({ fromSeconds: 0, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 0.5);
    const stopping = engine.stop();
    await engine.ctx.suspend();
    const take = await Promise.race([stopping, pause(3000).then(() => 'hung')]);
    await engine.ctx.resume();
    assert(take !== 'hung', 'stop() never returned');
    assert(take.samples.length > 0, 'the take is empty');
    engine.removePart('a');
});

test('engine: the mic ending mid-take (unplugged, AirPods away) tells the app', async () => {
    await engine.openMic();
    const reasons = [];
    engine.onInterrupt = (reason) => reasons.push(reason);
    const playing = engine.play({ fromSeconds: 0, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 0.2);
    engine.mic.stream.getAudioTracks()[0].dispatchEvent(new Event('ended'));
    const take = await engine.stop();
    engine.onInterrupt = null;
    engine.closeMic();
    assert(reasons.includes('mic'), `told the app: ${reasons}`);
    assert(take.samples.length > 0, 'the take is empty');
});

test('engine: an interruption during the timing check stops it, instead of measuring half a run', async () => {
    const sr = engine.sampleRate;
    const train = clickTrain(sr);
    const measuring = engine.measure(train.signal, { captureLength: train.signal.length + sr });
    await pause(400);
    await engine.ctx.suspend();
    let error = null;
    try {
        await Promise.race([measuring, pause(3000).then(() => { throw new Error('hung'); })]);
    } catch (thrown) {
        error = thrown;
    }
    await engine.ctx.resume();
    assert(error?.name === 'AbortError', `got ${error}`);
});

test('engine: a mic whose track ended (a call, another app) is opened afresh, never reused silent', async () => {
    const first = await engine.openMic();
    first.stream.getAudioTracks()[0].stop(); // what iOS does when a call takes the mic: the track ends
    const again = await engine.openMic();
    assert(again !== first, 'the ended mic was handed out again');
    assert(again.stream.getAudioTracks()[0].readyState === 'live', `its track is ${again.stream.getAudioTracks()[0].readyState}`);
    engine.closeMic();
});

test('engine: two mic opens at once share one mic, and closing while the browser asks closes it', async () => {
    const [a, b] = await Promise.all([engine.openMic(), engine.openMic()]);
    assert(a === b && engine.mic === a, 'one mic');
    engine.closeMic();
    const opening = engine.openMic();
    engine.closeMic(); // the person left while the permission prompt was up
    let error = null;
    try {
        await opening;
    } catch (thrown) {
        error = thrown;
    }
    assert(error?.name === 'AbortError', `got ${error}`);
    assert(engine.mic === null, 'no mic left open');
});

test('engine: a rebuild that fails keeps the old context and every part', async () => {
    const sr = engine.sampleRate;
    const ctx = engine.ctx;
    engine.setPart('a', harmonyPart(sr, { notes: [60], bpm: 120 }), sr, mix);
    let failed = false;
    try {
        await engine.rebuild(1); // no browser makes a context at 1 Hz
    } catch {
        failed = true;
    }
    assert(failed, 'the rebuild should fail');
    assert(engine.ctx === ctx && engine.ctx.state === 'running', 'the old context is still in use');
    assert(engine.parts.has('a'), 'the part is still there');
    const playing = engine.play({ fromSeconds: 0, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 0.3);
    const take = await engine.stop();
    assert(take.samples.length > 0, 'it still records');
    engine.removePart('a');
});

test('engine: rebuilding at another sample rate keeps the parts, the mic and loopback, and timing stays exact', async () => {
    const from = engine.sampleRate;
    const to = from === 48000 ? 44100 : 48000;
    engine.setPart('a', harmonyPart(from, { notes: [60], bpm: 120 }), from, { ...mix, volume: 0.7, pan: -0.5, offsetSeconds: 0.25 });
    await engine.openMic();
    await engine.rebuild(to);
    assert(engine.sampleRate === to, `rate ${engine.sampleRate}`);
    const part = engine.parts.get('a');
    assert(part && part.offsetSeconds === 0.25 && part.mix.volume === 0.7 && part.mix.pan === -0.5, JSON.stringify(part?.mix));
    assert(engine.mic.source.context === engine.ctx, 'the mic was not moved to the new context');
    engine.removePart('a');
    engine.closeMic();
    const train = clickTrain(to);
    const recording = await engine.measure(train.signal, { captureLength: train.signal.length + to });
    const result = analyzeTrain(recording, train, { maxLag: to });
    assert(result.detected === 8, `found ${result.detected} of 8`);
    close(result.lagFrames, 0, 0.01, 'lag at the new rate');
    await engine.rebuild(from);
});

test('engine: a rebuild never touches a take being recorded: it goes on, every sample in its place', async () => {
    const sr = engine.sampleRate;
    const a = harmonyPart(sr, { notes: [60, 65], bpm: 120 });
    engine.setPart('a', a, sr, mix);
    const before = engine.onRebuilt;
    let told = 0;
    engine.onRebuilt = () => told++;
    const ctx = engine.ctx;
    const playing = engine.play({ fromSeconds: 0, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 0.3);
    let refused = null;
    await engine.rebuild(sr === 48000 ? 44100 : 48000).catch((error) => (refused = error));
    assert(refused?.name === 'InvalidStateError' && engine.ctx === ctx && told === 0, `left alone: ${refused}`);
    await untilAudioTime(playing.startTime + 1);
    const take = await engine.stop();
    assert(!take.interrupted && take.samples.length > 0.9 * sr, `the whole take: ${take.samples.length} frames`);
    const expected = new Float32Array(take.samples.length).map((_, i) => (a[i] ?? 0) * Math.SQRT1_2);
    close(worstDifference(take.samples, expected), 0, 1e-5, 'worst sample difference');
    engine.onRebuilt = before;
    engine.removePart('a');
});

test('engine: a take keeps the mic it began with', async () => {
    const mic = await engine.openMic();
    const playing = engine.play({ fromSeconds: 0, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 0.2);
    assert((await engine.openMic('another')) === mic && engine.mic === mic, 'another mic chosen mid-take');
    assert(mic.stream.getAudioTracks()[0].readyState === 'live', 'still listening');
    await engine.stop();
    engine.closeMic();
});

test('engine: a rebuild under something playing says it may play on; two at once are one', async () => {
    const from = engine.sampleRate;
    const to = from === 48000 ? 44100 : 48000;
    const before = engine.onRebuilt;
    let told = 0;
    engine.onRebuilt = () => told++;
    engine.setPart('a', harmonyPart(from, { notes: [60], bpm: 120 }), from, mix);
    const playing = engine.play({ fromSeconds: 0 });
    await untilAudioTime(playing.startTime + 0.2);
    const first = engine.rebuild(to);
    const ctx = engine.ctx;
    await Promise.all([first, engine.rebuild(to), engine.unlock()]);
    assert(engine.sampleRate === to && engine.ctx !== ctx && engine.ctx.state === 'running', `${engine.sampleRate} ${engine.ctx.state}`);
    assert(told === 1, `said ${told} times`);
    await engine.rebuild(from);
    assert(told === 1, 'nothing playing: nothing said');
    engine.onRebuilt = before;
    engine.removePart('a');
});

const loudest = (samples) => samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

test('engine: two unlocks at once make one context, and a part added between them plays (Sentry JAVASCRIPT-11)', async () => {
    // A double tap, or a play and another screen's unlock: each built its own context, and a part made between them kept
    // its nodes on the first, so the next play threw "cannot connect to an AudioNode belonging to a different audio context".
    const Real = window.AudioContext;
    let made = 0;
    window.AudioContext = class extends Real {
        constructor(...args) {
            super(...args);
            made++;
        }
    };
    const other = new Engine();
    try {
        const first = other.unlock();
        const second = other.unlock();
        await first;
        const sr = other.sampleRate;
        other.setPart('a', harmonyPart(sr, { notes: [60], bpm: 120 }), sr, mix);
        await second;
        assert(made === 1, `${made} contexts made`);
        assert(other.parts.get('a').gain.context === other.ctx, 'the part is on another context than the one in use');
        other.setLoopback(true);
        const playing = other.play({ fromSeconds: 0, record: true, latencyFrames: 0 });
        while (other.ctx.currentTime < playing.startTime + 0.4) await pause(20);
        const take = await other.stop();
        assert(loudest(take.samples) > 0.05, `the part was not heard (${loudest(take.samples)})`);
    } finally {
        window.AudioContext = Real;
        await other.ctx?.close().catch(() => {});
    }
});

test('engine: a part added while a rebuild makes its context is kept, on the new context, and plays', async () => {
    const from = engine.sampleRate;
    const to = from === 48000 ? 44100 : 48000;
    const rebuilt = engine.rebuild(to);
    engine.setPart('late', harmonyPart(from, { notes: [60], bpm: 120 }), from, mix); // the new context is still being built
    await rebuilt;
    const part = engine.parts.get('late');
    assert(part, 'the part added during the rebuild was dropped');
    assert(part.gain.context === engine.ctx, 'the part was left on the old context');
    const playing = engine.play({ fromSeconds: 0, record: true, latencyFrames: 0 });
    await untilAudioTime(playing.startTime + 0.4);
    const take = await engine.stop();
    assert(loudest(take.samples) > 0.05, `the part was not heard (${loudest(take.samples)})`);
    engine.removePart('late');
    await engine.rebuild(from);
});

test('engine: a long recording is put together a turn of the page at a time, every sample in its place', async () => {
    const chunks = Array.from({ length: 48000 * 40 / 4800 }, (_, i) => new Float32Array(4800).map((_, k) => (i * 4800 + k) % 1000));
    let turns = 0;
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => port2.postMessage((turns += 1));
    port2.postMessage(null);
    const samples = await joinInTurns(chunks);
    port1.close();
    assert(samples.length === 48000 * 40 && samples.every((v, i) => v === i % 1000), 'the samples as they came');
    assert(turns >= 3, `${turns} turns let in`);
    assert((await joinInTurns([])).length === 0, 'nothing recorded is nothing');
});

/** How a take was put together until 2026-12-25, in one go: what the way it's done now is held to. */
function asBefore(chunks, about) {
    const samples = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    let at = 0;
    for (const chunk of chunks) {
        samples.set(chunk, at);
        at += chunk.length;
    }
    return { samples, ...about, interrupted: false };
}
/**
 * An engine being recorded on, with blocks sent to it as the recorder worklet sends them: `send(from, to)` seconds of them, the last one as short as it comes, and
 * `end()`, the worklet's last word. `before()`: the same blocks, put together as they were.
 */
function recording({ sr = 48000, emptyQuanta = 0, lateStart = false } = {}) {
    const one = new Engine();
    const it = { one, sources: 0, chunks: [] };
    one.ctx = { sampleRate: sr, state: 'running', currentTime: 0 };
    one.recorder = { port: { postMessage: () => {} } };
    one.stopSources = () => (it.sources += 1);
    one.nowPlaying = () => {};
    it.begin = () => {
        one.playing = { recording: true, latencyFrames: 0 };
        it.take = one.startCapture(0, Infinity, null);
        it.id = one.capture.id;
        return it;
    };
    it.send = (from, to) => {
        for (let at = Math.round(from * sr); at < Math.round(to * sr); at += 4801) {
            const data = new Float32Array(Math.min(4801, Math.round(to * sr) - at)).map((_, i) => Math.sin((at + i) * 0.013) * 0.5);
            it.chunks.push(data.slice());
            one.onRecorderMessage({ type: 'chunk', id: it.id, data });
        }
        return it;
    };
    it.end = () => one.onRecorderMessage({ type: 'ended', id: it.id, emptyQuanta, lateStart });
    it.before = () => asBefore(it.chunks, { sampleRate: sr, emptyQuanta, lateStart });
    return it.begin();
}
function sameTake(got, was, what) {
    assert(got, `${what}: no take`);
    const { samples, ...about } = got;
    const { samples: old, ...said } = was;
    assert(samples.length === old.length, `${what}: ${samples.length} samples, not ${old.length}`);
    const apart = old.findIndex((v, i) => v !== samples[i]);
    assert(apart === -1, `${what}: sample ${apart} is another`);
    assert(JSON.stringify(Object.entries(about).sort()) === JSON.stringify(Object.entries(said).sort()), `${what}: ${JSON.stringify(about)}, not ${JSON.stringify(said)}`);
}

test('engine: a take is the one it always was, sample for sample, with all that\'s known of it: short, a whole song, five minutes, any last block', async () => {
    for (const [seconds, about] of [[0.4, {}], [1, { emptyQuanta: 3 }], [10.9, {}], [10.93, { lateStart: true }], [48, { sr: 44100 }], [300.0123, { emptyQuanta: 1, lateStart: true }]]) {
        const it = recording(about).send(0, seconds);
        const stopping = it.one.stop();
        it.end();
        sameTake(await stopping, it.before(), `${seconds} s`);
        assert(it.one.capture === null && it.sources > 0, `${seconds} s: the engine isn't done with it`);
    }
    const none = recording();
    const stopping = none.one.stop();
    none.end();
    sameTake(await stopping, none.before(), 'nothing recorded');
});

test('engine: a take stopped while its last blocks are still coming has them, and a second stop takes nothing away', async () => {
    const it = recording().send(0, 30);
    const stopping = it.one.stop();
    const again = it.one.stop();
    it.send(30, 30.31);
    await pause(5);
    it.send(30.31, 30.4);
    it.end();
    const third = it.one.stop();
    assert((await again) === null && (await third) === null, 'the take is given once');
    sameTake(await stopping, it.before(), 'stopped twice');
});

test('engine: a take all recorded is whole whatever comes while it\'s put together: a call, leaving, a new recording, a late stop', async () => {
    for (const [what, happens] of Object.entries({
        'a call': (one) => { one.ctx.state = 'interrupted'; one.keepCapture({ interrupted: true }); },
        'the page left': (one) => { one.cancelCapture(); one.playing = null; },
    })) {
        const it = recording().send(0, 40);
        const stopping = it.one.stop();
        it.end();
        happens(it.one);
        sameTake(await stopping, it.before(), what);
    }
    // A new recording, begun at once: the first is whole, and stopping it stops nothing of the second.
    const first = recording().send(0, 40);
    const stopping = first.one.stop();
    first.end();
    const was = first.before();
    first.begin();
    first.chunks = [];
    const stopped = first.sources;
    first.send(0, 12);
    sameTake(await stopping, was, 'the first of two');
    assert(first.sources === stopped && first.one.capture, 'the second was stopped with the first');
    const then = first.one.stop();
    first.end();
    sameTake(await then, first.before(), 'the second of two');
    // Ended by itself, and stopped a moment later: whoever waits for the take has it before the stop is over, as they had.
    const own = recording().send(0, 40);
    const order = [];
    own.take.then((take) => (sameTake(take, own.before(), 'ended by itself'), order.push('take')));
    own.end();
    assert((await own.one.stop().then((got) => (order.push('stop'), got))) === null && order.join() === 'take,stop', order.join());
});

test('engine: a take not all recorded is never given as if it were: left, it\'s gone; cut off by a call, it says so', async () => {
    const left = recording().send(0, 20);
    left.one.cancelCapture();
    assert(await left.take.then(() => false, () => true), 'left: something was given');
    left.end();
    assert(left.one.capture === null && left.one.joining === null, 'left: put together all the same');
    const cut = recording().send(0, 20);
    cut.one.ctx.state = 'interrupted';
    const take = await cut.one.stop();
    sameTake({ ...take, interrupted: false }, { ...cut.before(), emptyQuanta: 0, lateStart: false }, 'cut off');
    assert(take.interrupted === true, 'cut off, and not said');
});

test('engine: the end of a take that\'s right behind the limit it\'s waited for has all of it, as when the page was held up all that time', async () => {
    const it = recording().send(0, 2);
    const { port1, port2 } = new MessageChannel(); // the recorder's own way of telling it
    port1.onmessage = () => (it.send(2, 2.3), it.end());
    const stopping = it.one.stop({ keep: true });
    const real = window.setTimeout;
    window.setTimeout = (then, ms) => { // the timer, due first of the two
        assert(ms === 3000, `the limit: ${ms}`);
        port2.postMessage(null);
        then();
    };
    try {
        it.one.letCaptureEnd();
    } finally {
        window.setTimeout = real;
    }
    const take = await stopping;
    port1.close();
    sameTake(take, it.before(), 'held up');
    const silent = recording().send(0, 2); // and a recorder that never answers gives what has come
    const waiting = silent.one.stop({ keep: true });
    window.setTimeout = (then) => then();
    try {
        silent.one.letCaptureEnd();
    } finally {
        window.setTimeout = real;
    }
    assert((await waiting).interrupted === true, 'never answered');
});

test('engine: with no memory to put a take together whoever waits for it is told, and the mic is let go of', async () => {
    for (const [what, ends] of Object.entries({
        'all of it here': (it) => it.end(),
        'what has come': (it) => it.one.keepCapture({ interrupted: true }),
    })) {
        const it = recording().send(0, 1);
        const mic = { off: false, stream: { getTracks: () => [{ stop: () => (mic.off = true) }] }, source: { disconnect: () => {} }, analyser: null };
        it.one.mic = mic;
        it.one.inputBus = { disconnect: () => {} };
        it.one.capture.chunks.push({ length: 2 ** 53 }); // more than there can be
        const stopping = it.one.stop({ keep: true }).then(() => 'a take', (error) => error.name);
        it.one.closeMic();
        assert(!mic.off, `${what}: the mic is the take's until it's in`);
        ends(it);
        assert((await stopping) === 'RangeError', `${what}: ${await stopping}`);
        assert(mic.off && it.one.mic === null && it.one.capture === null, `${what}: the mic is still open`);
    }
});

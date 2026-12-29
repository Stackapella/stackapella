// The choir take's check before sending (the coordinator's failure spec): under 17 s of whole phrases is `short`; a whole
// take passes, a loud breath before a line included (no edge check on the app: ai-modal is loosening the worker's rule).
import { takeChecks, takeProblem } from '/js/choir-take-check.js';
import { assert, test } from './harness.js';

const RATE = 8000;
const BEAT = 0.5; // seconds a beat
const PHRASES = [[0, 12], [12, 24], [24, 36], [36, 48]]; // four 6 s lines
// A take from one second before beat 0: singing (0.3) inside each line but its last 0.4 s (a breath's room), else `gap`.
function take(seconds, gap = 0.0005) {
    const samples = new Float32Array(Math.round(seconds * RATE));
    for (let i = 0; i < samples.length; i++) {
        const song = i / RATE - 1;
        const inLine = PHRASES.some(([from, to]) => song >= from * BEAT && song < to * BEAT - 0.4);
        samples[i] = (inLine ? 0.3 : gap) * Math.sin(i / 3);
    }
    return samples;
}
const check = (samples) => takeProblem(samples, RATE, { startSeconds: -1, beatSeconds: BEAT, phrases: PHRASES });

test('take problem: a whole take passes, a breath before a line too', () => {
    assert(check(take(26)) === null, String(check(take(26))));
    const samples = take(26);
    const at = Math.round((1 + 12 * BEAT - 0.1) * RATE); // 100 ms before the second line
    for (let i = at; i < at + RATE * 0.06; i++) samples[i] = 0.2 * Math.sin(i / 2);
    assert(check(samples) === null, 'a breath before a line was refused');
});

test('take problem: stopped before 17 s of whole lines is short', () => {
    assert(check(take(14)) === 'short', String(check(take(14))));
});

test('take problem: no phrases, no check', () => {
    assert(takeProblem(take(5), RATE, { startSeconds: -1, beatSeconds: BEAT, phrases: [] }) === null, 'checked without phrases');
});

// The review's quick check (Hillel's 5a): a tick only for what's measured.
const NOTES = PHRASES.map(([from, to]) => ({ beat: from, length: to - from - 0.4 / BEAT, pitch: 60 }));
const checks = (samples) => takeChecks(samples, RATE, { startSeconds: -1, beatSeconds: BEAT, phrases: PHRASES, notes: NOTES });

test('choir take: a good take ticks all three: clear, every line, a quiet room', async () => {
    const c = await checks(take(25.5));
    assert(c.clear && c.whole && c.quiet === true && c.problem === null, JSON.stringify(c));
});

test('choir take: a room the renderer would refuse is said before it\'s sent, never "you can make your choir from this"', async () => {
    for (const gap of [0.015, 0.1]) {
        const c = await checks(take(25.5, gap));
        assert(!c.quiet && c.clear && c.problem === 'noisy', `${gap}: ${JSON.stringify(c)}`);
    }
});

test('choir take: a line left out, or the end, is not every line; quiet, clipped and short say so', async () => {
    const missing = take(25.5);
    missing.fill(0, Math.round((1 + 6) * RATE), Math.round((1 + 12) * RATE));
    for (let i = Math.round(7 * RATE); i < Math.round(13 * RATE); i++) missing[i] = 0.0005 * Math.sin(i / 3);
    assert(!(await checks(missing)).whole, 'the second line not sung');
    const stopped = await checks(take(22));
    assert(!stopped.whole && stopped.problem === null, 'stopped in the last line: enough to make it, not every line');
    assert((await checks(take(12))).problem === 'short', 'two lines');
    assert((await checks(take(25.5).map((v) => v * 0.02))).problem === 'quiet', 'soft');
    assert((await checks(take(25.5).map((v) => Math.max(-1, Math.min(1, v * 6))))).problem === 'clipped', 'clipped');
    assert((await checks(new Float32Array(RATE * 20))).problem === 'quiet', 'silence');
});

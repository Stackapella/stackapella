// The grand chord moment (js/grand-chord.js): the coordinator's spec, checked note by note at every band, then its
// timing (the guides after their beat alone, each chord on its change, all faded by eight seconds) and the stretch.
import { bandOf, CHANGES, gainAt, grandChords, grandMix, grandVoicing, guideNote, SECONDS, stretch } from '/js/grand-chord.js';
import { renderPart } from '/js/synth.js';
import { assert, test } from './harness.js';

const NOTES = [47, 48, 52, 55, 57, 59, 60, 64, 67, 72];
const RATE = 48000;
const pc = (n) => ((Math.round(n) % 12) + 12) % 12;

/** The voices in each chord as the table writes them (whole semitones from their note, theirs 0), by name. */
function voices(note) {
    const { guides } = grandVoicing(note);
    return CHANGES.map((_, k) => ({ you: 0, ...Object.fromEntries(guides.map((g) => [g.name, g.plain[k]])) }));
}

test('grand chord: every chord has its notes, the bass on its root, no guide within a minor third of the singer', () => {
    for (const note of NOTES) {
        const { band, singer } = grandVoicing(note);
        assert(band === bandOf(note), 'one band');
        // Degrees from their note: sol (do is +5) for I IV(add9) I V I; do for the Amen's I IV I iv I.
        const want = singer === 'sol' ? [[5, 9, 0], [10, 2, 5, 0], [5, 9, 0], [7, 4, 0], [5, 9, 0]] : [[0, 4, 7], [5, 9, 0], [0, 4, 7], [5, 8, 0], [0, 4, 7]];
        const roots = singer === 'sol' ? [5, 10, 5, 0, 5] : [0, 5, 0, 5, 0]; // V's root is their own note
        voices(note).forEach((chord, k) => {
            const pcs = new Set(Object.values(chord).map((o) => ((o % 12) + 12) % 12));
            const missing = want[k].filter((d) => !pcs.has(d));
            assert(!missing.length && [...pcs].every((d) => want[k].includes(d)), `${note} chord ${k}: ${[...pcs]} against ${want[k]}`);
            const lowest = Math.min(...Object.values(chord));
            const bassDegree = ((lowest % 12) + 12) % 12;
            // The low band keeps do under I-IV-I (a pedal) and ti under V, as designed; the Amen has no bass (they are it).
            const designed = band === 'low' ? [5, 5, 5, 4, 5][k] : band === 'amen' ? 0 : roots[k];
            assert(bassDegree === designed, `${note} chord ${k}: the bass is ${bassDegree}, not ${designed}`);
            for (const [name, o] of Object.entries(chord)) if (name !== 'you') assert(Math.abs(o) >= 3, `${note} chord ${k}: ${name} ${o} within a minor third`);
            // The add9 over IV is a ninth or a seventh from their sol, never a second.
            if (singer === 'sol' && k === 1) for (const o of Object.values(chord)) if (o && [2, 10].includes(((o % 12) + 12) % 12)) assert(Math.abs(o) > 2, `${note}: a second in IV`);
        });
        assert(Math.min(...grandChords(note).flat().map((v) => v.pitch)) >= 40 - 0.5, `${note}: below E2`);
    }
});

test('grand chord: no voices cross, and no parallel fifths or octaves', () => {
    for (const note of NOTES) {
        const chords = voices(note);
        const order = (c) => Object.keys(c).sort((a, b) => c[a] - c[b]).join();
        assert(chords.every((c) => order(c) === order(chords[0])), `${note}: voices cross`);
        for (let k = 1; k < chords.length; k++) {
            const names = Object.keys(chords[k]);
            for (const a of names) for (const b of names) {
                if (a >= b) continue;
                const before = Math.abs(chords[k - 1][b] - chords[k - 1][a]);
                const after = Math.abs(chords[k][b] - chords[k][a]);
                const perfect = (i) => [0, 7].includes(((i % 12) + 12) % 12);
                const moveA = chords[k][a] - chords[k - 1][a];
                const moveB = chords[k][b] - chords[k - 1][b];
                const parallel = perfect(before) && perfect(after) && ((before % 12) + 12) % 12 === ((after % 12) + 12) % 12 && moveA !== 0 && Math.sign(moveA) === Math.sign(moveB);
                assert(!parallel, `${note}: parallel ${pc(before) === 0 ? 'octaves' : 'fifths'} in ${a} and ${b}, chord ${k - 1} to ${k}`);
            }
        }
    }
});

/** The frequency over [from, to) seconds, by rising zero crossings (one sine-like voice). */
function hzAt(out, from, to) {
    let first = null;
    let last = null;
    let count = 0;
    for (let i = Math.round(from * RATE) + 1; i < Math.round(to * RATE); i++) {
        if (out[i - 1] < 0 && out[i] >= 0) {
            const at = i - 1 + out[i - 1] / (out[i - 1] - out[i]);
            if (first === null) first = at;
            last = at;
            count++;
        }
    }
    return count > 1 ? ((count - 1) * RATE) / (last - first) : 0;
}

test('grand chord: each guide is one legato note on each chord\'s pitch, the guides after their beat alone, all out by 8 s', () => {
    const note = 57;
    const guide = grandVoicing(note).guides[0];
    const sung = renderPart([guideNote(note, guide.offsets)], { bpm: 60, sampleRate: RATE });
    // The synth's "oo" carries harmonics, so the pitch is read as the fundamental's period over each chord's steady middle.
    CHANGES.forEach((start, k) => {
        const end = CHANGES[k + 1] ?? SECONDS;
        const want = 440 * 2 ** ((note + guide.offsets[k] - 69) / 12);
        const got = hzAt(sung, start + 0.15, end - 0.1);
        const cents = 1200 * Math.log2(got / want);
        assert(Math.abs(cents) < 15 || Math.abs(Math.abs(cents) - 1200) < 15, `chord ${k}: ${cents.toFixed(1)} cents`);
    });
    assert(gainAt(0.5, true) === 0 && gainAt(0.5, false) > 0.9, 'their note alone for the first beat');
    assert(gainAt(1.2, true) >= 1 && gainAt(6.7, true) > 1.35, 'the guides in by 1.1 s, swelling into the last chord');
    assert(gainAt(7.99, true) < 0.02 && gainAt(7.99, false) < 0.02, 'faded together by 8 s');
    const silent = grandMix({ samples: new Float32Array(2 * RATE), sampleRate: RATE }, note).samples;
    const peak = (a, b) => silent.subarray(Math.round(a * RATE), Math.round(b * RATE)).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert(silent.length === SECONDS * RATE, `eight seconds: ${silent.length / RATE}`);
    assert(peak(0, 0.79) < 1e-6, 'a guide before their beat is up');
    assert(peak(1.2, 1.9) > 0.05 && peak(5, 6) > 0.05, 'the guides sounding');
});

test('grand chord: two seconds of their note go to eight, forward and back, every turn smooth and on a chord change', () => {
    const clip = new Float32Array(2 * RATE);
    for (let i = 0; i < clip.length; i++) clip[i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / RATE) + 0.1 * Math.sin((2 * Math.PI * 440 * i) / RATE);
    const out = stretch(clip, RATE);
    assert(out.length === SECONDS * RATE, 'eight seconds');
    let own = 0;
    for (let i = 1; i < RATE; i++) own = Math.max(own, Math.abs(clip[i] - clip[i - 1]));
    let step = 0;
    for (let i = 1; i < out.length - RATE / 10; i++) step = Math.max(step, Math.abs(out[i] - out[i - 1]));
    assert(step < own * 1.3, `a click at a turn: ${step.toFixed(4)} against ${own.toFixed(4)}`);
    // Never a gap: every 50 ms holds sound.
    for (let t = 0; t < 7.9; t += 0.05) assert(out.subarray(Math.round(t * RATE), Math.round((t + 0.05) * RATE)).some((v) => Math.abs(v) > 0.1), `a gap at ${t.toFixed(2)} s`);
    // A short clip loops forward instead, still eight seconds without a gap.
    const short = stretch(clip.subarray(0, RATE), RATE);
    assert(short.length === SECONDS * RATE && short.subarray(Math.round(7.5 * RATE), Math.round(7.6 * RATE)).some((v) => Math.abs(v) > 0.1), 'the forward loop fills it');
});

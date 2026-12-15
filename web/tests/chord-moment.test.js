// The chord moment (js/components/chord-moment.js): the chord sits around your note, and the mix is
// your note at a steady level with two guide voices under it, never clipping.
import { chordAround, chordLabel, chordMix, chordOf, guidesAround } from '/js/components/chord-moment.js';
import { renderPart } from '/js/synth.js';
import { assert, test } from './harness.js';

test('chord moment: a low note is the root, a high one the top, a middle one the third', () => {
    const shape = (note) => chordAround(note).map((p) => (p.yours ? 'you' : Math.round(p.pitch - note))).join(' ');
    assert(shape(50) === 'you 4 7', shape(50));
    assert(shape(72) === '-7 -3 you', shape(72));
    assert(shape(62) === '-4 you 3', shape(62));
});

test('chord moment: the mix keeps your note, adds the chord, and never clips', () => {
    const sampleRate = 16000;
    const quiet = renderPart([{ beat: 0, length: 2, pitch: 57, vibrato: { cents: 0 } }], { bpm: 60, sampleRate }).slice(0, 2 * sampleRate).map((v) => v * 0.05);
    const { samples } = chordMix({ samples: quiet, sampleRate }, 57);
    let peak = 0;
    for (const v of samples) peak = Math.max(peak, Math.abs(v));
    assert(peak <= 0.95 && peak > 0.2, `peak ${peak}`);
    assert(samples.length === quiet.length, 'two seconds, as held');
    assert(samples[0] === 0 && Math.abs(samples[samples.length - 1]) < 0.01, 'faded in and out');
});

test('live chord: the two guides around the held note, the length asked, under the voice', () => {
    const { samples, sampleRate } = guidesAround(57, 2, 8000);
    assert(sampleRate === 8000 && samples.length === 16000, `length ${samples.length}`);
    let peak = 0;
    let sum = 0;
    for (const v of samples) {
        peak = Math.max(peak, Math.abs(v));
        sum += v * v;
    }
    assert(Math.sqrt(sum / samples.length) > 0.01, 'silent guides');
    assert(peak <= 0.7, `the guides too loud: ${peak}`);
});

test('chord moment: the chord is read from its notes, never assumed: its name, their part in it and where they sit', () => {
    const low = chordOf(chordAround(46)); // Bb2: Bb major, the root, at the bottom
    assert(low.quality === 'major' && Math.round(low.root) === 46 && low.role === 'root' && low.place === 'bottom', JSON.stringify(low));
    assert(chordLabel(low).startsWith('Bb major') && /root/.test(chordLabel(low)), chordLabel(low));
    const middle = chordOf(chordAround(62)); // D4 over Bb3, under F4: the third, in the middle
    assert(middle.role === 'third' && middle.place === 'middle' && Math.round(middle.root) === 58, JSON.stringify(middle));
    const high = chordOf(chordAround(72)); // C5 on top of F major: the fifth
    assert(high.role === 'fifth' && high.place === 'top' && Math.round(high.root) === 65, JSON.stringify(high));
    // Any voicing of any triad, as a progression would bring: A minor with them on its fifth, in the middle.
    const minor = chordOf([{ pitch: 57 }, { pitch: 64, yours: true }, { pitch: 72 }]);
    assert(minor.quality === 'minor' && minor.role === 'fifth' && minor.place === 'middle', JSON.stringify(minor));
    assert(chordOf([{ pitch: 60 }, { pitch: 61, yours: true }, { pitch: 67 }]) === null && chordLabel(null) === '', 'a cluster named');
});

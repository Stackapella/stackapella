// Your first song's line (js/song-line.js): in the singer's key, the held part on their own note, its breaths let go in time,
// the words in order, and the mix with their own takes in their places.
import { heldSpans, lineMix, lineParts, lineSeconds, lineWords } from '/js/song-line.js';
import { assert, test } from './harness.js';

const notes = (...list) => ({ guide: { notes: list.map(([beat, length, pitch, lyric]) => ({ beat, length, pitch, ...(lyric ? { lyric } : {}) })) } });
// Two bars at 60, a beat a second: the held note on G4.
const LINE = { tempo: 60, parts: [
    { key: 'soprano', melody: true, ...notes([0, 1, 62, 'A-'], [1, 2, 67, 'maz-'], [3, 1, 71, 'ing'], [4, 2, 71, 'grace']) },
    { key: 'alto', ...notes([1, 5, 74, 'oo']) },
    { key: 'tenor', ...notes([1, 2, 67, 'oo'], [3, 3, 67, 'oo']) },
    { key: 'bass', ...notes([1, 5, 62, 'oo']) },
] };
const loudness = (x, from, to) => Math.sqrt(x.slice(from, to).reduce((sum, v) => sum + v * v, 0) / (to - from));

test('first song: the line moves to the singer\'s note, all four parts together', () => {
    const at = (home) => Object.fromEntries(lineParts(LINE, home).map((p) => [p.part, p.notes[0].pitch]));
    assert(JSON.stringify(at(67)) === '{"tune":62,"high":74,"held":67,"low":62}', JSON.stringify(at(67)));
    assert(at(50.3).held === 50.3 && Math.abs(at(50.3).tune - 45.3) < 1e-9, `as they sing it: ${JSON.stringify(at(50.3))}`);
});

test('first song: the line\'s length, its words, and the held part let go before its next breath', () => {
    assert(lineSeconds(LINE) === 6, `${lineSeconds(LINE)} s`);
    assert(lineWords(LINE).map((w) => `${w.text}@${w.seconds}`).join(' ') === 'A-@0 maz-@1 ing@3 grace@4', 'words');
    assert(JSON.stringify(heldSpans(LINE)) === '[{"start":1,"seconds":1.7},{"start":3,"seconds":3}]', JSON.stringify(heldSpans(LINE)));
});

test('first song: the mix has the practice voices, their own takes in place, and never clips', () => {
    const rate = 8000;
    const { samples } = lineMix(LINE, 60, rate, { without: ['held'] });
    assert(samples.length === Math.round(6.6 * rate) && loudness(samples, rate, 5 * rate) > 0.02, 'the practice voices');
    const alone = lineMix(LINE, 60, rate, { without: ['tune', 'high', 'low'] }).samples;
    assert(loudness(alone, 0, 0.9 * rate) < 1e-3 && loudness(alone, 1.5 * rate, 2.5 * rate) > 0.01, 'one part alone');
    // Their own take, at another rate, silent but for its third second.
    const take = { sampleRate: 16000, samples: Float32Array.from({ length: 6 * 16000 }, (_, i) => (i >= 32000 && i < 48000 ? 0.9 * Math.sin(i / 12) : 0)) };
    const mine = lineMix(LINE, 60, rate, { mine: { held: take }, without: ['tune', 'high', 'low'] }).samples;
    assert(loudness(mine, 0, 1.9 * rate) === 0 && loudness(mine, 2.1 * rate, 2.9 * rate) > 0.4 && loudness(mine, 3.1 * rate, 5 * rate) === 0, 'their take where it was sung');
    const full = lineMix(LINE, 60, rate, { mine: { held: take, tune: take, low: take, high: take } }).samples;
    assert(full.every((v) => Math.abs(v) <= 0.951), 'clipped');
});

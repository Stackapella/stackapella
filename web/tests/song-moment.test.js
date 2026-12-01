// Lesson 1 ends inside a song (components/song-moment.js; experiment song1, arm b): Michael, Row keyed so a held part is
// the singer's note, the other parts as guides, the tune's words timed.
import { guideParts, inTheirOctave, LINE_END, lineSeconds, lineWords, songAround, songMix, SONG } from '/js/components/song-moment.js';
import { loadTemplate } from '/js/templates.js';
import { assert, test } from './harness.js';

test('song moment: a note is the nearer held part, the alto\'s A or the tenor\'s C, the song moved to it', () => {
    const at = (note) => songAround(note);
    assert(at(69).part === 'alto' && at(69).transpose === 0, 'A4 is the alto as written');
    assert(at(66).part === 'alto' && at(66).transpose === -3, 'F#4: the alto, three down');
    assert(at(63).part === 'tenor' && at(63).transpose === 3, 'Eb4: the tenor, three up');
    assert(at(57).part === 'tenor' && at(57).transpose === -3, 'A3: the tenor');
    assert(at(64.5).part === 'alto', 'halfway: the alto');
    assert(Math.abs(at(59.7).transpose - -0.3) < 1e-9, 'a note between keys moves the song to it, as the chord does');
    // Held an octave off (a tracker's slip, or a voice that jumps): their found note's octave, what they sing's pitch.
    assert(inTheirOctave(69, 57) === 57 && inTheirOctave(45.2, 57) === 57.2 && inTheirOctave(57, 57) === 57, 'into the found note\'s octave');
    assert(songAround(inTheirOctave(69, 57)).part === 'tenor', 'an A3 heard as A4 is still the tenor');
});

test('song moment: the first line\'s other parts, the singer\'s left out, the tune marked, nothing under E2', async () => {
    const song = await loadTemplate(SONG);
    const alto = guideParts(song, songAround(69));
    assert(alto.map((p) => p.part).join() === 'soprano,tenor,bass', alto.map((p) => p.part).join());
    assert(alto.find((p) => p.tune)?.part === 'soprano', 'the tune is the soprano');
    assert(alto.every((p) => p.notes.every((n) => n.beat < LINE_END && n.beat + n.length <= LINE_END + 1e-9)), 'the first line only');
    const low = guideParts(song, songAround(48)); // C3: the tenor, an octave down
    assert(!low.some((p) => p.part === 'tenor'), 'their own part left out');
    const bass = low.find((p) => p.part === 'bass');
    assert(Math.min(...bass.notes.map((n) => n.pitch)) >= 40, 'the bass goes up an octave rather than under E2');
    const soprano = low.find((p) => p.part === 'soprano');
    assert(soprano.notes[0].pitch === 65 - 12, 'the tune moved with the song');
});

test('song moment: the tune\'s words timed from its tempo, and the mix as long as the line', async () => {
    const song = await loadTemplate(SONG);
    const words = lineWords(song);
    assert(words[0].text === 'Mi-' && words.at(-1).text === 'jah!', words.map((w) => w.text).join(' '));
    const hal = words.find((w) => w.text === 'Hal-');
    assert(Math.abs(hal.seconds - (8 * 60) / song.tempo) < 1e-9, 'Hal- on beat 8');
    const sampleRate = 8000;
    const { samples } = songMix(song, songAround(62), sampleRate);
    assert(samples.length >= lineSeconds(song) * sampleRate, 'the whole line');
    let peak = 0;
    for (const v of samples) peak = Math.max(peak, Math.abs(v));
    assert(peak > 0.05 && peak <= 0.95 + 1e-6, `heard and never clipped: ${peak}`);
});

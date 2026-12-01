// Play along's chord strip and chords over the words (components/sing/chord-strip.js, components/sing/stage.js): what they
// show at a beat, and where a chord sits in a line, as pure functions. The screens are tests/flows/chord_strip.py.
import { assert, test } from './harness.js';
import { chordAt, playedChord, shapesKey, shownChord, stripAt } from '/js/components/sing/chord-strip.js';
import { placeChords } from '/js/components/sing/stage.js';
import { lyricLines, loadTemplate } from '/js/templates.js';
import { simplifyChords } from '/js/play-chords.js';
import { chooseNaming, noteNames } from '/js/note-names.js';

const assertEq = (actual, expected) => assert(JSON.stringify(actual) === JSON.stringify(expected), `${JSON.stringify(actual)} should be ${JSON.stringify(expected)}`);
// Amazing Grace's Easy chords in 3/4, in G: G on 1, C on 7, G on 10, D on 16.
const chords = [{ beat: 1, root: 7, quality: 'maj', bass: null }, { beat: 7, root: 0, quality: 'maj', bass: null }, { beat: 10, root: 7, quality: 'maj', bass: null }, { beat: 16, root: 2, quality: 'dom7', bass: null }];
const G = { tonic: 7, mode: 'major' };

test('chord strip: the chord sounding is the last begun, none before the first', () => {
    assertEq([0, 1, 6.99, 7, 15, 99].map((b) => chordAt(chords, b)), [-1, 0, 0, 1, 2, 3]);
    assertEq(chordAt([], 3), -1);
});

test('chord strip: stopped, it shows the chord the line starts on (the first, before any)', () => {
    assertEq(stripAt(chords, null, 0), { now: 0, next: 1, dots: 6, lit: 0, soon: false });
    assertEq(stripAt(chords, null, 10).now, 2);
});

test('chord strip: a dot per beat to the change, lit as each goes by, the part colour a beat before it', () => {
    assertEq(stripAt(chords, 1, 0), { now: 0, next: 1, dots: 6, lit: 0, soon: false });
    assertEq(stripAt(chords, 3, 0), { now: 0, next: 1, dots: 6, lit: 2, soon: false });
    assertEq(stripAt(chords, 6, 0), { now: 0, next: 1, dots: 6, lit: 5, soon: true });
    // A long chord shows at most eight dots; the last chord has no NEXT.
    assertEq(stripAt([{ beat: 0, root: 0, quality: 'maj' }, { beat: 24, root: 7, quality: 'maj' }], 20, 0).dots, 8);
    assertEq(stripAt(chords, 17, 0), { now: 3, next: -1, dots: 0, lit: 0, soon: false });
});

test('chord strip: a chord is named as fingered, capo applied, in the key the shapes are in', () => {
    const was = noteNames.choice;
    chooseNaming('letters');
    try {
        assertEq(playedChord(chords[0], { instrument: 'guitar', keyOf: G }).name, 'G');
        assertEq(playedChord(chords[3], { instrument: 'guitar', keyOf: G }).name, 'D7');
        // Sung a tone up (A) under capo 2: G shapes again.
        assertEq(playedChord(chords[0], { instrument: 'guitar', transpose: 2, capo: 2, keyOf: G }).name, 'G');
        // G under capo 2: an F shape.
        assertEq(playedChord(chords[0], { instrument: 'guitar', capo: 2, keyOf: G }).name, 'F');
        assert(playedChord(chords[0], { instrument: 'ukulele', keyOf: G }).shape.frets.length === 4, 'a ukulele shape has four strings');
        assertEq(shapesKey(G, 0, 2), 'F');
        assertEq(shapesKey({ tonic: 9, mode: 'minor' }, 0, 0), 'Am');
        assertEq(shapesKey(null), '');
    } finally {
        chooseNaming(was);
    }
});

test('chord strip: a chord name in the singer\'s note names, its sharps and flats drawn', () => {
    const was = noteNames.choice;
    try {
        chooseNaming('letters');
        assertEq(['G', 'F#m7', 'D/F#', 'Bb'].map(shownChord), ['G', 'F♯m7', 'D/F♯', 'B♭']);
        chooseNaming('fixed');
        assertEq(['G', 'Am', 'D7/F#'].map(shownChord), ['Sol', 'Lam', 'Re7/Fa♯']);
    } finally {
        chooseNaming(was);
    }
});

// A line as lyricLines makes it: syllables with their beat and where they end.
const syl = (text, beat, end) => ({ text, beat, end });
const where = (placed) => placed.map((c) => `${c.name}${c.at === 'gap' ? '_' : '@'}${c.i}${c.repeat ? '*' : ''}`).join(' ');
const ch = (name, beat) => ({ name, beat, seconds: beat });

test('chords over the words: on the syllable sounding when it starts, a melisma included, in a rest before the next', () => {
    const one = { syllables: [syl('A-', 0, 1), syl('maz-', 1, 3), syl('ing', 3, 4), syl('grace,', 4, 6)] };
    const two = { syllables: [syl('how', 8, 9), syl('sweet', 9, 11)] };
    const placed = placeChords([one, two], [ch('G', 0), ch('C', 2), ch('D', 6.5), ch('G', 9)]);
    // C on beat 2 starts under "maz-", held from 1 to 3; D on 6.5 is in the rest before "how".
    assertEq(where(placed.get(one)), 'G@0 C@1');
    assertEq(where(placed.get(two)), 'D_0 G@1');
    // After the last syllable: a gap at the end of the last line.
    assertEq(where(placeChords([one], [ch('G', 0), ch('D', 7)]).get(one)), 'G@0 D_4');
    assertEq(where(placeChords([one], []).get(one)), '');
});

test('chords over the words: a line repeats the chord sounding at its first syllable, plainly, as the chord pages do', () => {
    const one = { syllables: [syl('A-', 0, 1), syl('maz-', 1, 3)] };
    const two = { syllables: [syl('that', 12, 13), syl('saved', 13, 15)] };
    // G from beat 0 still sounds at "that" (12): repeated over it, the first line's G where it starts.
    const both = placeChords([one, two], [ch('G', 0)]);
    assertEq([where(both.get(one)), where(both.get(two))], ['G@0', 'G@0*']);
    // A change in the rest before a line is a gap mark there, not a repeat.
    assertEq(where(placeChords([one, two], [ch('G', 0), ch('G', 10)]).get(two)), 'G_0');
    // A change within the next beat (12 < 13 <= 13): the pickup case, no repeat; the change shows where it starts.
    assertEq(where(placeChords([one, two], [ch('G', 0), ch('D', 13)]).get(two)), 'D@1');
    // Something already on the first syllable, or in the rest just before it: no repeat.
    assertEq(where(placeChords([one, two], [ch('G', 0), ch('C', 12)]).get(two)), 'C@0');
    assertEq(where(placeChords([one, two], [ch('G', 0), ch('C', 11)]).get(two)), 'C_0');
    // Before the first chord: nothing to repeat.
    assertEq(where(placeChords([one, two], [ch('C', 14)]).get(one)), '');
});

test('chords over the words: Amazing Grace in the alto, its Easy chords, the first line has its G and the pickup lines no repeat', async () => {
    const t = structuredClone(await loadTemplate('amazing-grace'));
    const lines = lyricLines(t.parts.find((p) => p.key === 'alto'), t.parts);
    const placed = placeChords(lines, simplifyChords(t).map((c) => ({ ...c, seconds: c.beat, name: `${c.root}` })));
    const first = placed.get(lines[0]);
    assert(first.some((c) => c.i === 0 && c.name === '7'), `the first line opens on G (7): ${where(first)}`);
    lines.forEach((line) => assert(placed.get(line).length > 0, `every line has a chord: ${line.syllables.map((s) => s.text).join(' ')}`));
});

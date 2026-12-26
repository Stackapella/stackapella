// The staff (js/sing.js staffLayout): notes on the right lines, with the key's accidentals.
import { clefFor, keySignature, spell, spellLine, staffLayout, staffPitch } from '/js/sing.js';
import { transposeKey } from '/js/staff-layout.js';
import { staffRowWidth, staffRows, staffSpacing } from '/js/components/sing/staff.js';
import { assert, test } from './harness.js';

const one = (pitch, options) => staffLayout([{ beat: 0, length: 1, pitch }], options).notes[0];

test('staff: E4 sits on the treble clef bottom line, and B3 needs a ledger line', () => {
    assert(one(64).position === 0 && one(64).ledgers.length === 0, JSON.stringify(one(64)));
    const b3 = one(59);
    assert(b3.position === -3 && b3.ledgers.join() === '-2', JSON.stringify(b3));
    assert(one(60).position === -2 && one(60).ledgers.join() === '-2', 'middle C on its ledger line');
    assert(one(81).position === 10 && one(81).ledgers.join() === '10', 'A5 above the top line');
});

test('staff: F# in G major needs no sign, F natural does, and Bb in C has a flat', () => {
    assert(one(66, { key: 'G' }).accidental === null && one(66, { key: 'G' }).name === 'F#4', 'F# in G');
    assert(one(65, { key: 'G' }).accidental === 'natural', 'F natural in G');
    assert(one(70, { key: 'C' }).accidental === 'flat' && one(70, { key: 'C' }).name === 'Bb4', 'Bb in C');
    assert(one(66, { key: 'C' }).name === 'F#4' && one(63, { key: 'C' }).name === 'Eb4', 'C spells F# and Eb');
    assert(one(70, { key: 'F' }).accidental === null && one(70, { key: 'F' }).name === 'Bb4', 'Bb in F');
    assert(keySignature('Em').type === 'sharp' && keySignature('Gm').count === 2, 'minor keys');
});

test('staff: an accidental lasts to the end of its bar', () => {
    const notes = [{ beat: 0, length: 1, pitch: 65 }, { beat: 1, length: 1, pitch: 65 }, { beat: 4, length: 1, pitch: 65 }];
    const laid = staffLayout(notes, { key: 'G', beatsPerBar: 4 }).notes;
    assert(laid.map((n) => n.accidental).join() === 'natural,,natural', laid.map((n) => n.accidental).join());
});

test('staff: G2 sits on the bass clef bottom line, and the tenor reads an octave up', () => {
    assert(clefFor('bass') === 'bass' && clefFor('tenor') === 'treble8' && clefFor('alto') === 'treble', 'clefs');
    assert(one(43, { clef: 'bass' }).position === 0, 'G2');
    assert(one(52, { clef: 'treble8' }).position === 0, 'the tenor E3 is written on the bottom line');
});

test('staff: long notes are hollow, stems turn at the middle line, bar lines follow the pickup', () => {
    const layout = staffLayout([{ beat: 0, length: 1, pitch: 64 }, { beat: 1, length: 2, pitch: 77 }, { beat: 4, length: 1, pitch: 71 }], { beatsPerBar: 3, pickupBeats: 1 });
    assert(!layout.notes[0].hollow && layout.notes[1].hollow, 'heads');
    assert(layout.notes[0].stem === 'up' && layout.notes[1].stem === 'down' && layout.notes[2].stem === 'down', 'stems');
    assert(layout.bars.join() === '1,4', layout.bars.join());
    assert(spell(61, 'D').alter === 1 && spell(61, 'Eb').alter === -1, 'C# in D, Db in Eb');
});

test('staff: every key spells its own scale, and a minor key its raised 6th and 7th', () => {
    assert(one(77, { key: 'F#' }).name === 'E#5' && one(77, { key: 'F#' }).accidental === null, `E# in F# major: ${one(77, { key: 'F#' }).name}`);
    assert(one(72, { key: 'C#' }).name === 'B#4' && one(72, { key: 'C#' }).accidental === null, `B# in C# major: ${one(72, { key: 'C#' }).name}`);
    assert(one(71, { key: 'Gb' }).name === 'Cb5' && one(71, { key: 'Gb' }).accidental === null, `Cb in Gb major: ${one(71, { key: 'Gb' }).name}`);
    assert(one(61, { key: 'Dm' }).name === 'C#4' && one(61, { key: 'Dm' }).accidental === 'sharp', `C# in D minor: ${one(61, { key: 'Dm' }).name}`);
    assert(one(66, { key: 'Gm' }).name === 'F#4', `F# in G minor: ${one(66, { key: 'Gm' }).name}`);
    assert(one(70, { key: 'D' }).name === 'Bb4', `the lowered 6th in D major: ${one(70, { key: 'D' }).name}`);
    assert(one(68, { key: 'D' }).name === 'G#4', `the raised 4th in D major: ${one(68, { key: 'D' }).name}`);
    assert(one(68, { key: 'C' }).name === 'Ab4' && one(61, { key: 'C' }).name === 'C#4', 'C major: Ab and C#');
});

test('staff: dotted notes have their dot, and short ones their flags', () => {
    const layout = staffLayout([{ beat: 0, length: 3, pitch: 67 }, { beat: 3, length: 0.5, pitch: 67 }, { beat: 3.5, length: 0.25, pitch: 67 }]);
    assert(layout.notes[0].dotted && layout.notes[0].hollow && layout.notes[1].flags === 1 && layout.notes[2].flags === 2, JSON.stringify(layout.notes.map((n) => [n.dotted, n.flags])));
});

test('staff: a position on the staff is the pitch staffLayout puts there, in the key (the note editor draws with it)', () => {
    const scale = { C: [0, 2, 4, 5, 7, 9, 11], G: [0, 2, 4, 6, 7, 9, 11], F: [0, 2, 4, 5, 7, 9, 10], Bb: [0, 2, 3, 5, 7, 9, 10], E: [1, 3, 4, 6, 8, 9, 11] };
    for (const [key, pcs] of Object.entries(scale)) {
        for (const clef of ['treble', 'treble8', 'bass']) {
            for (let pitch = 36; pitch <= 84; pitch++) {
                if (!pcs.includes(pitch % 12)) continue;
                const position = one(pitch, { key, clef }).position;
                assert(staffPitch(position, { key, clef }) === pitch, `${key} ${clef}: ${pitch} sits at ${position}, which reads back as ${staffPitch(position, { key, clef })}`);
            }
        }
    }
});

test("staff: on a phone, notes are spaced so their words never touch, and a long line breaks at bar lines into rows that fit", () => {
    // A busy line: forty sixteenths with long syllables, bar lines every two beats (2/4).
    const words = ['Ye-', 'ru-', 'sho-', 'la-', 'yim', 'hot', 'vi-', 'der', 'oyf-', 'ge-', 'lebt,'];
    const notes = Array.from({ length: 40 }, (_, i) => ({ beat: i * 0.25, length: 0.25, pitch: 65, lyric: words[i % words.length], position: 4 }));
    const { xs } = staffSpacing(notes);
    for (let i = 1; i < notes.length; i++) {
        const need = (notes[i - 1].lyric.length * 8 + notes[i].lyric.length * 8) / 2;
        assert(xs[i] - xs[i - 1] >= need, `notes ${i - 1} and ${i}: ${xs[i] - xs[i - 1]} apart, the words need ${need}`);
    }
    // By beat alone (the editor's), nothing moves.
    const plain = staffSpacing(notes, { spaced: false }).xs;
    assert(plain.every((x, i) => Math.abs(x - i * 0.25 * 46) < 1e-9), 'the editor keeps beat spacing');
    const layout = { notes, bars: [2, 4, 6, 8], signature: { type: 'flat', count: 4 } };
    const starts = staffRows(layout, 4, 340);
    assert(starts.length > 1, 'a phone breaks it');
    starts.forEach((from, r) => {
        const to = starts[r + 1] ?? notes.length;
        assert(from === 0 || Number.isInteger(notes[from].beat / 2), `row ${r} starts mid-bar, at beat ${notes[from].beat}`);
        const width = staffRowWidth(notes.slice(from, to), 4);
        const oneBar = notes.slice(from, to).every((n) => Math.floor(n.beat / 2) === Math.floor(notes[from].beat / 2));
        assert(width <= 340 || oneBar, `row ${r}: ${width} wide`);
    });
    // A line that fits stays one row; with no width measured yet, one row too.
    assert(staffRows({ notes: notes.slice(0, 6), bars: [], signature: { count: 0 } }, 0, 400).join() === '0', 'a short line');
    assert(staffRows(layout, 4, 0).join() === '0', 'before the width is known');
});

test('staff: a note outside the key that leads up a half step is the lower note raised, as it is printed; every other one as it was', () => {
    const names = (pitches, key) => spellLine(pitches, key).map(({ letter, alter }) => 'CDEFGAB'[letter] + (alter > 0 ? '#' : alter < 0 ? 'b' : '')).join(' ');
    assert(names([71, 70, 71, 74], 'G') === 'B A# B D', '"O little town": the note under it and back');
    assert(names([69, 70, 71], 'G') === 'A A# B' && names([69, 70, 70, 71], 'G') === 'A A# A# B', 'on the way up, once or twice');
    assert(names([71, 70, 69], 'G') === 'B Bb A' && names([74, 70, 71], 'G') === 'D Bb B' && names([70], 'G') === 'Bb', 'on the way down, by a leap, alone');
    assert(names([72, 71, 72], 'Eb') === 'C B C' && names([62, 63, 64], 'Dm') === 'D D# E', 'a natural in flats, and a minor key');
    assert(names([62, 61, 62], 'Dm') === 'D C# D' && names([65, 66, 67], 'C') === 'F F# G', 'one already raised');
    const laid = staffLayout([71, 70, 71].map((pitch, beat) => ({ pitch, beat, length: 1 })), { key: 'G' }).notes;
    assert(laid[1].position === 3 && laid[1].accidental === 'sharp' && laid[2].accidental === null, JSON.stringify(laid[1]));
    const low = staffLayout([71, 70, 71].map((pitch, beat) => ({ pitch, beat, length: 1 })), { key: 'G', transpose: -12, clef: 'treble8' }).notes;
    assert(low[1].position === 3 && low[1].accidental === 'sharp', 'an octave down, read the same');
    for (const key of ['C', 'G', 'Db', 'F#', 'Bbm', 'C#m', 'Ab']) for (let pitch = 48; pitch < 72; pitch++) for (const line of [[pitch - 1, pitch, pitch + 1], [pitch + 1, pitch, pitch + 1]]) {
        const { letter, octave, alter } = spellLine(line, key)[1];
        assert([0, 2, 4, 5, 7, 9, 11][letter] + 12 * (octave + 1) + alter === pitch && Math.abs(alter) <= 2, `${key} ${line}: it still sounds ${pitch}`);
    }
});

test('staff: a key moves by any of its names, and by an octave keeps its own', () => {
    assert(transposeKey('Db', 2) === 'Eb' && transposeKey('Gb', 1) === 'G' && transposeKey('Cb', 1) === 'C' && transposeKey('D#m', 2) === 'Fm', 'flats and sharps that have another name');
    assert(transposeKey('Db', 0) === 'Db' && transposeKey('Db', -12) === 'Db' && transposeKey('Gb', 12) === 'Gb', 'its own name');
    assert(transposeKey('G', 2) === 'A' && transposeKey('Em', -2) === 'Dm' && transposeKey('A', 14) === 'B' && transposeKey(null, 3) === null, 'as before');
});

test('staff: in 6/8, 9/8 and 12/8 a beat is a dotted quarter, and a third of one an eighth', () => {
    const lengths = [1, 0.666667, 0.333333, 0.5, 0.166667, 2, 1.333333];
    const written = (options) => staffLayout(lengths.map((length, i) => ({ beat: i, length, pitch: 67 })), options).notes.map((n) => `${n.hollow ? 'h' : ['q', '8', '16'][n.flags]}${n.dotted ? '.' : ''}`).join(' ');
    for (const timeSignature of ['6/8', '9/8', '12/8']) assert(written({ timeSignature }) === 'q. q 8 8. 16 h. h', `${timeSignature}: ${written({ timeSignature })}`);
    assert(written({ timeSignature: '4/4' }) === written({}) && written({}).startsWith('q '), `in 4/4 as before: ${written({})}`);
    // A song that changes from 6/8 to 4/4: each note by the time it's in.
    const both = staffLayout([{ beat: 0, length: 1, pitch: 67 }, { beat: 2, length: 1, pitch: 67 }], { timeSignature: '6/8', meters: [{ beat: 2, timeSignature: '4/4' }] }).notes;
    assert(both[0].dotted && !both[1].dotted, 'a dotted quarter in the 6/8, a quarter in the 4/4');
});

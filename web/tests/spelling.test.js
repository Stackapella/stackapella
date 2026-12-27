// How a note is written (js/spelling.js): the answers in tests/vectors/note-spelling.json, which the song pages' port
// (server/app/Support/Templates/NoteSpelling.php) checks itself against too (tests/Unit/Templates/NoteSpellingTest.php). A rule changed here
// fails this test: remake the file from this side (the test logs the fresh answers), and the PHP test then says what the port must change.
import { chordName, noteLabel, writtenName } from '/js/notes.js';
import { nameNote } from '/js/note-names.js';
import { toMusicXML } from '/js/musicxml.js';
import { printLayout } from '/js/print-score.js';
import { letterNameOf, spellChord, spellNotes, writtenNotes } from '/js/spelling.js';
import { staffLayout } from '/js/staff-layout.js';
import { assert, test } from './harness.js';

const json = async (path) => (await fetch(path)).json();
const library = async () => Promise.all([...(await json('/tests/templates.json')).map((id) => `/tests/templates/${id}.json`), ...(await json('/templates/index.json')).templates.map((id) => `/templates/${id}.json`)].map(json)).then((all) => all.filter(({ parts }) => parts?.length));
const pc = (n) => ((n % 12) + 12) % 12;
const chord = (beat, root, quality, bass = null) => ({ beat, root, quality, bass });
const line = (...pitches) => pitches.map((pitch, beat) => ({ beat, length: 1, pitch }));

test('spelling: each note is written as the answers say, by its chord, the notes beside it and the key', async () => {
    const vectors = await (await fetch('/tests/vectors/note-spelling.json')).json();
    const answer = ({ key, transpose, chords, notes }) => spellNotes(notes.map(([beat, pitch]) => ({ beat, pitch })), key, { transpose, chords: chords.map((one) => chord(...one)) }).map(letterNameOf).join(' ');
    const wrong = vectors.cases.filter((one) => answer(one) !== one.names);
    if (wrong.length) console.log('note-spelling.json, as the app writes it now:', JSON.stringify({ ...vectors, cases: vectors.cases.map((one) => ({ ...one, names: answer(one) })) }));
    assert(vectors.cases.length > 100, 'the answers are there');
    assert(!wrong.length, wrong.slice(0, 3).map((one) => `${one.why} (${one.key}): ${answer(one)}, not ${one.names}`).join('; '));
});

test('spelling: in every part of the library, in every key it can move to, a note still sounds itself, with no more than two signs', async () => {
    for (const template of await library()) for (const part of template.parts) for (const transpose of [0, 5, -4]) {
        const notes = (part.guide?.notes ?? []).filter((note) => Number.isFinite(note.pitch));
        spellNotes(notes, template.key, { chords: template.chords, transpose }).forEach(({ letter, alter, octave }, i) => {
            assert([0, 2, 4, 5, 7, 9, 11][letter] + 12 * (octave + 1) + alter === notes[i].pitch + transpose && Math.abs(alter) <= 2, `${template.id} ${part.key} ${notes[i].beat}`);
        });
    }
});

test('spelling: a chord is named as its notes are written: B flat in D, not A sharp', () => {
    const name = (root, quality, key, bass = null) => chordName({ root, quality, bass }, 0, key);
    assert(name(10, 'maj', 'D') === 'B♭' && name(10, 'maj', 'C') === 'B♭' && name(3, 'maj', 'G') === 'E♭', `${name(10, 'maj', 'D')} ${name(3, 'maj', 'G')}`);
    assert(name(6, 'maj', 'D') === 'F♯' && name(6, 'dim7', 'F') === 'F♯dim7' && name(1, 'dim7', 'Dm') === 'C♯dim7' && name(1, 'dom7', 'Dm') === 'D♭7', 'F sharp in D, and the diminished ones that lead up');
    assert(name(2, 'maj', 'Bb', 6) === 'D/F♯' && name(0, 'maj', 'C', 0) === 'C', 'a bass by its chord, and none when it is the root');
    assert(chordName({ root: 2, quality: 'dom7', bass: null }, -2, 'Ab') === 'C7', 'moved with the song');
    for (const key of ['C', 'F#', 'C#', 'Gb', 'Cb', 'Bbm', 'G#m']) for (let root = 0; root < 12; root += 1) for (const quality of ['maj', 'dim7', 'aug']) {
        const { root: { letter, alter } } = spellChord({ root, quality, bass: null }, key);
        assert(Math.abs(alter) < 2 && pc([0, 2, 4, 5, 7, 9, 11][letter] + alter) === root, `${root} ${quality} in ${key}`);
    }
});

test('spelling: the Staff, the sheets, MusicXML and the note\'s name all write it one way', () => {
    const notes = line(62, 66, 62, 67).map((note) => ({ ...note, lyric: 'la' }));
    const chords = [chord(0, 2, 'dom7'), chord(3, 7, 'min')];
    const template = { id: 'x', title: 'X', key: 'Bb', timeSignature: '4/4', tempo: 90, pickupBeats: 0, sections: [], chords, credits: {}, parts: [{ key: 'alto', name: 'Alto', range: { low: 62, high: 67 }, guide: { type: 'notes', notes } }] };
    const staff = staffLayout(notes, { key: 'Bb', chords }).notes[1];
    assert(staff.name === 'F#4' && staff.accidental === 'sharp', JSON.stringify(staff));
    assert(staffLayout(notes.slice(1, 2), { key: 'Bb', chords, among: notes }).notes[0].name === 'F#4', 'a phrase alone');
    const printed = printLayout(template).parts?.[0] ?? printLayout(template);
    assert(JSON.stringify(printed).includes('"F#4"') && !JSON.stringify(printed).includes('"Gb4"'), 'printed');
    const xml = toMusicXML(template);
    assert(xml.includes('<step>F</step><alter>1</alter>') && !xml.includes('<step>G</step><alter>-1</alter>'), 'the file');
    const written = writtenNotes(notes, 'Bb', { chords });
    assert(letterNameOf(written.of(notes[1])) === 'F#4' && letterNameOf(written.at(66)) === 'F#4' && letterNameOf(written.at(63)) === 'Eb4', 'by note and by pitch');
    assert(noteLabel(66, 'letters', 'Bb', written.at(66)) === 'F#4', noteLabel(66, 'letters', 'Bb', written.at(66)));
});

test('spelling: a written note in each naming: letters, fixed Do and German', () => {
    const flat = { letter: 6, alter: -1, octave: 3 };
    const names = (one) => ['letters', 'fixed', 'german'].map((system) => nameNote(0, system, one)).join(' ');
    assert(names(flat) === 'Bb3 Si♭3 B3' && names({ letter: 0, alter: -1, octave: 4 }) === 'Cb4 Do♭4 Ces4' && names({ letter: 2, alter: -1, octave: 4 }) === 'Eb4 Mi♭4 Es4', names(flat));
    assert(names({ letter: 3, alter: 2, octave: 4 }) === 'F##4 Fa♯♯4 Fisis4' && names({ letter: 6, alter: 0, octave: 4 }) === 'B4 Si4 H4', 'a double sharp, and H');
    const page = (one) => ['letters', 'fixed-do', 'german'].map((naming) => writtenName(one, { naming }).name).join(' ');
    assert(page(flat) === 'B♭ Si♭ B' && page({ letter: 2, alter: 1, octave: 4 }) === 'E♯ Mi♯ Eis' && page({ letter: 0, alter: -1, octave: 5 }) === 'C♭ Do♭ Ces', page(flat));
    assert(page({ letter: 6, alter: -2, octave: 3 }) === 'B♭♭ Si♭♭ Heses' && page({ letter: 5, alter: -2, octave: 3 }) === 'A♭♭ La♭♭ Ases' && page({ letter: 3, alter: 0, octave: 3 }) === 'F Fa F', 'the doubles and a plain one');
});

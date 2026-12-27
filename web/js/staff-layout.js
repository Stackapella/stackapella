// The staff's layout (once in js/sing.js): a part's clef, a key's signature, and each note's
// place on the staff with its accidental, ledger lines, head and stem. Pure, no Vue and no words, so the public
// song pages' score (js/public/score.js) loads it as the app's screens do. Unit-tested in tests/staff.test.js.

import { DIVISIONS, piecesFor, tripletsIn } from './note-values.js';
import { letterNameOf, spellNotes } from './spelling.js';
import { barAt, bars as barsOf, compound, meterAt, meterChanges } from './theory.js';

export { transposeKey } from './song-key.js';
export { spell, spellLine, spellNotes, tonicOf } from './spelling.js';

const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // B E A D G C F
// Sharps (positive) or flats (negative) in each key's signature; a minor key has its relative major's.
const SIGNATURES = {
    C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6,
    Am: 0, Em: 1, Bm: 2, 'F#m': 3, 'C#m': 4, 'G#m': 5, Abm: -7, 'D#m': 6, Ebm: -6, Dm: -1, Gm: -2, Cm: -3, Fm: -4, Bbm: -5,
};
// The diatonic step of each clef's bottom line (C4 is 28: letter + 7 x octave).
const BOTTOM_LINE = { treble: 30, treble8: 23, bass: 18 }; // E4, E3 (sounding; written an octave up), G2

/** Treble for soprano and alto, treble with an 8 below for tenor, bass clef for bass. */
export function clefFor(partKey) {
    return partKey === 'bass' ? 'bass' : partKey === 'tenor' ? 'treble8' : 'treble';
}

/** A key's signature: `{ type: 'sharp' | 'flat' | null, count, letters }` (letters as 0 = C). */
export function keySignature(key) {
    const n = SIGNATURES[key] ?? 0;
    if (n > 0) return { type: 'sharp', count: n, letters: SHARP_ORDER.slice(0, n) };
    if (n < 0) return { type: 'flat', count: -n, letters: FLAT_ORDER.slice(0, -n) };
    return { type: null, count: 0, letters: [] };
}

/**
 * The pitch a staff position stands for (0 the bottom line, as staffLayout gives), in `key`'s
 * signature: where a click on the note editor's staff puts a note. The inverse of staffLayout's
 * position for a note in the key.
 */
export function staffPitch(position, { key = 'C', clef = 'treble' } = {}) {
    const step = position + (BOTTOM_LINE[clef] ?? BOTTOM_LINE.treble); // the sounding step (treble8's is written an octave up)
    const letter = ((step % 7) + 7) % 7;
    const signature = keySignature(key);
    const alter = signature.letters.includes(letter) ? (signature.type === 'sharp' ? 1 : -1) : 0;
    return 12 * (Math.floor(step / 7) + 1) + [0, 2, 4, 5, 7, 9, 11][letter] + alter;
}

/**
 * The triplets in a line's bars, by the sheet music's own rule (js/note-values.js), in beats: `[{ beat, until, end, pieces }]`, `until` where the last
 * note or rest in it begins, `pieces(from, to)` what a stretch of it is written with. `among`: the part's notes, as a beat is shared across a line's end.
 */
function tripletsOf(notes, among, song) {
    const found = [];
    const last = notes.at(-1);
    for (let at = notes[0]?.beat ?? 0; last && at < last.beat + last.length - 1e-6;) {
        const { start, beats, timeSignature } = barAt(song, at + 1e-4);
        const quarters = compound(timeSignature) ? 1.5 : 1;
        const divisions = (beat) => Math.round((beat - start) * quarters * DIVISIONS);
        const beatAt = (division) => start + division / quarters / DIVISIONS;
        const length = divisions(start + beats);
        const cuts = [0, start, start + beats, ...among.flatMap((n) => [n.beat, n.beat + n.length])].map(divisions).filter((cut) => cut >= 0 && cut <= length);
        for (const triplet of tripletsIn(new Set(cuts), { length, quarters })) {
            const end = triplet.start + triplet.length;
            found.push({
                beat: beatAt(triplet.start),
                until: beatAt(Math.max(...cuts.filter((cut) => cut < end))),
                end: beatAt(end),
                pieces: (from, to) => piecesFor(divisions(from), divisions(to), [triplet], quarters !== 1).map((piece) => ({ beat: beatAt(piece.at), ...piece })),
            });
        }
        at = start + beats;
    }
    return found;
}

const FLAGS = { eighth: 1, '16th': 2, '32nd': 3 };

/**
 * The heads a note is drawn with, `[{ beat, hollow, dotted, flags, stemless }]`: one, by its length, and where it's held into a triplet or out of
 * one, another tied to it for each side, so a "3" has all of its notes under it. `beatOf(beat)`: that beat in quarter notes.
 */
function headsOf(note, triplets, beatOf) {
    const heads = [];
    const plain = (from, to) => {
        const quarters = (to - from) * beatOf(from); // its written length
        heads.push({
            beat: from,
            hollow: quarters >= 2 - 1e-6,
            dotted: [0.75, 1.5, 3].some((length) => Math.abs(quarters - length) < 1e-5),
            flags: quarters < 0.5 - 1e-5 ? 2 : quarters < 1 - 1e-5 ? 1 : 0,
            stemless: to - from >= 4,
        });
    };
    const end = note.beat + note.length;
    const some = 0.02; // less than any note
    let at = note.beat;
    for (const triplet of triplets) {
        if (triplet.end < at + some || triplet.beat > end - some) continue;
        if (triplet.beat > at + some) plain(at, triplet.beat);
        const to = Math.min(end, triplet.end);
        for (const { beat, type, dot } of triplet.pieces(Math.max(at, triplet.beat), to)) heads.push({ beat, hollow: type === 'half', dotted: !!dot, flags: FLAGS[type] ?? 0, stemless: false });
        at = to;
    }
    if (!heads.length || at < end - some) plain(at, end);
    heads[0].beat = note.beat;
    return heads;
}

/**
 * The staff for a line of notes: the clef, the key signature, and each note's position (0 is the
 * bottom line, 1 the space above it, 8 the top line), accidental (`sharp`, `flat`, `natural` or
 * null, against the signature and earlier accidentals in the bar), ledger lines, head (`hollow`
 * for a half note or more), dot, flags and stem (up below the middle line), plus the bar lines' beats. A beat is a quarter
 * note, or in 6/8, 9/8 and 12/8 (`timeSignature`) a dotted quarter. With a `timeSignature` the line's `triplets` are there too,
 * `[{ beat, until, end }]`, its notes in them have a triplet's values, and one held into or out of one has more heads, `tied` (headsOf);
 * `among` is the whole part, when the line isn't, and `chords` the song's: they say how a note outside the key is written (spellNotes), or `spelled` does, one for each note. A song whose time signature
 * changes (`timeSignature` and `meters`, docs/meters-plan.md) has its bar lines where its bars fall, and `changes` says
 * where a new time signature is written.
 */
export function staffLayout(notes, { key = 'C', transpose = 0, clef = 'treble', beatsPerBar = 4, pickupBeats = 0, timeSignature = null, meters = null, among = notes, chords = [], spelled = null } = {}) {
    const song = meters?.length ? { timeSignature, pickupBeats, meters } : null;
    const signature = keySignature(key);
    const inKey = (letter) => (signature.letters.includes(letter) ? (signature.type === 'sharp' ? 1 : -1) : 0);
    const bottom = BOTTOM_LINE[clef] ?? BOTTOM_LINE.treble;
    const barOf = song ? (beat) => barAt(song, beat).start : (beat) => Math.floor((beat - pickupBeats) / beatsPerBar);
    const seen = new Map(); // `${bar}:${step}` -> the alteration written last in that bar
    const up = clef === 'treble8' ? 1 : 0; // written an octave over what sounds
    // By the whole part, so a line's last note is written as it is in the sheets, where the next line follows it.
    const written = spelled ? null : new Map(spellNotes(among, key, { chords, transpose }).map((one, i) => [`${among[i].beat}:${among[i].pitch}`, one]));
    const triplets = timeSignature ? tripletsOf(notes, among, { timeSignature, pickupBeats, meters }) : [];
    const beatOf = (beat) => (compound(song ? meterAt(song, beat) : timeSignature) ? 1.5 : 1);
    const laid = notes.map((note, i) => {
        const [{ hollow, dotted, flags, stemless }, ...tied] = headsOf(note, triplets, beatOf);
        const sounding = note.pitch + transpose;
        const own = spelled?.[i] ?? written.get(`${note.beat}:${note.pitch}`);
        const s = { ...own, octave: own.octave + up, step: own.step + 7 * up };
        const position = s.step - (clef === 'treble8' ? bottom + 7 : bottom);
        const where = `${barOf(note.beat)}:${s.step}`;
        const expected = seen.has(where) ? seen.get(where) : inKey(s.letter);
        const accidental = s.alter === expected ? null : s.alter === 2 ? 'doubleSharp' : s.alter === -2 ? 'doubleFlat' : s.alter === 1 ? 'sharp' : s.alter === -1 ? 'flat' : 'natural';
        seen.set(where, s.alter);
        const ledgers = [];
        for (let p = -2; p >= position; p -= 2) ledgers.push(p);
        for (let p = 10; p <= position; p += 2) ledgers.push(p);
        return {
            beat: note.beat,
            length: note.length,
            pitch: sounding,
            lyric: note.lyric ?? null,
            name: letterNameOf(s),
            position,
            accidental,
            ledgers,
            hollow,
            dotted,
            flags,
            stemless,
            tied,
            stem: position < 4 ? 'up' : 'down',
        };
    });
    const bars = [];
    const changes = [];
    if (notes.length) {
        const from = notes[0].beat;
        const to = notes[notes.length - 1].beat + notes[notes.length - 1].length;
        if (song) {
            for (const bar of barsOf(song, to + 1e-9, Math.max(0, from))) if (bar.start > from + 1e-9 && bar.start <= to + 1e-9) bars.push(bar.start);
            for (const m of meterChanges(song)) if (m.beat >= from - 1e-9 && m.beat <= to + 1e-9) changes.push(m);
        } else {
            for (let b = Math.ceil((from - pickupBeats) / beatsPerBar) * beatsPerBar + pickupBeats; b <= to + 1e-9; b += beatsPerBar) {
                if (b > from + 1e-9) bars.push(b);
            }
        }
    }
    return { clef, signature, notes: laid, bars, changes, triplets: triplets.map(({ beat, until, end }) => ({ beat, until, end })) };
}

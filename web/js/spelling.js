// How a note is written: its letter and its sharp or flat, by the key, the chord under it and the notes beside it, as print writes it. Every
// place that writes one asks here (the staff, js/staff-layout.js, and so the sheets, the scores and Fly the Song's staff; MusicXML; the notes' and
// the chords' names), and so do the song pages on the server (App\Support\Templates\NoteSpelling): the two check themselves against one file of
// answers, tests/vectors/note-spelling.json. Pure.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11]; // C D E F G A B
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const pcOf = (n) => ((n % 12) + 12) % 12;

/** A key's tonic: its letter (0 = C) and pitch class, and whether it's minor ("F#", "Bbm"). */
export function tonicOf(key) {
    const match = /^([A-G])([#b]?)(m?)$/.exec(key ?? 'C') ?? ['', 'C', '', ''];
    const letter = LETTERS.indexOf(match[1]);
    return { letter, pc: pcOf(NATURAL_PC[letter] + (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0)), minor: match[3] === 'm' };
}

/** `pitch` written on `letter`: `{ letter, octave, alter, step }` (alter: 1 sharp, -1 flat, 2 and -2 double). */
function writtenOn(letter, pitch) {
    let alter = pcOf(pitch - NATURAL_PC[letter]);
    if (alter > 6) alter -= 12;
    const octave = Math.floor((pitch - alter) / 12) - 1;
    return { letter, octave, alter, step: letter + 7 * octave };
}

// The notes outside a key, by their distance from the tonic: which scale degree (0 = the tonic) they
// alter. Major: the raised 1st and 4th, the lowered 3rd, 6th and 7th (as melodies borrow them).
// Minor: the lowered 2nd, and the raised 3rd, 4th, 6th and 7th (harmonic and melodic minor).
const CHROMATIC = { major: { 1: 0, 3: 2, 6: 3, 8: 5, 10: 6 }, minor: { 1: 1, 4: 2, 6: 3, 9: 5, 11: 6 } };

/**
 * How `pitch` is written in `key` by itself, `{ letter, octave, alter, step }`. A note of the key's scale takes its scale letter (E# in F#
 * major, Cb in Gb major); any other alters a scale degree (CHROMATIC): F natural in G major, C# in D minor.
 */
export function spell(pitch, key) {
    const tonic = tonicOf(key);
    const offset = pcOf(pitch - tonic.pc);
    const steps = tonic.minor ? MINOR : MAJOR;
    const degree = steps.includes(offset) ? steps.indexOf(offset) : CHROMATIC[tonic.minor ? 'minor' : 'major'][offset];
    return writtenOn((tonic.letter + degree) % 7, pitch);
}

const inScale = (pitch, key) => {
    const tonic = tonicOf(key);
    return (tonic.minor ? MINOR : MAJOR).includes(pcOf(pitch - tonic.pc));
};

/** `pitch` as the scale's note a half step under it, raised: F# from F, E natural from E flat. Never a double sharp: null. */
function raised(pitch, key) {
    const under = spell(pitch - 1, key);
    return under.alter > 0 ? null : writtenOn(under.letter, pitch);
}

// ---- The chord under a note ----

// A chord's notes: half steps over its root, and how many letters over it each is written.
const TONES = {
    maj: { 0: 0, 4: 2, 7: 4 }, min: { 0: 0, 3: 2, 7: 4 }, dom7: { 0: 0, 4: 2, 7: 4, 10: 6 }, maj7: { 0: 0, 4: 2, 7: 4, 11: 6 }, min7: { 0: 0, 3: 2, 7: 4, 10: 6 },
    maj6: { 0: 0, 4: 2, 7: 4, 9: 5 }, min6: { 0: 0, 3: 2, 7: 4, 9: 5 }, add9: { 0: 0, 2: 1, 4: 2, 7: 4 }, sus2: { 0: 0, 2: 1, 7: 4 }, sus4: { 0: 0, 5: 3, 7: 4 },
    aug: { 0: 0, 4: 2, 8: 4 }, dim: { 0: 0, 3: 2, 6: 4 }, hdim7: { 0: 0, 3: 2, 6: 4, 10: 6 }, dim7: { 0: 0, 3: 2, 6: 4, 9: 6 },
};
const DIMINISHED = ['dim', 'hdim7', 'dim7'];

/** The letter a chord's root is written on: the key's own; outside it, a diminished chord's is raised (it leads up), and a minor key's major 7th is its tonic lowered (D flat in D minor). */
function rootLetter({ root, quality }, key) {
    const tonic = tonicOf(key);
    if (!inScale(root, key)) {
        if (DIMINISHED.includes(quality)) return spell(root - 1 + 60, key).letter;
        if (tonic.minor && pcOf(root - tonic.pc) === 11 && quality !== 'aug') return tonic.letter;
    }
    return spell(root + 60, key).letter;
}

/**
 * A diminished seventh's real root, `{ letter, pc }`: the same four notes have four names, and which it is shows in the chord it goes to, `next`.
 * It leads up a half step to that chord's root (or to its bass, when that's its fifth: G/D), or it's that chord's own third and up (G# B D F
 * before E). `{ common }` when it only holds that chord's root, and null when nothing says.
 */
function leadsTo(chord, next, key) {
    if (!next) return null;
    const has = (pc) => pcOf(pc - chord.root) % 3 === 0;
    const under = (pc) => ({ letter: (rootLetter({ root: pcOf(pc), quality: 'maj' }, key) + 6) % 7, pc: pcOf(pc - 1) });
    if (has(next.root - 1)) return under(next.root);
    if (next.bass != null && pcOf(next.bass - next.root) === 7 && has(next.bass - 1)) return under(next.bass);
    if (has(next.root + 4) && has(next.root + 7)) return { letter: (rootLetter(next, key) + 2) % 7, pc: pcOf(next.root + 4) };
    return has(next.root) ? { common: true } : null;
}

/**
 * A note outside the key as the chord under it writes it, or null when the chord doesn't have it, or doesn't say. `leads`: it goes up by a half
 * step from a half step away (spellLine), and `falls`, down by one.
 */
function byChord(pitch, chord, next, key, { leads, falls }) {
    const diminished = DIMINISHED.includes(chord.quality);
    if (diminished && leads) return null; // the line's own: A G# A over any of them
    let root = { letter: rootLetter(chord, key), pc: pcOf(chord.root) };
    if (chord.quality === 'dim7') {
        root = leadsTo(chord, next, key);
        if (!root) return null;
        if (root.common) return pcOf(pitch - chord.root) % 3 === 0 ? raised(pitch, key) : null;
    }
    const over = pcOf(pitch - root.pc);
    const letters = TONES[chord.quality]?.[over];
    if (letters === undefined) return null;
    if (chord.quality === 'dom7' && over === 10 && leads) return null; // the seventh that rises is an augmented sixth: G G# A over B flat 7
    const written = writtenOn((root.letter + letters) % 7, pitch);
    if (written.alter < -1 || Math.abs(written.alter) > 2) return null; // never a double flat
    return diminished && falls && written.alter > spell(pitch, key).alter ? null : written; // a raised note doesn't fall by a half step
}

const sameChord = (a, b) => a.quality === b.quality && (a.quality === 'dim7' ? pcOf(a.root - b.root) % 3 === 0 : a.root === b.root);

/**
 * How each of a part's notes (`{ beat, pitch }`, in order) is written in `key`, as `spell` gives. A note outside the key takes its spelling from
 * the chord sounding as it starts (`chords`, `{ beat, root, quality }`), when that chord has it: F# over D7 in B flat, A# over F# in D. The bass
 * of a slash chord is only written by the chord if it's one of its notes. Where there's no chord, or it doesn't have the note, the notes beside it
 * say (spellLine), and then the key. `transpose` moves both, in half steps, to where they're sung: `key` is that key.
 */
export function spellNotes(notes, key, { chords = [], transpose = 0 } = {}) {
    const pitches = notes.map((note) => note.pitch + transpose);
    const sung = [...(chords ?? [])].sort((a, b) => a.beat - b.beat)
        .map((chord) => ({ ...chord, root: pcOf(chord.root + transpose), bass: chord.bass == null ? null : pcOf(chord.bass + transpose) }));
    return pitches.map((pitch, i) => {
        const own = spell(pitch, key);
        if (inScale(pitch, key)) return own;
        const before = pitches.slice(0, i).findLast((other) => other !== pitch);
        const after = pitches.slice(i + 1).find((other) => other !== pitch);
        const leads = after === pitch + 1 && (before === pitch + 1 || before === pitch - 1);
        const at = sung.length ? sung.findLastIndex((chord) => chord.beat <= notes[i].beat + 1e-6) : -1;
        const chord = sung[at];
        const next = chord && sung.slice(at + 1).find((other) => !sameChord(other, chord));
        const written = chord && byChord(pitch, chord, next, key, { leads, falls: after === pitch - 1 });
        return written || (leads && raised(pitch, key)) || own;
    });
}

/**
 * How each note of a line is written in `key` by the notes beside it alone: one outside the key that leads up by a half step, from
 * the note it leads to or from the one a half step under, is that lower note raised (B A# B, A A# B), as it's printed; `spell` alone, which
 * sees one note, calls it B flat. A repeated note is one note here.
 */
export function spellLine(pitches, key) {
    return spellNotes(pitches.map((pitch, beat) => ({ beat, pitch })), key);
}

/**
 * A part's notes as written, to name them by: `of(note)` is that note's own spelling, and `at(pitch)` a pitch's (its range's ends, a key of the
 * lane): the one its first note there has, or, where it has none, the key's. Pitches and beats as in `notes`, untransposed.
 */
export function writtenNotes(notes, key, options = {}) {
    const all = spellNotes(notes, key, options);
    const own = new Map(notes.map((note, i) => [`${note.beat}:${note.pitch}`, all[i]]));
    const at = (pitch) => {
        const i = notes.findIndex((note) => note.pitch === pitch);
        return i < 0 ? spell(Math.round(pitch) + (options.transpose ?? 0), key) : all[i];
    };
    return { at, of: (note) => own.get(`${note.beat}:${note.pitch}`) ?? at(note.pitch) };
}

/** A chord's root and bass (null when it's the root) as they're written in `key`: `{ letter, alter }` each, never a double sharp or flat. */
export function spellChord(chord, key) {
    const plain = (letter, pc) => {
        const written = writtenOn(letter, pc + 60);
        return Math.abs(written.alter) < 2 ? written : [writtenOn((letter + 1) % 7, pc + 60), writtenOn((letter + 6) % 7, pc + 60)].find((other) => Math.abs(other.alter) < 2);
    };
    const letter = rootLetter(chord, key);
    if (chord.bass == null || pcOf(chord.bass) === pcOf(chord.root)) return { root: plain(letter, pcOf(chord.root)), bass: null };
    const tone = inScale(chord.bass, key) ? undefined : TONES[chord.quality]?.[pcOf(chord.bass - chord.root)];
    return { root: plain(letter, pcOf(chord.root)), bass: plain(tone === undefined ? spell(pcOf(chord.bass) + 60, key).letter : (letter + tone) % 7, pcOf(chord.bass)) };
}

/** A written note's plain name, "F#4", "Bb3", "C##5" (a file's, a log's). */
export const letterNameOf = ({ letter, alter, octave }) => `${LETTERS[letter]}${alter > 0 ? '#'.repeat(alter) : 'b'.repeat(-alter)}${octave ?? ''}`;

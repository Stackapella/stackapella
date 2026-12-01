// Chord shapes for Play along (docs/play-along-plan.md, item 3): our own table, no library (Hillel, 2026-12-01: "Our own
// diagrams"). Chord names and standard shapes are facts; nothing here is copied from a tab site.
//
// A shape is { name, frets, fingers, barre, base, bassDropped }:
// - frets: one per string, low to high as held (before any left-handed mirroring); -1 muted, 0 open, else the absolute
//   fret.
// - fingers: 0 for none, 1 index to 4 little finger.
// - barre: null, or { fret, from, to, finger }, strings from..to (indexes) held by one finger.
// - base: the first fret drawn (1 draws the nut).
// - bassDropped: a slash chord shown without its bass, where the instrument can't give it (always on ukulele).
//
// Where shapes come from, in the order they're offered:
// 1. The open shapes a player learns first, written out below (guitar, ukulele; baritone takes the guitar's top four
//    strings, as baritone players do).
// 2. The common barre forms: an open shape marked movable, moved up the neck with the index finger as the nut (E and A
//    forms on guitar, the D form after them).
// 3. Only when neither has one: the easiest playable voicing found by search.
// Every shape, written or found, passes playable() (a stretch of at most 4 frets, a finger per fretted string, fingers in
// order up the neck, a barre only over strings it can hold) and spells() (the chord's notes, and on guitar its bass
// lowest). The unit tests (tests/chord-shapes.test.js) hold every written shape to both.

const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const pc = (n) => ((n % 12) + 12) % 12;
const midiOf = (name) => {
    const [, note, octave] = /^([A-G][#b]?)(\d)$/.exec(name);
    return NOTE[note] + 12 * (Number(octave) + 1);
};

/** The instruments, their strings low to high as held (the ukulele's G is the high, re-entrant one). */
export const INSTRUMENTS = {
    guitar: { strings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
    ukulele: { strings: ['G4', 'C4', 'E4', 'A4'] },
    baritone: { strings: ['D3', 'G3', 'B3', 'E4'] },
};

/** Each quality's notes above its root, and the one a voicing may leave out (the plain fifth of a four-note chord). */
export const QUALITIES = {
    maj: [0, 4, 7],
    min: [0, 3, 7],
    dim: [0, 3, 6],
    aug: [0, 4, 8],
    sus2: [0, 2, 7],
    sus4: [0, 5, 7],
    maj7: [0, 4, 7, 11],
    min7: [0, 3, 7, 10],
    dom7: [0, 4, 7, 10],
    dim7: [0, 3, 6, 9],
    hdim7: [0, 3, 6, 10],
    maj6: [0, 4, 7, 9],
    min6: [0, 3, 7, 9],
    add9: [0, 2, 4, 7],
};
const MAY_OMIT_FIFTH = new Set(['maj7', 'min7', 'dom7', 'maj6', 'min6', 'add9']);

const SUFFIX = { maj: '', min: 'm', dim: 'dim', aug: 'aug', sus2: 'sus2', sus4: 'sus4', dim7: 'dim7', hdim7: 'm7b5', dom7: '7', min7: 'm7', maj7: 'maj7', maj6: '6', min6: 'm6', add9: 'add9' };
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; // i18n-ignore: note names
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']; // i18n-ignore: note names
// C major and A minor: the accidentals their songs borrow (D/F#, Bb, Eb, Ab).
const PLAIN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']; // i18n-ignore: note names

/** The spelling a key's chords use: its major (or relative major) sharp, flat, or C's. */
function spelling(key) {
    if (!key) return PLAIN;
    const major = pc(key.tonic + (key.mode === 'minor' ? 3 : 0));
    if ([7, 2, 9, 4, 11, 6].includes(major)) return SHARPS;
    if ([5, 10, 3, 8, 1].includes(major)) return FLATS;
    return PLAIN;
}

/** A note's letter name in `key` ("F#", "Bb"). */
export const noteIn = (note, key = null) => spelling(key)[pc(note)];

/** A chord's name, { root, quality, bass } as template.json has it, spelled for `key`: "G", "D7", "Am", "D/F#". */
export function chordName(chord, key = null) {
    const names = spelling(key);
    const bass = chord.bass === null || chord.bass === undefined || pc(chord.bass) === pc(chord.root) ? '' : `/${names[pc(chord.bass)]}`;
    return names[pc(chord.root)] + (SUFFIX[chord.quality] ?? '') + bass;
}

// ---- The written shapes ----------------------------------------------------------------------------------------------
// One shape a line: the chord (its root, the suffix as SUFFIX writes it, a slash bass), its frets one character a string
// low to high (x muted), its fingers likewise (0 none), and "movable" on the shapes whose barre forms are the common ones.
// A line starting # is a heading.

const GUITAR = `
# Major
C       x32010  032010
A       x02220  001230  movable
G       320003  210003
G       320033  210034
E       022100  023100  movable
D       xx0232  000132  movable
F       xx3211  003211
# Minor
Am      x02210  002310  movable
Em      022000  023000  movable
Dm      xx0231  000231  movable
# Seventh
C7      x32310  032410
A7      x02020  002030  movable
G7      320001  320001
E7      020100  020100  movable
D7      xx0212  000213  movable
B7      x21202  021304
# Major seventh
Cmaj7   x32000  032000
Amaj7   x02120  002130  movable
Gmaj7   320002  320001
Emaj7   021100  031200
Dmaj7   xx0222  000111
Fmaj7   xx3210  003210
Fmaj7   1x221x  103420  movable
# Minor seventh
Am7     x02010  002010  movable
Em7     020000  020000  movable
Dm7     xx0211  000211  movable
# Suspended
Asus2   x02200  001200  movable
Dsus2   xx0230  000130  movable
Csus2   x30033  010034
Asus4   x02230  001230  movable
Esus4   022200  012300  movable
Dsus4   xx0233  000134  movable
Csus4   x33011  034011
Gsus4   330013  230014
# Diminished and augmented
Ddim    xx0131  000132
Adim    x0121x  001320
Bdim    x2343x  012430  movable
Gdim    3x532x  204310  movable
Caug    x32110  043120
Caug    x3211x  043120  movable
Eaug    032110  043120
Aaug    x03221  004231
Gaug    321003  321004
Gaug    3x544x  104230  movable
Daug    xx0332  000231
Ddim7   xx0101  000102
Cdim7   x3424x  023140  movable
Gdim7   3x232x  301420  movable
Adim7   x01212  001324
Edim7   012020  012030
Bm7b5   x2323x  013240  movable
Gm7b5   3x332x  203410  movable
Am7b5   x0101x  001020
Em7b5   012030  012040
Dm7b5   xx0111  000111
# Sixth and add9
C6      x32210  042310
A6      x02222  001111  movable
G6      320000  210000
E6      022120  023140
D6      xx0202  000102
F6      xx3231  003241
Am6     x02212  002314
Cm6     x3524x  024130  movable
Em6     022020  023040
Dm6     xx0201  000201
Cadd9   x32033  021034
Gadd9   320203  320104
Aadd9   x02420  001420
Eadd9   024100  024100
Dadd9   x54230  043120
Fadd9   xx3213  003214
Dadd9   x5425x  032140  movable
# Slash chords
C/G     332010  342010
C/E     032010  032010
C/B     x22010  023010
C/D     xx0010  000010
G/B     x20033  010034
G/D     xx0003  000003
G/F     120003  120003
D/F#    200232  100243
D/A     x00232  000132
D/C     x30232  030142
Am/G    302210  402310
Am/E    002210  002310
Em/D    xx0000  000000
Em/B    x22000  023000
F/C     x33211  034211
F/A     x03211  003211
F/G     3x3211  304211
E/G#    4x2100  402100
A/C#    x4222x  041110
A/E     002220  001230
A7/C#   x42223  031112
Dm/F    xx3231  003241
Dm/C    x30231  030241
`;

// The ukulele's first shapes (GCEA, the G string high), as a teacher's chart has them.
const UKULELE = `
C       0003    0003    movable
F       2010    2010    movable
G       0232    0132    movable
A       2100    2100    movable
D       2220    1230    movable
Bb      3211    3211
E       4442    2341
Am      2000    2000    movable
Dm      2210    2310    movable
F#m     2120    2130
Fm      1013    1024
C#m     1104    1204
Em      0432    0321
Gm      0231    0231    movable
Cm      0333    0111
Bm      4222    3111
C7      0001    0001    movable
G7      0212    0213    movable
A7      0100    0100    movable
D7      2223    1112
E7      1202    1203    movable
B7      2322    1211
Cmaj7   0002    0001    movable
Fmaj7   2413    2413
Gmaj7   0222    0111
Amaj7   1100    1200    movable
Am7     0000    0000
Dm7     2213    2314
Em7     0202    0102
Gm7     0211    0211
Csus2   0233    0134
Dsus2   2200    1200    movable
Gsus2   0230    0120
Fsus2   0013    0013
Csus4   0013    0013    movable
Gsus4   0233    0123
Asus4   2200    1200
Dsus4   0230    0120
Cdim    5323    4213    movable
Caug    1003    1004
Aaug    2110    3120
Cdim7   2323    1324    movable
Bm7b5   2212    2314    movable
C6      0000    0000
F6      2213    2314
G6      0202    0102
Am6     2423    1423
Cadd9   0203    0103
Gadd9   0252    0141
`;

// ---- Checks -------------------------------------------------------------------------------------------------------

/** The sounding notes' MIDI numbers, low string first; null for a muted string. */
export function sounding(instrument, frets) {
    return INSTRUMENTS[instrument].strings.map((name, i) => (frets[i] < 0 ? null : midiOf(name) + frets[i]));
}

/**
 * Why a shape can't be played, or null when it can: a stretch of at most 4 frets, a finger (1 to 4) on every fretted
 * string and none elsewhere, fingers in order up the neck (a higher number never on a lower fret), one finger on two
 * strings only as the barre, and a barre only over strings at its fret or above (never an open or muted one).
 */
export function unplayable(shape) {
    const { frets, fingers, barre } = shape;
    if (frets.length !== fingers.length) return 'a finger list for each string';
    const fretted = frets.map((f, i) => ({ f, i, finger: fingers[i] })).filter((s) => s.f > 0);
    if (frets.every((f) => f < 0)) return 'no string plays';
    if (fretted.length) {
        const lo = Math.min(...fretted.map((s) => s.f));
        const hi = Math.max(...fretted.map((s) => s.f));
        if (hi - lo > 3) return `a stretch of ${hi - lo + 1} frets`;
    }
    for (let i = 0; i < frets.length; i++) {
        if (frets[i] > 0 && !(fingers[i] >= 1 && fingers[i] <= 4)) return `no finger on string ${i + 1}`;
        if (frets[i] <= 0 && fingers[i] !== 0) return `a finger on string ${i + 1}, which is open or muted`;
    }
    for (const a of fretted) {
        for (const b of fretted) {
            if (a.finger < b.finger && a.f > b.f) return `finger ${a.finger} above finger ${b.finger}`;
            if (a.i !== b.i && a.finger === b.finger) {
                if (a.f !== b.f) return `finger ${a.finger} on two frets`;
                if (!barre || barre.finger !== a.finger || barre.fret !== a.f) return `finger ${a.finger} on two strings without a barre`;
            }
        }
    }
    if (barre) {
        if (!(barre.from < barre.to)) return 'a barre over one string';
        for (let i = barre.from; i <= barre.to; i++) {
            if (frets[i] < barre.fret) return `a barre over string ${i + 1}, which is open or muted or lower`;
            if (frets[i] === barre.fret && fingers[i] !== barre.finger) return `string ${i + 1} under the barre with another finger`;
        }
        if (fingers[barre.from] !== barre.finger || fingers[barre.to] !== barre.finger) return 'a barre whose ends are not its finger';
    }
    return null;
}

/** The chord's notes { tones, required, bass } above C, for a { root, quality, bass } chord. */
function chordNotes(chord) {
    const tones = QUALITIES[chord.quality].map((n) => pc(chord.root + n));
    const required = tones.filter((n, i) => !(MAY_OMIT_FIFTH.has(chord.quality) && QUALITIES[chord.quality][i] === 7));
    const bass = chord.bass === null || chord.bass === undefined ? null : pc(chord.bass);
    return { tones: bass === null ? tones : [...new Set([...tones, bass])], required: bass === null ? required : [...new Set([...required, bass])], bass };
}

/**
 * Why a shape doesn't spell `chord` on `instrument`, or null when it does: every note one of the chord's, all of them
 * there (the plain fifth of a four-note chord may go), the guitar's bass (or root) lowest, and a baritone's slash bass
 * lowest. A ukulele's re-entrant G has no true bass, and a slash shown without its bass (bassDropped) is the plain chord.
 */
export function misspelled(instrument, shape, chord) {
    const plain = shape.bassDropped ? { ...chord, bass: null } : chord;
    const { tones, required, bass } = chordNotes(plain);
    const notes = sounding(instrument, shape.frets).filter((n) => n !== null);
    const classes = new Set(notes.map(pc));
    const foreign = [...classes].find((n) => !tones.includes(n));
    if (foreign !== undefined) return `a note not in the chord (${SHARPS[foreign]})`;
    const missing = required.find((n) => !classes.has(n));
    if (missing !== undefined) return `no ${SHARPS[missing]}`;
    // The guitar's lowest note is the chord's bass (or root). A baritone's plain chords keep the guitar's top four as they
    // are (C's E lowest, as its players read it); its slash chords need their bass lowest.
    const want = instrument === 'guitar' ? bass ?? pc(plain.root) : instrument === 'baritone' ? bass : null;
    if (want !== null) {
        const lowest = pc(Math.min(...notes));
        if (lowest !== want) return `${SHARPS[lowest]} lowest, not ${SHARPS[want]}`;
    }
    if (notes.length < 3) return 'fewer than three strings';
    return null;
}

// ---- Building shapes ------------------------------------------------------------------------------------------------

const parseFrets = (text) => [...text].map((c) => (c === 'x' ? -1 : Number(c)));

/** The barre a finger list implies: the finger on two or more strings at one fret, from its lowest string to its highest. */
function barreOf(frets, fingers) {
    for (let finger = 1; finger <= 4; finger++) {
        const at = fingers.map((f, i) => (f === finger ? i : -1)).filter((i) => i >= 0);
        if (at.length > 1) return { fret: frets[at[0]], from: at[0], to: at[at.length - 1], finger };
    }
    return null;
}

/** The first fret drawn: 1 (the nut) when the shape sits in the first four frets, else its lowest fretted note. */
function baseOf(frets) {
    const fretted = frets.filter((f) => f > 0);
    const hi = fretted.length ? Math.max(...fretted) : 0;
    return hi <= 4 ? 1 : Math.min(...fretted);
}

function make(frets, fingers, extra = {}) {
    return { frets, fingers, barre: barreOf(frets, fingers), base: baseOf(frets), ...extra };
}

/** The chord a written name means: "D/F#" to { root: 2, quality: 'maj', bass: 6 }. */
export function parseChord(name) {
    const [, root, suffix, bass] = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(name);
    const quality = Object.keys(SUFFIX).find((q) => SUFFIX[q] === suffix);
    return { root: NOTE[root], quality, bass: bass ? NOTE[bass] : null };
}

const parsed = new Map();

/** The written shapes for an instrument, parsed: { chord, shape, movable }. */
function written(instrument) {
    if (!parsed.has(instrument)) parsed.set(instrument, parse(instrument));
    return parsed.get(instrument);
}

function parse(instrument) {
    if (instrument === 'baritone') {
        // The guitar's top four strings, as baritone players read guitar charts, where those four still spell the chord.
        return written('guitar')
            .map(({ chord, shape, movable }) => {
                const frets = shape.frets.slice(2);
                // The guitar's own fingers where its whole hand is on these four strings (A's 1 2 3); else as a player would put
                // them on four (Csus4's 3 0 1 1, not the guitar's little finger).
                const whole = shape.frets.slice(0, 2).every((f) => f <= 0);
                const fingers = (whole ? renumber(frets, shape.fingers.slice(2)) : fingersFor(frets)) ?? renumber(frets, shape.fingers.slice(2));
                return { chord, shape: make(frets, fingers), movable };
            })
            .filter(({ chord, shape }) => !unplayable(shape) && !misspelled('baritone', shape, chord));
    }
    return (instrument === 'guitar' ? GUITAR : UKULELE)
        .split('\n')
        .filter((line) => line.trim() && !line.startsWith('#'))
        .map((line) => {
            const [name, frets, fingers, movable] = line.trim().split(/\s+/);
            return { chord: parseChord(name), shape: make(parseFrets(frets), parseFrets(fingers)), movable: movable === 'movable' };
        });
}

/** Fingers kept in their order but numbered from 1, once some strings are dropped (the guitar's G on four strings). */
function renumber(frets, fingers) {
    const used = [...new Set(fingers.filter((f) => f > 0))].sort();
    return fingers.map((f) => (f > 0 ? used.indexOf(f) + 1 : 0));
}

/**
 * Fingers for a fretted pattern, as a player would put them, or null when it needs more than four: one finger a note
 * up the neck, a finger per fret where there's room; more than four notes, or three on the lowest fret, take the index
 * as a barre there, over the strings from its first to its last note at that fret.
 */
export function fingersFor(frets) {
    const fingers = frets.map(() => 0);
    const fretted = frets.map((f, i) => ({ f, i })).filter((s) => s.f > 0).sort((a, b) => a.f - b.f || a.i - b.i);
    if (!fretted.length) return fingers;
    const lo = fretted[0].f;
    let rest = fretted;
    let prev = 0;
    const atLow = fretted.filter((s) => s.f === lo).map((s) => s.i);
    const from = Math.min(...atLow);
    const to = Math.max(...atLow);
    let canBar = to > from;
    for (let i = from; i <= to; i++) if (frets[i] < lo) canBar = false;
    // A barre when the hand needs one, wherever three strings or more share the lowest fret (a player lays the index
    // across them rather than lining up three fingers), and over the two highest strings together (the small F's).
    const topTwo = atLow.length === 2 && from === frets.length - 2 && to === frets.length - 1;
    if (fretted.length > 4 || (canBar && (atLow.length >= 3 || topTwo))) {
        if (!canBar) return null;
        for (const i of atLow) fingers[i] = 1;
        rest = fretted.filter((s) => s.f > lo);
        prev = 1;
    }
    return spread(rest, lo, prev, fingers);
}

/** Fingers for the notes above a barre or the nut (sorted up the neck): the next finger, or one a fret where there's room. */
function spread(rest, lo, prev, fingers) {
    if (rest.length > 4 - prev) return null;
    rest.forEach((s, k) => {
        const room = 4 - (rest.length - 1 - k);
        prev = Math.max(prev + 1, Math.min(s.f - lo + 1, room));
        fingers[s.i] = prev;
    });
    return fingers;
}

/** A written shape moved `by` frets, the index finger barring what was open (null when that can't be held, or would leave
 * the neck); only a shape with no open string moves down. */
function moved(shape, by) {
    const open = shape.frets.map((f, i) => (f === 0 ? i : -1)).filter((i) => i >= 0);
    if (open.length && Math.max(...shape.fingers) >= 4) return null; // the index is taken by the barre: five fingers
    for (let i = open[0]; i <= open[open.length - 1]; i++) if (shape.frets[i] < 0) return null; // a barre over a muted string
    if (by < 0 && (open.length || Math.min(...shape.frets.filter((f) => f > 0)) + by < 0)) return null;
    const frets = shape.frets.map((f) => (f < 0 ? -1 : f + by));
    if (Math.max(...frets) > 12) return null;
    // Moved down onto the nut: what lands there rings open, and the rest is fingered afresh (Gdim7's 3x232x is Fdim7's 1x010x).
    if (frets.includes(0) && by < 0) {
        const fingers = fingersFor(frets);
        return fingers && make(frets, fingers);
    }
    if (!open.length) return make(frets, [...shape.fingers]);
    // The index lies where the open strings were; the others take a finger a fret above it where there's room (the E form's
    // 1 3 4 2 1 1). Four notes above it keep the shape's own fingers one up, its second barre the ring finger's (A6's x13333).
    const fingers = frets.map((f, i) => (shape.frets[i] === 0 ? 1 : 0));
    const rest = frets.map((f, i) => ({ f, i })).filter((s) => s.f > by).sort((a, b) => a.f - b.f || a.i - b.i);
    if (spread(rest, by, 1, fingers)) return make(frets, fingers);
    const up = shape.frets.map((f, i) => (f < 0 ? 0 : f === 0 ? 1 : shape.fingers[i] + 1));
    const used = new Set(up);
    const second = barreOf(frets, up);
    if (second && second.finger === 2 && !used.has(3) && !used.has(4)) return make(frets, up.map((f) => (f === 2 ? 3 : f)));
    return make(frets, up);
}

/** Every playable voicing of `chord` within reach, the easiest first: the search behind a chord the table lacks. */
function searched(instrument, chord) {
    const strings = INSTRUMENTS[instrument].strings.map(midiOf);
    const { tones } = chordNotes(chord);
    const found = [];
    for (let lo = 1; lo <= 10; lo++) {
        const options = strings.map((open) => {
            const each = [-1];
            if (tones.includes(pc(open))) each.push(0);
            for (let f = lo; f <= lo + 3; f++) if (tones.includes(pc(open + f))) each.push(f);
            return each;
        });
        const walk = (i, frets) => {
            if (i === strings.length) {
                if (!frets.some((f) => f === lo)) return;
                const fingers = fingersFor(frets);
                if (!fingers) return;
                const shape = make([...frets], fingers);
                if (unplayable(shape) || misspelled(instrument, shape, chord)) return;
                if (shape.frets.filter((f) => f >= 0).length < Math.min(4, strings.length)) return; // a full enough sound
                found.push(shape);
                return;
            }
            for (const f of options[i]) walk(i + 1, [...frets, f]);
        };
        walk(0, []);
        if (found.length) break;
    }
    return found.sort((a, b) => difficulty(a) - difficulty(b));
}

/** A slash chord's bass put under a plain shape: muting the strings below a string that plays it, or fretting it lower. */
function withBass(instrument, plain, chord) {
    const strings = INSTRUMENTS[instrument].strings.map(midiOf);
    const out = [];
    for (let s = 0; s < strings.length - 2; s++) {
        for (let f = 0; f <= 12; f++) {
            if (pc(strings[s] + f) !== pc(chord.bass)) continue;
            const frets = plain.frets.map((x, i) => (i < s ? -1 : i === s ? f : x));
            const fingers = fingersFor(frets);
            if (!fingers) continue;
            const shape = make(frets, fingers);
            if (!unplayable(shape) && !misspelled(instrument, shape, chord)) out.push(shape);
        }
    }
    return out;
}

/**
 * How hard a shape is to hold, for ordering the ones made rather than written: fingers down, the stretch, a barre, how
 * far up the neck, and a muted string between two that sound.
 */
export function difficulty(shape) {
    const fretted = shape.frets.filter((f) => f > 0);
    const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
    const first = shape.frets.findIndex((f) => f >= 0);
    const last = shape.frets.length - 1 - [...shape.frets].reverse().findIndex((f) => f >= 0);
    const holes = shape.frets.slice(first, last + 1).filter((f) => f < 0).length;
    const fingers = new Set(shape.fingers.filter((f) => f > 0)).size;
    const silent = shape.frets.filter((f) => f < 0).length;
    return fingers + span * 1.5 + (shape.barre ? 2 : 0) + (fretted.length ? (Math.min(...fretted) - 1) * 1.5 : 0) + holes * 3 + silent * 2.5;
}

const cache = new Map();

/**
 * Every shape for `chord` on `instrument`, the one to show first: the written open shapes, then the common barre forms
 * lowest first, then (only when there's none) the search's. A slash chord the instrument can't give (always on ukulele)
 * comes back as its plain shapes, marked bassDropped. Empty only when nothing is playable.
 */
export function shapesFor(instrument, chord) {
    const key = `${instrument}:${pc(chord.root)}:${chord.quality}:${chord.bass ?? ''}`;
    if (cache.has(key)) return cache.get(key);
    const want = { root: pc(chord.root), quality: chord.quality, bass: chord.bass === null || chord.bass === undefined || pc(chord.bass) === pc(chord.root) ? null : pc(chord.bass) };
    let shapes;
    if (want.bass !== null && instrument === 'ukulele') {
        shapes = shapesFor(instrument, { ...want, bass: null }).map((s) => ({ ...s, bassDropped: true }));
    } else if (want.bass !== null) {
        const same = (c) => c.root === want.root && c.quality === want.quality && c.bass === want.bass;
        const own = written(instrument).filter(({ chord: c }) => same(c)).map(({ shape }) => shape);
        const plain = shapesFor(instrument, { ...want, bass: null });
        shapes = own.length ? own : plain.flatMap((p) => withBass(instrument, p, want)).sort((a, b) => difficulty(a) - difficulty(b));
        if (!shapes.length) shapes = plain.map((s) => ({ ...s, bassDropped: true }));
    } else {
        const table = written(instrument).filter(({ chord: c }) => c.quality === want.quality && c.bass === null);
        // A diminished seventh or augmented chord shares its notes with the ones a third away, so its shapes serve them too
        // (a ukulele's 2323 is Cdim7, Ebdim7, F#dim7 and Adim7); spells() below keeps a guitar's bass right.
        const every = { dim7: 3, aug: 4 }[want.quality] ?? 12;
        const open = table
            .filter(({ chord: c }) => pc(c.root - want.root) % every === 0)
            .map(({ shape }) => shape)
            .filter((s) => !misspelled(instrument, s, want));
        const barres = table
            .filter(({ movable, chord: c }) => movable && c.root !== want.root)
            .flatMap(({ shape, chord: c }) => [moved(shape, pc(want.root - c.root)), moved(shape, pc(want.root - c.root) - 12)])
            .filter(Boolean)
            .sort((a, b) => a.base - b.base);
        shapes = [...open, ...barres];
        // No open shape and every barre form high up the neck: an easier voicing lower down may exist, so the search's
        // join them, easiest first.
        if (!open.length && !(barres[0]?.base < 5)) shapes = [...barres, ...searched(instrument, want).slice(0, 3)].sort((a, b) => difficulty(a) - difficulty(b));
    }
    const seen = new Set();
    shapes = shapes
        .filter((s) => !unplayable(s) && !misspelled(instrument, s, s.bassDropped ? { ...want, bass: null } : want))
        .filter((s) => {
            const id = s.frets.join(',');
            if (seen.has(id)) return false;
            seen.add(id);
            return true;
        });
    cache.set(key, shapes);
    return shapes;
}

/**
 * The shape to play `chord` with a capo at `capo` (G shapes under capo 2 for an A chord), named as the shape it is, or
 * null when nothing is playable. `key` spells the name (the song's key; the shape's is the key less the capo).
 */
export function shapeFor(instrument, chord, { capo = 0, key = null } = {}) {
    const under = { root: pc(chord.root - capo), quality: chord.quality, bass: chord.bass === null || chord.bass === undefined ? null : pc(chord.bass - capo) };
    const shape = shapesFor(instrument, under)[0];
    if (!shape) return null;
    const shapeKey = key ? { tonic: pc(key.tonic - capo), mode: key.mode } : null;
    return { name: chordName(under, shapeKey), ...shape, bassDropped: !!shape.bassDropped };
}

/** The written shapes, for the tests: each instrument's { name, chord, shape }. */
export function writtenShapes(instrument) {
    return written(instrument).map(({ chord, shape }) => ({ name: chordName(chord), chord, shape }));
}

/** A shape's strings in the order drawn: low to high, or high to low for a left-handed player (mirrored). */
export function drawnOrder(count, leftHanded = false) {
    const order = Array.from({ length: count }, (_, i) => i);
    return leftHanded ? order.reverse() : order;
}

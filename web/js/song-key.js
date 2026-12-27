// A song's key, read and moved: apart from the notes (notes.js) and the sheet music (staff-layout.js), which the app's first screens don't need. Pure.

export const PITCH_CLASS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A key ("G", "F#m", "Bb") as its tonic's pitch class (0 to 11) and whether it's minor. */
export function parseKey(key) {
    const m = /^([A-G])([#b]?)(m?)$/.exec(key ?? '');
    if (!m) return { tonic: 0, minor: false };
    const tonic = (PITCH_CLASS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
    return { tonic, minor: m[3] === 'm' };
}

const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SAME_NOTE = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb', Cb: 'B', 'E#': 'F', Fb: 'E', 'B#': 'C' }; // a key's other name

/** "G" moved up 2 semitones is "A"; minor keys keep their "m", and a key moved by octaves its own name ("Db"). */
export function transposeKey(key, semitones) {
    if (!key || !(semitones % 12)) return key;
    const minor = key.endsWith('m');
    const tonic = minor ? key.slice(0, -1) : key;
    const index = NOTES.indexOf(SAME_NOTE[tonic] ?? tonic);
    if (index < 0) return key;
    return NOTES[(((index + semitones) % 12) + 12) % 12] + (minor ? 'm' : '');
}

/** A key as `{ tonic, mode }` (js/theory.js's) by its name: "Bb", "F#", "Ebm". */
export function keyName(key) {
    const majorNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const minorNames = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm']; // i18n-ignore: note and key names
    return (key.mode === 'minor' ? minorNames : majorNames)[((key.tonic % 12) + 12) % 12];
}

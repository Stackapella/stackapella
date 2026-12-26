// The chord around a singer's note, apart from the moment that plays it (components/chord-moment.js), so lesson 1's first screen
// (components/hear-first.js), which only needs its three notes, doesn't fetch that moment and the grand chord with it.

/**
 * The chord around your note (MIDI, may be fractional), as three pitches low to high with yours
 * marked: low voices are the chord's root (a third and a fifth above), high ones its top (the root
 * and the third below), and the middle its third, so the chord sits around you.
 */
export function chordAround(note) {
    const others = note < 57 ? [4, 7] : note > 67 ? [-7, -3] : [-4, 3];
    return [{ pitch: note, yours: true }, ...others.map((step) => ({ pitch: note + step, yours: false }))].sort((a, b) => a.pitch - b.pitch);
}

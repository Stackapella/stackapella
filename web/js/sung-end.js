// Where a singer stops for breath, apart from the scoring (scoring.js) that forgives it: a public page's player sings by this rule and never
// scores, and scoring.js brings the pitch tracker with it (55 KB in all).

const BREATH_BEATS = 0.5; // the last half beat before a new line (a `br` note) is a breath

/**
 * Where a note's singing ends, in beats: its end, less the breath when the next note starts a line
 * (`br`). The breath is the last half beat before that line, less any rest already there, and never
 * more than half the note. The arrangements write phrase ends full length; singers breathe anyway.
 */
export function sungEnd(notes, i) {
    const note = notes[i];
    const end = note.beat + note.length;
    const next = notes[i + 1];
    if (!next?.br) return end;
    const breath = Math.max(0, BREATH_BEATS - Math.max(0, next.beat - end));
    return end - Math.min(breath, note.length / 2);
}

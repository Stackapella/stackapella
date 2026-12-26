// Small sums on a lesson that the first screens need, apart from the modules they sat in (results.js, whistle.js, home-today.js),
// so Home doesn't fetch the results nor lesson 1 the whistle and Home's day. Pure.

export const SLOWER = 0.85; // the slower try: a lesson's tempo, as Sing's slower speed

/** About how many minutes a lesson takes, from its steps (a Learn step is quick, a song longer). */
const STEP_MINUTES = { learn: 0.5, try: 1, play: 1, home: 1.5, use: 3, record: 3 };
export function lessonMinutes(lesson) {
    return Math.max(1, Math.round(lesson.steps.reduce((sum, s) => sum + (STEP_MINUTES[s.kind] ?? 1), 0)));
}

/**
 * The step's note when it's laid from the whistle (`base: "whistle"`): the singer's whistle note, moved by the key, at
 * the octave nearest the voice's note (`base`), so the line keeps its place in the whistle's range and its guide sounds
 * where voices sing. Before the whistle note is found, the voice's note.
 */
export function whistleBase(whistle, base, keyShift = 0) {
    if (!Number.isFinite(whistle)) return base;
    const note = whistle + keyShift;
    return note - 12 * Math.round((note - base) / 12);
}

/** A lesson's exercise at the slower tempo (the stuck case's slower try), else as written. */
export function slowed(exercise, slower) {
    return slower && exercise ? { ...exercise, tempo: Math.round((exercise.tempo ?? 72) * SLOWER) } : exercise;
}

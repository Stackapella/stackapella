// Your first song's part lessons (docs/first-song-plan.md, days 2 to 4; course/first-song.json), played by the lesson view:
// which part a lesson is, and its exercises sung over the singer's own takes. A lesson writes the earlier parts as partner
// lines (`with`) in the practice voice; each one the singer has sung is their own take instead, from its beat 0, again at
// each time through the line. No Vue, no stores: js/your-song.js keeps the takes.

import { LINE, PARTS } from './your-song-parts.js';

/** The part a lesson is ('first-song-low' is 'low'), or null for any other lesson. */
export function partOfLesson(id) {
    const part = /^first-song-([a-z]+)$/.exec(id ?? '')?.[1];
    return PARTS.includes(part) ? part : null;
}

/** Whose lines each lesson's `with` are, in its order (the lessons' own writing: the held note is sung under the tune). */
const WITH = { held: ['tune'], tune: ['held'], low: ['held', 'tune'], high: ['held', 'tune', 'low'] };
const UNDER_VOLUME = 0.5; // as an exercise's partner lines: listen more, never sing louder to hear yourself
/** One time through: the line, then the beat before your turn. */
const ROUND_BEATS = LINE.beats + 1;

/**
 * A part lesson's `exercise` over the singer's own `takes` (js/your-song.js yourTakes): the exercise with only the partner
 * lines they haven't sung, and `under`, their takes as the player's layers (js/under-mix.js). A step with no partner lines
 * (finding the notes) is as it was.
 */
export function overOwnTakes(exercise, part, takes) {
    if (!exercise?.with?.length) return { exercise, under: [] };
    const mine = (name) => takes.find((take) => take.part === name && take.part !== part);
    const under = exercise.with.map((_, i) => mine(WITH[part]?.[i])).filter(Boolean).map(({ samples, sampleRate }) => ({ samples, sampleRate, loopBeats: ROUND_BEATS, volume: UNDER_VOLUME }));
    if (!under.length) return { exercise, under };
    return { exercise: { ...exercise, with: exercise.with.filter((_, i) => !mine(WITH[part]?.[i])) }, under };
}

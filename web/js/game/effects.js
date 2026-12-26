// A course's own rules for the rewards of the lesson open (course.json's "game"; First steps to belting: nothing that reads as
// power). `combo` off: a run of notes on pitch earns no bonus there. (What else a course may say, "streak" and "meter", and a
// lesson's "quiet", were about the arcade look's moments, which went on 2026-12-24: docs/one-look-plan.md.)

import { reactive } from 'vue';

export const courseRules = reactive({ combo: true });

/** The lesson view sets them as a lesson opens and clears them (no course) as it closes, so every other screen keeps everything. */
export function setCourseRules(course = null) {
    courseRules.combo = course?.game?.combo !== false;
}

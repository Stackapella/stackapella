// What Home shares with its Today line (the whole-app UX review's item 14, js/home-today.js
// onePick): `nextUp`, Home's next part of a song ({ projectId, key, name, fits, title }) for the line to pick, `phrasesUp`,
// tomorrow's phrases of a song kept from an earlier day ({ projectId, title, entry }, js/two-phrases.js), and `pick`,
// the line's case as shown, so Home's workout band shows only when the workout is the day's pick. `resume`, week one's
// lesson stopped in ({ lessonId, at }) while it's the line's pick: when it's the course card's own lesson, the card's main
// button carries on from that step and the line has no button of its own (the UX expert, 2026-11-30: one way in).

import { reactive } from 'vue';
import { navigate } from './router.js';
import { session as tabStorage } from './storage.js';

// planShown: Home's plan for today is up (HomeLead), so the quick word is the chip in its header row.
export const homeToday = reactive({ nextUp: null, phrasesUp: null, pick: null, resume: null, pending: false, planShown: false });

/** Opens a lesson at step `at` (as back from Sing: js/views/learn.js reads the tab's kept step), or at its start. */
export function resumeLesson(lessonId, at) {
    if (at > 0) tabStorage.set(`stackapella.lesson.${lessonId}`, String(at));
    navigate('/learn/' + lessonId);
}

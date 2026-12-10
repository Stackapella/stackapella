// More singing in units 1 and 2 (Hillel, 2026-12-10: "all three", for everyone, no A/B test; docs/decisions.md): each lesson
// opens by singing (its card's words and recorded voice move onto its first sung step), sings once more, and the hardest
// steps ease (unit 1's challenge slower, with its first three notes first; Hold a note at three, five and six beats). The
// steps are each lesson's `variants["sing2-b"]` in the course (written beside the lesson, as an A/B variant is), and this
// switch picks them for everyone: js/experiments.js lessonFor. Scoring, pass marks and stars don't change.

import { session } from './storage.js';

/** On with the first deploy after the 2026-12-12 launch, the coordinator's to turn on; ?sing2=1 previews it in this tab. */
export const SING2 = false;
const PREVIEW = 'stackapella.sing2';

/** Whether the new steps are what this tab sings (?sing2=1 previews them, ?sing2=0 stops). */
export function sing2On() {
    if (SING2) return true;
    if (typeof location === 'undefined') return false;
    const asked = new URLSearchParams(location.search).get('sing2');
    if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');
    return session.get(PREVIEW) === '1';
}

/** The variant id the course writes these steps under (course/format/experiments.json). */
export const SING2_ID = 'sing2';

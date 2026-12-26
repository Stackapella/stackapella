// A course's own rules (game/effects.js courseRules, course.js paysLessonXp; First steps to belting's "no game pressure"):
// course.json's "game" turns the bonus for notes in a row off for that course only, an absent field means as everywhere, and a
// replay pays no XP only where the course says so.
import { courseRules, setCourseRules } from '/js/game/effects.js';
import { paysLessonXp } from '/js/course.js';
import { assert, test } from './harness.js';

test('course rules: absent fields keep the bonus; the course file turns it off, for its own lessons', () => {
    try {
        setCourseRules();
        assert(courseRules.combo, 'no course: the bonus');
        setCourseRules({ id: 'other' });
        assert(courseRules.combo, 'a course without "game": the bonus');
        setCourseRules({ game: { replayXp: false, combo: false, streak: false, meter: 'plain' } });
        assert(!courseRules.combo, 'Belting: none');
        setCourseRules({ game: {} });
        assert(courseRules.combo, 'the next course: the bonus again');
    } finally {
        setCourseRules();
    }
});

test('course rules: a replay pays XP unless the course says "replayXp": false', () => {
    assert(paysLessonXp(undefined, 0) && paysLessonXp(undefined, 3), 'everywhere else: always');
    assert(paysLessonXp({ replayXp: false }, 0), 'Belting: the first finish pays');
    assert(!paysLessonXp({ replayXp: false }, 2), 'Belting: a replay pays nothing');
    assert(paysLessonXp({ combo: false }, 2), 'other rules leave XP alone');
});

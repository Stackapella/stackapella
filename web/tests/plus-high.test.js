// Plus's course_end place (js/courses.js songCourseEnd; docs/plus-sales-plan.md, section 6): a song course's last lesson,
// sung with stars, nothing after it; never another course's, another lesson, or an unscored end.
import { songCourseEnd } from '/js/courses.js';
import { assert, test } from './harness.js';

const lesson = (id) => ({ id });
const units = [{ id: 'u1', lessons: [lesson('a'), lesson('b')] }, { id: 'u2', lessons: [lesson('c'), lesson('d')] }];
const song = { id: 'song-amazing-grace', units };
const learn = { id: 'harmony', units };

test('songCourseEnd: a song course\'s last lesson, sung with stars', () => {
    assert(songCourseEnd({ course: song, unit: units[1], lesson: units[1].lessons[1] }, { stars: 2 }), 'the last lesson');
    assert(!songCourseEnd({ course: song, unit: units[1], lesson: units[1].lessons[0] }, { stars: 3 }), 'not the last lesson');
    assert(!songCourseEnd({ course: song, unit: units[0], lesson: units[0].lessons[1] }, { stars: 3 }), 'a unit\'s last, not the course\'s');
    assert(!songCourseEnd({ course: learn, unit: units[1], lesson: units[1].lessons[1] }, { stars: 3 }), 'not a song course');
    assert(!songCourseEnd({ course: song, unit: units[1], lesson: units[1].lessons[1] }, { stars: 0 }), 'no stars');
    assert(!songCourseEnd({ course: song, unit: units[1], lesson: units[1].lessons[1] }, { stars: 2 }, { lesson: lesson('e') }), 'something after it');
    assert(!songCourseEnd(null, { stars: 2 }) && !songCourseEnd({ course: song, unit: units[1], lesson: units[1].lessons[1] }, null), 'nothing yet');
});

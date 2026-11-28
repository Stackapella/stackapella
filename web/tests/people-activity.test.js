// Admin > People's activity cell (Hillel, 2026-11-23: "easy to glance/parse"; 2026-11-28: "i cant read the activity
// column"): every count above zero in one fixed order (AI choir, lessons, courses, songs, takes, shares), each the number
// and its word, so a kind sits in the same place on every row; none at zero.
import { activityItems, activityOf } from '/js/admin/people.js';
import { assert, test } from './harness.js';

test('people activity: every count above zero, in the fixed order', () => {
    const items = activityItems({ stats: { choirs: 3, lessonsDone: 57, coursesStarted: 0, songs: 12, takes: 214, shares: 1 } });
    assert(items.map((a) => `${a.key}:${a.n}`).join() === 'choirs:3,lessonsDone:57,songs:12,takes:214,shares:1', JSON.stringify(items));
    const said = activityOf({ stats: { choirs: 3, lessonsDone: 5, coursesStarted: 1, songs: 3, takes: 12, shares: 1 } });
    assert(said === '3 AI choirs · 5 lessons · 1 course · 3 songs · 12 takes · 1 share', said);
});

test('people activity: zeros left out, one alone, nothing yet', () => {
    assert(activityOf({ stats: { choirs: 0, lessonsDone: 1, songs: 0 } }) === '1 lesson', activityOf({ stats: { lessonsDone: 1 } }));
    assert(activityOf({ stats: { songs: 0, lessonsDone: 0 } }) === 'Nothing yet' && !activityItems({ stats: { songs: 0 } }).length, 'all zero');
    assert(activityOf({}) === '' && !activityItems({}).length, 'no stats');
});

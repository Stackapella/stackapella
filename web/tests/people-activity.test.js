// Admin > People's activity cell (Hillel, 2026-11-23: "easy to glance/parse"; 2026-11-28: "i cant read the activity
// column"): every count above zero in one fixed order (AI choir, flights, lessons, courses, songs, takes, shares), each the number
// and its word, so a kind sits in the same place on every row; none at zero.
import { activityItems, activityOf, listPlan, planOf } from '/js/admin/people.js';
import { assert, test } from './harness.js';

test('people activity: every count above zero, in the fixed order', () => {
    const items = activityItems({ stats: { choirs: 3, flights: 9, lessonsDone: 57, coursesStarted: 0, songs: 12, takes: 214, shares: 1 } });
    assert(items.map((a) => `${a.key}:${a.n}`).join() === 'choirs:3,flights:9,lessonsDone:57,songs:12,takes:214,shares:1', JSON.stringify(items));
    const said = activityOf({ stats: { choirs: 3, flights: 1, lessonsDone: 5, coursesStarted: 1, songs: 3, takes: 12, shares: 1 } });
    assert(said === '3 AI choirs · 1 flight · 5 lessons · 1 course · 3 songs · 12 takes · 1 share', said);
});

test('people activity: zeros left out, one alone, nothing yet', () => {
    assert(activityOf({ stats: { choirs: 0, lessonsDone: 1, songs: 0 } }) === '1 lesson', activityOf({ stats: { lessonsDone: 1 } }));
    assert(activityOf({ stats: { songs: 0, lessonsDone: 0 } }) === 'Nothing yet' && !activityItems({ stats: { songs: 0 } }).length, 'all zero');
    assert(activityOf({}) === '' && !activityItems({}).length, 'no stats');
});

// The plan (Hillel saw someone who pays for Plus listed as Free, 2026-12-08): the server's word for it, with the last
// day when it's set to end.
test('people plan: free, Plus, and Plus until its last day', () => {
    const now = new Date('2026-12-08T12:00:00');
    const said = (plan) => listPlan({ plan }, now).replaceAll('\u00a0', ' ');
    assert(said({ plus: false, endsAt: null }) === 'Free', 'free');
    assert(said({ plus: true, endsAt: null }) === 'Plus', 'renewing');
    assert(said({ plus: true, endsAt: '2027-01-08T12:00:00Z' }) === 'Plus until Jan 8', said({ plus: true, endsAt: '2027-01-08T12:00:00Z' }));
    assert(said({ plus: true, endsAt: '2027-12-01T12:00:00Z' }) === 'Plus until Dec 1, 2027', said({ plus: true, endsAt: '2027-12-01T12:00:00Z' }));
});

test('people plan: the page tells a Plus that ends from one that renews, and how it came', () => {
    const said = (plan) => planOf({ plan: { plus: true, source: 'stripe', endsAt: null, renewsAt: null, ...plan } });
    assert(said({ plus: false, source: null }) === 'Free', 'free');
    assert(said({ endsAt: '2027-01-08T12:00:00Z' }) === 'Plus until Jan 8, 2027, through the web (Stripe)', said({ endsAt: '2027-01-08T12:00:00Z' }));
    assert(said({ renewsAt: '2027-01-08T12:00:00Z' }) === 'Plus, through the web (Stripe), renews Jan 8, 2027', said({ renewsAt: '2027-01-08T12:00:00Z' }));
    assert(said({ source: 'coach' }) === 'Plus, through a coach', said({ source: 'coach' }));
});

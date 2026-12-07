// Admin > Recordings (js/admin/recordings.js): the courses in order, the filters, and their address.
import { BEGINNER, courseGroups, filtersFrom, filtersPath, wanted } from '/js/admin/recordings.js';
import { assert, test } from './harness.js';

const clip = (id, courseId, courseTitle, state, more = {}) => ({ id, courseId, courseTitle, state, published: state === 'live' ? {} : null, language: 'any', retired: false, lessons: [{ id: 'l', title: 'L' }], ...more });
const clips = [
    clip('v1', 'vibrato', 'Vibrato', 'live'), clip('v2', 'vibrato', 'Vibrato', 'needs'), clip('b1', 'breath', 'Breath', 'asked'),
    clip('s1', BEGINNER, 'Learn to sing harmony', 'needs', { language: 'en' }), clip('s2', BEGINNER, 'Learn to sing harmony', 'review', { published: {} }),
    clip('x', 'pop', 'Pop', 'needs', { lessons: [] }), clip('y', 'pop', 'Pop', 'needs', { retired: true }),
];
const none = { course: '', language: '' };

test('recordings: what no lesson plays, or left the courses, is not listed', () => {
    assert(wanted(clips).map((c) => c.id).join() === 'v1,v2,b1,s1,s2', wanted(clips).map((c) => c.id).join());
});

test('recordings: the beginner course first, then by name, each saying how far it is', () => {
    const groups = courseGroups(clips, { status: 'all', ...none });
    assert(groups.map((g) => g.id).join() === `${BEGINNER},breath,vibrato`, groups.map((g) => g.id).join());
    assert(groups[0].recorded === 1 && groups[0].count === 2 && groups[2].recorded === 1, 'a live one with a better take to review is still recorded');
});

test('recordings: by status, course and language', () => {
    const ids = (f) => courseGroups(clips, { ...none, ...f }).flatMap((g) => g.clips.map((c) => c.id)).join();
    assert(ids({ status: 'needs' }) === 's1,v2', ids({ status: 'needs' }));
    assert(ids({ status: 'needs', course: 'vibrato' }) === 'v2' && ids({ status: 'all', language: 'en' }) === 's1' && ids({ status: 'review' }) === 's2', 'filters');
});

test('recordings: the filters are in the address, and come back from it', () => {
    assert(filtersPath({ status: 'needs', ...none }) === '/admin/recordings', 'the usual says nothing');
    const path = filtersPath({ status: 'all', course: 'vibrato', language: 'en' });
    assert(path === '/admin/recordings?status=all&course=vibrato&language=en', path);
    const back = filtersFrom(path.split('?')[1]);
    assert(back.status === 'all' && back.course === 'vibrato' && back.language === 'en', JSON.stringify(back));
    assert(filtersFrom('?status=nonsense').status === 'needs', 'an unknown status is the usual');
});

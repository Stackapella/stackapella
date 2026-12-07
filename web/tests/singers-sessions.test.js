// Admin > Singers' recording sessions (js/admin/singers.js), and a clip's language (js/course-clips.js).
import { sessionAsked, sessionState } from '/js/admin/singers.js';
import { clipSpeaks } from '/js/course-clips.js';
import { assert, test } from './harness.js';

const clip = (id, state, say = null, retired = false) => ({ id, state, published: state === 'live' ? {} : null, say, retired });
const session = { id: 's', name: 'S', minutes: 20, clips: ['c', 'a', 'b', 'gone', 'talk'] };
const clips = [clip('a', 'needs'), clip('b', 'live'), clip('c', 'asked'), clip('gone', 'needs', null, true), clip('talk', 'needs', 'Hello')];

test('a session says how far it is, and keeps its order', () => {
    const s = sessionState(session, clips);
    assert(s.count === 4 && s.recorded === 1 && s.waiting === 0, JSON.stringify(s));
    assert(s.open.join() === 'a,talk' && s.all.join() === 'c,a,b,talk', JSON.stringify(s));
});

test('spoken clips wait until the agreement covers speech', () => {
    const s = sessionState(session, clips, false);
    assert(s.count === 4 && s.waiting === 1 && s.open.join() === 'a' && s.all.join() === 'c,a,b', JSON.stringify(s));
});

test('who has a session, and what they have not sent', () => {
    const singers = [{ id: 1, assignments: [{ clipId: 'a', status: 'to_record' }, { clipId: 'b', status: 'guide' }, { clipId: 'z', status: 'to_record' }] }, { id: 2, assignments: [{ clipId: null, status: 'to_record' }] }];
    const [one, ...none] = sessionAsked(session, singers);
    assert(!none.length && one.count === 2 && one.sent === 1 && one.left.length === 1, JSON.stringify(one));
});

test('speech plays only in its own language, singing in any', () => {
    assert(clipSpeaks({ language: 'en' }, 'en') && clipSpeaks({ language: 'es' }, 'es-MX') && clipSpeaks({ language: 'any' }, 'es') && clipSpeaks({}, 'es'), 'plays');
    assert(!clipSpeaks({ language: 'en' }, 'es') && !clipSpeaks({ language: 'es' }, 'en'), 'not over another language');
});

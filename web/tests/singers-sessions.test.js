// Admin > Singers' recording sessions (js/admin/singers.js), and a clip's language (js/course-clips.js).
import { clipMinutes, sessionAsked, sessionState, shareMinutes } from '/js/admin/singers.js';
import { clipSpeaks } from '/js/course-clips.js';
import { assert, test } from './harness.js';

const clip = (id, state, say = null, retired = false) => ({ id, state, published: state === 'live' ? {} : null, say, retired });
const session = { id: 's', name: 'S', minutes: 20, clips: ['c', 'a', 'b', 'gone', 'talk'] };
const clips = [clip('a', 'needs'), clip('b', 'live'), clip('c', 'asked'), clip('gone', 'needs', null, true), clip('talk', 'needs', 'Hello')];

test('a session says how far it is, and keeps its order', () => {
    const s = sessionState(session, clips);
    assert(s.count === 4 && s.recorded === 1, JSON.stringify(s));
    assert(s.open.join() === 'a,talk' && s.all.join() === 'c,a,b,talk', JSON.stringify(s));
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

test('clips take what their sessions say, and the minutes share out exactly', () => {
    const sessions = [{ minutes: 60, clips: Array.from({ length: 20 }, (_, i) => `b${i}`) }, { minutes: 20, clips: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'] }];
    const beginner = sessions[0].clips;
    assert(clipMinutes(beginner, sessions) === 60 && clipMinutes([...beginner, ...sessions[1].clips], sessions) === 80, 'whole sessions');
    assert(clipMinutes(['b0'], sessions) === 3 && clipMinutes(['nowhere'], sessions) === 5, 'one clip');
    for (const [n, minutes] of [[20, 60], [28, 80], [3, 10], [7, 3], [4, 0]]) {
        const shared = shareMinutes(beginner.concat(sessions[1].clips).slice(0, n), minutes);
        assert(shared.length === n && shared.reduce((sum, c) => sum + (c.minutes ?? 0), 0) === minutes && shared.every((c) => c.minutes === null || c.minutes >= 1), `${n} clips, ${minutes} minutes: ${JSON.stringify(shared)}`);
    }
    assert(shareMinutes(['a', 'b'], '').every((c) => c.minutes === null), 'an empty box');
});

// The home's band order (js/home.js): the course first, then what's waiting on you, songs, your
// projects; features not built are left out.
import { askedToRecord, betaWaiting, homeBands, sangThisWeek, saysKey, WEEK } from '/js/home.js';
import { assert, test } from './harness.js';

const order = (state) => homeBands(state).bands.join(' ');

test('home: a first visit gets the course, Your songs (New song), then the library', () => {
    assert(order({}) === 'course projects songs', order({}));
    assert(!homeBands({}).compactCourse, 'the course band is full size');
});

test('home: what waits on you comes second, beta parts before a recent project', () => {
    assert(order({ recentProject: true }) === 'course projects songs', order({ recentProject: true }));
    assert(homeBands({ recentProject: true }).compactCourse, 'compact, so the project is above the fold');
    assert(order({ betaSinger: true, betaWaiting: 2, recentProject: true }) === 'course beta projects songs', 'beta first');
    assert(order({ betaSinger: true, betaWaiting: 0 }) === 'course projects songs beta', 'nothing waiting: the beta band goes last');
    assert(!homeBands({ betaSinger: true }).compactCourse, 'nothing waiting: full size');
});

test('home: the workout and the More chips only when switched on', () => {
    assert(order({ features: { workout: true } }) === 'course workout projects songs', 'workout second');
    assert(order({ recentProject: true, features: { workout: true } }) === 'course projects songs', 'a recent project wins over the workout');
    assert(order({ features: { more: ['sing'] } }) === 'course projects songs more', 'chips last');
    assert(order({ features: { more: [] } }) === 'course projects songs', 'no chips, no band');
});

test('home: this week, and parts waiting', () => {
    const now = Date.parse('2026-10-26T12:00:00Z');
    assert(sangThisWeek([{ recorded: true, updatedAt: now - 3600e3 }], now), 'an hour ago');
    assert(!sangThisWeek([{ recorded: true, updatedAt: now - WEEK - 1 }], now), 'over a week');
    assert(!sangThisWeek([{ recorded: false, updatedAt: now }], now), 'nothing recorded');
    assert(!sangThisWeek([{ recorded: true, course: { lessonId: 'x' }, updatedAt: now }], now), 'a lesson\'s own project');
    assert(betaWaiting([{ status: 'to_record' }, { status: 'retake' }, { status: 'submitted' }, { status: 'to_record', recordable: false }]) === 2, 'two wait');
    assert(betaWaiting(null) === 0, 'not loaded');
});

test('home: what a hired singer was asked for leads, the one to sing again first; never their own choice or a closed part', () => {
    const part = (id, status, more = {}) => ({ id, status, recordable: true, chosen: false, ...more });
    const parts = [part('a', 'to_record'), part('b', 'guide'), part('c', 'retake'), part('d', 'to_record', { chosen: true }), part('e', 'to_record', { recordable: false }), part('f', 'submitted')];
    assert(askedToRecord(parts).map((p) => p.id).join() === 'c,a', askedToRecord(parts).map((p) => p.id).join());
    assert(askedToRecord(null).length === 0, 'not loaded yet');
});

test('home: a row says its key when it is not the song\'s own, or the song is asked for in two keys', () => {
    const own = { template: { id: 'twinkle' }, transpose: 0 };
    const other = { template: { id: 'twinkle' }, transpose: -3 };
    assert(!saysKey(own, [own, { template: { id: 'grace' }, transpose: -3 }]), 'one key, the song\'s own');
    assert(saysKey(other, [other]) && saysKey(own, [own, other]), 'both rows of a song in two keys');
    assert(!saysKey({ clip: {}, template: null }, [other]), 'a clip has no key');
});

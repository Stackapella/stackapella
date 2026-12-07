// Home's one question (js/home-question.js): which one, and when it may ask.
import { FIRST_WEEK, MOST_TRIES, questionDue, questionsFor, readNote, withEnd, withShown } from '/js/home-question.js';
import { fromOldKeys, withNotNow, withSeen } from '/js/asks.js';
import { dayOf } from '/js/course.js';
import { assert, test } from './harness.js';

const DAY = 86400000;
const NOON = new Date(2026, 11, 20, 12).getTime();
const fresh = () => readNote(null);
const ledger = () => fromOldKeys(() => null);
const days = (...back) => Object.fromEntries(back.map((n) => [dayOf(NOON - n * DAY), 240]));
const regular = { days: 30, away: 1, startedAt: NOON - 30 * DAY, practice: days(0, 3, 9) };
const back = { days: 30, away: 9, startedAt: NOON - 30 * DAY, practice: days(9) };
const newcomer = { days: 2, away: 1, startedAt: NOON - 2 * DAY, practice: days(0, 1, 2) };
const due = (note, facts = regular, asks = ledger(), options = {}) => questionDue(note, facts, asks, { now: NOON, ...options });

test('home question: the first that fits, and nothing for anyone else', () => {
    assert(due(fresh()) === 'regular', 'three days of practice, today one of them');
    assert(due(fresh(), back) === 'away', 'back after nine days');
    assert(due(fresh(), { ...regular, away: 7 }) === 'away', 'away comes before regular');
    assert(due(fresh(), { ...regular, away: 6, practice: days(1, 2, 3) }) === null, 'not yet today, six days away');
    assert(due(fresh(), { ...regular, practice: days(0, 3) }) === null, 'two days of practice');
    assert(due(fresh(), { ...regular, practice: { ...days(0, 3), [dayOf(NOON - 9 * DAY)]: 0 } }) === null, 'a day with nothing sung is no practice day');
});

test('home question: nothing in the first week while its question is held, the away one too', () => {
    assert(FIRST_WEEK === false, 'held until after the 2026-12-13 read');
    assert(due(fresh(), newcomer) === null, 'a newcomer back');
    assert(due(fresh(), { ...regular, days: 6 }) === null, 'day 6, whatever was sung');
    assert(due(fresh(), { ...back, startedAt: NOON - 5 * DAY }) === null, 'the course begun five days ago');
    assert(due(fresh(), { ...back, days: 7, startedAt: NOON - 7 * DAY }) === 'away', 'day 7: past it');
    const on = { firstWeek: true };
    assert(due(fresh(), newcomer, ledger(), on) === 'firstWeek', 'switched on');
    assert(due(fresh(), { ...newcomer, days: 0 }, ledger(), on) === null, 'never on the first day');
    assert(questionsFor({ ...regular, days: 0 }, { now: NOON, firstWeek: true }).length === 0, 'the first day on any account');
    assert(questionsFor({ startedAt: NOON, practice: days(0) }, { now: NOON, firstWeek: true }).length === 0, 'the first day known only by the course');
});

test('home question: it waits for the other asks, whose Not nows its own never counts with', () => {
    assert(due(fresh(), regular, withSeen('install', ledger(), NOON - 3600000)) === null, 'install had today');
    assert(due(fresh(), regular, withSeen('install', ledger(), NOON - DAY)) === 'regular', 'yesterday is no matter');
    assert(due(fresh(), regular, withNotNow('remind', ledger(), NOON - 13 * DAY)) === null, 'a Not now 13 days ago');
    assert(due(fresh(), regular, withNotNow('remind', ledger(), NOON - 14 * DAY)) === 'regular', '14 days on');
    assert(due(fresh(), regular, withSeen('home_question', ledger(), NOON - 3600000)) === 'regular', 'its own day');
});

test('home question: left unanswered it stays that day, then waits a week, three tries in all', () => {
    let note = withShown(fresh(), 'regular', NOON);
    assert(withShown(note, 'regular', NOON + 60000) === note, 'the same day is one try');
    assert(questionDue(note, { ...regular, away: 0, practice: {} }, ledger(), { now: NOON + 3600000 }) === 'regular', 'all day, as it was');
    assert(due(withShown(fresh(), 'regular', NOON - 6 * DAY)) === null, 'six days on');
    assert(due(withShown(fresh(), 'regular', NOON - 7 * DAY)) === 'regular', 'a week on');
    note = [200, 190, 100].reduce((n, ago) => withShown(n, 'regular', NOON - ago * DAY), fresh());
    assert(note.tries === MOST_TRIES, `${note.tries} tries`);
    assert(due({ ...note, at: NOON - 89 * DAY }) === null, '89 days after the third');
    assert(due({ ...note, at: NOON - 90 * DAY }) === 'regular', '90 days after it');
    assert(withShown(note, 'regular', NOON).tries === 1, 'and the tries start again');
});

test('home question: a Not now or an answer rests it 90 days, then only a question not answered', () => {
    const put = withEnd(fresh(), 'regular', { now: NOON });
    assert(due(put) === null, 'not again today');
    assert(due(withEnd(fresh(), 'regular', { now: NOON - 89 * DAY })) === null, '89 days on');
    assert(due(withEnd(fresh(), 'regular', { now: NOON - 90 * DAY })) === 'regular', 'put off: asked again');
    const answered = withEnd(fresh(), 'regular', { now: NOON - 90 * DAY, sent: true });
    assert(due(answered) === null, 'answered: never that one again');
    assert(due(answered, { ...regular, away: 9 }) === 'away', 'another one, yes');
    const both = withEnd(withEnd(fresh(), 'away', { now: NOON - 200 * DAY, sent: true }), 'regular', { now: NOON - 95 * DAY, sent: true });
    assert(both.answered.join() === 'away,regular' && due(both, { ...regular, away: 9 }) === null, 'both answered');
});

test('home question: an unreadable note is as new', () => {
    assert(due(readNote('{oops')) === 'regular' && due(readNote('[]')) === 'regular' && due(readNote('{"key":"x","at":"y","answered":"z"}')) === 'regular', 'asked');
});

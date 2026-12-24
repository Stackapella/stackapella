// Admin > Flights (js/admin/flights.js): a share only of what it's truly part of and only with enough of them, where most
// stop, the doors and cards sorted, a count nothing has reached never a 0, and a chart with no earlier period says none.
import { cardRows, counted, doorRows, shareOf, wayThrough } from '/js/admin/flights.js';
import { hourSeries } from '/js/admin/growth-chart.js';
import { assert, test } from './harness.js';

const c = (n, since = '2026-12-23') => ({ n, since });
const none = { n: null, since: null };

test('flights: counts add up from the latest of their days, and one nothing has reached is null, never 0', () => {
    assert(counted({ a: c(3), b: c(4, '2026-12-24') }, ['a', 'b']).n === 7, 'added');
    assert(counted({ a: c(3), b: c(4, '2026-12-24') }, ['a', 'b']).since === '2026-12-24', 'the latest day');
    assert(counted({ a: c(3), b: none }, ['a', 'b']).n === 3, 'the one there is');
    assert(counted({ a: none }, ['a']).n === null && counted({}, ['a']).n === null, 'not counted yet');
    assert(counted({ a: c(0) }, ['a']).n === 0, 'counted, and nobody did it');
});

test('flights: a share needs enough of them, and never says more than all', () => {
    assert(shareOf(15, 30, 30) === 0.5, 'enough');
    assert(shareOf(15, 29, 30) === null, 'too few');
    assert(shareOf(31, 30, 30) === null, 'not a part of it');
    assert(shareOf(null, 30, 30) === null && shareOf(3, null, 30) === null, 'not counted');
});

test('flights: the way through marks where most stop, only between steps that are part of one another', () => {
    const counts = { flight_open: c(100), flight_mic: c(80), kite_start: c(150), kite_end: c(60), kite_share: c(200), flight_link: c(5), flight_video: c(4), flight_sign_up: none };
    const rows = wayThrough({ counts, floor: 30 });
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    assert(by.mic.portion === 0.8 && by.mic.stops === 20 && !by.mic.worst, 'the mic');
    assert(by.ended.portion === 0.4 && by.ended.stops === 90 && by.ended.worst, 'the flight, where most stop');
    assert(by.started.portion === null && by.share.portion === null && by.made.portion === null, 'the rest are numbers only');
    assert(by.made.n === 9 && by.signUp.n === null, 'links and videos together; an account not counted yet');
    assert(Math.max(...rows.map((r) => r.width)) === 100 && by.signUp.width === 0, 'the bars');
    assert(wayThrough({ counts: { flight_open: c(20), flight_mic: c(5) }, floor: 30 }).every((r) => !r.worst && r.portion === null), 'too few to say');
    assert(wayThrough({ counts: { flight_open: c(50), flight_mic: c(20), kite_start: c(12), kite_end: c(3) }, floor: 30 }).every((r) => !r.worst), 'enough of one alone is no comparison');
});

test('flights: the doors by how often they opened, our cards by their taps, and none before they are counted', () => {
    const counts = { 'flight_from:card': c(40), 'flight_flew:card': c(20), 'flight_from:shared': c(90), 'flight_flew:shared': c(30), home_fly_shown: c(300), home_fly_tap: c(9), sheet_fly_tap: c(12), 'fly_pitch_shown:tool': c(50), 'fly_pitch_tap:tool': c(0) };
    assert(doorRows({ counts, floor: 30 }).map((d) => d.id).join() === 'shared,card', 'most opened first');
    assert(doorRows({ counts, floor: 30 })[1].portion === 0.5, 'half flew');
    assert(doorRows({ counts: {}, floor: 30 }).length === 0, 'not counted yet');
    const cards = cardRows({ counts, floor: 30 });
    assert(cards.map((k) => k.id).join() === 'sheet_fly_tap,home_fly_tap,fly_pitch_tap:tool', cards.map((k) => k.id).join());
    assert(cards[0].shown === null && cards[0].portion === null && cards[1].portion === 0.03 && cards[2].portion === 0, 'a sheet counts only its tap');
});

test('flights: an hour chart with no day before it draws and says none', () => {
    const chart = (previous, previousTotal) => ({ now: { slot: 1, fraction: 0.5 }, metrics: { flights: { now: [2, 3], previous, previousTotal } } });
    assert(hourSeries(chart([null, null], null), 'flights').before.length === 0 && hourSeries(chart([null, null], null), 'flights').noBefore, 'none');
    assert(hourSeries(chart([1, 4], 5), 'flights').before.at(-1)[1] === 5 && !hourSeries(chart([1, 4], 5), 'flights').noBefore, 'the day before');
});

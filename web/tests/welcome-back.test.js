// Our host's welcome back on Home (js/welcome-back.js): which line a visit gets, if any.
import { BACK, LONG_AWAY, WELCOME_BACK, backLine } from '/js/welcome-back.js';
import { assert, test } from './harness.js';

const name = (slot) => slot && slot.split('.').pop();

test('welcome back: none the same day, back-1 and back-2 in turn, back-3 after a week, and switched off', () => {
    assert(backLine(0, null) === null && backLine(undefined, null) === null, 'the same day, or no gap known: none');
    assert(name(backLine(1, null)) === 'back-1', 'the first one');
    assert(name(backLine(2, '1')) === 'back-2' && name(backLine(3, '2')) === 'back-1', 'in turn');
    assert(name(backLine(LONG_AWAY - 1, '2')) === 'back-1', 'six days: still in turn');
    assert(name(backLine(LONG_AWAY, '1')) === 'back-3' && name(backLine(40, null)) === 'back-3', 'a week or more');
    assert(BACK.length === 3 && WELCOME_BACK === true, 'on since her takes were accepted (2026-12-14)');
});

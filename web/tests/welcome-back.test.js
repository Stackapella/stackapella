// Our host's welcome back on Home (js/welcome-back.js): which line a visit gets, if any.
import { BACK, LONG_AWAY, WELCOME_BACK, backLine, loadWelcomeBack, welcomeBackRow } from '/js/welcome-back.js';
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

test("welcome back: its code comes with Home for a tab back after a day, never on a first visit or the same day", async () => {
    let asked = 0;
    const load = async () => {
        asked += 1;
        return { WelcomeBack: { name: 'Row' } };
    };
    await loadWelcomeBack({ away: 0, load });
    assert(asked === 0 && welcomeBackRow() === null, 'loaded with nobody back');
    await Promise.all([loadWelcomeBack({ away: 1, load }), loadWelcomeBack({ away: 1, load })]);
    assert(asked === 1, `asked for ${asked} times`);
    assert(welcomeBackRow()?.name === 'Row', "not there once Home's load is done");
});

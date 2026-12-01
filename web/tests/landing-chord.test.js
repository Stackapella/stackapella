// The landing's chord on lesson 1's card (js/public/landing-chord.js): which chord of the song it plays, and when each
// voice sounds, as pure functions. The page itself is tests/flows/landing_page.py.
import { assert, test } from './harness.js';
import { chordPlan, heldChord } from '/js/public/landing-chord.js';

const assertEq = (actual, expected) => assert(JSON.stringify(actual) === JSON.stringify(expected), `${JSON.stringify(actual)} should be ${JSON.stringify(expected)}`);
const part = (key, notes) => ({ key, notes: notes.map(([beat, length]) => ({ beat, length, pitch: 60 })) });

test('landing chord: the longest moment the top three parts hold together, from the same beat, the bass left out', () => {
    // Amazing Grace's opening line, its shape: "grace," (beat 4, two beats) and "me." (beat 19, four beats).
    const parts = [
        part('soprano', [[0, 1], [1, 2], [3, 0.5], [3.5, 0.5], [4, 2], [19, 4]]),
        part('alto', [[1, 2], [3, 1], [4, 2], [19, 4]]),
        part('tenor', [[1, 2], [3, 1], [4, 2], [19, 4]]),
        part('bass', [[1, 3], [19, 3]]),
    ];
    assertEq(heldChord(parts), { from: 19, beats: 4, keys: ['soprano', 'alto', 'tenor'] });
});

test('landing chord: the shortest of the three notes is the chord, and the earliest of equal ones wins', () => {
    const parts = [part('s', [[0, 3], [6, 3]]), part('a', [[0, 2], [6, 2]]), part('t', [[0, 4], [6, 2]])];
    assertEq(heldChord(parts), { from: 0, beats: 2, keys: ['s', 'a', 't'] });
});

test('landing chord: no chord without three parts, nor where they never start a long note together', () => {
    assertEq(heldChord([part('s', [[0, 4]]), part('a', [[0, 4]])]), null);
    assertEq(heldChord([part('s', [[0, 4]]), part('a', [[1, 4]]), part('t', [[0, 4]])]), null);
    assertEq(heldChord([part('s', [[0, 1]]), part('a', [[0, 1]]), part('t', [[0, 1]])]), null);
    assertEq(heldChord(undefined), null);
});

test('landing chord: the middle voice alone first, then all three after a short gap, each play the chord and its edges', () => {
    const plan = chordPlan(['s', 'a', 't'], 3);
    assertEq(plan.plays.map((p) => p.keys), [['a'], ['s', 'a', 't']]);
    assert(plan.plays[0].at === 0 && plan.plays[1].at > plan.one, `the chord starts after the voice alone ends: ${JSON.stringify(plan)}`);
    assert(plan.one > 3 && plan.one < 3.5, `a play is the chord with a little before and after: ${plan.one}`);
    assert(Math.abs(plan.end - (plan.plays[1].at + plan.one)) < 1e-9, 'it ends when the chord does');
});

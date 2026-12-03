// Home v2's Explore in groups (components/home-explore.js exploreGroups; home-v2-spec.md section 5): the five people.
import { exploreGroups, exploreKeys } from '/js/components/home-explore.js';
import { assert, test } from './harness.js';

const show = (layout) => (layout.flat ? `flat:${layout.flat.join()}` : layout.groups.map((g) => `${g.key}:${g.tiles.join('+')}`).join(' '));
const base = { ai: true, play: false, adult: true, lend: true, groups: false, requests: true, gifts: false, december: false, test: true };

test('explore groups: an adult with AI on gets Practice, Sing and share (AI choir, Be the voice) and Lead', () => {
    assert(show(exploreGroups(base)) === 'practice:warmups+tools share:ai_choir+be_voice lead:lead_choir', show(exploreGroups(base)));
});

test('explore groups: AI off drops the AI choir and Be the voice (/voices is off without AI), the list fills Sing and share', () => {
    assert(show(exploreGroups({ ...base, ai: false })) === 'practice:warmups+tools share:requests+history lead:lead_choir', show(exploreGroups({ ...base, ai: false })));
});

test('explore groups: a director (in a group) gets Also try, the next two, in Lead\'s place', () => {
    const director = exploreGroups({ ...base, groups: true, play: true });
    assert(show(director) === 'practice:warmups+tools share:ai_choir+be_voice also:requests+play_along', show(director));
});

test('explore groups: under 18, no Be the voice or Lead; Also try when two more fit, else the two groups at halves', () => {
    const young = exploreGroups({ ...base, adult: false, play: true });
    assert(show(young) === 'practice:warmups+tools share:ai_choir+requests also:play_along+history', show(young));
    const fewer = exploreGroups({ ...base, adult: false });
    assert(show(fewer) === 'practice:warmups+tools share:ai_choir+requests', show(fewer));
    const off = exploreGroups({ ...base, adult: false, ai: false });
    assert(show(off) === 'practice:warmups+tools share:requests+history', show(off));
});

test('explore groups: Sing and share short of two is one row of three, no headings', () => {
    const lone = exploreGroups({ ...base, ai: false, requests: false });
    assert(show(lone) === 'flat:warmups,history,lead_choir', show(lone)); // history kept: Free tools gives way to Lead
    assert(show(exploreGroups({ ...base, ai: false, requests: false, adult: false })) === 'flat:warmups,tools,history');
    assert(exploreKeys(lone).length === 3, 'three tiles');
});

test('explore groups: every column is whole (two tiles, or Lead\'s one tall tile), whatever is off', () => {
    for (const ai of [true, false]) for (const adult of [true, false]) for (const groups of [true, false]) for (const requests of [true, false]) {
        const layout = exploreGroups({ ...base, ai, adult, groups, requests });
        const facts = JSON.stringify({ ai, adult, groups, requests });
        if (layout.flat) assert(layout.flat.length >= 2 && layout.flat.every(Boolean), `${facts}: ${show(layout)}`);
        else assert(layout.groups.every((g) => (g.tall ? g.tiles.length === 1 : g.tiles.length === 2)) && layout.groups.length >= 2, `${facts}: ${show(layout)}`);
    }
});

test('explore groups: Your voice history only while the singing test is open; none left for Sing and share is Practice and Lead', () => {
    const noTest = exploreGroups({ ...base, ai: false, requests: false, test: false });
    assert(show(noTest) === 'flat:warmups,tools,lead_choir', show(noTest));
    assert(show(exploreGroups({ ...base, ai: false, requests: false, test: false, adult: false })) === 'flat:warmups,tools');
    assert(!exploreKeys(exploreGroups({ ...base, test: false })).includes('history'), 'history without the test');
});


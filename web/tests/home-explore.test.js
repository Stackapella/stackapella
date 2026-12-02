// Home's Explore (components/home-explore.js; the redesign, 2026-12-02): the fixed tiles that fit, then the reserve until
// the rows of three are full, Free tools always last.
import { exploreTiles } from '/js/components/home-explore.js';
import { assert, test } from './harness.js';

const base = { test: true, ai: true, play: false, adult: true, lend: true, groups: false, requests: true, gifts: false, december: false };

test('explore: everything on fills two full rows, Free tools last', () => {
    const tiles = exploreTiles(base);
    assert(tiles.join() === 'test,ai_choir,warmups,be_voice,lead_choir,tools', tiles.join());
});

test('explore: a hidden tile is replaced from the reserve in order, so the rows stay full', () => {
    // AI off hides the AI choir and Be the voice: Song requests and Your voice history slot in (Play along off).
    assert(exploreTiles({ ...base, ai: false }).join() === 'test,warmups,lead_choir,requests,history,tools', exploreTiles({ ...base, ai: false }).join());
    // A director (in a group): no Lead a choir; Play along on takes its place first.
    assert(exploreTiles({ ...base, groups: true, play: true }).join() === 'test,ai_choir,warmups,be_voice,play_along,tools', exploreTiles({ ...base, groups: true, play: true }).join());
    // A minor: no Be the voice, no Lead a choir.
    const young = exploreTiles({ ...base, adult: false });
    assert(young.length % 3 === 0 && !young.includes('be_voice') && !young.includes('lead_choir') && young.at(-1) === 'tools', young.join());
    // December with gifts: Send a carol is in the reserve, after Song requests.
    const december = exploreTiles({ ...base, ai: false, gifts: true, december: true });
    assert(december.join() === 'test,warmups,lead_choir,requests,gift,tools', december.join());
});

test('explore: every list is whole rows of three, whatever is off, Free tools last when it shows', () => {
    for (const requests of [true, false]) for (const test of [true, false]) for (const ai of [true, false]) for (const adult of [true, false]) for (const groups of [true, false]) {
        const tiles = exploreTiles({ ...base, requests, test, ai, adult, groups });
        const facts = JSON.stringify({ requests, test, ai, adult, groups });
        assert(tiles.length % 3 === 0 && tiles.length > 0 && new Set(tiles).size === tiles.length, `${facts}: ${tiles.join()}`);
        assert(!tiles.includes('tools') || tiles.at(-1) === 'tools', `${facts}: Free tools not last: ${tiles.join()}`);
    }
    // Three that fit and no Song requests: the three alone, Free tools dropped rather than a row left part full.
    assert(exploreTiles({ ...base, requests: false, ai: false }).join() === 'test,warmups,lead_choir', exploreTiles({ ...base, requests: false, ai: false }).join());
});

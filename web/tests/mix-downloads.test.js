// Mix downloads (docs/plus-sales-plan.md 7.4, Hillel 2026-11-28): a song's mix as MP3 or WAV, the first 3 songs free per
// account (auth.config `mixes` { used, limit, projects }, limit null with Plus), then Plus; the same song again stays free.
// Stems stay Plus; a library song's learning tracks keep their own rule (trackAccess).
import { account } from '/js/stores/account.js';
import { exportNeedsPlus, mixAccess } from '/js/stores/plan.js';
import { assert, test } from './harness.js';

test('mix downloads: a guest exports uncounted, a member has 3 songs free, then the Plus sheet', () => {
    const before = account.me;
    const mixes = (used, projects = []) => ({ used, limit: 3, projects });
    try {
        account.me = null;
        assert(mixAccess('p1', mixes(3, ['a', 'b', 'c'])) === 'owned', 'a guest: as always');
        account.me = { plan: 'free' };
        assert(mixAccess('p1', mixes(0)) === 'claim', 'the first song');
        assert(mixAccess('p3', mixes(2, ['p1', 'p2'])) === 'claim', 'the third song');
        assert(mixAccess('p4', mixes(3, ['p1', 'p2', 'p3'])) === 'locked', 'a fourth song');
        assert(mixAccess('p2', mixes(3, ['p1', 'p2', 'p3'])) === 'owned', 'one of the 3 again');
        assert(mixAccess('ABC', mixes(3, ['abc', 'p2', 'p3'])) === 'owned', 'the id the server lowercased');
        assert(mixAccess('p1', null) === 'owned', 'no count from the server: as before');
        assert(mixAccess('p4', { used: 5, limit: null, projects: [] }) === 'owned', 'no limit');
        account.me = { plan: 'plus' };
        assert(mixAccess('p4', mixes(3, ['p1', 'p2', 'p3'])) === 'owned', 'Plus');
    } finally {
        account.me = before;
    }
});

test('mix downloads: MP3 is no longer Plus on its own; stems are', () => {
    const before = account.me;
    try {
        account.me = { plan: 'free' };
        assert(!exportNeedsPlus('mp3') && !exportNeedsPlus('wav'), 'MP3 and WAV alike');
        assert(exportNeedsPlus('stems'), 'every part on its own');
        account.me = { plan: 'plus' };
        assert(!exportNeedsPlus('stems'), 'Plus');
    } finally {
        account.me = before;
    }
});

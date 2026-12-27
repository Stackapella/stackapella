// A flight of Fly the Song as a video (Hillel, 2026-12-23): an account's first one free (auth.config `flightVideo` { take, limit },
// limit null with Plus), then Plus; the flight it was made of stays free to make again.
import { account } from '/js/stores/account.js';
import { flightVideoAccess } from '/js/stores/plan.js';
import { assert, test } from './harness.js';

test('flight videos: the first is free, the same flight again too, another asks for Plus', () => {
    const before = account.me;
    try {
        account.me = { plan: 'free' };
        assert(flightVideoAccess('t1', { take: null, limit: 1 }) === 'free', 'the free one, unused');
        assert(flightVideoAccess('T1', { take: 't1', limit: 1 }) === 'owned', 'that flight again, by the id the server lowercased');
        assert(flightVideoAccess('t2', { take: 't1', limit: 1 }) === 'locked', 'another flight');
        assert(flightVideoAccess('t2', { take: 't1', limit: null }) === 'owned', 'no limit');
        assert(flightVideoAccess('t1', null) === 'locked', 'a server that says nothing of it: Plus, as before');
        account.me = { plan: 'plus' };
        assert(flightVideoAccess('t2', { take: 't1', limit: 1 }) === 'owned', 'Plus');
        account.me = null;
        assert(flightVideoAccess('t1', { take: null, limit: 1 }) === 'free' && flightVideoAccess('t2', { take: 't1', limit: 1 }) === 'locked', 'a guest: the same one free');
    } finally {
        account.me = before;
    }
});

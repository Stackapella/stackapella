// Parts on your own songs: 2 free, unlimited with Plus (docs/plus-value-plan.md, feature 1; auth.config partLimit, the
// part_limit switch). The app's copy of takes.create's rule: the Plus sheet before a third part's first take, never on a
// retake, a part made before the switch day, Plus, a library song, a lesson's song, a friend's song or a choir's song.
import { account } from '/js/stores/account.js';
import { mine } from '/js/stores/templates.js';
import { ownSong, partLimitReached } from '/js/stores/plan.js';
import { assert, test } from './harness.js';

const RULE = { limit: 2, since: '2026-12-21', choirSongs: [] };
const NOW = Date.parse('2026-12-22T10:00:00Z');
const part = (id, recorded, createdAt = NOW) => ({ id, frames: recorded ? 48000 : 0, createdAt });

test('part limit: a free own song takes two parts, then the third asks for Plus', () => {
    const before = account.me;
    try {
        account.me = { plan: 'free' };
        const song = { id: 's1', template: null };
        assert(partLimitReached(song, [part('a', true)], null, RULE) === null, 'the second part is free');
        const two = [part('a', true), part('b', true)];
        const reached = partLimitReached(song, two, null, RULE);
        assert(reached?.limit === 2 && reached.used === 2, 'a new third part: the sheet, with the numbers');
        assert(partLimitReached(song, [...two, part('c', false)], 'c', RULE)?.used === 2, 'Record on an empty third part');
        assert(partLimitReached(song, two, 'a', RULE) === null, 'a retake');
        assert(partLimitReached(song, [...two, part('c', false, Date.parse('2026-12-01T10:00:00Z'))], 'c', RULE) === null, 'a part made before the day');
        const four = [...two, part('c', true), part('d', true)];
        assert(partLimitReached(song, four, null, RULE)?.used === 4, 'a song with more from before: a new one asks');
        assert(partLimitReached(song, two, null, null) === null, 'the switch off');
        assert(partLimitReached(song, two, null, { ...RULE, limit: null }) === null, 'no limit (Plus, as the server says)');
        account.me = { plan: 'plus' };
        assert(partLimitReached(song, four, null, RULE) === null, 'Plus');
        account.me = null;
        assert(partLimitReached(song, two, null, RULE)?.used === 2, "a guest: the free plan's, as the account will be");
    } finally {
        account.me = before;
    }
});

test('part limit: only songs of your own count', () => {
    const before = { me: account.me, list: mine.list, drafts: mine.drafts };
    try {
        account.me = { plan: 'free' };
        mine.list = [{ id: 'my-arrangement' }, { id: 'given-song', given: true }];
        mine.drafts = [];
        const two = [part('a', true), part('b', true)];
        assert(ownSong({ template: null }, []), 'a blank song');
        assert(ownSong({ template: { id: 'my-arrangement' } }, []), 'their own arrangement');
        assert(!ownSong({ template: { id: 'amazing-grace' } }, []), 'a library song');
        assert(!ownSong({ template: { id: 'someone-elses' } }, []), "someone else's arrangement");
        assert(!ownSong({ template: { id: 'given-song' } }, []), 'a song we gave them');
        assert(!ownSong({ template: { id: 'my-arrangement' } }, ['my-arrangement']), "a choir plan's song");
        assert(!ownSong({ template: null, fromLesson: 'harmony-1-finale' }, []), 'a song kept from a course');
        assert(!ownSong({ template: null, shared: { owner: { name: 'Sam' } } }, []), "a friend's song they joined");
        assert(!ownSong({ template: null, beta: true }, []) && !ownSong({ template: null, course: true }, []), 'a guide or a course');
        assert(partLimitReached({ template: { id: 'amazing-grace' } }, two, null, RULE) === null, 'a library song is never limited');
        assert(partLimitReached({ template: { id: 'my-arrangement' } }, two, null, { ...RULE, choirSongs: ['my-arrangement'] }) === null, "the choir's song, from the rule");
    } finally {
        account.me = before.me;
        mine.list = before.list;
        mine.drafts = before.drafts;
    }
});

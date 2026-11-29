// Home's Carol season pick (docs/retention-plan.md, idea 5): which song has news, and that only one in range is picked.
import { newsPick, songNews } from '/js/song-news.js';
import { assert, test } from './harness.js';

const now = new Date('2026-12-01T12:00:00Z');
const carol = { id: 'silent-night', openedAt: '2026-01-01T00:00:00Z', season: { key: 'carols', until: '2026-12-26' } };
const fresh = { id: 'fresh', openedAt: '2026-11-30T09:00:00Z', season: null };
const old = { id: 'old', openedAt: '2026-01-01T00:00:00Z', season: null };

test('song news: in season until its last day, and a newly opened song is no longer news', () => {
    assert(songNews(carol, now)?.kind === 'season', 'a carol in December');
    assert(songNews(carol, new Date('2026-12-26T20:00:00'))?.kind === 'season', 'all of the 26th');
    assert(songNews(carol, new Date('2026-12-27T09:00:00')) === null, 'not after the season');
    assert(songNews(fresh, now) === null, 'the New tag is gone (2026-11-29)');
    assert(songNews(old, now) === null && songNews({ id: 'bundled' }, now) === null, 'old, or carried by the app');
});

test('song news: the first in Home order in season that fits, and only one', () => {
    const items = [old, fresh, carol].map((tpl) => ({ tpl }));
    const pick = newsPick(items, { fits: () => true, now });
    assert(pick?.item.tpl.id === 'silent-night' && pick.kind === 'season', JSON.stringify(pick));
    assert(newsPick(items, { fits: (tpl) => tpl.id !== 'silent-night', now }) === null, 'out of range is passed over');
    assert(newsPick(items, { fits: () => false, now }) === null, 'nothing that fits: no tag');
});

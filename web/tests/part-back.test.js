// Welcome back on a part page (js/public/part-back.js, behind part_welcome_back): a part opened again on a later local day
// is welcomed once that day; a first visit, the same day, another part, the chord page or blocked storage never are, and
// a part page in Spanish is the same part as its English one.
import { partBack, partOf } from '/js/public/part-back.js';
import { local } from '/js/storage.js';
import { assert, test } from './harness.js';

const KEY = 'stackapella.site.parts';
const at = (day, time = '12:00') => Date.parse(`${day}T${time}:00`); // the device's own clock

async function kept(run) {
    const had = local.get(KEY);
    try {
        local.remove(KEY);
        await run();
    } finally {
        if (had === null) local.remove(KEY);
        else local.set(KEY, had);
    }
}

test('part back: which part a page is, in any language, and never the chord page', () => {
    assert(partOf('/songs/amazing-grace/alto') === 'amazing-grace/alto', 'an English part page');
    assert(partOf('/es/songs/amazing-grace/alto') === 'amazing-grace/alto', 'its Spanish page is the same part');
    assert(partOf('/songs/amazing-grace') === null && partOf('/songs/amazing-grace/chords') === null && partOf('/') === null, 'no other page');
});

test('part back: welcomed once on a later day, never the first time or the same day', async () => {
    await kept(() => {
        assert(partBack('/songs/amazing-grace/alto', at('2026-12-01', '09:00')) === false, 'the first visit: nothing');
        assert(partBack('/songs/amazing-grace/alto', at('2026-12-01', '21:00')) === false, 'again the same day: nothing');
        assert(partBack('/songs/amazing-grace/tenor', at('2026-12-02')) === false, 'another part, first time: nothing');
        assert(partBack('/es/songs/amazing-grace/alto', at('2026-12-03', '08:00')) === true, 'two days later, in Spanish: welcomed');
        assert(partBack('/songs/amazing-grace/alto', at('2026-12-03', '18:00')) === false, 'once that day');
        assert(partBack('/songs/amazing-grace/alto', at('2026-12-10')) === true, 'a week on: welcomed again');
        assert(partBack('/songs/amazing-grace', at('2026-12-11')) === false, 'the song page itself: nothing');
    });
});

test('part back: only the last 40 parts are kept, and unreadable or blocked storage welcomes nobody', async () => {
    await kept(() => {
        for (let i = 0; i < 45; i++) partBack(`/songs/song-${i}/alto`, at('2026-12-01'));
        const parts = Object.keys(JSON.parse(local.get(KEY)));
        assert(parts.length === 40 && !parts.includes('song-0/alto') && parts.includes('song-44/alto'), `the newest 40 kept (${parts.length})`);
        local.set(KEY, 'not json');
        assert(partBack('/songs/song-44/alto', at('2026-12-02')) === false, 'unreadable: started again, nothing to welcome');
    });
    const setItem = Storage.prototype.setItem;
    await kept(() => {
        Storage.prototype.setItem = () => {
            throw new Error('blocked');
        };
        try {
            assert(partBack('/songs/amazing-grace/alto', at('2026-12-01')) === false, 'nothing kept');
            assert(partBack('/songs/amazing-grace/alto', at('2026-12-02')) === false, 'so nothing to come back to');
        } finally {
            Storage.prototype.setItem = setItem;
        }
    });
});

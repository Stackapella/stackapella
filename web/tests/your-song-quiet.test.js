// With your first song on (js/your-song-on.js), what it replaces goes quiet (docs/first-song-plan.md, "What the launch replaces"),
// and nothing changes with it off.
import { offerAllowed } from '/js/harmony-line.js';
import { session } from '/js/storage.js';
import { weekSongAskDue } from '/js/week-song.js';
import { yourSongOn } from '/js/your-song-on.js';
import { assert, test } from './harness.js';

const KEY = 'stackapella.yourSong';

test('first song: the week song\'s ask and the first harmony line go quiet with it, and only with it', () => {
    const due = () => [weekSongAskDue({ days: 2, picked: false, asked: false, allowed: true }), offerAllowed('home')].join();
    const before = session.get(KEY);
    try {
        session.set(KEY, '');
        assert(!yourSongOn() && due() === 'true,true', `off: ${due()}`);
        session.set(KEY, '1');
        assert(yourSongOn() && due() === 'false,false', `on: ${due()}`);
    } finally {
        session.set(KEY, before ?? '');
    }
});

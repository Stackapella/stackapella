// With your first song on (js/your-song-on.js), what it replaces goes quiet (docs/first-song-plan.md, "What the launch replaces"),
// and nothing changes with it off.
import { offerAllowed } from '/js/harmony-line.js';
import { session } from '/js/storage.js';
import { weekSongAskDue } from '/js/week-song.js';
import { YOUR_SONG, yourSongOn } from '/js/your-song-on.js';
import { assert, test } from './harness.js';

const KEY = 'stackapella.yourSong';

test('first song: the week song\'s ask and the first harmony line go quiet with it, and only with it', () => {
    const due = (quiet) => [weekSongAskDue({ days: 2, picked: false, asked: false, allowed: true, quiet }), offerAllowed('home', { quiet })].join();
    assert(due(false) === 'true,true', `off: ${due(false)}`);
    assert(due(true) === 'false,false', `on: ${due(true)}`);
    // Each follows the switch (on since the 2026-12-12 launch; before, ?yoursong=1's preview in a tab).
    const before = session.get(KEY);
    try {
        for (const preview of ['', '1']) {
            session.set(KEY, preview);
            assert(due(undefined) === due(yourSongOn()), `as the switch is (${yourSongOn()}): ${due(undefined)}`);
        }
        session.set(KEY, '');
        assert(yourSongOn() === YOUR_SONG, 'the switch, unpreviewed');
    } finally {
        session.set(KEY, before ?? '');
    }
});

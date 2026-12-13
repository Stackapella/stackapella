// One song for the week (js/week-song.js, components/week-song.js; retention item 4): asked once on a return in days 1 to
// 6, three songs in range with the season's first, kept for seven days, the next phrase moving on, then the whole song.
import { askAllowed, readLedger } from '/js/ask-ledger.js';
import { pickWeekSong, weekSong, weekSongAskDue, weekSongNotNow, weekSongNow, weekSongSung, weekSongTotal, weekSongWhole } from '/js/week-song.js';
import { weekSongChoices } from '/js/components/week-song.js';
import { local } from '/js/storage.js';
import { assert, test } from './harness.js';

const clear = () => ['stackapella.weekSong', 'stackapella.weekSongAsked'].forEach((k) => local.remove(k));
const part = (key, low, high) => ({ key, name: key[0].toUpperCase() + key.slice(1), range: { low, high } });

test('week song: asked once, on a return in days 1 to 6, never on day one or after a pick or Not now', () => {
    clear();
    const free = { allowed: true, quiet: false }; // as with the first song off (js/your-song-on.js): with it on, never
    assert(!weekSongAskDue({ days: 0, ...free }) && weekSongAskDue({ days: 1, ...free }) && weekSongAskDue({ days: 6, ...free }) && !weekSongAskDue({ days: 7, ...free }), 'days 1 to 6');
    // The ask ledger's day taken by another ask (install, reminders, an account): it waits for another day.
    assert(!weekSongAskDue({ days: 2, allowed: false, quiet: false }), 'the day already had its ask');
    assert(!weekSongAskDue({ days: 2, quiet: false, allowed: askAllowed('week_song', { ...readLedger(), day: new Date().toDateString(), today: 'install' }) }), 'install had today');
    weekSongNotNow();
    assert(!weekSongAskDue({ days: 2, quiet: false }), 'Not now: never again');
    clear();
});

test('week song: three that fit, the season first, then the easiest; none without a range or a note', () => {
    const at = Date.parse('2026-12-03T12:00:00');
    const songs = [
        { id: 'hard', title: 'Hard', difficulty: 'advanced', parts: [part('alto', 57, 69)] },
        { id: 'easy', title: 'Easy', difficulty: 'beginner', parts: [part('alto', 57, 69)] },
        { id: 'carol', title: 'Carol', difficulty: 'intermediate', season: { key: 'carols', until: '2026-12-26' }, parts: [part('alto', 57, 69)] },
        { id: 'high', title: 'High', difficulty: 'beginner', parts: [part('soprano', 72, 84)] },
        { id: 'locked', title: 'Locked', difficulty: 'beginner', parts: [part('alto', 57, 69)] },
    ];
    const picks = weekSongChoices({ songs, home: 62, startable: (s) => s.id !== 'locked', at });
    assert(JSON.stringify(picks.map((c) => c.song.id)) === '["carol","easy","hard"]', JSON.stringify(picks.map((c) => c.song.id)));
    assert(picks.every((c) => c.part.key === 'alto'), 'the part that fits');
    assert(weekSongChoices({ songs, at }).length === 0, 'no range and no note: none');
});

test('week song: kept for its week, a phrase at a time, then the whole song', () => {
    clear();
    const day = (n) => Date.parse('2026-12-01T12:00:00') + n * 86400000;
    pickWeekSong({ song: { id: 'silent-night', title: 'Silent Night' }, part: part('alto', 57, 69) }, { at: day(0) });
    assert(weekSong()?.song === 'silent-night' && !weekSongAskDue({ days: 2 }), 'kept, and the ask answered');
    assert(weekSongNow(day(6)) && !weekSongNow(day(7)), 'seven days, then nothing');
    weekSongTotal('amazing-grace', 4);
    assert(weekSong().total === undefined, 'another song\'s count is not kept');
    weekSongTotal('silent-night', 4);
    assert(weekSong().total === 4 && weekSong().phrase === 0, 'the count, for the line');
    weekSongSung(2, day(1));
    assert(weekSong().phrase === 1 && !weekSongWhole(weekSong()), 'phrase 2 next');
    weekSongSung(2, day(2));
    assert(weekSongWhole(weekSong()), 'every phrase in: the whole song');
    clear();
});

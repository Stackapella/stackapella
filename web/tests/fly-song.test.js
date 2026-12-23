// The way into Fly the Song (js/fly-song.js; the fly_song switch): who may open it, when Home shows its card and where, and
// which songs' sheets offer it.
import { MIN_NOTES, flies, flyCardShown, flySongOn, mayFly, songFlies } from '/js/fly-song.js';
import { local } from '/js/storage.js';
import { account } from '/js/stores/account.js';
import { assert, test } from './harness.js';

/** Runs `check` with this account state, then puts back what was there. */
function as({ me = null, loaded = true, config = null, kept = '' }, check) {
    const was = { me: account.me, loaded: account.loaded, config: account.config };
    const before = local.get('stackapella.flySong');
    Object.assign(account, { me, loaded, config });
    local.set('stackapella.flySong', kept);
    try {
        check();
    } finally {
        Object.assign(account, was);
        local.set('stackapella.flySong', before ?? '');
    }
}

test('fly song: off, staff open the game and nobody is shown the way in, staff neither', () => {
    as({ me: { staff: true }, config: { flySong: false } }, () => assert(mayFly() && !flySongOn(), 'staff: the game, no way in'));
    as({ me: { staff: false }, config: { flySong: false } }, () => assert(!mayFly() && !flySongOn(), 'a member'));
    as({ config: { flySong: false } }, () => assert(!mayFly(), 'a guest'));
    as({ config: {} }, () => assert(!mayFly() && !flySongOn(), 'a server that says nothing of it'));
});

test('fly song: on, a guest and a member open it, once it\'s known who is here', () => {
    as({ config: { flySong: true } }, () => assert(mayFly() && flySongOn(), 'a guest'));
    as({ me: { staff: false }, config: { flySong: true } }, () => assert(mayFly(), 'a member'));
    as({ loaded: false, config: { flySong: true } }, () => assert(!mayFly(), 'not known yet who is here'));
});

test('fly song: offline it is as it was last, and a switch turned off is forgotten', () => {
    as({ kept: '1' }, () => assert(mayFly() && flySongOn(), 'open last time'));
    as({ kept: '1', config: { flySong: false } }, () => {
        assert(!flySongOn(), 'what the server says now');
        account.config = null;
        assert(!flySongOn(), 'and it is what is kept');
    });
});

test('fly song: Home\'s card waits for a finished lesson or a song of their own', () => {
    assert(!flyCardShown({ on: true }), 'someone brand new');
    assert(!flyCardShown({ on: true, lessons: { 'lesson-1': { stars: 0 } } }), 'in the middle of their first lesson');
    assert(flyCardShown({ on: true, lessons: { 'lesson-1': { stars: 1 } } }), 'a lesson finished');
    assert(flyCardShown({ on: true, songs: 1 }), 'a song of their own');
    assert(!flyCardShown({ on: false, lessons: { 'lesson-1': { stars: 3 } }, songs: 4 }), 'never with the switch off');
});

test('fly song: Home places its card under the lesson, what they came for and their songs', async () => {
    const home = await (await fetch('/js/views/projects.js')).text();
    const at = (mark) => {
        const index = home.indexOf(mark);
        assert(index > 0 && home.indexOf(mark, index + 1) < 0, `one ${mark} on Home`);
        return index;
    };
    const card = at('<FlyCard ');
    assert(at('<template v-for="band in bands"') < card, 'the lesson, their songs and the library come first');
    assert(card < at('<HomeExplore '), 'before Explore');
});

test('fly song: a song\'s sheet offers it for an open song whose notes are here, with a part long enough', () => {
    const part = (count, over = {}) => ({ key: 'soprano', name: 'Soprano', guide: { notes: Array.from({ length: count }, (_, beat) => ({ beat, length: 1, pitch: 60 })) }, ...over });
    assert(flies(part(MIN_NOTES)) && !flies(part(MIN_NOTES - 1)) && !flies(part(40, { kind: 'instrument' })), 'the part\'s rule');
    assert(songFlies({ reviewed: true, parts: [part(20)] }), 'an open song');
    assert(!songFlies({ reviewed: false, parts: [part(20)] }), 'a draft');
    assert(!songFlies({ reviewed: true, summary: true, parts: [part(20)] }), 'its notes not here');
    assert(!songFlies({ reviewed: true, parts: [part(5)] }), 'too short');
});

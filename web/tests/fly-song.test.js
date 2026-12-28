// The way into Fly the Song (js/fly-song.js; the fly_song switch): who may open it, when Home shows its card and where, and
// which songs' sheets offer it.
import { ApiError } from '/js/api.js';
import { MIN_NOTES, flies, flyCardShown, flySongOn, knowIfOpen, mayFly, songFlies } from '/js/fly-song.js';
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

test('fly song: Home has one card for it, straight under what leads and above everything else, for anyone the game is open to', async () => {
    const home = await (await fetch('/js/views/projects.js')).text();
    const at = (mark) => {
        const index = home.indexOf(mark);
        assert(index > 0 && home.indexOf(mark, index + 1) < 0, `one ${mark} on Home`);
        return index;
    };
    const card = at('<FlyCard ');
    assert(at('<HomeLead ') < card, 'the lesson leads');
    assert(card < at('<FirstWeek ') && card < at('<template v-for="band in bands"') && card < at('<HomeExplore '), 'the rest of Home comes after');
    assert(/flyCard\(\) \{\s*\/\/[^\n]*\s*return \(learning\.loaded \|\| this\.welcomed\) && flyCardShown\(\) && this\.cameFor !== 'work';/.test(home), 'everyone while the switch is on, but a singer asked to record something');
});

test('fly song: Home\'s card is there from a first visit\'s first picture, and gone once the server says the game is closed', () => {
    const was = account.config;
    const before = local.get('stackapella.flySong');
    try {
        account.config = null;
        local.remove('stackapella.flySong');
        assert(flyCardShown() && !flySongOn(), 'nobody has said yet');
        account.config = { flySong: false };
        assert(!flyCardShown(), 'closed');
        flySongOn();
        account.config = { flySong: true };
        assert(flyCardShown(), 'open');
    } finally {
        account.config = was;
        if (before === null) local.remove('stackapella.flySong');
        else local.set('stackapella.flySong', before);
    }
});

test('fly song: a song\'s sheet offers it for an open song whose notes are here, with a part long enough', () => {
    const part = (count, over = {}) => ({ key: 'soprano', name: 'Soprano', guide: { notes: Array.from({ length: count }, (_, beat) => ({ beat, length: 1, pitch: 60 })) }, ...over });
    assert(flies(part(MIN_NOTES)) && !flies(part(MIN_NOTES - 1)) && !flies(part(40, { kind: 'instrument' })), 'the part\'s rule');
    assert(songFlies({ reviewed: true, parts: [part(20)] }), 'an open song');
    assert(!songFlies({ reviewed: false, parts: [part(20)] }), 'a draft');
    assert(!songFlies({ reviewed: true, summary: true, parts: [part(20)] }), 'its notes not here');
    assert(!songFlies({ reviewed: true, parts: [part(5)] }), 'too short');
});

/** knowIfOpen with a server that answers each of `answers` in turn (an ApiError is thrown): what it says, how often it asked and the waits. */
async function asking(...answers) {
    const was = { me: account.me, loaded: account.loaded, config: account.config };
    const before = local.get('stackapella.flySong');
    Object.assign(account, { me: null, loaded: true, config: null });
    local.set('stackapella.flySong', '');
    const waits = [];
    let asked = 0;
    try {
        const known = await knowIfOpen({
            ask: async () => {
                const answer = answers[Math.min(asked++, answers.length - 1)];
                if (answer instanceof Error) throw answer;
                account.config = answer;
            },
            pause: async (seconds) => waits.push(seconds),
        });
        return { known, asked, waits, open: mayFly() };
    } finally {
        Object.assign(account, was);
        local.set('stackapella.flySong', before ?? '');
    }
}
const refused = (status, more = {}) => new ApiError({ status, code: status ? 'server_error' : 'offline', operation: 'auth.config', ...more });

test('fly song: a server that turns a guest away for a moment (429) is asked again, and the game opens', async () => {
    const { known, asked, waits, open } = await asking(refused(429, { retryAfter: 1200 }), { flySong: true });
    assert(known && open && asked === 2, JSON.stringify({ known, open, asked }));
    assert(waits.length === 1 && waits[0] < 2, `never as long as the server says, with someone watching: ${waits}`);
});

test('fly song: a server that stays busy (429) or fails (500), and no network, are asked a few times, longer apart each time, and are never called closed', async () => {
    for (const status of [429, 500, 0]) {
        const { known, asked, waits } = await asking(refused(status));
        assert(known === false && asked === 4, `${status}: ${asked}`);
        assert(waits.every((wait, i) => i === 0 || wait > waits[i - 1]), `${status}: ${waits}`);
    }
});

test('fly song: a server that takes the question and never answers is asked once: Try again is said then, not after four such waits', async () => {
    const { known, asked, waits } = await asking(refused(0, { noAnswer: true }));
    assert(known === false && asked === 1 && !waits.length, JSON.stringify({ known, asked, waits }));
});

test('fly song: closed is the server\'s own answer, taken at once', async () => {
    const { known, asked, open } = await asking({ flySong: false });
    assert(known && !open && asked === 1, JSON.stringify({ known, open, asked }));
});

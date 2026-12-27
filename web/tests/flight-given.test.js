// A flight's free video (js/flight-given.js; Hillel, 2026-12-23): spent when the file is saved or shared, and told to the account then or at a later opening.
import { api } from '/js/api.js';
import { ShareSheet } from '/js/components/share.js';
import { filmAccess, filmGiven, sayFilmGiven } from '/js/flight-given.js';
import { local } from '/js/storage.js';
import { account } from '/js/stores/account.js';
import { assert, test } from './harness.js';

const KEPT = 'stackapella.flightVideoGiven';
const HERE = 'stackapella.flightVideoHere';

/** An account with its free video unused; `claim` answers for the server, and `told` is what it heard. */
async function singer(claim, work, { plan = 'free' } = {}) {
    const [me, config, real, update, kept] = [account.me, account.config, api.flightVideos.claim, api.account.update, local.get(KEPT)];
    const told = [];
    try {
        local.remove(KEPT);
        api.account.update = async (fields) => ({ data: fields }); // whoever signs in is asked to keep this device's first day and time zone (js/funnel.js)
        account.me = { id: 'me-1', plan };
        account.config = { ...config, flightVideo: { take: null, limit: 1 } };
        api.flightVideos.claim = async (take) => (told.push(take), claim(take));
        await work(told);
    } finally {
        Object.assign(account, { me, config });
        api.flightVideos.claim = real;
        api.account.update = update;
        if (kept === null) local.remove(KEPT);
        else local.set(KEPT, kept);
    }
}
const takes = (take) => ({ data: { take, limit: 1 } });

test('flight given: the free video is spent once the file is saved, that flight stays theirs, and another asks for Plus', () =>
    singer(takes, async (told) => {
        assert(filmAccess('T1') === 'free' && filmAccess('t2') === 'free', 'unused');
        await filmGiven('T1');
        assert(told.join() === 't1' && filmAccess('T1') === 'owned' && filmAccess('t2') === 'locked' && local.get(KEPT) === null, `${told} ${JSON.stringify(account.config.flightVideo)}`);
        await filmGiven('T1');
        await filmGiven('t2');
        assert(told.length === 1, 'the same flight again, or one that was locked, tells nothing');
    }));

test('flight given: offline it is spent here at once, and the account is told at the next opening', () => {
    let online = false;
    const claim = (take) => {
        if (!online) throw Object.assign(new Error('Offline'), { code: 'offline' });
        return takes(take);
    };
    return singer(claim, async (told) => {
        await filmGiven('t1');
        assert(filmAccess('t2') === 'locked' && local.get(KEPT), 'kept to be told');
        account.config = { ...account.config, flightVideo: { take: null, limit: 1 } }; // opened again: the account doesn't know yet
        assert(filmAccess('t1') === 'owned' && filmAccess('t2') === 'locked', 'this device does');
        account.me = { id: 'me-2', plan: 'free' };
        assert(filmAccess('t2') === 'free', "another account here has its own");
        await sayFilmGiven();
        assert(told.length === 1, 'and nothing is told for it');
        account.me = { id: 'me-1', plan: 'free' };
        online = true;
        await sayFilmGiven();
        await sayFilmGiven();
        assert(told.length === 2 && local.get(KEPT) === null && account.config.flightVideo.take === 't1', `${told} ${local.get(KEPT)}`);
    });
});

test('flight given: made, failed or stopped spends nothing; saved or shared does; the share menu closed does not', () =>
    singer(takes, async (told) => {
        const sheet = (done) => ({ ...ShareSheet.methods, access: 'free', titled: 'A song', fileName: 'a.mp4', harmony: null, video: null, $refs: {}, $nextTick: () => {}, flight: { takeId: 't1', film: () => ({ done, seen: Promise.resolve(), stop: () => {}, canvas: {} }) } });
        const failed = sheet(Promise.reject(new DOMException('stopped', 'AbortError')));
        await failed.makeFilm();
        const made = sheet(Promise.resolve(new Blob(['x'], { type: 'video/mp4' })));
        await made.makeFilm();
        assert(made.videoState === 'ready' && told.length === 0 && filmAccess('t2') === 'free', `made is not given: ${told}`);
        const [can, share] = [navigator.canShare, navigator.share];
        try {
            navigator.canShare = () => true;
            navigator.share = async () => { throw new DOMException('closed', 'AbortError'); };
            await made.shareVideo();
            assert(told.length === 0, 'the menu closed');
            navigator.share = async () => {};
            await made.shareVideo();
            assert(told.join() === 't1', `shared: ${told}`);
        } finally {
            for (const [name, was] of [['canShare', can], ['share', share]]) if (was) navigator[name] = was; else delete navigator[name];
            made.letVideoGo();
        }
    }));

test('flight given: a guest saves one with no account; it is the first account\'s free one, told once, and no other\'s', () =>
    singer(takes, async (told) => {
        const [me, had] = [account.me, local.get(HERE)];
        try {
            local.remove(HERE);
            account.me = null;
            account.config = { ...account.config, flightVideo: null };
            assert(filmAccess('T1') === 'free', 'a guest\'s first');
            await filmGiven('T1');
            await filmGiven('t2');
            assert(filmAccess('t1') === 'owned' && filmAccess('t2') === 'locked' && told.length === 0, `one, and nobody told: ${told}`);
            Object.assign(account, { me, config: { ...account.config, flightVideo: { take: null, limit: 1 } } });
            await sayFilmGiven();
            await sayFilmGiven();
            assert(told.join() === 't1' && filmAccess('t2') === 'locked', `signed in: ${told}`);
            Object.assign(account, { me: { id: 'me-2', plan: 'free' }, config: { ...account.config, flightVideo: { take: null, limit: 1 } } });
            await sayFilmGiven();
            assert(told.length === 1 && filmAccess('t2') === 'free', 'the next account here has its own');
        } finally {
            if (had === null) local.remove(HERE);
            else local.set(HERE, had);
        }
    }));

test('flight given: with Plus nothing is spent', () =>
    singer(takes, async (told) => {
        await filmGiven('t1');
        assert(told.length === 0 && filmAccess('t1') === 'owned', String(told));
    }, { plan: 'plus' }));

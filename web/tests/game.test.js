// What came with stars and badges and stays without the arcade look (docs/one-look-plan.md): a badge said once, at a lesson's end or
// in one short toast; today's song; the bonus for notes in a row; a take's ghost, kept for its next one; and the leaderboards' places.
import { bonusRate, rateRaised } from '/js/game/combo.js';
import { badgeHold, badgeNews, badgeWords, quietBadges, sayBadges } from '/js/game/badge-news.js';
import { route } from '/js/router.js';
import { toasts } from '/js/components/ui.js';
import { notSaved } from '/js/stores/session-live.js';
import { addXp, DAILY_XP_CAP, dayOf, emptyProgress, xpFor } from '/js/course.js';
import { assert, test } from './harness.js';

test('badges: a lesson keeps them for its end, merged; the first lesson says none; elsewhere one short toast at a time', async () => {
    const was = route.name;
    const kept = toasts.list;
    const { any } = notSaved;
    const badge = () => toasts.list.filter((x) => x.tone === 'badge');
    try {
        toasts.list = [];
        route.name = 'learn';
        await new Promise((r) => setTimeout(r)); // the route's watcher sees the lesson
        quietBadges(true);
        sayBadges(['firstNote']);
        assert(!badgeNews.ids.length, 'the first lesson keeps none to say');
        quietBadges(false);
        sayBadges(['firstNote']);
        sayBadges(['firstLesson', 'threeStars', 'firstNote']);
        assert(toasts.list.length === 0, 'no toast in a lesson');
        assert(badgeNews.ids.join() === 'firstNote,firstLesson,threeStars', `kept once each, in order: ${badgeNews.ids.join()}`);
        assert(badgeWords(['First note', 'Two']).includes('First note') && badgeWords(['One']) !== badgeWords(['One', 'Two']), 'one or many, in words');
        // Left before the end: said once on the way out.
        route.name = 'projects';
        await new Promise((r) => setTimeout(r));
        assert(badgeNews.ids.length === 0 && badge().length === 1, 'said on the way out');
        sayBadges(['octave']);
        assert(badge().length === 1, 'one badge toast at a time');
        // Fly the Song: none over a flight, not even one just being said, and all of them once it's closed.
        badgeHold.on = true;
        sayBadges(['highG']);
        assert(!badge().length && badgeNews.ids.join() === 'octave,highG', `held: ${badgeNews.ids.join()}`);
        badgeHold.on = false;
        await new Promise((r) => setTimeout(r));
        assert(!badgeNews.ids.length && badge().length === 1, 'and said when it is let go');
        // A take that couldn't be saved: no cheer comes with that, it waits until the take is kept.
        notSaved.any = () => true;
        sayBadges(['harmony']);
        assert(!badge().length && badgeNews.ids.join() === 'octave,highG,harmony', `with bad news: ${badgeNews.ids.join()}`);
        notSaved.any = any;
        await new Promise((r) => setTimeout(r));
        assert(!badgeNews.ids.length && badge().length === 1, 'and said once the take is kept');
    } finally {
        badgeHold.on = false;
        notSaved.any = any;
        quietBadges(false);
        badgeNews.ids.splice(0);
        toasts.list = kept;
        route.name = was;
    }
});

test('game boards: a song page offers its leaderboard only where the server keeps one', async () => {
    const { hasBoards } = await import('/js/views/template.js');
    assert(hasBoards({ own: true, grant: 'own', visibility: 'public' }), 'your own public song: a board');
    assert(!hasBoards({ own: true, grant: 'own', visibility: 'private' }) && !hasBoards({ own: true, grant: 'own', visibility: 'unlisted' }), 'your own private or unlisted song: none');
    assert(['free', 'plus', 'month', 'kept', 'beta', 'admin', 'singer', 'public'].every((grant) => hasBoards({ own: false, grant })), 'our library and public songs: a board');
    assert(['link', 'group', 'project', 'idea'].every((grant) => !hasBoards({ own: false, grant })), 'a link, a group, a project or an idea: none (either kind)');
    assert(hasBoards({ own: false, grant: 'group', boards: true }) && !hasBoards({ own: false, grant: 'free', boards: false }), "the server's own say (templates.show boards) wins over the grant");
});

test('fonts: every face is served from our own address, and every file is there', async () => {
    const css = await (await fetch('/css/app.css', { cache: 'no-store' })).text();
    assert(!/googleapis|gstatic/.test(css), 'no third-party font host');
    const files = [...new Set([...css.matchAll(/url\((['"]?)(\/fonts\/[^'")]+)\1\)/g)].map((m) => m[2]))];
    for (const family of ['Figtree', 'Noto Music']) assert(css.includes(`font-family:${family}`) || css.includes(`font-family:"${family}"`) || css.includes(`font-family: '${family}'`), `${family} has a face`);
    assert(files.length >= 10, `the faces' files: ${files.length}`);
    for (const file of files) assert((await fetch(file, { method: 'HEAD' })).ok, `${file} is served`);
});

test('game combo bonus: +1 XP a note lit in a run of 10 or more, on top of the award, within the day\'s cap', () => {
    assert(xpFor({ kind: 'exercise', stars: 2 }) === 20, 'the award as before');
    assert(xpFor({ kind: 'exercise', stars: 2, bonus: 11 }) === 31, 'plus the bonus');
    assert(xpFor({ kind: 'exercise', stars: 2, bonus: -3 }) === 20 && xpFor({ kind: 'workout', bonus: 5 }) === xpFor({ kind: 'workout' }), 'never negative, and only an exercise\'s');
    const progress = emptyProgress();
    const at = new Date(2026, 2, 10, 12).getTime(); // a fixed (local) day, never the clock's
    progress.xp.days[dayOf(at)] = DAILY_XP_CAP - 5;
    assert(addXp(progress, { kind: 'exercise', stars: 3, bonus: 40 }, at).gained === 5, 'the daily cap still holds');
});

test('game ghost: a take\'s pitch line packs to 20 frames a second and back, placed on the part', async () => {
    const { decodeGhost, encodeGhost, placeGhost, GHOST_RATE } = await import('/js/game/ghost.js');
    const { FRAME_RATE } = await import('/js/pitchtrack.js');
    // One second of A4 (440 Hz), half a second of nothing, one second of A3.
    const frames = FRAME_RATE * 2.5;
    const hz = new Float32Array(frames).map((_, i) => (i < FRAME_RATE ? 440 : i < FRAME_RATE * 1.5 ? 0 : 220));
    const ghost = encodeGhost({ hz, clarity: new Float32Array(frames).fill(0.9) }, { startSeconds: 3 });
    const points = decodeGhost(ghost);
    assert(ghost.rate === GHOST_RATE && points.length === GHOST_RATE * 2.5, `${points.length} frames`);
    assert(points[0].seconds === 3 && Math.abs(points[0].midi - 69) < 0.01, 'starts where the take did, on A4');
    assert(points[GHOST_RATE * 1.2].midi === null, 'a gap where nothing was sung');
    assert(Math.abs(points.at(-1).midi - 57) < 0.01, 'then A3');
    // Sung an octave below a part around A4: placed back on it; a key change moves it too.
    const notes = [{ pitch: 69 }, { pitch: 71 }];
    const low = points.map((p) => (p.midi === null ? p : { ...p, midi: p.midi - 12 }));
    assert(Math.abs(placeGhost(low, notes)[0].midi - 69) < 0.01, 'an octave off is raced on the part');
    assert(Math.abs(placeGhost(points, notes, { keyOffset: 0, transpose: 2 })[0].midi - 71) < 0.01, 'a key up two since: the line moves with it');
});

test('game ghost: signed in with none kept yet (data: null) is no ghost, quietly; one kept loads', async () => {
    const { loadGhost } = await import('/js/game/ghost.js');
    const { account } = await import('/js/stores/account.js');
    const { useTransport } = await import('/js/api.js');
    const { mockFetch } = await import('/js/api-mock.js');
    const where = { templateId: 'amazing-grace', templateVersion: 3, partKey: 'alto', scoringVersion: 2 };
    const me = account.me;
    let answer = { data: null };
    try {
        account.me = { id: 1 };
        useTransport(async () => new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        assert((await loadGhost(where)) === null, 'none kept: null');
        answer = { data: { templateVersion: 3, scoringVersion: 2, score: 80, rate: 20, startSeconds: 0, keyOffset: 0, pitches: '' } };
        assert((await loadGhost(where))?.score === 80, 'one kept: loaded');
        answer = { data: { ...answer.data, templateVersion: 2 } };
        assert((await loadGhost(where)) === null, "another version's: none");
    } finally {
        account.me = me;
        useTransport(mockFetch);
    }
});

test('game ghost: a guest keeps only their best on the device, a few at most', async () => {
    const { deviceGhost, keepDeviceGhost } = await import('/js/game/ghost.js');
    const kept = localStorage.getItem('stackapella.ghosts');
    try {
        localStorage.removeItem('stackapella.ghosts');
        const where = { templateId: 'song', templateVersion: 1, partKey: 'alto', scoringVersion: 1 };
        assert(keepDeviceGhost(where, { score: 70, rate: 20, startSeconds: 0, pitches: 'AAA=' }), 'the first is kept');
        assert(!keepDeviceGhost(where, { score: 60, rate: 20, startSeconds: 0, pitches: 'AAA=' }) && deviceGhost(where).score === 70, 'a lower score never replaces it');
        assert(keepDeviceGhost(where, { score: 82, rate: 20, startSeconds: 0, pitches: 'AAA=' }) && deviceGhost(where).score === 82, 'a better one does');
        assert(deviceGhost({ ...where, templateVersion: 2 }) === null, 'a new version of the song starts over');
        for (let i = 0; i < 25; i++) keepDeviceGhost({ ...where, partKey: `p${i}` }, { score: 50, rate: 20, startSeconds: 0, pitches: 'AAA=' });
        assert(Object.keys(JSON.parse(localStorage.getItem('stackapella.ghosts'))).length === 20, 'twenty at most');
    } finally {
        if (kept === null) localStorage.removeItem('stackapella.ghosts');
        else localStorage.setItem('stackapella.ghosts', kept);
    }
});

test('notes in a row: the bonus\'s rate goes up with the run', () => {
    assert([0, 9, 10, 19, 20, 29, 30, 45].map(bonusRate).join() === '0,0,1,1,2,2,3,3', 'nothing under 10, then 1, 2 from 20, 3 from 30 and no more');
    assert([10, 20, 30, 40].filter(rateRaised).join() === '20,30', 'raised at 20 and at 30 only');
});

test('a best is beaten only when a take passes one from an earlier try', async () => {
    const { beatsBest } = await import('/js/stores/learning.js');
    assert(!beatsBest(undefined, 90), 'a first try never is');
    assert(!beatsBest({ stars: 1, bestPercent: null }, 90), 'no best kept yet: no');
    assert(beatsBest({ stars: 2, bestPercent: 80 }, 91), 'beat it: yes');
    assert(!beatsBest({ stars: 3, bestPercent: 91 }, 91), 'equal is not');
    assert(!beatsBest({ stars: 3, bestPercent: 95 }, null), 'no percent: no');
});

test('leaderboards: a take is offered, never sent, but for someone already on that board with game mode on', async () => {
    const { takeStep } = await import('/js/components/boards.js');
    const you = { score: 80 };
    assert(takeStep({ score: 91, you: null, had: false }) === 'offer', 'a first score: offered');
    assert(takeStep({ score: 91, you, had: false }) === 'offer' && takeStep({ score: 80.2, you, had: false }) === null, 'their best beaten: offered; not beaten: nothing');
    assert(takeStep({ score: 60, you, had: true }) === 'add', 'on the board from game mode: as before');
    assert(takeStep({ score: 91, you: null, had: true }) === 'offer', 'game mode, but not on this board: offered');
    assert(takeStep({ score: 91, you, had: true, takenOff: true }) === 'offer', 'once a score was taken off: asked for each time');
});

test('leaderboards: a singer who never had game mode sends no score without the tap', async () => {
    const { TakeBest } = await import('/js/components/boards.js');
    const { account } = await import('/js/stores/account.js');
    const { audio } = await import('/js/audio.js');
    const { useTransport } = await import('/js/api.js');
    const { mockFetch } = await import('/js/api-mock.js');
    const { createApp, h } = await import('vue');
    const { t } = await import('/js/i18n.js');
    const was = { me: account.me, route: audio.route, frames: audio.latencyFrames, estimated: audio.latencyEstimated, look: localStorage.getItem('stackapella.appearance') };
    const sent = [];
    const el = document.createElement('div');
    let app = null;
    const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r)); };
    try {
        localStorage.setItem('stackapella.appearance', JSON.stringify({ skin: 'serious', at: 1 }));
        account.me = { id: 'me', displayName: 'Ana Example' };
        Object.assign(audio, { route: 'wired', latencyFrames: 200, latencyEstimated: false });
        useTransport(async (url, options = {}) => {
            const method = (options.method ?? 'GET').toUpperCase();
            sent.push(`${method} ${new URL(url, location.href).pathname}`);
            const data = method === 'POST' ? { best: 91, counted: true } : { entries: [], you: null, onGlobal: false };
            return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        });
        app = createApp({ render: () => h(TakeBest, { templateId: 'michael-row', templateVersion: 1, partKey: 'tenor', partName: 'Tenor', songTitle: 'Michael Row', score: 91, guideMuted: true }) });
        app.config.globalProperties.t = t;
        app.mount(el);
        await settle();
        const button = el.querySelector('[data-add-to-board]');
        assert(button && el.querySelector('[data-who-sees]').textContent.includes('91'), `offered, saying who will see it: ${el.textContent}`);
        // The one write allowed is the device's own look, kept on the account; no score, to any address.
        assert(sent.some((line) => line.includes('/boards/')) && sent.every((line) => line.startsWith('GET ') || line === 'PATCH /api/account'), `nothing sent before the tap: ${sent}`);
        button.click();
        await settle();
        assert(sent.filter((line) => line.startsWith('POST ')).length === 1, `one score, on the tap: ${sent}`);
        assert(el.querySelector('[data-take-off]'), 'and a way to take it off');
    } finally {
        app?.unmount();
        useTransport(mockFetch);
        account.me = was.me;
        Object.assign(audio, { route: was.route, latencyFrames: was.frames, latencyEstimated: was.estimated });
        if (was.look === null) localStorage.removeItem('stackapella.appearance');
        else localStorage.setItem('stackapella.appearance', was.look);
    }
});

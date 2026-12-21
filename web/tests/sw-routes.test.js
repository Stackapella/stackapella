// The service worker serves the app shell for every app address, so a screen opens offline. Its
// APP_ROUTE must cover every route the router knows (5d's offline flow found /groups and /contact
// left out); a new route without a sample here fails this test.
import { assert, test } from './harness.js';

const SAMPLES = {
    sing: '/p/abc/sing', print: '/p/abc/print', scoreSheet: '/t/amazing-grace/sheet', ownChoir: '/t/amazing-grace/choir', readLines: '/learn/c/sight-singing/lines', studio: '/p/abc', admin: '/admin/singers', styleguide: '/styleguide', styleguideGame: '/styleguide/game', auth: '/signin/link',
    settings: '/settings', storage: '/storage', voice: '/voice', 'singing-test': '/voice/test', 'singing-test-how': '/voice/test/how', workout: '/workout', rehearse: '/rehearse/amazing-grace/alto', plus: '/plus', reminders: '/settings/reminders', classes: '/settings/classes', classJoin: '/class/KQ7M-3XPA',
    course: '/learn', alreadySing: '/learn/already', learn: '/learn/match-a-note', plusCourse: '/learn/c/vibrato', songCourse: '/learn/s/amazing-grace', beta: '/record/abc', create: '/create/abc', template: '/t/abc', join: '/join/abc',
    early: '/early/abc', invite: '/invite/abc', groups: '/groups', group: '/groups/abc', groupSet: '/groups/abc/set', choir: '/choir/abc', choirTogether: '/choir/join/abc', challenge: '/challenge/abc', moved: '/moved',
    contact: '/contact', notices: '/notices', notice: '/notice', ideas: '/ideas', requests: '/requests', voices: '/voices', fresh: '/start-fresh', kite: '/fly-the-song', cooldown: '/cooldown', warmup: '/warmup', away: '/away', idea: '/ideas/Qx7Lm2Pa9Kd4', projects: '/',
};

test('sw: the app shell covers every route the router knows', async () => {
    const router = await (await fetch('/js/router.js')).text();
    const names = [...router.matchAll(/\{ name: '([\w-]+)', pattern:/g)].map((m) => m[1]);
    const sw = await (await fetch('/sw.js')).text();
    const source = sw.match(/const APP_ROUTE = \/(.+)\/;\n/)[1];
    const appRoute = new RegExp(source);
    assert(names.length > 20, `${names.length} routes read`);
    for (const name of names) {
        assert(SAMPLES[name], `the route ${name} has no sample address here`);
        assert(appRoute.test(SAMPLES[name]), `sw.js's APP_ROUTE misses ${name} (${SAMPLES[name]})`);
    }
});

test('sw: the singers’ page opens offline at its address now, and at the one links already sent have', async () => {
    const sw = await (await fetch('/sw.js')).text();
    const appRoute = new RegExp(sw.match(/const APP_ROUTE = \/(.+)\/;\n/)[1]);
    for (const path of ['/record', '/record/', '/record/abc-1', '/beta', '/beta/', '/beta/abc-1']) assert(appRoute.test(path), path);
    for (const path of ['/records', '/recordings', '/record/a/b']) assert(!appRoute.test(path), path);
});

test('router: an old link to the singers’ page goes to it, token and all, and nothing else moves', async () => {
    const { movedTo } = await import('/js/router.js');
    assert(movedTo('/beta') === '/record' && movedTo('/beta/') === '/record/' && movedTo('/beta/abc-1_2') === '/record/abc-1_2', movedTo('/beta/abc-1_2'));
    for (const path of ['/', '/record', '/record/abc', '/betas', '/learn/beta', '/p/beta']) assert(movedTo(path) === path, path);
});

test('errors: an invite’s private token never leaves in a report, at either address', async () => {
    const { scrubPath } = await import('/js/errors.js');
    const { screenOf } = await import('/js/sound-log.js');
    for (const at of ['record', 'beta']) for (const said of [scrubPath, screenOf]) assert(said(`/${at}/secret-token`) === `/${at}/:token`, said(`/${at}/secret-token`));
});

test('sw: /?landing goes to the server (the landing, on one host), never the app shell', async () => {
    const sw = await (await fetch('/sw.js')).text();
    const appRoute = new RegExp(sw.match(/const APP_ROUTE = \/(.+)\/;\n/)[1]);
    const landing = new Function(`${sw.match(/function landing\(url\) \{\n[\s\S]+?\n\}\n/)[0]}return landing;`)();
    const shell = (path) => { const url = new URL(path, 'https://example.com'); return !landing(url) && appRoute.test(url.pathname); };
    assert(!shell('/?landing'), '/?landing is the server\'s');
    assert(!shell('/?landing=1&ref=hn'), '/?landing with more is the server\'s');
    assert(shell('/'), '/ is the app shell');
    assert(shell('/?app'), '/?app is the app shell');
    assert(shell('/p/abc?landing'), 'only / is the landing');
});

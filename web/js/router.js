// A few screens don't need a router library: the projects list at /, a project at /p/<id> (and
// Sing at /p/<id>/sing), the creator at /create (a draft at /create/<id>), a template of someone's
// own at /t/<id>, the
// admin at /admin/<section> (and /admin/<section>/<id>), and the styleguide.

import { reactive } from 'vue';

export const route = reactive({ name: 'projects', params: {} });

const routes = [
    { name: 'sing', pattern: /^\/p\/([\w-]+)\/sing\/?$/, keys: ['id'] },
    { name: 'print', pattern: /^\/p\/([\w-]+)\/print\/?$/, keys: ['id'] },
    { name: 'studio', pattern: /^\/p\/([\w-]+)\/?$/, keys: ['id'] },
    { name: 'admin', pattern: /^\/admin(?:\/([\w-]+))?(?:\/([\w-]+))?\/?$/, keys: ['section', 'id'] },
    { name: 'styleguide', pattern: /^\/styleguide(?:\/game)?\/?$/, keys: [] }, // /styleguide/game: the arcade look's page, gone 2026-12-24
    { name: 'auth', pattern: /^\/(signin\/link|signin|verify|reset|email\/confirm|email\/revert)\/?$/, keys: ['page'] },
    { name: 'settings', pattern: /^\/settings\/?$/, keys: [] },
    { name: 'storage', pattern: /^\/storage\/?$/, keys: [] },
    { name: 'voice', pattern: /^\/voice\/?$/, keys: [] },
    { name: 'singing-test', pattern: /^\/voice\/test\/?$/, keys: [] },
    { name: 'singing-test-how', pattern: /^\/voice\/test\/how\/?$/, keys: [] },
    { name: 'workout', pattern: /^\/workout\/?$/, keys: [] },
    // Ready by rehearsal: a part's plan (docs/rehearsal-ready-plan.md).
    { name: 'rehearse', pattern: /^\/rehearse\/([\w-]+)\/([\w-]+)\/?$/, keys: ['song', 'part'] },
    // /settings/plus too: where Checkout's return page, the billing portal and the billing emails link (it went Home, losing the way back).
    { name: 'plus', pattern: /^\/(?:settings\/)?plus\/?$/, keys: [] },
    { name: 'reminders', pattern: /^\/settings\/reminders\/?$/, keys: [] },
    { name: 'classes', pattern: /^\/settings\/classes\/?$/, keys: [] }, // a teacher's class codes (views/school.js)
    { name: 'classJoin', pattern: /^\/class(?:\/([\w-]+))?\/?$/, keys: ['code'] }, // a student joins with a class code
    { name: 'course', pattern: /^\/learn\/?$/, keys: [] },
    { name: 'alreadySing', pattern: /^\/learn\/already\/?$/, keys: [] }, // "I already sing", on Home (components/already-sing-card.js), before a lesson's own
    { name: 'learn', pattern: /^\/learn\/([\w-]+)\/?$/, keys: ['id'] },
    { name: 'readLines', pattern: /^\/learn\/c\/sight-singing\/lines\/?$/, keys: [] },
    { name: 'plusCourse', pattern: /^\/learn\/c\/([\w-]+)\/?$/, keys: ['id'] },
    { name: 'songCourse', pattern: /^\/learn\/s\/([\w-]+)\/?$/, keys: ['id'] }, // a song's course (docs/song-courses-plan.md)
    { name: 'beta', pattern: /^\/record(?:\/([\w-]+))?\/?$/, keys: ['token'] }, // the singers' page: My recordings
    { name: 'create', pattern: /^\/create(?:\/([\w-]+))?\/?$/, keys: ['draft'] },
    { name: 'ownChoir', pattern: /^\/t\/([\w-]+)\/choir\/?$/, keys: ['id'] }, // Hear yourself as a choir (views/own-choir.js)
    { name: 'scoreSheet', pattern: /^\/t\/([\w-]+)\/sheet\/?$/, keys: ['id'] }, // a library song's sheet music (views/score-sheet.js)
    { name: 'template', pattern: /^\/t\/([\w-]+)\/?$/, keys: ['id'] },
    { name: 'join', pattern: /^\/join\/([\w-]+)\/?$/, keys: ['token'] },
    { name: 'early', pattern: /^\/early\/([\w-]+)\/?$/, keys: ['code'] },
    { name: 'invite', pattern: /^\/invite\/([\w-]+)\/?$/, keys: ['code'] },
    { name: 'groups', pattern: /^\/groups\/?$/, keys: [] },
    { name: 'group', pattern: /^\/groups\/([\w-]+)\/?$/, keys: ['id'] },
    { name: 'groupSet', pattern: /^\/groups\/([\w-]+)\/set\/?$/, keys: ['id'] }, // Practise the set (behind practice_set)
    { name: 'away', pattern: /^\/away\/?$/, keys: [] }, // Practise away (behind practice_set; Plus, the first song free)
    { name: 'choirTogether', pattern: /^\/choir\/join\/([\w-]+)\/?$/, keys: ['token'] }, // a choir with friends: the join (views/choir-together.js)
    { name: 'choir', pattern: /^\/choir\/([\w-]+)\/?$/, keys: ['token'] },
    { name: 'challenge', pattern: /^\/challenge\/([\w-]+)\/?$/, keys: ['token'] },
    { name: 'moved', pattern: /^\/moved\/?$/, keys: [] },
    { name: 'contact', pattern: /^\/contact\/?$/, keys: [] },
    { name: 'notices', pattern: /^\/notices\/?$/, keys: [] }, // a signed-in person's statements of reasons (views/notices.js)
    { name: 'notice', pattern: /^\/notice\/?$/, keys: [] }, // one, by the private link in its email
    { name: 'cooldown', pattern: /^\/cooldown\/?$/, keys: [] },
    { name: 'warmup', pattern: /^\/warmup\/?$/, keys: [] }, // a teacher's warm-up: /warmup#<code> (js/warmup.js)
    { name: 'fresh', pattern: /^\/start-fresh\/?$/, keys: [] },
    { name: 'ideas', pattern: /^\/ideas\/?$/, keys: [] },
    { name: 'requests', pattern: /^\/requests\/?$/, keys: [] }, // song requests (N7)
    { name: 'voices', pattern: /^\/voices\/?$/, keys: [] }, // Lend your voice (views/voices.js)
    // Fly the Song, a singing game (docs/kite-game-plan.md; the route's name is its first, the kite's): staff only,
    // linked from nowhere, until the fly_song switch is on (js/fly-song.js). Hillel, 2026-12-21: "change the URL to
    // /fly-the-song"; its first address is gone.
    { name: 'kite', pattern: /^\/fly-the-song\/?$/, keys: [] },
    { name: 'idea', pattern: /^\/ideas\/([\w-]+)\/?$/, keys: ['id'] },
    { name: 'projects', pattern: /^\/?$/, keys: [] },
];

/** Where an address that moved is now: the singers' page was /beta until 2026-12-08, and links already sent open it for ever. Pure. */
export const movedTo = (path) => path.replace(/^\/beta(?=\/|$)/, '/record');

// Addresses in the account's emails ("Your data is ready", "A new sign-in"), each a place in Settings (views/settings.js, emailed).
const EMAILED = new Map([['/account/export', '/settings#data'], ['/account/password', '/settings#password']]);
export const emailedTo = (path) => EMAILED.get(path.replace(/\/$/, '')) ?? null;

function resolve(path) {
    const emailed = emailedTo(path);
    if (emailed) {
        history.replaceState(history.state ?? {}, '', emailed);
        path = location.pathname;
    }
    const now = movedTo(path);
    if (now !== path) {
        history.replaceState(history.state ?? {}, '', now + location.search + location.hash);
        path = now;
    }
    for (const candidate of routes) {
        const match = path.match(candidate.pattern);
        if (match) {
            route.name = candidate.name;
            route.params = Object.fromEntries(candidate.keys.map((key, i) => [key, match[i + 1]]));
            return;
        }
    }
    route.name = 'projects';
    route.params = {};
    history.replaceState({}, '', '/');
}

export function navigate(path, { replace = false } = {}) {
    // Each page remembers the page it was opened from, in its own history entry, for goBack().
    const from = replace ? history.state?.from ?? null : location.pathname + location.search;
    history[replace ? 'replaceState' : 'pushState']({ from }, '', path);
    resolve(location.pathname);
    window.scrollTo(0, 0);
}

/**
 * Back to the page this one was opened from (the browser's own Back, so the history stays
 * honest), or to `fallback` when it was opened cold: a shared link, a new tab, a bookmark.
 */
export function goBack(fallback = '/') {
    if (history.state?.from) history.back();
    else navigate(fallback, { replace: true });
}

/** The page goBack() opens: the one this page was opened from, or `fallback` when it was opened cold. */
export const backPath = (fallback = '/') => (history.state?.from ?? fallback).split(/[?#]/)[0];

/**
 * Back to `path` when that's where this page was opened from (the browser's own Back, so the history
 * doesn't grow a loop), else to `path` itself.
 */
export function backTo(path) {
    if (history.state?.from === path) history.back();
    else navigate(path);
}

window.addEventListener('popstate', () => resolve(location.pathname));
resolve(location.pathname);

// "A new version is ready" (docs/roadmap.md, L; Hillel's request): the build the server runs (/up,
// public, contract/api.md "The version") against the one this page started with, asked on opening,
// when the app comes back to the front, and every few minutes while it's open (never more than once
// in 30 seconds). A service worker taking over, or the API saying this app is too old (426), says
// the same. The prompt (components/version.js) waits while someone sings, and Refresh saves first.

import { reactive } from 'vue';

/** The build a worker serves (its sw.js?build=), or null: none, or the local server's 'dev'. Pure, for the tests. */
export function workerBuild(controller) {
    try {
        const build = controller ? new URL(controller.scriptURL).searchParams.get('build') : null;
        return build && build !== 'dev' ? build : null;
    } catch {
        return null;
    }
}

/**
 * `loaded`: the build this page's files are, which is its worker's as the page started (Sentry JAVASCRIPT-G, 2026-11-29:
 * a page an old build's worker served had taken the server's newer build as its own, so its views were imported from the
 * new build beside its old modules), or the server's first answer for a page the network served; `now`: the server's;
 * `ready`: a newer one is there.
 */
export const version = reactive({ loaded: workerBuild(globalThis.navigator?.serviceWorker?.controller), now: null, builtAt: null, ready: false });

const EVERY_MS = 5 * 60 * 1000;
const AT_MOST_MS = 30 * 1000;
/** A view about to load takes an answer this fresh rather than ask again (js/lazy.js): several load as a screen opens. */
export const FRESH_MS = 10 * 1000;
/** How long a caller waits for the answer (every view does before it's imported: js/lazy.js), then goes on as when offline. */
export const WAIT_MS = 3000;
/** How long the question itself may stay open: its answer still counts when it comes. */
export const GIVE_UP_MS = 30 * 1000;

/** The server's build now: `{ build, builtAt }`, or null (offline, no server, or no answer in GIVE_UP_MS). */
async function serverBuild() {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), GIVE_UP_MS);
    try {
        const response = await fetch('/up', { cache: 'no-store', headers: { Accept: 'application/json' }, signal: stop.signal });
        if (!response.ok) return null;
        const answer = await response.json();
        return answer?.build ? answer : null;
    } catch (error) {
        console.debug('The version was not read', error); // offline: asked again later
        return null;
    } finally {
        clearTimeout(timer);
    }
}

/** What asks: `ask` gives the server's build, `state` takes it in. The app has one, checkVersion below; the tests make their own. */
export function versionAsker({ ask = serverBuild, state = version } = {}) {
    let asked = 0; // when the server was last asked
    let answered = -Infinity; // when the newest question it answered was put (performance.now, which no clock change moves)
    let asking = null; // the question under way: whoever asks meanwhile has its answer

    function put() {
        const sent = performance.now(); // a deploy may land while the answer is on its way
        asked = Date.now();
        const question = { slow: false };
        question.told = ask()
            .then((found) => {
                if (!found || sent < answered) return; // an older question's late answer never puts its build back
                answered = sent;
                state.loaded ??= found.build;
                state.now = found.build;
                state.builtAt = found.builtAt ?? null;
                if (found.build !== state.loaded) state.ready = true;
            })
            .finally(() => {
                if (asking === question) asking = null;
            });
        return question;
    }

    return async function check({ now = false, within = null, waitMs = WAIT_MS } = {}) {
        // One that already kept someone waiting too long isn't joined: the next to ask puts a new one.
        if (!asking || asking.slow) {
            if (within !== null ? performance.now() - answered < within : !now && Date.now() - asked < AT_MOST_MS) return;
            asking = put();
        }
        const question = asking;
        let timer = null;
        const enough = new Promise((resolve) => {
            timer = setTimeout(() => {
                question.slow = true;
                resolve();
            }, waitMs);
        });
        await Promise.race([question.told, enough]).finally(() => clearTimeout(timer));
    };
}

/**
 * Asks the server which build it runs: at most every 30 seconds, or at once with `now`, or, with `within`, unless it
 * answered in the last so many milliseconds. One question at a time, shared by everyone who asks while it's under way
 * (Fly the Song's opening asked seven times, five of them at the same moment: docs/performance.md, "A busy day"). Waits
 * `waitMs` at most; an answer after that is still taken in, so the next view, or the prompt, knows of a new build.
 */
export const checkVersion = versionAsker();

/** A newer version found another way (a service worker took over, or the API said 426). */
export function newVersionFound() {
    version.ready = true;
}

let started = false;

/** Starts asking: now, on coming back to the front, and every few minutes. */
export function watchVersion() {
    if (started) return;
    started = true;
    checkVersion({ now: true });
    // Another build's worker took this page over (another tab asked it to): what the page imports from now on would be
    // that build's, beside this one's modules in memory, so it counts as old and a view opened next reloads instead.
    navigator.serviceWorker?.addEventListener('controllerchange', () => {
        const build = workerBuild(navigator.serviceWorker.controller);
        if (build && version.loaded && build !== version.loaded) version.ready = true;
    });
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkVersion());
    window.addEventListener('focus', () => checkVersion());
    setInterval(() => document.visibilityState === 'visible' && checkVersion(), EVERY_MS);
}

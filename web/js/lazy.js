// Views loaded when first opened (main.js). A page left open across a deploy holds the old version's
// shared modules in memory; a view imported into it now would come from the new version and mix the
// two (an export that isn't there, or worse, something that half works: Hillel's silent Play). So
// before a view loads, the server's build is asked (one answer serves the views opened within 10 seconds): newer than this page's, and the page reloads at
// the view's address instead, as one whole version. A view that still fails to load (a deploy half
// done) reloads once. A page that doesn't know its build yet (just opened: the home, say, loading
// as the app starts) skips the question, since a check then only learns the build it already has.
// After a first visit's lesson 1 words (js/i18n.js), a view waits for the rest of them.
//
// A view can also be fetched ahead (prefetch, main.js: the screens most often opened next, once the
// first is up and the browser idle). One already imported opens at once, with no question: it is
// this page's own version, imported while nothing newer was known.

import { checkVersion, FRESH_MS, version } from './version.js';
import { reloadIntoNew } from './sw-update.js';
import { allWords } from './i18n.js';
import { mayReload } from './stores/session-live.js';
import { session as tabStorage } from './storage.js';

const RELOADED = 'stackapella.reloadedFor';
const never = () => new Promise(() => {}); // the page is going: nothing renders meanwhile

/** A loader for defineAsyncComponent: the view, from the same version as the page, or a reload. Its `prefetch()` imports it ahead. */
// The reload goes into the new build (its waiting worker first): a plain reload would be served the old build again, and
// this view's open would reload again, for good (sw.js serves a page its own build's files: js/sw-update.js).
export function lazyView(load, { reload = () => reloadIntoNew({ build: version.now }), check = checkVersion, state = version, path = () => location.pathname, words = allWords, may = mayReload } = {}) {
    let view = null; // once imported, opened or fetched ahead
    const loader = async () => {
        if (view) return view;
        if (state.loaded != null) await check({ within: FRESH_MS });
        // A take that isn't saved would go with the reload: kept, the view opens from this page's own build (sw.js).
        if (state.ready && (await may({ once: true }))) {
            reload();
            return never();
        }
        try {
            [view] = await Promise.all([load(), words()]);
            tabStorage.remove(RELOADED);
            return view;
        } catch (error) {
            // Two builds' modules met (an export the old one lacks): boot-watch.js takes the page whole from the network, once.
            if (globalThis.stackapellaRecoverMixed?.(error?.message)) return never();
            if (tabStorage.get(RELOADED) === path() || !(await may())) throw error; // reloaded once already: say so
            console.warn('A view did not load: reloading as one version', error);
            tabStorage.set(RELOADED, path());
            reload();
            return never();
        }
    };
    /** Whether the view is in (opened or fetched ahead), so a first use won't wait for it. */
    loader.loaded = () => !!view;
    /** Imports the view ahead, unless a newer version is waiting (then the next open reloads, as above). A failure is left for that open. */
    loader.prefetch = async () => {
        if (view || state.ready) return;
        try {
            view = await load();
        } catch (error) {
            console.info('A view was not fetched ahead; it loads when opened', error?.message ?? error);
        }
    };
    return loader;
}

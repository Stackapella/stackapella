// Views loaded later come from the page's own version (js/lazy.js): a newer build on the server, or
// a view that fails to load, reloads the page instead of mixing two versions.
import { lazyView } from '/js/lazy.js';
import { versionAsker, WAIT_MS } from '/js/version.js';
import { session as tabStorage } from '/js/storage.js';
import { assert, test } from './harness.js';

const quickly = (promise) => Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('pending'), 50))]);

test('lazy: the same build loads the view', async () => {
    let reloads = 0;
    let checks = 0;
    const load = lazyView(async () => 'view', { reload: () => reloads++, check: async () => checks++, state: { ready: false, loaded: 'b1' } });
    assert((await load()) === 'view' && reloads === 0 && checks === 1, 'asked, loaded, no reload');
});

test('lazy: a page just opened (its build not known yet) loads the view without asking', async () => {
    let checks = 0;
    const load = lazyView(async () => 'home', { reload: () => {}, check: async () => checks++, state: { ready: false, loaded: null } });
    assert((await load()) === 'home' && checks === 0, 'no version round trip before the first view');
});

test('lazy: a newer build on the server reloads instead of importing into an old page', async () => {
    let reloads = 0;
    let imported = false;
    const load = lazyView(async () => (imported = true), { reload: () => reloads++, check: async () => {}, state: { ready: true } });
    assert((await quickly(load())) === 'pending' && reloads === 1 && !imported, 'reloaded, nothing imported');
});

test('lazy: with a take that isn\'t saved, and kept when asked, the view opens from this build instead of a reload', async () => {
    let reloads = 0;
    const load = lazyView(async () => 'view', { reload: () => reloads++, check: async () => {}, state: { ready: true }, may: async () => false });
    assert((await load()) === 'view' && reloads === 0, 'reloaded');
});

test('lazy: a view that fails to load reloads once, then says so', async () => {
    tabStorage.remove('stackapella.reloadedFor');
    let reloads = 0;
    const options = { reload: () => reloads++, check: async () => {}, state: { ready: false }, path: () => '/t/x' };
    const load = lazyView(async () => { throw new SyntaxError("The requested module doesn't provide an export"); }, options);
    assert((await quickly(load())) === 'pending' && reloads === 1, 'the first failure reloads');
    let thrown = null;
    await load().catch((error) => (thrown = error));
    assert(thrown instanceof SyntaxError && reloads === 1, 'the second throws, no loop');
    tabStorage.remove('stackapella.reloadedFor');
});

test('lazy: a view fetched ahead opens at once, without asking the server again', async () => {
    let checks = 0;
    let imports = 0;
    const load = lazyView(async () => (imports++, 'settings'), { reload: () => {}, check: async () => checks++, state: { ready: false, loaded: 'b1' }, words: async () => {} });
    await load.prefetch();
    assert((await load()) === 'settings' && imports === 1 && checks === 0, 'imported once, ahead, and opened with no version round trip');
});

test('lazy: nothing is fetched ahead once a newer version is waiting', async () => {
    let imports = 0;
    const load = lazyView(async () => imports++, { reload: () => {}, check: async () => {}, state: { ready: true, loaded: 'b1' } });
    await load.prefetch();
    assert(imports === 0, 'the next open reloads instead');
});

test('lazy: modules from two builds meeting (an export the old one lacks) hand the page to boot-watch\'s recovery, no plain reload', async () => {
    tabStorage.remove('stackapella.reloadedFor');
    const before = globalThis.stackapellaRecoverMixed;
    let said = null;
    globalThis.stackapellaRecoverMixed = (message) => ((said = message), true);
    try {
        let reloads = 0;
        const load = lazyView(async () => { throw new SyntaxError("Importing binding name 'tracksSold' is not found."); }, { reload: () => reloads++, check: async () => {}, state: { ready: false } });
        assert((await quickly(load())) === 'pending' && reloads === 0 && said?.includes('tracksSold'), 'recovered whole, not reloaded as it was');
    } finally {
        globalThis.stackapellaRecoverMixed = before;
        tabStorage.remove('stackapella.reloadedFor');
    }
});

test('version: a server that never says its build holds a view back only a moment, and the view opens', async () => {
    const state = { loaded: 'one', now: null, builtAt: null, ready: false };
    const check = versionAsker({ ask: () => new Promise(() => {}), state });
    const began = performance.now();
    const load = lazyView(async () => 'the flight', { reload: () => { throw new Error('nothing newer is known'); }, check: (options) => check({ ...options, waitMs: 60 }), state, words: async () => {} });
    assert((await load()) === 'the flight', 'the view opens');
    assert(performance.now() - began >= 55, 'after waiting for the answer');
    assert(!state.ready && state.now === null, 'and nothing is made up about the build');
    assert(WAIT_MS <= 3000, 'a person waits three seconds at most');
});

test('version: an answer that comes too late for one view is known to the next, which reloads into the new build', async () => {
    const state = { loaded: 'one', now: null, builtAt: null, ready: false };
    let answer;
    let reloads = 0;
    const check = versionAsker({ ask: () => new Promise((resolve) => (answer = resolve)), state });
    const slow = (options) => check({ ...options, waitMs: 20 });
    const open = (name) => lazyView(async () => name, { reload: () => reloads++, check: slow, state, words: async () => {} });
    assert((await open('first')()) === 'first', 'the first opens without it');
    answer({ build: 'two', builtAt: '2026-12-23T16:00:00Z' });
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert(state.now === 'two' && state.ready, 'the late answer is taken in');
    open('second')(); // never settles: the page is going
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert(reloads === 1, 'the next one goes to the new build');
});

test('version: asked again after no answer, the new build is known; an older question answered last changes nothing', async () => {
    const state = { loaded: 'one', now: null, builtAt: null, ready: false };
    const answers = [];
    const check = versionAsker({ ask: () => new Promise((resolve) => answers.push(resolve)), state });
    await check({ now: true, waitMs: 10 });
    const again = check({ now: true, waitMs: 1000 });
    assert(answers.length === 2, 'a question that kept someone waiting too long isn\'t joined');
    answers[1]({ build: 'two' });
    await again;
    assert(state.now === 'two' && state.ready, 'the second answer');
    answers[0]({ build: 'one' });
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert(state.now === 'two' && state.ready, 'the first, late, doesn\'t put the old build back');
});

test('version: a view that joins a question under way waits its own time, no longer, and one patient caller still has the answer', async () => {
    const state = { loaded: null, now: null, builtAt: null, ready: false };
    let answer;
    let asked = 0;
    const check = versionAsker({ ask: () => (asked++, new Promise((resolve) => (answer = resolve))), state });
    const patient = check({ now: true, waitMs: 2000 }); // the worker's installer (main.js)
    await check({ within: 1000, waitMs: 20 });
    assert(asked === 1 && state.now === null, `the view went on without it: asked ${asked}`);
    answer({ build: 'one' });
    await patient;
    assert(state.loaded === 'one' && state.now === 'one' && !state.ready, 'the build the worker is registered with');
});

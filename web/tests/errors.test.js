// Error reporting (js/errors.js): the envelope Sentry reads, and what never goes in it.
import { describeBrowser, envelopeFor, eventFor, framesOf, importState, injected, isNoise, scrubPath } from '/js/errors.js';
import { assert, test } from './harness.js';

test('errors: token addresses are reported as their pattern, never with the token or a query', () => {
    assert(scrubPath('/invite/AbC123xyz?ref=hn') === '/invite/:token', scrubPath('/invite/AbC123xyz?ref=hn'));
    assert(scrubPath('/join/tok') === '/join/:token' && scrubPath('/early/code') === '/early/:token', 'join and early');
    assert(scrubPath('/reset?token=abc&email=a@example.com') === '/reset/:token', scrubPath('/reset?token=abc'));
    assert(scrubPath('/p/abc-123/sing#x') === '/p/abc-123/sing', 'a song keeps its id');
    assert(scrubPath('/t/' + 'a'.repeat(40)) === '/t/:token', 'a long opaque segment');
});

test('errors: the envelope has the DSN, an event with the error and its frames, and no personal data', () => {
    const error = new TypeError('Cannot read x');
    error.stack = 'TypeError: Cannot read x\n    at play (https://app.example.com/js/views/sing.js?v=2:120:7)\n    at https://app.example.com/js/main.js:9:1';
    const event = eventFor(error, { path: '/invite/secret?x=1', ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', accountId: 'user-qz7', build: 'abc' }); // an account id given is never sent (its letters never appear in a hex id)
    const [header, item, body] = envelopeFor(event, 'https://key@o1.ingest.sentry.io/2').trim().split('\n');
    assert(JSON.parse(header).dsn === 'https://key@o1.ingest.sentry.io/2', 'the DSN the tunnel checks');
    assert(JSON.parse(item).type === 'event' && JSON.parse(item).length === new TextEncoder().encode(body).length, 'the item header');
    const sent = JSON.parse(body);
    const ex = sent.exception.values[0];
    assert(ex.type === 'TypeError' && ex.value === 'Cannot read x', JSON.stringify(ex));
    assert(ex.stacktrace.frames.length === 2 && ex.stacktrace.frames.at(-1).function === 'play' && ex.stacktrace.frames.at(-1).filename === 'https://app.example.com/js/views/sing.js', JSON.stringify(ex.stacktrace.frames));
    assert(sent.platform === 'javascript' && sent.release.endsWith('+abc'), sent.release);
    assert(sent.request.url.endsWith('/invite/:token') && !body.includes('secret'), sent.request.url);
    // No user at all, and the account id nowhere: no field equals it, and it isn't inside any text (the event's own ids
    // are hex, which can never spell it, so the check can't trip by chance).
    const fields = (value) => (value !== null && typeof value === 'object' ? Object.values(value).flatMap(fields) : [value]);
    assert(!('user' in sent) && !fields(sent).includes('user-qz7') && !body.includes('user-qz7'), 'no user at all: no id, name, email or IP');
    assert(sent.contexts.browser.name === 'Chrome' && sent.contexts.os.name === 'macOS', JSON.stringify(sent.contexts));
    assert(!eventFor(error, {}).user, 'signed out: no user either');
});

test('errors: extensions, resize loops and aborted fetches are noise; Firefox frames are read', () => {
    // A stack with frames, none of them ours or the pinned CDN's: someone else's script (the coordinator, 2026-11-10).
    assert(isNoise({ name: 'TypeError', message: 'x is undefined', stack: 'TypeError: x is undefined\n    at inject (https://cdn.example-wallet.io/inpage.js:3:10)\n    at https://cdn.example-wallet.io/inpage.js:1:1' }), 'a stack of only another site\'s frames');
    assert(!isNoise({ name: 'TypeError', message: "Cannot read properties of undefined (reading 'tone')", stack: "TypeError: Cannot read properties of undefined (reading 'tone')\n    at Proxy.render (eval at uv (https://cdn.jsdelivr.net/npm/vue@3.5.44/dist/vue.esm-browser.prod.js:14:318), <anonymous>:95:9)\n    at S (https://cdn.jsdelivr.net/npm/vue@3.5.44/dist/vue.esm-browser.prod.js:7:1)" }), 'a template error, its frames in Vue on the pinned CDN');
    assert(!isNoise({ name: 'TypeError', message: 'navigate is not a function', stack: 'TypeError: navigate is not a function\n    at onClick (https://app.stackapella.com/js/components/course-wall.js:51:3)' }), 'a frame of ours');
    assert(!isNoise({ name: 'Error', message: 'a rejection', stack: '' }), 'no frames at all: still reported');
    assert(!isNoise({ name: 'Error', message: 'boom', stack: 'Error: boom\n    at window.boom (<anonymous>:1:44)' }), 'only an address-less frame (eval\'d code): still reported');
    assert(isNoise({ name: 'Error', message: 'ResizeObserver loop completed with undelivered notifications.' }), 'resize');
    assert(isNoise({ name: 'AbortError', message: 'The user aborted a request.' }), 'aborted');
    assert(isNoise({ name: 'Error', message: 'x', stack: 'f@chrome-extension://abc/x.js:1:1' }), 'extension');
    assert(!isNoise(new Error('real')), 'a real error');
    assert(isNoise({ name: 'TypeError', message: "undefined is not an object (evaluating 'window.__firefox__.reader')", stack: 'global code@https://stackapella.com/learn/1-comfortable:1:1' }), "Firefox for iOS's injected Reader View script");
    assert(isNoise({ name: 'ReferenceError', message: "Can't find variable: __gCrWeb" }), "Chrome for iOS's injected script");
    assert(isNoise({ name: 'TypeError', message: "undefined is not an object (evaluating 'window.ethereum.selectedAddress = undefined')", stack: 'global code@https://app.stackapella.com/:1:16' }), "a crypto wallet browser's injected script (Sentry JAVASCRIPT-4)");
    assert(!isNoise({ name: 'TypeError', message: "undefined is not an object (evaluating 'state.selected')", stack: 'global code@https://app.stackapella.com/:1:16' }), 'a real error on line 1 of our own page still reports');
    assert(isNoise({ name: 'Error', message: 'Script error.', filename: '', stack: '' }), "a cross-origin script's hidden error, as window.onerror gives it");
    assert(framesOf('play@https://h/js/a.js:3:4').length === 1, 'Firefox frames');
    assert(describeBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1').os.name === 'iOS', 'iOS');
});

test('errors: a failed import says whether the page was left dead, and nothing else', () => {
    const failed = { name: 'TypeError', message: 'Importing a module script failed.', stack: '' };
    const page = () => ({ import_started: 'yes', import_screen: 'no', import_visible: 'yes' });
    const event = eventFor(failed, { path: '/learn/1-comfortable', pageState: page });
    assert(event.tags.import_started === 'yes' && event.tags.import_screen === 'no' && event.tags.import_visible === 'yes', JSON.stringify(event.tags));
    for (const message of ['Failed to fetch dynamically imported module: https://app.example.com/js/x.js', 'error loading dynamically imported module: https://app.example.com/js/x.js']) {
        assert(eventFor({ name: 'TypeError', message, stack: '' }, { pageState: page }).tags.import_screen === 'no', message);
    }
    assert(!('import_screen' in eventFor(new TypeError('x is undefined'), { pageState: page }).tags), 'any other error: no page state');
    // Read from the page: yes or no only.
    const doc = { getElementById: () => ({ childElementCount: 3 }), querySelector: () => null, visibilityState: 'hidden' };
    const state = importState(doc, { stackapellaStarted: true });
    assert(JSON.stringify(state) === JSON.stringify({ import_started: 'yes', import_screen: 'yes', import_visible: 'no' }), JSON.stringify(state));
    assert(importState({ ...doc, querySelector: () => ({}) }, {}).import_screen === 'no', 'a loading screen is no screen');
    assert(importState({ ...doc, getElementById: () => null }, {}).import_started === 'no', 'not started');
});

test('errors: a script injected into the page (every frame at the page itself, past its last line) goes as info, tagged', () => {
    // Sentry JAVASCRIPT-7, as Safari on iOS gave it: two minified functions calling each other on "line 230" of the
    // 69-line /learn/1-match, called from lines 191 to 201: an in-app browser's script, none of ours.
    const page = `${location.origin}/learn/1-match`;
    const loop = Array.from({ length: 6 }, (_, i) => (i % 2 ? `tk@${page}:230:418` : `rk@${page}:230:70`));
    const stack = [...loop, `@${page}:201:358`, `@${page}:194:39`, `@${page}:191:249`, `@${page}:194:68`].join('\n');
    const overflow = { name: 'RangeError', message: 'Maximum call stack size exceeded.', stack };
    assert(injected(stack, { lines: 69 }), 'every frame past the page\'s last line');
    const event = eventFor(overflow, { path: '/learn/1-match', pageLines: 69 });
    assert(event.level === 'info' && event.tags.injected === 'true', JSON.stringify({ level: event.level, tags: event.tags }));
    assert(!isNoise(overflow), 'still sent: visible in Sentry, never dropped');
    // Any frame of ours, or one within the page's own lines, or one without an address: ours, an error as ever.
    assert(!injected(`${stack}\nplay@${location.origin}/js/views/learn.js:12:3`, { lines: 69 }), 'a frame in a script file of ours');
    assert(!injected(`rk@${page}:12:7`, { lines: 69 }), 'within the page\'s own lines');
    assert(!injected(`    at render (<anonymous>:95:9)\n    at rk (${page}:230:70)`, { lines: 69 }), 'an eval\'d frame (no address) among them');
    assert(!injected(`rk@https://cdn.jsdelivr.net/npm/vue@3.5.44/dist/vue.esm-browser.prod.js:7:1`, { lines: 69 }), 'Vue on the pinned CDN');
    assert(!injected('', { lines: 69 }), 'no frames at all');
    const ours = eventFor({ name: 'TypeError', message: 'x', stack: `play@${location.origin}/js/views/learn.js:12:3` }, { pageLines: 69 });
    assert(ours.level === 'error' && !('injected' in ours.tags), JSON.stringify(ours.tags));
});

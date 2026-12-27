// Home's two iOS Safari errors (Sentry, 2026-12-13): a song's dialog read its versions' words from a list its template
// didn't have (JAVASCRIPT-V, X), and a sheet closed before its first tick focused a panel that was gone (JAVASCRIPT-T).
import { versionLabel } from '/js/components/song-sheet.js';
import { Modal } from '/js/components/ui.js';
import { t } from '/js/i18n.js';
import { assert, test } from './harness.js';

test('song versions: every name has a label on its switch, its own words or itself in capitals', () => {
    for (const name of ['us', 'uk', 'en', 'de']) {
        const label = versionLabel(name);
        assert(typeof label === 'string' && label !== '' && label !== `templates.versions.${name}`, `${name}: ${label}`);
    }
    assert(versionLabel('fr') === 'FR', `a version the list doesn't know: ${versionLabel('fr')}`);
    assert(versionLabel(undefined) === '' && versionLabel(null) === '', 'no name: nothing, never an error');
});

test('a sheet closed before its first tick: nothing to focus, and no error', async () => {
    const { createApp, nextTick } = await import('vue');
    const failed = [];
    const caught = (event) => failed.push(String(event.reason?.message ?? event.reason));
    window.addEventListener('unhandledrejection', caught);
    const el = document.createElement('div');
    const app = createApp(Modal, { title: 'A sheet' });
    app.config.errorHandler = (error) => failed.push(String(error?.message ?? error));
    app.config.globalProperties.t = t; // as the app gives every template its words
    try {
        app.mount(el);
        app.unmount(); // closed at once, as Home's dialogs can be when they mount at idle or a first tap
        await nextTick();
        await new Promise((resolve) => queueMicrotask(resolve));
        // A Tab after it's gone, on the key listener it took away.
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    } finally {
        window.removeEventListener('unhandledrejection', caught);
    }
    assert(failed.length === 0, `errors: ${failed.join('; ')}`);
});

// Files split so that the app's first screens load less (docs/performance.md, 2026-12-27): what a page opened before that release asks
// the old names for is still there, and the first screens' lists haven't taken the rest back.
import * as dialogs from '/js/components/dialogs.js';
import * as theory from '/js/theory.js';
import { HeadphonesDialog } from '/js/components/headphones.js';
import { TemplateDialog, versionLabel } from '/js/components/song-sheet.js';
import * as bars from '/js/bars.js';
import { keyName } from '/js/song-key.js';
import { micError } from '/js/components/mic.js';
import { assert, test } from './harness.js';

test("split files: dialogs.js and theory.js still give on what moved out of them", () => {
    assert(dialogs.TemplateDialog === TemplateDialog && dialogs.versionLabel === versionLabel, "a song's sheet");
    assert(dialogs.HeadphonesDialog === HeadphonesDialog && dialogs.micError === micError, 'the headphones question and the mic error');
    assert(Object.keys(bars).every((name) => theory[name] === bars[name]) && theory.keyName === keyName, "a song's bars and a key's name");
});

test("split files: no first screen's list has the admin's calls, the studio's dialogs, the song builder's theory or the welcome back", async () => {
    const source = await (await fetch('/js/preload.js')).text();
    for (const path of ['/js/admin/', '/js/components/dialogs.js', '/js/theory.js', '/js/components/welcome-back.js']) assert(!source.includes(`'${path}`), `${path} is fetched ahead again: what imports it?`);
});

// Sing's session as the rest of the app reads it (recording, playing, counting in), without loading its store: the
// store (js/stores/session.js, with the studio's mixing, trimming and sync) puts itself here when a screen that sings
// loads it. Until then nothing is being sung, and lesson 1 on a first visit doesn't download it (2026-11-08).
import { shallowReactive, shallowRef } from 'vue';

/** The session store once it's loaded, else null. */
export const liveSession = shallowRef(null);

/**
 * Takes that couldn't be saved, held only by this page (session.js, "A take that can't be saved"): whether there are any, and one more try for them all.
 * `agreed`: they've said that these may go; `stay`: that they're to stay.
 */
export const notSaved = shallowReactive({ any: () => false, save: async () => true, agreed: false, stay: false });

/**
 * Before the page is reloaded, or left for another site's: true with nothing to lose. A take that isn't saved is tried once more, and still not saved, they're
 * asked. `once`: not again when they've said that it's to stay, for a reload the app can do without.
 */
export async function mayReload({ once = false } = {}) {
    if (!notSaved.any()) return true;
    if (once && notSaved.stay) return false;
    if (await notSaved.save()) return true;
    const [{ confirmAction }, { t }] = await Promise.all([import('../components/confirm.js'), import('../i18n.js')]);
    const go = await confirmAction({ title: t('studio.unsaved.leave.title'), body: t('studio.unsaved.leave.body'), action: t('studio.unsaved.leave.go'), cancel: t('studio.unsaved.leave.stay') });
    Object.assign(notSaved, { agreed: go, stay: !go });
    return go;
}

/** Whether Sing is recording, playing or counting in now (never before its store has loaded). */
export function sessionBusy() {
    const session = liveSession.value;
    return !!session && (session.recording || session.playing || session.countIn !== null);
}

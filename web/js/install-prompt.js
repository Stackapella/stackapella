// Chrome's offer to install, kept from the start (it comes once, early): on its own, so the app's first screen listens for it
// without the install card's code (components/install.js; the app prefetch budget, 2026-12-11).
import { reactive } from 'vue';
import { keys, persist } from './db.js';
import { first } from './funnel.js';

/** Chrome's kept install offer (the session wrap asks with it too). */
export const install = reactive({ prompt: null });

/** Chrome's offer to install, kept for the card (call once, at start). */
export function listenForInstall() {
    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        install.prompt = event;
    });
    window.addEventListener('appinstalled', () => {
        install.prompt = null;
        first('f_install'); // the funnel: installed on this device
        askToKeep();
    });
}

/**
 * The browser asked again to keep what's here, once this is an installed app with songs in it: Chrome says yes to one more
 * readily (docs/guest-storage-plan.md). Never in Firefox, which asks the person each time: there the first recording asks,
 * and that's all (stores/projects.js). Resolves to the answer, or null where nothing was asked.
 */
export async function askToKeep({ agent = navigator.userAgent, storage = navigator.storage, songs = () => keys('projects'), ask = persist } = {}) {
    if (/Firefox|FxiOS/.test(agent) || !storage?.persist) return null;
    try {
        if ((await storage.persisted?.()) || !(await songs()).length) return null;
        return await ask();
    } catch (error) {
        console.info('Whether the browser keeps what is here is not known', error?.message ?? error);
        return null;
    }
}

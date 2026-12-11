// Chrome's offer to install, kept from the start (it comes once, early): on its own, so the app's first screen listens for it
// without the install card's code (components/install.js; the app prefetch budget, 2026-12-11).
import { reactive } from 'vue';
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
    });
}

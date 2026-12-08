// You + choir's switch (Hillel, 2026-12-08): an AI choir made in the singer's key around their own real voice, on the result
// a tap away. Built, and off until Hillel has heard it. ?youchoir=1 previews it in a tab (0 stops).

import { session } from './storage.js';

/** The launch's one switch. */
export const YOU_CHOIR = false;
const PREVIEW = 'stackapella.youChoir'; // this tab previews it: '1'

/** Whether You + choir is on here: launched, or previewed in this tab. */
export function youChoirOn() {
    const asked = new URLSearchParams(location.search).get('youchoir');
    if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');
    return YOU_CHOIR || session.get(PREVIEW) === '1';
}

/** The song it starts with: the recommended tune, whose whole is nine seconds longer than its opening. */
export const YOU_CHOIR_SONG = 'amazing-grace';

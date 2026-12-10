// One path's switch (js/one-path.js), on its own so Home and the workout can ask it without the plan's stores. Off until
// Hillel turns it on; ?onepath=1 previews it in a tab (0 to stop).

import { session } from './storage.js';

/** The one switch. */
export const ONE_PATH = false;
const PREVIEW = 'stackapella.onePath'; // this tab previews it: '1'

/** Whether One path is on here: switched on, or previewed in this tab. */
export function onePathOn() {
    const asked = new URLSearchParams(location.search).get('onepath');
    if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');
    return ONE_PATH || session.get(PREVIEW) === '1';
}

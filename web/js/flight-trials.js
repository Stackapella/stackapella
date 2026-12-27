// Ways to fly being tried, or tried without (docs/fly-easy-plan.md, 6): `?waits` in a link turns one on for whoever opens it, and `?waits=0` (or `=off`) turns it off,
// whatever the switch says and whoever they are. It holds until the tab is closed, whatever song and page come next. Kept in the tab alone, and never sent anywhere.

import { session as tab } from './storage.js';

const said = new Map(); // for a browser that keeps nothing

/** What a link asked for in this tab: true, false, or null when none did. */
export function tried(name, search = location.search) {
    const asked = new URLSearchParams(search).get(name);
    if (asked !== null) {
        const wanted = !['0', 'off'].includes(asked);
        said.set(name, wanted);
        tab.set(`stackapella.trial.${name}`, wanted ? '1' : '0');
    }
    const kept = tab.get(`stackapella.trial.${name}`);
    return said.get(name) ?? (kept === '1' ? true : kept === '0' ? false : null);
}

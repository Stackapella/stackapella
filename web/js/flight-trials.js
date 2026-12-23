// Ways to fly being tried with a few people (docs/fly-easy-plan.md, 6): on for whoever opens a link with `?waits`, and off for everyone else. Once asked for
// it's on until the tab is closed, whatever song and page come next; `?waits=off` ends it. Kept in the tab alone, and never sent anywhere.

import { session as tab } from './storage.js';

const on = new Set(); // for a browser that keeps nothing

export function trying(name, search = location.search) {
    const asked = new URLSearchParams(search).get(name);
    if (asked !== null) {
        const wanted = asked !== 'off';
        on[wanted ? 'add' : 'delete'](name);
        if (wanted) tab.set(`stackapella.trial.${name}`, '1');
        else tab.remove(`stackapella.trial.${name}`);
    }
    return on.has(name) || tab.get(`stackapella.trial.${name}`) === '1';
}

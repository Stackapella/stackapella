// What's in season in the library for this singer (docs/retention-plan.md, section 4, idea 5): a song in a collection
// that's in season (carols until 26 December). Home's three picks carry at most one such song, with a small tag, and only
// one that fits the singer's range. The New tag (a song opened since this device last looked) is gone (Hillel,
// 2026-11-29: next_part's line on the song card does that job); the device still keeps when it last looked, which costs
// nothing. Nothing goes to the server but the anonymous counts (home_new_shown, home_new_tap, read for the Carol season
// tag until 12-27).

import { local } from './storage.js';

const KEY = 'stackapella.library.lookedAt';

/** When this device last looked at the library (ISO), or null before the first time. */
export function lastLooked() {
    const at = local.get(KEY);
    return at && !Number.isNaN(Date.parse(at)) ? at : null;
}

/** Looked at the library now (Browse all opened); a first visit starts the clock without calling anything new. */
export function lookedNow(now = new Date()) {
    local.set(KEY, now.toISOString());
}

/** A song's news for this singer, or null: 'season' (its collection is in season today). Songs the app carries have none. */
export function songNews(song, now = new Date()) {
    const until = song?.season?.until ? Date.parse(`${song.season.until}T23:59:59`) : NaN;
    return !Number.isNaN(until) && now.getTime() <= until ? { kind: 'season', season: song.season.key } : null;
}

/**
 * The one pick to tag among songs in Home's order (best for the singer first): the first with news that fits the
 * range (`fits(song)`), or null. `items` are `{ tpl }`.
 */
export function newsPick(items, { fits, now = new Date() }) {
    for (const item of items) {
        const news = songNews(item.tpl, now);
        if (news && fits(item.tpl)) return { item, ...news };
    }
    return null;
}

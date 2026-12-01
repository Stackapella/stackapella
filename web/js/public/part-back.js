// Welcome back on a part page (ai-voice, 2026-12-01; behind part_welcome_back): each part page this device opens is kept
// with the local day it was last opened, and coming back to the same part on a later local day shows the page's one
// quiet line once that day ("Welcome back: carry on with Amazing Grace, alto."). A part page in Spanish is the same part
// as its English one. Only the page's address and a day are kept, on this device alone, like site-back.js; blocked
// storage shows nothing and keeps nothing.

import { local } from '../storage.js';
import { localDay } from './site-back.js';

const KEY = 'stackapella.site.parts';
const KEEP = 40; // the parts last opened; older ones go

/** The part a page's address names, the same in every language: "/es/songs/amazing-grace/alto" is "amazing-grace/alto". */
export function partOf(path) {
    const m = /^(?:\/[a-z]{2})?\/songs\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/.exec(path ?? '');
    return m && m[2] !== 'chords' ? `${m[1]}/${m[2]}` : null;
}

function read() {
    try {
        const kept = JSON.parse(local.get(KEY) ?? '{}');
        return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {};
    } catch {
        return {}; // unreadable: started again
    }
}

/**
 * Keeps this visit to `path`'s part and answers whether to welcome it back: true when it was last opened on an earlier
 * local day, once (the day is kept now, so the next page that day says nothing). False for a first visit, the same day,
 * any other page, or storage that won't keep it.
 */
export function partBack(path = location.pathname, at = Date.now()) {
    const part = partOf(path);
    if (!part) return false;
    const today = localDay(at);
    const kept = read();
    const last = kept[part];
    delete kept[part];
    kept[part] = today; // the newest last, so the oldest go first
    const parts = Object.keys(kept);
    for (const old of parts.slice(0, Math.max(0, parts.length - KEEP))) delete kept[old];
    local.set(KEY, JSON.stringify(kept));
    if (local.get(KEY) === null) return false; // nothing kept: nothing to come back to
    return typeof last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(last) && last < today;
}

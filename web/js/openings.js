// A song's opening, for its lanes on Home (Hillel's designs, 2026-12-25: "each tile draws its own song"): the tune's first
// notes with their words and what the other parts sing meanwhile. Worked out here for a song whose notes the app
// carries, asked of the server (`templates.openings`) for the rest, a few songs at a time and only for the tiles in view.
// The rule here and there is the same (js/opening.js).

import { reactive } from 'vue';
import { api } from './api.js';
import { openingFrom } from './opening.js';

const own = new WeakMap();
// By id and version: the opening, 'asked' while it's on its way, or 'none' (withheld, unknown, or the request failed: see `missed`).
const got = reactive({});
const key = (song) => `${song.id}@${song.version ?? ''}`;

/** What's known of a song's opening: the opening, 'asked', 'none', or undefined when nobody has asked yet. */
export function openingOf(song) {
    if (!song) return 'none';
    if (song.parts?.some((p) => Array.isArray(p.guide?.notes))) {
        if (!own.has(song)) own.set(song, openingFrom(song) ?? 'none');
        return own.get(song);
    }
    return song.id ? got[key(song)] : 'none';
}

const MOST = 24;
let waiting = new Map();
const missed = new Map(); // songs whose request failed: asked again back online, or with the next tiles that ask

function askMissed() {
    if (!missed.size) return;
    if (!waiting.size) setTimeout(ask, 30);
    for (const [id, song] of missed) waiting.set(id, song);
    missed.clear();
}
window.addEventListener('online', askMissed);

async function ask() {
    const songs = [...waiting.values()];
    waiting = new Map();
    for (let i = 0; i < songs.length; i += MOST) {
        const some = songs.slice(i, i + MOST);
        let found = [];
        try {
            found = (await api.templates.openings(some.map((s) => s.id))).data;
        } catch (error) {
            console.info('Song openings not loaded', error?.message ?? error); // the tiles keep their plain picture for now
            for (const song of some) missed.set(song.id, song);
        }
        for (const song of some) got[key(song)] = found.find((o) => o.id === song.id) ?? 'none';
    }
}

function want(song) {
    if (openingOf(song) !== undefined) return;
    got[key(song)] = 'asked';
    if (!waiting.size) setTimeout(ask, 30); // the tiles that come into view together go in one request
    waiting.set(song.id, song);
    askMissed();
}

let seen = null;
const songsIn = new WeakMap();

/** Asks for a song's opening once `el`, its tile, is in view or nearly. Returns the way to stop watching. */
export function whenInView(el, song) {
    if (openingOf(song) !== undefined) return () => {};
    if (!('IntersectionObserver' in window)) {
        want(song);
        return () => {};
    }
    seen ??= new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            seen.unobserve(entry.target);
            want(songsIn.get(entry.target));
        }
    }, { rootMargin: '200px' });
    songsIn.set(el, song);
    seen.observe(el);
    return () => seen.unobserve(el);
}

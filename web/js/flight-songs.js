// The songs Fly the Song can fly (docs/kite-game-plan.md, "Any song, and the picker", "Geo rights and deep links"): the
// library's open songs (templates.js listTemplates), without the ones withheld where the singer is (auth.config's list,
// js/withheld.js: read here because an admin's or editor's catalogue lists every song, and the game's staff see what a
// singer would). A song is flown from its notes, so whether a part has enough of them to fly is known once it's opened: the
// catalogue never carries notes. The view (views/kite.js) and its picker (components/flight-picker.js) read this.

import { ownCopy } from './group-songs.js';
import { matches } from './library-filter.js';
import { songTitle } from './song-titles.js';
import { entryFor, startingVersion } from './song-versions.js';
import { account, loadAuthConfig } from './stores/account.js';
import { loadProjects, projects, wholeSong } from './stores/projects.js';
import { canStart, listTemplates, loadTemplate, partsFor } from './templates.js';
import { tuneOf } from './kite-game.js';
import { withheldSongs } from './withheld.js';

export const FIRST_SONG = 'amazing-grace'; // the song the game opens on, with no link
export const MIN_NOTES = 12; // a part with fewer notes is no flight (Auld Lang Syne's bass)

/** What a link asks for (/fly-the-song?song=<slug>&part=<key>, as the server's AppMeta reads it): `{ song, part, linked }`. */
export function flightAsk(search) {
    const query = new URLSearchParams(search);
    const asked = query.get('song');
    const song = /^[a-z0-9-]{1,120}$/.test(asked ?? '') ? asked : null;
    return { song, part: song ? query.get('part') : null, linked: asked !== null };
}

/**
 * A flight's own number, for a land of its own (flight-world/wander.js): a new one each time, so no two flights cross the same
 * country (Hillel, 2026-12-22). `?land=<n>` asks for one again: a test, a film, or a land someone wants to show.
 */
export function landFor(search, roll = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
    const asked = new URLSearchParams(search).get('land');
    return /^\d{1,10}$/.test(asked ?? '') ? Number(asked) >>> 0 : roll();
}

/** The game's address for a song and part: the tune is the song's own link. `search`: the address's other parameters, kept. */
export function flightPath(song, part = null, search = '') {
    const query = new URLSearchParams(search);
    query.delete('part');
    query.set('song', song);
    if (part) query.set('part', part);
    return `/fly-the-song?${query}`;
}

/** The songs of `list` a singer may fly here: open, startable on their account, and the version it opens not withheld. */
export function songsToFly(list, { withheld, signedIn }) {
    return list.filter((song) => song.reviewed && canStart(song, signedIn) && !withheld.has(startingVersion(song)));
}

/** The song a link or a tap names among those (a song, or one of its versions), or null: unknown, closed or withheld here. */
export function songNamed(songs, id, { withheld }) {
    return !id || withheld.has(id) ? null : entryFor(songs, id);
}

/** A song's parts long enough to fly, in the song's order: `{ key, name, tune }`. */
export function partsToFly(template) {
    const tune = tuneOf(template);
    return partsFor(template)
        .filter((part) => part.kind !== 'instrument' && part.guide.notes.filter((note) => Number.isFinite(note.pitch)).length >= MIN_NOTES)
        .map((part) => ({ key: part.key, name: part.name, tune: part.key === tune.key }));
}

/** The part a flight is of: the one asked for when it flies, else the tune, else the song's first that does. */
export const partFor = (parts, asked) => parts.find((part) => part.key === asked) ?? parts.find((part) => part.tune) ?? parts[0] ?? null;

/** The picker's list for what's typed, A to Z by the title shown. */
export function searchSongs(songs, query, lang) {
    const collator = new Intl.Collator(lang, { sensitivity: 'base' });
    return songs.filter((song) => matches(song, query, lang, songTitle)).sort((a, b) => collator.compare(songTitle(a), songTitle(b)));
}

/** The songs to fly here, and what's withheld: `{ songs, withheld }`. */
export async function loadSongsToFly() {
    // Offline, the list auth.config sent last (withheldSongs reads the kept one).
    const config = await loadAuthConfig().catch((error) => (console.info('The withheld songs are the last known', error?.message ?? error), null));
    const withheld = withheldSongs(config);
    return { songs: songsToFly(await listTemplates({ drafts: false }), { withheld, signedIn: !!account.me }), withheld };
}

/**
 * A song to fly, with its notes: `{ template, parts }`, or null when none of its parts is long enough. The singer's own
 * copy when they have one (its arrangement and its tempo are what the take is recorded and scored on), else the library's.
 */
export async function openSong(id) {
    if (!projects.loaded) await loadProjects();
    let own = ownCopy(id);
    if (own?.taste) own = await wholeSong(own.id); // a guest's first phrase, now signed in: the whole song in its place
    const template = own?.template ? { ...own.template, tempo: own.bpm || own.template.tempo } : await loadTemplate(id);
    const parts = partsToFly(template);
    return parts.length ? { template, parts } : null;
}

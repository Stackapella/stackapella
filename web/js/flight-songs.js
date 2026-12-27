// The songs Fly the Song can fly (docs/kite-game-plan.md, "Any song, and the picker", "Geo rights and deep links"): the
// library's open songs (templates.js listTemplates), without the ones withheld where the singer is (auth.config's list,
// js/withheld.js: read here because an admin's or editor's catalogue lists every song, and staff see what a
// singer would). A song is flown from its notes, so whether a part has enough of them to fly is known once it's opened: the
// catalogue never carries notes. The view (views/kite.js) and its picker (components/flight-picker.js) read this.

import { flies } from './fly-song.js';
import { ROUNDS } from './flight-round.js';
import { copySinging, ownCopy } from './group-songs.js';
import { matches } from './library-filter.js';
import { songTitle } from './song-titles.js';
import { entryFor, startingVersion } from './song-versions.js';
import { account, loadAuthConfig } from './stores/account.js';
import { loadProjects, projects, wholeSong } from './stores/projects.js';
import { canStart, listTemplates, loadTemplate, partsFor } from './templates.js';
import { tuneOf } from './kite-game.js';
import { withheldSongs } from './withheld.js';

export const FIRST_SONG = 'twinkle-twinkle-little-star'; // what the game opens on, every visit with no link (Hillel, 2026-12-23): a song everyone knows, short and easy
export const STAND_IN = 'michael-row'; // where that one can't be had: withheld in a country, or not in a list kept from before it opened
export const NEXT_SONG = 'amazing-grace'; // offered after it, by name, on the end card
/** The four offered first, before all the songs (Hillel, 2026-12-23: "start with twinkle by default, they can see 3 more options highlighted"): the ones a real singer sings in several keys. In this order; this is the one place that names them. */
export const FOUR_SONGS = [FIRST_SONG, NEXT_SONG, 'happy-birthday', 'row-row-row'];
/** And one more after them, by the app's language: a song in it that its singers know from childhood (the coordinator, 2026-12-27). It sings whole for a guest too (templates.js FREE_SONGS). */
export const FIFTH_SONGS = { es: 'los-pollitos-dicen' };
export { MIN_NOTES } from './fly-song.js';

/** What a link asks for (/fly-the-song?song=<slug>&part=<key>, as the server's AppMeta reads it): `{ song, part, linked }`. */
export function flightAsk(search) {
    const query = new URLSearchParams(search);
    const asked = query.get('song');
    const song = /^[a-z0-9-]{1,120}$/.test(asked ?? '') ? asked : null;
    return { song, part: song ? query.get('part') : null, linked: asked !== null };
}

/**
 * How the game was opened, from its own address (the counts flight_from:<door> and flight_flew:<door>; config/counts.php flight_doors):
 * back to a flight of theirs, a shared flight, the game's own page, one of our pages' cards, any other tagged link (a post's), or none.
 * Only the door is counted, never the tag.
 */
export function flightDoor(search) {
    const query = new URLSearchParams(search);
    const ref = query.get('ref') ?? '';
    if (query.has('flown')) return 'kept';
    if (query.has('with') || ref.startsWith('h-')) return 'shared';
    if (ref === 'games-page') return 'page';
    if (/^(fly-[a-z]+|song-fly|part-fly(-end)?)$/.test(ref)) return 'card';
    return ref ? 'link' : 'none';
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

/** The open songs of `list` a guest needs a free account to start (their notes come only with one): a link to one asks for it. */
export const songsWithAccount = (list, { withheld, signedIn }) => songsToFly(list, { withheld, signedIn: true }).filter((song) => !canStart(song, signedIn));

/** Whether the song named opens for a guest too. */
export const opensForGuests = (songs, id) => songs.some((song) => song.id === id && canStart(song, false));

/** Where a guest's link to one of those goes: the free account, which comes back to that flight. */
export const accountToFly = ({ pathname, search }) => `/signin?mode=signup&for=library&next=${encodeURIComponent(pathname + search)}`;

/** The song a link or a tap names among those (a song, or one of its versions), or null: unknown, closed or withheld here. */
export function songNamed(songs, id, { withheld }) {
    return !id || withheld.has(id) ? null : entryFor(songs, id);
}

/** A song's parts long enough to fly, in the song's order: `{ key, name, tune }`. */
export function partsToFly(template) {
    const tune = tuneOf(template);
    return partsFor(template)
        .filter(flies)
        .map((part) => ({ key: part.key, name: part.name, tune: part.key === tune.key }));
}

/** The part a flight is of: the one asked for when it flies, else the tune, else the song's first that does. */
export const partFor = (parts, asked) => parts.find((part) => part.key === asked) ?? parts.find((part) => part.tune) ?? parts[0] ?? null;

/** Those of the four that open here, of `songs`, as the picker shows them, and after them the one more `lang` has; one that needs an account a guest hasn't isn't among them. */
export const fourToFly = (songs, lang = 'en') => [...FOUR_SONGS, FIFTH_SONGS[String(lang).split('-')[0]]].map((id) => songNamed(songs, id, { withheld: new Set() })).filter(Boolean);

/**
 * After the song everyone starts on, the first harmony there is to offer somebody who has never sung one here: a round (flight-round.js), the same tune again over their own voice, so there are no new
 * notes and it always sounds good. The song it's sung in, of `songs`; null once they've flown that (`best`, by song or song/part), sung any harmony, or when it isn't open here.
 */
export function firstRound(songs, song, best) {
    if (song !== FIRST_SONG || best[ROUNDS[0]] || Object.keys(best).some((key) => key.includes('/'))) return null;
    return songNamed(songs, ROUNDS[0], { withheld: new Set() });
}

/** A song's name as the game says it: a flight is one voice, so not that it's a round (the library, the song's page and the list of all songs say so). */
export const flownTitle = (song) => songTitle(song).replace(/ \(round\)$/, '');

/** The picker's list for what's typed: the song the game opens on, then by how hard each is to sing (`hard`, a number by id; fly-song-facts.js), and A to Z by the title shown where that isn't known. */
export function searchSongs(songs, query, lang, hard = () => Infinity) {
    const collator = new Intl.Collator(lang, { sensitivity: 'base' });
    const at = (song) => (song.id === FIRST_SONG ? -1 : (hard(song.id) ?? Infinity));
    return songs.filter((song) => matches(song, query, lang, songTitle))
        .map((song) => [song, at(song)])
        .sort(([a, x], [b, y]) => (x === y ? collator.compare(songTitle(a), songTitle(b)) : x - y))
        .map(([song]) => song);
}

const EASIER = 0.3; // of how hard a tune is (fly-song-facts.js): less than this isn't heard as easier

/**
 * An easier song than `id` to go to next, or null: of `order` (easiestFirst's), the easiest they haven't flown well yet (`well(id)`), so the way up is a step at a time.
 * The song the game opens on comes before the rest, as in the list of all: everyone knows it.
 */
export function easierSong(order, id, well = () => false) {
    const here = order.find((one) => startingVersion(one.song) === id || one.song.id === id)?.hard ?? Infinity;
    const easier = order.filter((one) => one.hard <= here - EASIER && !well(startingVersion(one.song)));
    return (easier.find((one) => one.song.id === FIRST_SONG) ?? easier[0])?.song ?? null;
}

/** The songs to fly here, those a guest needs an account for, and what's withheld: `{ songs, withAccount, withheld }`. */
export async function loadSongsToFly() {
    // Offline, the list auth.config sent last (withheldSongs reads the kept one).
    const config = await loadAuthConfig().catch((error) => (console.info('The withheld songs are the last known', error?.message ?? error), null));
    const withheld = withheldSongs(config);
    const list = await listTemplates({ drafts: false });
    const here = { withheld, signedIn: !!account.me };
    return { songs: songsToFly(list, here), withAccount: songsWithAccount(list, here), withheld };
}

/**
 * A song to fly, with its notes: `{ template, parts }`, or null when none of its parts is long enough. The singer's own
 * copy when they have one that sings the song as it is now (its arrangement and its tempo are what the take is recorded and scored on), else the
 * library's: a song given new notes is flown with them, and the copy of the old ones stays as it was.
 */
export async function openSong(id) {
    if (!projects.loaded) await loadProjects();
    const last = ownCopy(id);
    const whole = last?.taste ? await wholeSong(last.id) : null; // a guest's first phrase, now signed in: the whole song in its place
    const now = await loadTemplate(id).catch((error) => {
        if (!last?.template || last.taste) throw error;
        console.info('The song as it is now did not come: the copy here is flown', error?.message ?? error);
        return last.template;
    });
    const own = whole ?? copySinging(now);
    const template = own?.template ? { ...own.template, tempo: own.bpm || own.template.tempo } : now;
    const parts = partsToFly(template);
    return parts.length ? { template, parts } : null;
}

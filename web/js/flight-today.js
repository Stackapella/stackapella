// The song of the day in Fly the Song (docs/decisions.md, 2026-12-27): one song offered on the start to somebody who has flown before, picked for their voice, one small step harder
// than what they last flew well. Made here on the device from what the game keeps on it already; nothing is sent. The same all day, another the next. A day missed is never spoken of.

import { octaveFit } from './dsp.js';
import { worldFor } from './flight-world/worlds.js';
import { FIRST_SONG } from './flight-songs.js';
import { startingVersion } from './song-versions.js';

const NEAR = 5; // the songs just above (or just under) what they flew, which the day chooses among
const WELL = 2; // stars
const UNTRIED = 12; // semitones: the reach of a tune offered to a voice nobody has measured, an octave
const FURTHER = 2; // and over the widest they've flown well

const FIRST = 7; // songs of the day, whatever their stars, and then
const [WON, THREE] = [3, 3]; // till so many songs have this many stars: they're offered songs everybody knows, so a newcomer is never asked to fly one they've never heard
const FORTNIGHT = 13; // days before today whose songs aren't offered again
const EVERYWHERE = ['twinkle-twinkle-little-star', 'happy-birthday', 'are-you-sleeping', 'row-row-row', 'amazing-grace', 'ode-to-joy', 'brahms-lullaby', 'jingle-bells', 'silent-night', 'auld-lang-syne'];
const STEP = 2.5; // and how much harder one of those may be (fly-song-facts.js, hardOf): they're few, so five of them on is a long way up
/** Those, by the app's language: the tunes its singers have known since childhood. A song that isn't here is no worse, only less known. */
export const EVERYONES = {
    en: [...EVERYWHERE, 'michael-row', 'three-blind-mice', 'londons-burning', 'home-on-the-range', 'drunken-sailor', 'daisy-bell', 'danny-boy', 'greensleeves', 'swing-low',
        'let-me-call-you-sweetheart', 'the-water-is-wide', 'loch-lomond', 'skye-boat-song',
        'joy-to-the-world', 'deck-the-halls', 'away-in-a-manger', 'the-first-noel', 'we-three-kings', 'the-twelve-days-of-christmas'],
    es: ['los-pollitos-dicen', 'las-mananitas', 'la-paloma', 'noche-de-paz', 'pastores-a-belen', ...EVERYWHERE, 'michael-row', 'drunken-sailor', 'greensleeves', 'danny-boy'],
};
const IN_WORDS = { es: 5 }; // the first so many have its own words, and come before the tunes known with others

const FAITH = ['hymn', 'gospel', 'spiritual', 'sacred', 'jewish'];
const CAROLS = ['christmas', 'carol', 'villancico'];
const FEASTS = ['easter', 'thanksgiving', 'hanukkah', 'passover', 'purim'];
const NEW_YEAR = { from: '12-26', until: '01-25' }; // to Burns Night

/** The day where they are, as a number that goes up by one at their midnight. */
export const dayOf = (date = new Date()) => Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
const dateOf = (day) => new Date(day * 86400000).toISOString().slice(0, 10);

const genresOf = (song) => [song?.genre ?? []].flat().map((name) => String(name).trim().toLowerCase());
const isAny = (song, kinds) => genresOf(song).some((name) => kinds.includes(name));

/** A song of a season only in it: carols while the catalogue says they are (its `season`), a feast's never by itself, Auld Lang Syne around New Year. */
export function inSeason(song, day) {
    const date = dateOf(day);
    if (isAny(song, CAROLS)) return !!song.season && (!song.season.until || date <= song.season.until);
    if (isAny(song, FEASTS)) return false;
    return !isAny(song, ['new year']) || date.slice(5) >= NEW_YEAR.from || date.slice(5) <= NEW_YEAR.until;
}

/** The range of a song's tune: the part marked as it where the notes are here, a barbershop song's lead, else its first. */
const tuneRange = ({ parts }) => (parts.find((part) => part.melody) ?? parts.find((part) => part.key === 'lead') ?? parts[0])?.range ?? null;
const reachOf = (song) => (tuneRange(song) ? tuneRange(song).high - tuneRange(song).low : Infinity);

/** A best with the day of a flight of it, and the most stars of that day (`best` as flight-better.js leaves it, `had` the one before). One with nothing caught (0) is no day of it. */
export function onDay(best, had, stars, day) {
    const { day: was, dayStars = 0 } = had ?? {};
    if (!stars) return was === undefined ? best : { ...best, day: was, dayStars };
    return { ...best, day, dayStars: was === day ? Math.max(dayStars, stars) : stars };
}

/**
 * The song for `day`: `{ id, why }`, or null when there's none. `why`: 'step' (a small step up), 'land' (that, and a land they haven't seen), 'easy' (after a day with one star: as
 * easy or easier) or 'again' (every song has been flown well: the one longest ago). `songs`: the ones that open here, as the catalogue lists them; `best`: by song (or song/part),
 * `{ stars, day, dayStars }`; `starsOf(best, id)`: how many stars one shows; `order`: easiestFirst (fly-song-facts.js); `range`: theirs, or null; `lands`: the worlds seen; `past`: the ones
 * offered lately, not again; `among`: only of these, by id, and none a long way up, unless `far`, when it's the nearest there is.
 */
export function songFor(day, { songs, best, starsOf, order, range = null, lands = [], past = [], among = null, far = false }) {
    const flown = new Map(); // by song: its tune's best
    for (const song of songs) {
        const had = best[startingVersion(song)] ?? best[song.id];
        if (had) flown.set(song.id, { day: had.day ?? 0, stars: starsOf(had, startingVersion(song)), today: had.dayStars ?? 0 });
    }
    const ofFaith = songs.some((song) => isAny(song, FAITH) && song.summary && Object.keys(best).some((key) => [song.id, startingVersion(song)].includes(key.split('/')[0])));
    const well = (id) => (flown.get(id)?.stars ?? 0) >= WELL;
    const known = order(songs, startingVersion);
    const widest = Math.max(UNTRIED, ...known.filter(({ song }) => well(song.id)).map(({ song }) => reachOf(song) + FURTHER).filter(Number.isFinite));
    const fits = (song) => (range && tuneRange(song) ? !!octaveFit(range, tuneRange(song)) : reachOf(song) <= widest);
    // Songs of faith are there to be chosen, and offered by us only to somebody who has chosen one; the six in the app are everyone's, and so is a carol
    // everybody knows, in its season.
    const everyones = (song) => !song.summary || (!!among?.includes(song.id) && isAny(song, CAROLS));
    const open = known.filter(({ song }) => inSeason(song, day) && fits(song) && (everyones(song) || ofFaith || !isAny(song, FAITH)) && flown.get(song.id)?.day !== day);
    const some = open.filter(({ song }) => !past.includes(song.id) && (!among || among.includes(song.id)));
    const seen = new Set([...lands, ...songs.filter((song) => flown.has(song.id)).map((song) => worldFor(song))]);

    /** One of the nearest, a land they haven't seen first. */
    const one = (near, why) => {
        if (!near.length) return null;
        const unseen = near.filter(({ song }) => !seen.has(worldFor(song)));
        const from = unseen.length ? unseen : near;
        return { id: from[day % from.length].song.id, why: why === 'step' && unseen.length ? 'land' : why };
    };

    const tunes = known.filter(({ song }) => flown.has(song.id)).map((each) => ({ ...each, ...flown.get(each.song.id) }));
    const lastDay = Math.max(0, ...tunes.filter(({ today }) => today > 0).map((each) => each.day));
    const those = tunes.filter((each) => lastDay && each.day === lastDay && each.today > 0);
    if (those.length && Math.max(...those.map((each) => each.today)) < WELL) {
        const from = Math.min(...those.map((each) => each.hard));
        const easier = some.filter(({ song, hard }) => hard <= from && !those.some((each) => each.song === song)).slice(-NEAR);
        const same = open.filter(({ song }) => those.some((each) => each.song === song) && !past.includes(song.id));
        return one(easier, 'easy') ?? one(same.slice(0, 1), 'easy') ?? (far ? one(some.filter(({ hard }) => hard > from).slice(0, 1), 'step') : null);
    }
    const good = tunes.filter(({ song }) => well(song.id));
    const lately = Math.max(0, ...good.map((each) => each.day));
    const from = Math.max(0, ...good.filter((each) => each.day === lately).map((each) => each.hard));
    const fresh = some.filter(({ song }) => !well(song.id));
    const harder = fresh.filter(({ hard }) => hard > from && (!among || far || hard <= from + STEP)).slice(0, far ? 1 : NEAR);
    if (harder.length) return one(harder, good.length ? 'step' : 'easy');
    const easier = fresh.filter(({ hard }) => hard <= from);
    if (easier.length) return one(easier.slice(-NEAR), 'easy');
    if (fresh.length) return null; // all of them a long way up: another way of choosing has one
    const longest = some.filter(({ song }) => song.id !== FIRST_SONG || some.length === 1).sort((a, b) => flown.get(a.song.id).day - flown.get(b.song.id).day)[0];
    return longest ? { id: longest.song.id, why: 'again' } : null;
}

/**
 * Today's as it's kept (`{ day, id, why, past, nth }`, `past` the days before and their songs, `[day, id]`, `nth` how many days there has been one), made anew when the day is another or its song doesn't open any more. `lang`: the app's.
 * The first seven, and after them till three songs have three stars, it's one everybody knows, the ones with the language's own words first. Nothing comes twice in a fortnight while there's another that opens and fits;
 * with none (a guest has seven songs), the one offered longest ago may.
 */
export function todaysSong(kept, day, given) {
    if (kept?.day === day && given.songs.some((song) => song.id === kept.id)) return kept;
    const past = [...(kept?.past ?? []), ...(kept && kept.day !== day ? [[kept.day, kept.id]] : [])].filter(([was]) => was < day && was >= day - FORTNIGHT);
    const nth = (kept?.nth ?? 0) + (kept?.day === day ? 0 : 1);
    const { best, songs, starsOf } = given;
    const won = songs.filter((song) => [startingVersion(song), song.id].some((id) => best[id] && starsOf(best[id], id) >= THREE)).length;
    const lang = String(given.lang ?? 'en').split('-')[0];
    const everyones = EVERYONES[lang] ?? EVERYWHERE;
    const ways = nth > FIRST && won >= WON ? [{}, { far: true }] : [{ among: everyones.slice(0, IN_WORDS[lang] ?? 0) }, { among: everyones }, { among: everyones, far: true }, {}, { far: true }];
    for (let from = 0; from <= past.length; from++) {
        const lately = past.slice(from).map(([, id]) => id);
        for (const way of ways) {
            const found = songFor(day, { ...given, ...way, past: lately });
            if (found) return { day, ...found, past, nth };
        }
    }
    return null;
}

/** What was kept, read back. */
export function todayFrom(kept) {
    if (!Number.isInteger(kept?.day) || typeof kept.id !== 'string' || !['step', 'land', 'easy', 'again'].includes(kept.why)) return null;
    const past = (Array.isArray(kept.past) ? kept.past : []).filter((one) => Array.isArray(one) && Number.isInteger(one[0]) && typeof one[1] === 'string').slice(-FORTNIGHT);
    return { day: kept.day, id: kept.id, why: kept.why, past, nth: Number.isInteger(kept.nth) && kept.nth > 0 ? kept.nth : past.length + 1, ...(kept.shown === true ? { shown: true } : {}) };
}

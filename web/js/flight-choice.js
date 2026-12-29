// Which country a flight crosses (docs/fly-worlds-plan.md, "Never the same twice running"): a number rolled for it, and from a few dozen rolls the
// one that differs most from this device's last flights: another first picture, another skyline, other weather, other places, another
// surprise. How often a rare moment comes is decided first, by its own odds, so choosing never changes them; but until a singer has met
// their first, each flight without one makes the next a little likelier. Pure, unit-tested (tests/flight-choice.test.js).
//
// What it goes by stays on this device: the last few flights' numbers, their worlds' and their moments' (`record.last`), how many have
// been flown, how many since a rare one, and which rare ones it has met (`record.seen`), so the same one doesn't come again till most of the
// others have; and for each song the small surprise last seen in it (`record.small`), so its next flight has another. Nothing of it is ever sent.

import { after as next, MOST_FLIGHT, numbered, picked as land } from './flight-world/books.js';
import { journeyFor, pictureSeed, seedOf, worldFor, WORLDS, worldsOf } from './flight-world/worlds.js';
import { GARDEN, gardenAt, morningFor } from './flight-world/mornings.js';
import { openingFor } from './flight-world/opening.js';
import { fartherOf, wanderFor } from './flight-world/wander.js';
import { drawOf, flightWith, happens, MOMENTS, momentsFor, ODDS } from './flight-world/wonders/moments.js';

const KEEP = 7; // flights looked back on
const ROLLS = 28; // lands to choose from
const NAMES = Object.keys(WORLDS);
const MOST = Math.floor(0.75 * Object.values(MOMENTS).filter(({ tier }) => tier !== 'often').length); // the rare ones and legends remembered: past that the oldest may come again

/** A song's very first flight on a device, where one has been picked by eye. Twinkle's is to be looked at again when its rings change: the land is shaped round them. */
export const FIRST_LANDS = { 'amazing-grace': land(26), 'twinkle-twinkle-little-star': land(2), 'michael-row': land(2) };

const SONGS = 60; // songs whose last small surprise is remembered

export const NEW = { last: [], flown: 0, dry: 0, met: 0, seen: [], small: [] };

/** What of a land a singer would notice, by name. */
export function lookOf(world, course, flight) {
    const today = wanderFor(world, flight);
    const morning = morningFor(world, flight, true);
    const journey = journeyFor(world, course, flight, fartherOf(world, flight));
    const { openings, land } = worldsOf(flight)[world];
    return {
        opening: openingFor({ seed: pictureSeed(world, flight), course, flip: morning.flip, among: openings, sea: land === 'isle', BEAT: 3.5 }).name,
        skyline: today.skyline.name, weather: today.weather, second: journey[1]?.place, first: journey[0].place, night: journey.at(-1).place, sun: morning.flip, season: today.season.name,
        lie: today.valley.lie, evening: today.mood, morning: gardenAt(world, flight) ? GARDEN.sky : morning.sky, through: today.red ? 'red canyon' : today.canyon ? 'canyon' : today.through[0] ?? null, rock: today.rock,
    };
}
/** How much it matters that each is another than last time: the first picture and what stands along the sky most of all. */
const MATTERS = { opening: 4, skyline: 4, weather: 3, second: 3, through: 2, first: 2, evening: 2, morning: 2, night: 1, sun: 2, season: 1, lie: 1 };

const WONDER = 2; // how much a land's own wonder counts for each time it came of late: it's to be hoped for, never to be counted on

const family = (tall) => (tall === 'window' ? 'bridge' : tall); // where there's no room for a window's sill, a bridge stands there (canyon.js)
/** Whether a Red Canyon has the same great rock as the last one flown, or the same low one: never twice running. */
const sameRock = (rock, before) => { const last = rock && before.find(({ look }) => look.rock)?.look.rock; return !!last && (family(rock.tall) === family(last.tall) || rock.low === last.low); };

/** How like the last flights one is: 0 like none of them. The last counts for most: its first picture and its skyline never come twice running where there's another, nor a land's own wonder three times. */
function likeness(look, { own, moments }, before) {
    const third = before.length > 1 && own.some(({ name }) => before[0].own.includes(name) && before[1].own.includes(name));
    return before.reduce((sum, was, i) => {
        const same = Object.entries(MATTERS).reduce((t, [key, much]) => t + (look[key] === was.look[key] ? much : 0), 0);
        const again = moments.filter(({ name }) => was.moments.includes(seedOf(name))).length;
        const wonders = own.filter(({ name }) => was.own.includes(name)).length;
        return sum + (same + 8 * again + WONDER * wonders) * 0.62 ** i + (i || !(look.opening === was.look.opening || look.skyline === was.look.skyline) ? 0 : 100);
    }, (third ? 100 : 0) + (sameRock(look.rock, before) ? 100 : 0));
}

/** How much a rare one already met counts against a flight: enough to choose any other, and where all have been met, the one longest ago. */
const metBefore = (moments, seen) => moments.reduce((sum, { name, tier }) => {
    const ago = tier === 'often' ? -1 : seen.indexOf(seedOf(name));
    return sum + (ago < 0 ? 0 : 60 + 60 * (1 - ago / seen.length));
}, 0);

/** The small surprises of the last flight of this song that had any, as they're kept. */
const lastSmall = (record, course) => record.small?.find(([song]) => song === seedOf(course.song?.id ?? ''))?.slice(1) ?? [];
const AGAIN = 60; // how much that same one counts against a flight: enough to choose any other, never enough to choose the last flight's own skyline

const EARLY = 3; // flights: a new singer's first are of the loveliest, and no legend is spent on them
/** The chance the next flight has a rare moment or a legend: always the same, but for a singer who has met none yet, for whom it rises a little with each flight past the third. */
export function chanceOf({ dry = 0, met = 0 } = NEW) {
    const usual = ODDS.rare + ODDS.legend;
    return met ? usual : Math.min(0.5, usual + 0.035 * Math.max(0, dry - EARLY + 1));
}

const FAIR = ['clear', 'fair', 'heaped', 'high'];
const GRAND = ['great', 'twins', 'sisters', 'row', 'giant'];
const plainness = (look, { own, moments }) => (FAIR.includes(look.weather) ? 0 : 14) + (GRAND.includes(look.skyline) ? 0 : 5) + (own.length ? 0 : 3) + (moments.length ? 0 : 4);

/** A new flight's number for this song, given what this device has flown (`record`) and `first`, whether it has never flown this song. */
export function chooseLand(course, record = NEW, { first = false, roll = () => crypto.getRandomValues(new Uint32Array(1))[0] } = {}) {
    const world = worldFor(course.song);
    const picked = FIRST_LANDS[course.song?.id];
    if (first && picked !== undefined && !record.last.some(([flight]) => flight === picked)) return picked;
    const before = record.last.map(([flight, at, ...moments]) => ({ look: lookOf(NAMES[at] ?? world, course, flight), moments, own: happens(NAMES[at] ?? world, course, flight).own.map(({ name }) => name) }));
    const small = lastSmall(record, course);
    // Which kind of flight comes first, by the odds alone. A likelier first rare moment is a rare one, never more legends.
    const early = record.flown < EARLY;
    const luck = roll() / 2 ** 32;
    const kind = luck < ODDS.legend && !early ? 'legend' : luck < chanceOf(record) ? 'rare' : luck < chanceOf(record) + ODDS.gift ? 'gift' : null;
    let best = null;
    for (let found = 0, tries = 0; found < ROLLS && tries < 200 * ROLLS; tries++) {
        const flight = numbered(roll());
        if (drawOf(flight).tier !== kind) continue;
        const look = lookOf(world, course, flight);
        if (early && look.through === 'red canyon') continue; // a surprise, for a singer who knows the rings by now
        const what = happens(world, course, flight);
        if (early && what.moments.some(({ name }) => name === 'lighttube')) continue; // nor lights that close round the way
        found += 1;
        const like = likeness(look, what, before) + metBefore(what.moments, record.seen) + (what.moments.some(({ name, tier }) => tier === 'often' && small.includes(seedOf(name))) ? AGAIN : 0) + (early ? plainness(look, what) : 0);
        if (!best || like < best.like) best = { flight, like };
    }
    return best?.flight ?? numbered(roll());
}

/** The record once `flight` is in the air. */
export function flownNow(record, course, flight) {
    const world = worldFor(course.song, flight);
    const moments = momentsFor(world, course, flight);
    const rare = moments.filter(({ tier }) => tier !== 'often').map(({ name }) => seedOf(name));
    const small = moments.filter(({ tier }) => tier === 'often').map(({ name }) => seedOf(name));
    const song = seedOf(course.song?.id ?? '');
    const met = rare.length > 0;
    return {
        last: [[flight, NAMES.indexOf(world), ...moments.map(({ name }) => seedOf(name))], ...record.last].slice(0, KEEP),
        flown: record.flown + 1, dry: met ? 0 : record.dry + 1, met: record.met || met ? 1 : 0,
        seen: [...rare, ...record.seen.filter((one) => !rare.includes(one))].slice(0, MOST),
        small: small.length ? [[song, ...small], ...(record.small ?? []).filter(([one]) => one !== song)].slice(0, SONGS) : record.small ?? [],
    };
}

/** The worlds of the last flights kept in it. */
export const landsSeen = (record) => record.last.map(([, at]) => NAMES[at]).filter(Boolean);

/** A record read back, whatever was kept. */
export function recordFrom(kept) {
    const whole = (n) => (Number.isInteger(n) && n >= 0 ? n : 0);
    const last = Array.isArray(kept?.last) ? kept.last.filter((one) => Array.isArray(one) && one.length >= 2 && one.every((n) => Number.isInteger(n) && n >= 0)).slice(0, KEEP) : [];
    const seen = Array.isArray(kept?.seen) ? kept.seen.filter((one) => Number.isInteger(one) && one >= 0).slice(0, MOST) : [];
    const small = Array.isArray(kept?.small) ? kept.small.filter((one) => Array.isArray(one) && one.length >= 2 && one.every((n) => Number.isInteger(n) && n >= 0)).slice(0, SONGS) : [];
    return { last, flown: whole(kept?.flown), dry: whole(kept?.dry), met: kept?.met ? 1 : 0, seen, small };
}

/**
 * The country an address asks for, or null: `?land=<n>`, one again (a test, a film, a land someone wants to show); for staff `?moment=<name>`, the first
 * flight from there on (or `after` the last one, flying again) that truly has it (wonders/moments.js).
 */
export function landAsked(search, course, { staff = false, after = null } = {}) {
    const query = new URLSearchParams(search);
    const asked = /^\d{1,15}$/.test(query.get('land') ?? '') ? Number(query.get('land')) : null;
    const land = asked !== null && asked <= MOST_FLIGHT ? asked : null;
    const moment = staff ? query.get('moment') : null;
    if (!moment) return land;
    const found = flightWith(moment, course, { from: land ?? (after === null ? numbered(0) : next(after)) });
    if (found === null) console.info(`No flight of this song has "${moment}"`);
    return found ?? land;
}

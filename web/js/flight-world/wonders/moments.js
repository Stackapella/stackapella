// What may happen on a flight, how often, and when in the song (docs/fly-worlds-plan.md, "Moments"): a small surprise on most flights, a rare
// moment on one in eight, a legend on one in a hundred. The northern lights were a gift, on one in fifteen; from the fourth book they're over every night (`lightsOf`). Pure, but for `drawingsFor`, which fetches what a flight's own moments are painted
// by; unit-tested over thousands of flights (tests/flight-moments.test.js).
//
// Everything is drawn from the flight's number and the song, so a flight watched again, shared, flown with by a friend or saved as a video
// has the same moments. The music calls each: it comes in, or is at its best, on the highest note, a held one, or the first of a phrase. One
// at a time: a moment has the time from its coming to its going to itself, clear of the world's own wonder, of any great bridge or canyon, and
// of the ending. From the day flights can be shared, a change to what a number means is a new book of chances (../books.js).

import { after, bookOf, numbered } from '../books.js';
import { sceneryFor } from '../far-places.js';
import { tubeOf } from '../tube-way.js';
import { fartherOf, wanderFor } from '../wander.js';
import { dice, hourAt, journeyFor, seedOf, worldFor, worldsOf } from '../worlds.js';
import { MOMENTS as GUESTS } from './rare-guests.js';
import { MOMENTS as HOUSE } from './rare-house.js';
import { MOMENTS as SKY } from './rare-sky.js';
import { spanOf, wondersFor } from './when.js';

const LOOKS = { ...HOUSE, ...SKY, ...GUESTS };
const whole = new Map();
/** The moments of a flight's book: when and how likely each is (books/), and what it looks like (the rare-*.js tables). */
export function momentsOf(flight = null) {
    const { moments } = bookOf(flight);
    if (!whole.has(moments)) whole.set(moments, Object.fromEntries(Object.entries(moments).map(([name, chances]) => [name, { ...LOOKS[name], ...chances }])));
    return whole.get(moments);
}
export const MOMENTS = momentsOf(); // as they are today
export const { odds: ODDS } = bookOf(); // the share of flights that have one of each

const FIRST = 5; // seconds: the first picture and the lift-off are composed, and have nothing else in them
const PAST = 2; // seconds after the last note that the last of one in the sky may still be going: the rings are only on their way up
const BETWEEN = 2; // seconds of nothing between two
const BEAT = 3.5; // units of way a beat (kite-watercolor.js)
const LONG = 110; // seconds of song: from here there's time for a second small surprise

const none = (flight) => flight === null || flight === undefined;

/** What a number draws, before the world or the song has a say. */
export function drawOf(flight) {
    const { odds, own: keeps } = bookOf(flight);
    const roll = dice(flight ^ 0x4d6f6d);
    const [luck, often, own] = [roll(), roll(), roll()];
    const rare = odds.legend + odds.rare;
    return { tier: luck < odds.legend ? 'legend' : luck < rare ? 'rare' : luck < rare + (odds.gift ?? 0) ? 'gift' : null, often: often < odds.often, own: own < keeps };
}

/** The beats that may call one, best first where there are several. The song's own, whichever part of it is flown (kite-game.js, `calls`). */
function callsOf(course) {
    const { peak, held = [], last } = course.calls ?? { peak: course.peak?.beat, last: course.notes?.at(-1)?.beat };
    const some = (beat) => (beat === undefined ? [] : [beat]);
    return { peak: some(peak), held, last: some(last), breath: course.phrases.map(([start]) => start).filter((start) => start > 2) };
}

const meets = (a, b, gap) => a.from < b.to + gap && b.from < a.to + gap;

/**
 * A flight's moments and its world's own wonders, those that keep their hour: `{ moments: [{ name, tier, stage, beat, from, to }], own }`, in beats: `beat` its note,
 * `from` to `to` all the time any of it is there. One at the sunrise has `dawn`, and stands after the end.
 */
export function happens(world, course, flight) {
    const book = bookOf(flight);
    const own = wondersFor(world, course, book);
    if (none(flight)) return { moments: [], own };
    const all = momentsOf(flight);
    const its = worldsOf(flight)[world];
    const seed = flight; // whole, book and all: the dice take only its last 32 bits
    const spb = course.secondsPerBeat;
    const draw = drawOf(seed);
    const { weather } = wanderFor(world, seed);
    const journey = journeyFor(world, course, seed, fartherOf(world, flight));
    const calls = callsOf(course);
    const kept = draw.own ? own.map((one) => ({ ...one, ...spanOf(one, course, book) })) : [];
    const moments = [];
    const gap = BETWEEN / spb;
    const hourOf = (beat) => hourAt(its, beat / course.beats);

    /** Where `name` could come in among what's already there: its note and its span, or null. */
    const place = (name, taken) => {
        const { hours: [first, last], calls: by, lead, lasts, stage, places = null, beside = [], open = false } = all[name];
        if (by[0] === 'dawn') return taken.some((one) => one.dawn) ? null : { beat: course.beats, from: course.beats, to: Infinity, dawn: true };
        if (by[0] === 'tube') {
            const way = tubeOf(course);
            return way && { beat: way.from, from: way.from, to: way.gone };
        }
        const roll = dice(seed ^ seedOf(name) ^ 0x3b)();
        const found = [];
        for (const call of by) {
            const fits = calls[call].map((beat) => ({ beat, from: beat - lead / spb, to: lasts === Infinity ? course.beats : beat + lasts / spb })).filter(({ beat, from, to }) =>
                hourOf(beat) >= first && hourOf(beat) <= last
                && from * spb >= FIRST && to <= course.beats + (call === 'last' ? 3 : stage === 'sky' ? PAST : 0) / spb
                && (!places || places.includes(journey.findLast((leg) => leg.start <= beat + 3)?.place))
                && !taken.some((one) => !beside.includes(one.name) && meets({ from, to }, one, gap)));
            if (fits.length && !open) return fits[Math.floor(roll * fits.length)];
            found.push(...fits);
        }
        if (!found.length) return null;
        // The highest note while it's there: the lower that is, the more sky over it.
        const over = found.map(({ beat }) => Math.max(...course.notes.filter((note) => note.beat < beat + 5 / spb && note.beat + (note.length ?? 1) > beat - 1 / spb).map(({ midi }) => midi)));
        const best = found.filter((_, i) => over[i] <= Math.min(...over) + 1);
        return best[Math.floor(roll * best.length)];
    };
    const may = (name) => {
        const { worlds = null, not = [], built = false, airs = null } = all[name];
        return (!worlds || worlds.includes(world)) && !not.includes(world) && !(built && its.wild) && (!airs || airs.includes(weather)) && !(book.wonders[world] ?? []).some(([one]) => one === name);
    };
    /** One of a tier's, each by a number of its own, so another added beside it never moves the rest about. */
    const pick = (tier, taken) => {
        let best = null;
        for (const [name, { tier: kind, weight = 1, stage }] of Object.entries(all)) {
            if (kind !== tier || !may(name) || moments.some((one) => one.name === name)) continue;
            const at = place(name, taken);
            const key = at && dice(seed ^ seedOf(name))() ** (1 / weight);
            if (at && (!best || key > best.key)) best = { key, one: { name, tier, stage, ...at } };
        }
        if (best) moments.push(best.one);
        return !!best;
    };

    if (draw.tier) {
        // Nothing stands in a rare one's way: the world's own steps back for it. Where no legend can be, there's a rare one.
        if (!pick(draw.tier, []) && draw.tier === 'legend') pick('rare', []);
        for (const one of moments) for (let i = kept.length - 1; i >= 0; i--) if (!all[one.name].beside?.includes(kept[i].name) && (meets(one, kept[i], gap) || (one.dawn && kept[i].dawn))) kept.splice(i, 1);
    }
    if (moments.some(({ name }) => all[name].alone)) return { moments, own: [] }; // its night comes too early for the rest
    const small = (draw.often || (own.length && !kept.length && !moments.length) ? 1 : 0) + (draw.often && course.beats * spb > LONG ? 1 : 0);
    for (let i = 0; i < small; i++) if (!pick('often', [...kept, ...moments])) break;
    return { moments: moments.sort((a, b) => a.beat - b.beat), own: own.filter(({ name }) => kept.some((one) => one.name === name)) };
}
export const momentsFor = (world, course, flight) => happens(world, course, flight).moments;

/** The picture a flight is remembered by: its rare moment, legend or gift at its best, as `{ name, beat, seconds }`, `seconds` from first light for one that's best after the song (at the sunrise, or just before it); or null when it had neither. */
export function bestOf(world, course, flight) {
    const one = momentsFor(world, course, flight).find(({ tier }) => tier !== 'often');
    if (!one) return null;
    const { best, still, lead, lasts, after = null } = momentsOf(flight)[one.name];
    if (after !== null) return { name: one.name, beat: course.beats, seconds: after };
    const at = Math.max(-lead, Math.min(best ?? still ?? 1, lasts - 0.1));
    return one.dawn ? { name: one.name, beat: course.beats, seconds: at } : { name: one.name, beat: Math.min(one.beat + at / course.secondsPerBeat, one.to, course.beats), seconds: 0 }; // before the fireworks
}

/** The northern lights a flight has whatever its number (books/4.js), `{ waits }`, or null in the books before them. */
export const lightsOf = (flight) => (none(flight) ? null : bookOf(flight).lights ?? null);

/** In a saved video the lights have less of the sky to themselves: the morning begins soon after the last sparks, so the end is short (Hillel, 2026-12-23 and 25). In seconds, for the lights every flight has; a number from before them keeps its own. */
export const FILMED = 2;
const waitsOf = (moments, flight, filmed = false) => Math.max(lightsOf(flight) ? (filmed ? FILMED : lightsOf(flight).waits) : 0, ...moments.map(({ name }) => momentsOf(flight)[name].waits ?? 0));
/** How many seconds later than always this flight's morning comes, for what has the night sky to itself first; `filmed`, in its saved video. */
export const waitsFor = (world, course, flight, { filmed = false } = {}) => waitsOf(momentsFor(world, course, flight), flight, filmed);

/** How much way past its end is kept clear of anything great (`ahead`): what stands there is already in the picture. A rare one in the sky has the whole of it to itself. */
export function aheadOf(name, flight = null) {
    const { ahead, stage, tier } = momentsOf(flight)[name];
    return ahead ?? (stage === 'sky' && tier !== 'often' ? 45 : 0);
}

const TUBE = 'lighttube';
const PLANETS = 0.34; // of the Light Tube's flights have a ringed world in their sky, and no moon

const SOLO = ['bison', 'balloons', 'butterflies', 'petals', 'ship', 'starlings']; // lights in the sky and the sea share the stage; what runs or flies has it to itself

/** All that happens on a flight, for the land to keep out of the way of: `avoid` what passes.js keeps clear of, `busy` what life/cast.js does. */
export function stageFor(world, course, flight, { filmed = false } = {}) {
    const { moments, own } = happens(world, course, flight);
    const during = moments.filter((one) => !one.dawn);
    const tube = moments.some(({ name }) => name === TUBE) ? tubeOf(course) : null;
    return {
        tube, planet: !!tube && dice(flight ^ 0x7475)() < PLANETS,
        moments, wonders: own, table: momentsOf(flight), lights: lightsOf(flight), dawn: moments.some((one) => one.dawn),
        avoid: none(flight) ? [] : [...own.map(({ beat }) => beat), ...during.map((one) => ({ ...one, to: one.to + aheadOf(one.name, flight) / BEAT }))],
        herds: own.filter(({ name }) => name === 'bison').map(({ beat }) => ({ from: beat - 6, to: beat + 36 })), // the land they run over (wonders/index.js)
        waits: waitsOf(moments, flight, filmed),
        busy: [...own.filter(({ name }) => SOLO.includes(name)).map(({ beat }) => beat), ...during],
    };
}

/** What's great in its sky (`stageFor`), and has the sky to itself: the song's own tall place isn't there then (scenery.js, `away`). */
export const greatSkies = ({ moments, table }) => moments.filter(({ name }) => ['mistwhale', 'youngmoon', 'moonring'].includes(name) || (name !== TUBE && table[name].stage === 'sky' && table[name].tier !== 'often'));

/** What's built on `leg` of the way, or nothing where the fox runs: it keeps away from yards and ricks, and behind a barn it's no fox at all. */
export const openTo = ({ moments }, { build, start, stop }) => (['farm', 'hay', 'village', 'mill'].includes(build) && moments.some(({ name, beat }) => name === 'fox' && beat < stop && beat + 14 > start) ? null : build);

/** The first flight from `from` on that has a moment (`?moment=comet`; a film's or the team's own look at one): its number, or null when none of so many does: it's not for this world, or the song has no room for it. */
export function flightWith(name, course, { from = numbered(0), world = worldFor(course.song, from), most = 60000 } = {}) {
    const one = momentsOf(from)[name];
    if (!one) return null;
    for (let i = 0; i < most; i++) {
        const flight = after(from, i);
        if (one.tier !== 'often' && !drawOf(flight).tier) continue;
        if (momentsFor(world, course, flight).some((its) => its.name === name)) return flight;
    }
    return null;
}

const drawings = new Map();
/** What a flight's moments are painted by, here before its picture is made. One that can't be fetched is only missed. */
export async function drawingsFor(course, flight, world = worldFor(course.song, flight)) {
    const all = momentsOf(flight);
    await Promise.all([sceneryFor(course.song), ...momentsFor(world, course, flight).filter(({ name }) => all[name].draw && !drawings.has(name)).map(async ({ name }) => {
        try {
            drawings.set(name, await all[name].draw());
        } catch (error) {
            console.info(`A moment stays away this time: ${name}`, error?.message ?? error);
        }
    })]);
}
export const drawingOf = (name) => drawings.get(name) ?? null;

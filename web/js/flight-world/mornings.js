// How a flight's day ends and begins again (docs/fly-worlds-plan.md): where its sun goes down and comes up, what the light touches
// first, how the land lies under it and what crosses it. Pure: chosen by the world and the song's own seed, so two songs of one
// world don't end alike either. The first light is drawn by light.js, the land under it by lay.js.

import { bookOf } from './books.js';
import { dice } from './worlds.js';

export const AZIMUTH = -0.15; // the sun stands a little to one side of the way, clear of the rings
/** Where the great peak stands (range.js), for a sun that comes up from behind its summit. */
export const PEAK = 0.165;

/**
 * A morning: `az` where the sun rises (over 0 is right of the way); `sky`, its colors (light.js, MOODS); `head`, whether the great
 * wall and its fall close the valley; `disc`, how big the sun is; `mist`, `clouds`, more or less of them; `sea`, how much of the valley
 * the low cloud fills; `river`, `wide`, the water's and the floor's half-width; `flowers`; `rays`; `bloom`, how far its light spreads; `halo`, ice in the air;
 * `late`, for a sun that only just clears a peak and stays there, a jewel on it; and
 * `cross`, what goes over: `geese`, `egrets` or `storks` with the paper plane (life.js), or `null`, for a world whose own wonder does.
 */
export const MORNINGS = {
    // Over the great fall, its light running down the lake to you: Amazing Grace's.
    falls: { az: AZIMUTH, sky: 'gold', head: true, cross: 'geese' },
    // The valley open to the horizon, one river winding all the way to the sun.
    winding: { az: -0.03, sky: 'rose', head: false, river: 9, disc: 1.15, cross: 'geese' },
    // Hills one behind another, each a paler wash, the mist lying between them.
    layers: { az: -0.07, sky: 'honey', head: false, river: 6, wide: 60, mist: 0.08, sea: 1.05, clouds: -0.06, disc: 1.35, bloom: 0.75, rays: 1.25, cross: 'geese' },
    // Ice in the air: a ring of light round a small cold sun, and its two false suns beside it.
    frost: { az: -0.1, sky: 'pearl', head: false, river: 26, wide: 58, clouds: -0.16, sea: 0.7, disc: 0.9, rays: 0.4, bloom: 0.3, halo: 1, cross: null },
    // The sun straight ahead, out of the river itself.
    water: { az: -0.02, sky: 'clear', head: false, river: 24, wide: 58, clouds: -0.06, sea: 0.9, disc: 1.5, cross: 'egrets' },
    // From behind a hill's shoulder: the tops of the cypresses first.
    shoulder: { az: 0.17, sky: 'apricot', head: false, river: 10, wide: 34, clouds: -0.08, sea: 0.8, disc: 1.1, cross: 'storks' },
    // Out of the sea.
    ocean: { az: -0.1, sky: 'aqua', head: false, sea: 0, disc: 1.45, clouds: 0.02, cross: null },
    // Hardly a sun at all, a pearl behind the haze, for those still half asleep.
    hush: { az: 0.12, sky: 'lilac', head: true, mist: 0.3, clouds: -0.05, rays: 0.55, disc: 1.2, cross: 'egrets' },
    // Down the length of a loch.
    loch: { az: -0.12, sky: 'heather', head: false, river: 22, wide: 44, mist: 0.12, clouds: 0.03, rays: 1.2, cross: 'geese' },
    // The peaks take fire one by one while the valley sleeps, and then it breaks over the great one's shoulder.
    summits: { az: 0.1, sky: 'alpine', head: false, river: 20, wide: 40, clouds: -0.08, disc: 0.9, rays: 1.4, late: 1, cross: 'geese' },
    // A sun as wide as the land is.
    plain: { az: 0.09, sky: 'crimson', head: false, river: 3.4, wide: 90, clouds: -0.05, mist: 0.12, sea: 0, disc: 2.3, flowers: 1, cross: null },
    // From the very top of the white mountain, for a moment a jewel set on it.
    summit: { az: PEAK, sky: 'petal', head: false, river: 26, wide: 48, clouds: -0.14, sea: 0.85, disc: 0.95, rays: 1.5, late: 1, cross: 'egrets' },
    // As softly as a child is woken: rose first, the mist still lying, and one star left to see it.
    cradle: { az: -0.05, sky: 'cradle', head: false, river: 15, wide: 46, mist: 0.1, sea: 0.8, clouds: -0.03, disc: 1.2, rays: 0.9, bloom: 0.9, flowers: 1, cross: 'geese' },
    // Fresh and green after the night, the flowers first.
    dew: { az: -0.12, sky: 'mint', head: true, flowers: 1, clouds: -0.02, cross: 'geese' },
    // Over the rooftops and their first smoke.
    roofs: { az: 0.14, sky: 'ember', head: false, river: 11, wide: 44, mist: 0.15, clouds: 0.04, cross: 'geese' },
    // Balloons already up, waiting for it.
    aloft: { az: -0.12, sky: 'candy', head: false, river: 13, wide: 50, clouds: -0.1, sea: 0.9, cross: null },
};

/** Each world's mornings, one chosen by the flight or the song: today's book's. */
export const { dawns: DAWNS } = bookOf();

/**
 * Now and then the sun comes up small and orange over a water garden (brush.js): one flight in four (its book's `garden`), in a land with a river or a lake to put it in
 * and no other end to its song. `ending` names it outright, for a picture or a test.
 */
export const gardenAt = (world, flight, ending = null) => (ending ? ending === 'garden' : flight !== null && flight !== undefined && bookOf(flight).gardens.includes(world) && dice((flight >>> 0) ^ 0x6a4d)() < bookOf(flight).garden);
export const GARDEN = { sky: 'impression', disc: 0.62, mist: 0.16, rays: 0, bloom: 0.3, halo: 0, clouds: 0.02, sea: 0, river: 15 };

/** A song's evening and morning: `{ dusk, flip, ...morning }`: `dusk` where the sun goes down, `flip` whether the mountains stand the other way round; `own`, for a flight with a land of its own, whose light and water differ too. */
export function morningFor(world, seed, own = false) {
    const roll = dice(seed ^ 0x51f3);
    const { dawns, mornings } = bookOf(seed);
    const names = dawns[world] ?? dawns.valley;
    const name = names[Math.floor(roll() * names.length)];
    const flip = roll() < 0.5;
    const made = MORNINGS[name];
    const side = flip ? -1 : 1;
    const morning = { name, flip, dusk: AZIMUTH * side, disc: 1, mist: 0, clouds: 0, sea: 1, rays: 1, halo: 0, late: 0, ...made, az: made.az * side };
    if (!own) return morning;
    const some = (a, b) => a + (b - a) * roll();
    const sky = roll() < 0.45 ? made.sky : mornings[name][Math.floor(roll() * mornings[name].length)];
    return {
        ...morning, sky, head: !!made.head && roll() < 0.4, // the great wall closes the valley now and then, not every time
        az: morning.az * (made.late ? 1 : some(0.75, 1.15)), // one that sits on its peak keeps to it
        dusk: morning.dusk * some(0.8, 1.15),
        river: Math.min(30, (made.river ?? 14) * some(...((made.river ?? 14) > 15 ? [0.4, 1.15] : [0.75, 1.5]))), // a broad one is sometimes only a river wide: (made.wide ?? 48) * some(0.85, 1.2), flowers: made.flowers ?? some(0.3, 1), disc: morning.disc * some(0.92, 1.12), sea: morning.sea * some(0.7, 1.08),
    };
}

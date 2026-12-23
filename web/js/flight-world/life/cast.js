// Who appears where along a flight (docs/fly-worlds-plan.md): pure, unit-tested (tests/flight-living.test.js). One thing to notice in
// each place, and never the same twice running. Respect, as rules the tests keep: a farm's animals only where a farm may be, so
// never with a spiritual, the blues, a Jewish song or a carol; no train where no viaduct may stand; and never a person.

import { bookOf } from '../books.js';
import { dice } from '../worlds.js';

/** Worlds of open country, with no farm in them. */
export const WILD = ['river', 'hills', 'winter'];

/** How many beats before its place the train is already in sight, standing on its line with steam up (train.js). */
export const TRAIN_AHEAD = 24;

/** For each leg of a journey (worlds.js), what it shows, or null; `busy`, the beats a world's own wonder comes at (wonders/when.js), which has its place to itself, and a flight's moments (wonders/moments.js, `{ from, to, stage }`): one on the land has it to itself too, and no train in sight; under one in the sky the animals graze on and the train runs, but no whale comes up; `meet`, a flight's own number for who it is. */
export function castFor(world, journey, busy = [], meet = null, { shows } = bookOf()) {
    let before = null;
    const roll = meet === null ? null : dice(meet);
    return journey.map((leg) => {
        const over = busy.filter((one) => one.from < leg.stop + 2 && one.to > leg.start);
        if (busy.some((beat) => beat >= leg.start - 2 && beat < leg.stop - 2) || over.some((one) => one.stage !== 'sky')) return null;
        const may = (shows[leg.place] ?? []).filter((name) => name !== before && !(name === 'sheep' && WILD.includes(world)) && !(over.length && name === 'whale') && !(name === 'steam' && busy.some((one) => one.stage === 'land' && one.from < leg.stop + 8 && one.to > leg.start - TRAIN_AHEAD)));
        const show = (roll ? may[Math.floor(roll() * may.length)] : may[0]) ?? null;
        before = show ?? before;
        return show;
    });
}

// Who appears where along a flight (docs/fly-worlds-plan.md): pure, unit-tested (tests/flight-living.test.js). One thing to notice in
// each place, and never the same twice running. Respect, as rules the tests keep: a farm's animals only where a farm may be, so
// never with a spiritual, the blues, a Jewish song or a carol; no train where no viaduct may stand; and never a person.

import { dice } from '../worlds.js';

/** What each place may show, best first. */
const SHOWS = {
    riverbend: ['horses', 'deer'], meadow: ['horses', 'sheep', 'deer'], prairie: ['horses', 'deer'], canyon: ['horses'], farm: ['sheep', 'horses'], orchard: ['sheep', 'deer'], tulips: ['sheep', 'horses'], alps: ['sheep', 'deer'], grove: ['deer', 'horses'], blossom: ['deer', 'horses'], balloons: ['horses', 'sheep'],
    woods: ['deer', 'heron'], pines: ['deer', 'horses'], gorge: ['deer'], moor: ['deer', 'horses'], marsh: ['heron', 'geese'], lake: ['geese'], bridge: ['steam'], village: ['steam'], coast: ['whale', 'gulls'], islands: ['whale', 'gulls'], sails: ['gulls', 'whale'], lighthouse: ['gulls'],
};
/** Worlds of open country, with no farm in them. */
export const WILD = ['river', 'hills', 'winter'];

/** For each leg of a journey (worlds.js), what it shows, or null; `busy`, the beats a world's own wonder comes at (wonders/when.js), which has its place to itself; `meet`, a flight's own number for who it is. */
export function castFor(world, journey, busy = [], meet = null) {
    let before = null;
    const roll = meet === null ? null : dice(meet);
    return journey.map((leg) => {
        if (busy.some((beat) => beat >= leg.start - 2 && beat < leg.stop - 2)) return null;
        const may = (SHOWS[leg.place] ?? []).filter((name) => name !== before && !(name === 'sheep' && WILD.includes(world)));
        const show = (roll ? may[Math.floor(roll() * may.length)] : may[0]) ?? null;
        before = show ?? before;
        return show;
    });
}

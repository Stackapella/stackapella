// Who appears where along a flight (docs/fly-worlds-plan.md): pure, unit-tested (tests/flight-living.test.js). One thing to notice in
// each place, and never the same twice running. Respect, as rules the tests keep: a farm's animals only where a farm may be, so
// never with a spiritual, the blues, a Jewish song or a carol; no train where no viaduct may stand; and never a person.

/** What each place may show, best first. */
const SHOWS = {
    riverbend: ['horses', 'deer'], meadow: ['horses', 'sheep', 'deer'], prairie: ['horses', 'deer'], canyon: ['horses'], farm: ['sheep', 'horses'], orchard: ['sheep', 'deer'], tulips: ['sheep', 'horses'], alps: ['sheep', 'deer'], grove: ['deer', 'horses'], blossom: ['deer', 'horses'], balloons: ['horses', 'sheep'],
    woods: ['deer', 'heron'], pines: ['deer', 'horses'], gorge: ['deer'], moor: ['deer', 'horses'], marsh: ['heron', 'geese'], lake: ['geese'], bridge: ['steam'], village: ['steam'], coast: ['whale', 'gulls'], islands: ['whale', 'gulls'], sails: ['gulls', 'whale'], lighthouse: ['gulls'],
};
/** Worlds of open country, with no farm in them. */
export const WILD = ['river', 'hills', 'winter'];

/** For each leg of a journey (worlds.js), what it shows, or null. */
export function castFor(world, journey) {
    let before = null;
    return journey.map((leg) => {
        const show = (SHOWS[leg.place] ?? []).find((name) => name !== before && !(name === 'sheep' && WILD.includes(world))) ?? null;
        before = show ?? before;
        return show;
    });
}

// The rare guests (docs/fly-worlds-plan.md, "Moments"): who may be met on the land, on the water and beside the plane, how seldom, and when in the
// song. Pure, unit-tested (tests/flight-guests.test.js); moments.js draws from it with the flight's own number, and each guest's drawing is a file of its
// own, fetched only by a flight that has it. When, where and how likely each is: books/.
//
// Respect: nothing people made in the river's or the hills' world (`built`), no farm's animal in a wild one, never a person or a sign of one,
// no lantern feast of any faith: the paper boats are only paper boats.

const paper = (name) => () => import('./rare-guests-paper.js').then((m) => m[name]);
const land = (name) => () => import('./rare-guests-land.js').then((m) => m[name]);
const water = (name) => () => import('./rare-guests-water.js').then((m) => m[name]);
const wings = (name) => () => import('./rare-guests-wings.js').then((m) => m[name]);
const made = (name) => () => import('./rare-guests-made.js').then((m) => m[name]);
const grand = (name) => () => import('./rare-guests-grand.js').then((m) => m[name]);
const hinds = (name) => () => import('./rare-guests-hinds.js').then((m) => m[name]);
const swan = (name) => () => import('./rare-guests-swans.js').then((m) => m[name]);
const white = (name) => () => import('./rare-guests-stag.js').then((m) => m[name]);
const mist = (name) => () => import('./rare-guests-mist.js').then((m) => m[name]);
const seeds = (name) => () => import('./rare-guests-seeds.js').then((m) => m[name]);

export const MOMENTS = {
    // Once in a hundred flights.
    skyful: { ahead: 60, best: 2, still: 4.5, draw: paper('skyful') },
    stag: { ahead: 30, best: 3.4, still: 3.4, draw: white('stag') },
    paperboats: { ahead: 30, best: 4, still: 4, draw: made('paperboats') },
    // Once in fifteen, one of these or of the sky's.
    companion: { ahead: 30, best: 1.2, still: 3, draw: paper('companion') },
    fox: { ahead: 45, best: 7, still: 7, draw: land('fox') },
    swans: { ahead: 45, best: 1.8, still: 1.8, draw: swan('swans') },
    owl: { best: 1.8, still: 2, draw: wings('owl') },
    hummingbird: { still: 3, draw: wings('hummingbird') },
    balloon: { ahead: 45, best: 0.3, still: 0, draw: made('balloon') },
    kite: { ahead: 60, best: 0.6, still: 0.6, draw: made('kite') },
    // The small ones, on most flights.
    leap: { still: null, draw: water('leap') },
    dolphins: { still: null, draw: water('dolphins') },
    eagle: { still: 2, draw: wings('eagle') },
    hare: { still: 7, draw: land('hare') },
    ladybug: { still: -1, draw: wings('ladybug') },
    dandelions: { still: 4, draw: seeds('dandelions') },
    // The grand ones, once in a hundred.
    swanlake: { ahead: 45, best: 2.4, still: 2, draw: grand('swanlake') },
    hillside: { ahead: 45, best: 1.5, still: 2, draw: hinds('hillside') },
    mistwhale: { ahead: 70, best: 4.6, still: 4.6, draw: mist('mistwhale') },
    dawnballoons: { best: 5, still: 5, draw: grand('dawnballoons') },
};

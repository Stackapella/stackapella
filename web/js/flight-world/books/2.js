// The second book of chances: what a flight numbered from 2^32 is chosen from (books.js; docs/fly-worlds-plan.md, "Once flights are shared"). The first one, and four places more:
// a water meadow, a lake among birches, a high overlook and a canal between poplars; and the starlit world's millstream, old bridge, apple bank and lanterns in other countries too.
//
// NEVER EDIT THIS FILE once a flight numbered in it can be shared, nor the first: write the next book. tests/flight-books.test.js fails if this one changes.

import first from './1.js';

/** The lists of `book`, by name, each with `more` of its own at the end. */
const and = (book, more) => ({ ...book, ...Object.fromEntries(Object.entries(more).map(([name, list]) => [name, [...book[name], ...list]])) });

/** Where each world's journey may go as well. Nothing built or farmed in the `wild` worlds, the river's and the hills'. */
const PLACES = {
    harvest: { places: ['millstream', 'overlook'] },
    winter: { places: ['birchlake', 'overlook'] },
    river: { places: ['watermeadow', 'birchlake'], sunset: ['birchlake'] },
    hills: { places: ['overlook', 'watermeadow'] },
    evening: { places: ['birchlake', 'watermeadow'], night: ['lanterns'] },
    highlands: { places: ['birchlake', 'overlook'] },
    mountains: { places: ['overlook', 'birchlake'] },
    prairie: { places: ['overlook', 'watermeadow'] },
    spring: { places: ['applebank', 'millstream', 'watermeadow'] },
    blossom: { places: ['birchlake', 'oldbridge'], night: ['lanterns'] },
    fair: { places: ['canal', 'watermeadow'] },
    town: { places: ['canal', 'oldbridge'], night: ['lanterns'] },
};

/** The moments that keep to some places, in the new ones they suit. No fox or hare in the water meadow: what runs beside you there runs through its pools. */
const MOMENTS = {
    butterflies: ['watermeadow', 'overlook'], dandelions: ['watermeadow', 'overlook'],
    stag: ['watermeadow', 'overlook'], fox: ['overlook', 'canal'], hare: ['overlook'], hillside: ['overlook'],
    swans: ['birchlake', 'canal'], leap: ['birchlake', 'canal'], swanlake: ['birchlake'], paperboats: ['birchlake', 'canal'], watermoon: ['birchlake'],
};

export default {
    ...first,
    worlds: { ...first.worlds, ...Object.fromEntries(Object.entries(PLACES).map(([world, more]) => [world, and(first.worlds[world], more)])) },
    shows: { ...first.shows, watermeadow: ['heron', 'horses', 'geese'], birchlake: ['deer', 'heron', 'geese'], overlook: ['deer', 'horses'], canal: ['horses', 'sheep'] },
    moments: { ...first.moments, ...Object.fromEntries(Object.entries(MOMENTS).map(([name, places]) => [name, and(first.moments[name], { places })])) },
};

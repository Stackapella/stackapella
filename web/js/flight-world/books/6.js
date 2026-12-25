// The sixth book of chances: what a flight numbered from 5 * 2^32 is chosen from (books.js; docs/fly-worlds-plan.md, "Once flights are shared"). The fifth one, and the Red Canyon (canyon.js;
// docs/fly-other-worlds-plan.md): striped red rock, with a great formation to go through and a low one to go over (formations.js).
//
// `rocks`: which formations there are, the tall and the low. `red`: how many of a world's canyons are that one. Only where red rock belongs; the snow's, the sea's, the moor's and the river's keep their own stone.
//
// NEVER EDIT THIS FILE once a flight numbered in it can be shared, nor those before it: write the next book. tests/flight-books.test.js fails if this one changes.

import fifth from './5.js';

export default { ...fifth, rocks: { tall: ['arch', 'window', 'bridge', 'gap'], low: ['saddle', 'slab', 'shelf', 'stump'] }, red: { valley: 0.5, hills: 0.5, mountains: 0.5, prairie: 0.5 } };

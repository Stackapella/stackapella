// The tenth book of chances: what a flight numbered from 9 * 2^32 is chosen from (books.js; docs/fly-worlds-plan.md, "Once flights are shared"). The ninth one in every chance, and one more rare moment:
//
// `lighttube`: past the middle of the song night falls, and the northern lights come down and close round the way (tube-way.js). It's called by the song's own room for it, `alone`: nothing else happens on its flight,
// and rare moments come no oftener for it.
//
// NEVER EDIT THIS FILE once a flight numbered in it can be shared, nor those before it: write the next book. tests/flight-books.test.js fails if this one changes.

import ninth from './9.js';

export default { ...ninth, moments: { ...ninth.moments, lighttube: { tier: 'rare', weight: 5, stage: 'sky', hours: [0, 1], calls: ['tube'], alone: true, lead: 8, lasts: Infinity, ahead: 32 } } };

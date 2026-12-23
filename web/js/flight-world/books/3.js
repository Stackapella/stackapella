// The third book of chances: what a flight numbered from 2^33 is chosen from (books.js; docs/fly-worlds-plan.md, "Once flights are shared"). The second one, and the northern
// lights over a land's night: about one flight in fifteen, beside the rare moments and the legends and never with one. Not the winter's, which has its own, nor the highlands', a summer
// night too pale for them, nor the prairie's, where the storm has the sky.
//
// NEVER EDIT THIS FILE once a flight numbered in it can be shared, nor the two before it: write the next book. tests/flight-books.test.js fails if this one changes.

import second from './2.js';

export default {
    ...second,
    odds: { ...second.odds, gift: 1 / 15 },
    moments: { ...second.moments, northern: { tier: 'gift', hours: [0.8, 1], calls: ['last'], not: ['winter', 'highlands', 'prairie'], stage: 'sky', lead: 5, lasts: Infinity, beside: ['fireflies', 'castle', 'glow'] } },
};

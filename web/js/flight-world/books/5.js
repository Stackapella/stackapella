// The fifth book of chances: what a flight numbered from 4 * 2^32 is chosen from (books.js; docs/fly-worlds-plan.md, "Once flights are shared"). The third one, with the fourth's northern lights over
// every night: so they're no longer a gift that one flight in fifteen has.
//
// NEVER EDIT THIS FILE once a flight numbered in it can be shared, nor those before it: write the next book. tests/flight-books.test.js fails if this one changes.

import third from './3.js';
import fourth from './4.js';

const { northern, ...moments } = third.moments;

export default { ...third, odds: { ...third.odds, gift: 0 }, moments, gardens: fourth.gardens, lights: fourth.lights };

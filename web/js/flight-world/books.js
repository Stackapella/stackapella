// Which book of chances a flight is read by (docs/fly-worlds-plan.md, "Once flights are shared, a number's land is a promise"). A flight is only its
// number, and a shared one has to be the same land with the same moments for ever. So all that decides which place, which weather and which moment comes
// stands in a book (books/1.js), written once and never edited, and the number says which: under 2^32 the first, from 2^32 the second, from 2^33 the third, and so on. New
// flights are numbered in the newest.
//
// What a place or a moment looks like is no part of a book (places.js, wonders/rare-*.js): painting one again changes every flight it's in, never which come.
//
// To add or change a chance: write the next book, books/11.js (it may begin with `...tenth` and say what's new), and add it here, to sw.js and to the test
// (tests/flight-books.test.js says how). The dice are drawn in an order, too: code that draws one more has to do it only from the new book on.

import first from './books/1.js';
import second from './books/2.js';
import third from './books/3.js';
import fourth from './books/4.js';
import fifth from './books/5.js';
import sixth from './books/6.js';
import seventh from './books/7.js';
import eighth from './books/8.js';
import ninth from './books/9.js';
import tenth from './books/10.js';

export const BOOKS = [first, second, third, fourth, fifth, sixth, seventh, eighth, ninth, tenth];
const EACH = 2 ** 32;
/** The most a flight's number may be, on the server too (StartHarmonyRequest): 65,536 books. */
export const MOST_FLIGHT = 2 ** 48 - 1;

/** The book a flight is read by: the newest where there's no flight, and for one from a newer app than this. */
export const bookOf = (flight = null) => (flight === null ? undefined : BOOKS[Math.floor(flight / EACH)]) ?? BOOKS.at(-1);

/** A new flight's number, from 32 bits of chance. */
export const numbered = (chance) => (BOOKS.length - 1) * EACH + (chance >>> 0);

/** The flight `on` places after another, in its own book. */
export const after = (flight, on = 1) => Math.floor(flight / EACH) * EACH + ((flight + on) >>> 0);

/** The flight with `chance` as its number in the fourth book, which is the first one's lands: for those picked by eye while it was the only one. */
export const picked = (chance) => 3 * EACH + chance;

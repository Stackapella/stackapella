// A shared flight is only its number, so what a number means is a promise (js/flight-world/books.js; docs/fly-worlds-plan.md, "Once flights are shared"): the books of chances
// are never edited, and the same numbers give the same lands and the same moments in each of them, for ever.
//
// Failing here means a flight somebody shared would become another. Don't mend the test or its lines: put the chance back, and write it in a new book. For a new book, add its
// sum below, and once make its lines: `node tool/flight_numbers.mjs 11 > tests/fixtures/flights/11.txt`.
import { after, bookOf, BOOKS, MOST_FLIGHT, numbered } from '/js/flight-world/books.js';
import { seedOf, worldFor, worldsOf } from '/js/flight-world/worlds.js';
import { flightWith, momentsOf } from '/js/flight-world/wonders/moments.js';
import { lineOf, tune } from './flight-numbers.js';
import { assert, test } from './harness.js';

/** Each book as it was the day it was written: a sum of every word and number in it, and of their order. */
const SUMS = [3739130190, 445632435, 3232468183, 1728713153, 148382030, 2721504176, 3863312815, 1471620559, 1449354198, 1113403800];
const sumOf = (book) => seedOf(JSON.stringify(book, (_, value) => (value === Infinity ? 'for ever' : value)));
const EACH = 2 ** 32;

test('flight books: no book of chances has been edited since it was written', () => {
    assert(SUMS.length === BOOKS.length, `${BOOKS.length} books, ${SUMS.length} sums`);
    BOOKS.forEach((book, i) => assert(sumOf(book) === SUMS[i], `books/${i + 1}.js has changed (${sumOf(book)}): flights already shared would become others. Put it back, and write the change in a new book`));
});

test('flight books: the same numbers give the same lands and moments, for ever', async () => {
    const course = tune();
    for (let i = 0; i < BOOKS.length; i++) {
        const lines = (await (await fetch(`/tests/fixtures/flights/${i + 1}.txt`)).text()).trim().split('\n');
        assert(lines.length > 150, `book ${i + 1}: ${lines.length} lines`);
        const met = lines.join(' ');
        for (const name of Object.keys(momentsOf(i * EACH))) assert(met.includes(` ${name}@`) || met.includes(`+${name}@`), `${name} is among them`);
        for (const line of lines) {
            const [world, flight] = line.split(' ');
            const now = lineOf(world, course, Number(flight));
            assert(now === line, `it was\n${line}\nand is now\n${now}`);
        }
    }
});

test('flight books: a new book changes no number already given, and one from a newer app is read by the newest', () => {
    const course = tune();
    const old = [7, 26, 3141592653, EACH - 1];
    const before = old.map((flight) => lineOf('valley', course, flight));
    const [first] = BOOKS;
    const next = {
        ...first, odds: { often: 0, rare: 0, legend: 1 }, songs: { ...first.songs, 'a-tune-of-its-own': 'sea' }, sky: { ...first.sky, valley: ['far'] },
        worlds: { ...first.worlds, valley: { ...first.worlds.valley, first: ['lake'] } }, moments: { comet: { ...first.moments.comet, hours: [0, 1] } },
    };
    const count = BOOKS.length;
    BOOKS.push(next);
    try {
        old.forEach((flight, i) => assert(lineOf('valley', course, flight) === before[i], `${flight} stays as it was`));
        const flight = numbered(26);
        assert(flight === count * EACH + 26 && bookOf(flight) === next && bookOf() === next, 'a new flight is in the newest');
        const line = lineOf('valley', course, flight);
        assert(line.includes(' far ') && line.includes(' lake') && line.includes('comet@') && line !== before[1], `and is read by it: ${line}`);
        assert(worldFor(course.song, flight) === 'sea' && worldFor(course.song, 26) !== 'sea' && worldsOf(26).valley.first[0] === 'meadow', 'its song and its places too');
        assert(flightWith('fox', course) === null && flightWith('fox', course, { world: 'valley', from: 0 }) < EACH, 'and a moment is looked for in the book asked for');
        assert(after(EACH - 1) === 0 && after(count * EACH + 1) === count * EACH + 2, 'the next flight on is in the same book');
        for (const from of [EACH * 40 + 26, MOST_FLIGHT]) assert(bookOf(from) === next && lineOf('valley', course, from).length > 20, `${from}, from a newer app, still flies`);
    } finally {
        BOOKS.pop();
    }
    assert(bookOf(EACH * BOOKS.length + 1) === BOOKS.at(-1) && Number.isSafeInteger(MOST_FLIGHT), 'and with no such book, the newest there is');
});

// The lines a new book of chances is held to for ever (tests/flight-books.test.js), made once, the day it's written: `node tool/flight_numbers.mjs 2 > tests/fixtures/flights/2.txt`.
// Eight flights of each world, one for each moment there is, and one for any place that none of those went to.
import { flightWith, momentsOf } from '../js/flight-world/wonders/moments.js';
import { worldsOf } from '../js/flight-world/worlds.js';
import { lineOf, tune } from '../tests/flight-numbers.js';

const first = (Number(process.argv[2]) - 1) * 2 ** 32;
if (!(first >= 0)) throw new Error('Which book? 1, 2, ...');
const course = tune();
const worlds = Object.keys(worldsOf(first));
const met = new Set();
const say = (world, flight) => {
    const line = lineOf(world, course, flight);
    for (const leg of line.split(' ')[11].split(',')) met.add(leg.slice(0, -1));
    console.log(line);
};
for (const world of worlds) for (let i = 1; i <= 8; i++) say(world, first + (Math.imul(i, 2654435761) >>> 0));
for (const name of Object.keys(momentsOf(first))) {
    const world = worlds.find((one) => flightWith(name, course, { world: one, from: first, most: 20000 }) !== null);
    if (!world) throw new Error(`No flight of this tune has "${name}"`);
    say(world, flightWith(name, course, { world, from: first }));
}
for (const world of worlds) {
    const { first: start, places, sunset, night, way = [] } = worldsOf(first)[world];
    for (const place of [start, places, sunset, night, way].flat(2)) for (let i = 1; i < 2000 && !met.has(place); i++) if (lineOf(world, course, first + i).split(' ')[11].includes(place)) say(world, first + i);
}

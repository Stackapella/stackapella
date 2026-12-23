// What a new version of the rules is held to for ever (tests/flight-rules.test.js), made once, the day it's written:
// `node tool/flight_rules.mjs 3 > tests/fixtures/flights/rules-3.json`. The same flights as the versions before it, flown by the one asked for.
import { readFileSync } from 'node:fs';
import { RULES } from '../js/kite-game.js';
import { flownAgain } from '../tests/flight-rules.js';

const version = Number(process.argv[2]);
if (!(version >= 1 && version <= RULES)) throw new Error(`Which version? 1 to ${RULES}`);
const { songs, flights } = JSON.parse(readFileSync(new URL('../tests/fixtures/flights/flown.json', import.meta.url)));
console.log(`{\n${flights.map(({ name, song, data }) => `"${name}": ${JSON.stringify(flownAgain(songs[song], { ...data, v: version }))}`).join(',\n')}\n}`);

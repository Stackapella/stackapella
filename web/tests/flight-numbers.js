// What a flight's number has to give for ever (docs/fly-worlds-plan.md, "Once flights are shared"): a line for each number, of all that's chosen by it,
// in words. tests/flight-books.test.js reads them against tests/fixtures/flights/, one file a book, which is written once and never again.
import { castFor } from '../js/flight-world/life/cast.js';
import { gardenAt, morningFor } from '../js/flight-world/mornings.js';
import { openingFor } from '../js/flight-world/opening.js';
import { fartherOf, wanderFor } from '../js/flight-world/wander.js';
import { drawOf, stageFor } from '../js/flight-world/wonders/moments.js';
import { journeyFor, pictureSeed, worldsOf } from '../js/flight-world/worlds.js';
import { courseFrom } from '../js/kite-game.js';

/** A tune of the test's own, which no edit of a song can change: eight phrases of a rising and falling line, about a minute and a half. */
export const tune = () => {
    const notes = [];
    for (let phrase = 0; phrase < 8; phrase++) {
        [0, 4, 7, 9 + (phrase === 5 ? 3 : 0), 7, 5, 2].forEach((step, i) => notes.push({ beat: phrase * 12 + [0, 1, 2, 4, 6, 7, 8][i], length: [1, 1, 2, 2, 1, 1, 3][i], pitch: 60 + step - (phrase % 3) }));
    }
    const phrases = Array.from({ length: 8 }, (_, i) => [i * 12, i * 12 + 12]);
    return courseFrom({ id: 'a-tune-of-its-own', tempo: 66, timeSignature: '4/4', genre: ['American'], chords: [], sections: [{ startBeat: 0, endBeat: 96, phrases }], parts: [{ key: 'melody', name: 'Melody', melody: true, guide: { notes } }] }, {});
};

export function lineOf(world, course, flight) {
    const today = wanderFor(world, flight);
    const morning = morningFor(world, flight, true);
    const journey = journeyFor(world, course, flight, fartherOf(world, flight));
    const stage = stageFor(world, course, flight);
    const at = (one) => `${one.name}@${one.beat.toFixed(1)}`;
    const picture = openingFor({ seed: pictureSeed(world, flight), course, flip: morning.flip, among: worldsOf(flight)[world].openings, sea: worldsOf(flight)[world].land === 'isle', BEAT: 3.5 });
    return [
        world, flight, picture.name, today.skyline.name, today.weather, today.season.name, today.mood ?? '-', today.valley.lie, today.hamlets.length, today.bridges,
        [...today.through, ...(today.canyon ? [today.red ? 'red' : 'canyon'] : [])].join('+') || '-', journey.map(({ place, side }) => `${place}${side < 0 ? '<' : '>'}`).join(','),
        castFor(world, journey, stage.busy, today.meet, today.book).map((show) => show ?? '-').join(','), `${morning.name}/${morning.sky}${morning.flip ? '/flip' : ''}${gardenAt(world, flight) ? '/garden' : ''}`,
        drawOf(flight).tier ?? '-', stage.wonders.map(at).join('+') || '-', stage.moments.map(at).join('+') || '-',
    ].join(' ');
}

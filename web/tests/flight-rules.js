// A flight flown again by its version of the rules (js/kite-game.js, RULES), told in numbers: what tests/flight-rules.test.js holds each version to,
// and tool/flight_rules.mjs writes for a new one.
import { fly, ringLetters, unpackLine } from '../js/flight-line.js';
import { courseFlown, flight, result } from '../js/kite-game.js';

const EVERY = 0.1; // seconds between two heights of the path

/** A kept flight (`data`, as flight-share.js keeps it) of `song`: its rings and forks as letters, its score and streamers, how far each ring reached and the plane's path, both in hundredths of a semitone. */
export function flownAgain(song, data) {
    const line = unpackLine(data);
    const course = courseFlown(song, { shift: data.shift, harmony: data.fork ?? false, line: data.part, octave: data.octave, open: data.open ?? null, rules: data.v ?? null }, data.rings);
    const state = flight(course, { octave: data.octave });
    const film = fly(state, course, line);
    const path = [];
    const caught = []; // when, in the path's own steps
    for (let n = 0; !state.done; n += 1) {
        film.until(line.from + n * EVERY);
        path.push(Math.round(state.y * 100));
        for (const { type } of state.events) if (type === 'catch') caught.push(n);
        state.events.length = 0;
    }
    const { score, best } = result(state);
    return { rings: ringLetters(state.rings), forks: ringLetters(state.forks), score, best, caught, reach: state.rings.map(({ reach }) => Math.round((reach.up + reach.down) * 100)), path };
}

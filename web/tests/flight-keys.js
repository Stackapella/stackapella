// The key and octave of everything kept before the hum became the song's first note (js/kite-game.js, keyFromNote), told in notes: what tests/flight-keys.test.js
// holds today's code to. fixtures/flights/keys.json was written once by this, with the code of the release of 2026-12-23 (079f490fd), and is never written again.
import { courseBeside, partToFollow } from '../js/flight-parts.js';
import { courseFlown, everyNote, flight } from '../js/kite-game.js';

const KEYS = [-14, -5, 0, 3, 8]; // as flights are kept in
const OCTAVES = [-12, 0, 12];

/** `flown`: fixtures/flights/flown.json. Every flight of it, in each key and octave, by name: the notes of its rings, the octave it's judged in, a friend's part beside it, and its choir's key (`choirKey`, js/flight-choir.js). */
export function keysOf({ songs, flights }, choirKey) {
    const all = {};
    for (const { name, song, data } of flights) {
        for (const shift of KEYS) {
            for (const octave of OCTAVES) {
                const course = courseFlown(songs[song], { shift, harmony: data.fork ?? false, line: data.part, octave, open: data.open ?? null, rules: data.v ?? null }, data.rings);
                const notes = (of) => of.map(({ midi }) => midi).join(' ');
                const part = partToFollow(songs[song], { shift, taken: [data.part], sung: 57 });
                const beside = part && courseBeside(songs[song], { course, lines: [everyNote([...course.notes, ...course.forks])] }, part.part, part.octave); // as `ensemble` gives them
                all[`${name}: ${shift}, ${octave}`] = {
                    rings: notes(course.notes), forks: notes(course.forks), shift: course.shift, octave: flight(course, { octave }).octave,
                    friend: beside && { part: part.part, octave: part.octave, lift: beside.lifts[0], rings: notes(beside.course.notes) },
                    choir: choirKey(course.shift),
                };
            }
        }
    }
    return all;
}

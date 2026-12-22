// The lay of the land under a flight (js/flight-world/lay.js; docs/fly-worlds-plan.md): the way stays open under every ring, the ground
// falls away in the first phrase and climbs back, no water stands on a cliff, and the rules of respect hold in what it's made of.
import { AHEAD, layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { NATURE } from '/js/flight-world/places.js';
import { journeyFor, seedOf, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom, pathX, ringBeat } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const UNIT = 0.7;
const grace = () => fetch('/templates/amazing-grace.json').then((r) => r.json());
const layFor = (world, course, id) => {
    const seed = seedOf(id);
    return layOfTheLand({ course, journey: journeyFor(world, course, seed), seed, nature: NATURE[world], morning: morningFor(world, seed), BEAT, UNIT });
};
/** The same tune sung `n` times over, for a long song. */
const long = (course, n) => ({
    ...course,
    beats: course.beats * n,
    notes: Array.from({ length: n }, (_, k) => course.notes.map((note) => ({ ...note, beat: note.beat + k * course.beats }))).flat(),
    phrases: Array.from({ length: n }, (_, k) => course.phrases.map(([a, b]) => [a + k * course.beats, b + k * course.beats])).flat(),
});

test('flight lay: no ground comes near a ring, in any world, short song or long', async () => {
    const short = courseFrom(await grace());
    for (const world of Object.keys(WORLDS)) {
        assert(NATURE[world], `${world} has its nature`);
        for (const course of [short, long(short, 5)]) for (const id of ['a', 'b', 'c']) {
            const lay = layFor(world, course, `${world}-${id}`);
            for (const note of course.notes) {
                const beat = ringBeat(note);
                const ring = (note.midi - course.low) * UNIT;
                for (const dx of [-7, 0, 7]) {
                    const under = ring - lay.height(pathX(beat) + dx, beat);
                    assert(under > 3, `${world} ${id}, ${course.beats} beats: ground ${under.toFixed(1)} under the ring at ${beat}`);
                }
            }
        }
    }
});

test('flight lay: the land falls away in the first phrase, climbs back by the second\'s place, and the great fall is past the last note', async () => {
    const course = courseFrom(await grace());
    const lay = layFor('valley', course, 'amazing-grace');
    const at = (beat) => lay.floorAt(lay.path(beat), beat);
    assert(at(2) > -8, `a high meadow first: ${at(2)}`);
    assert(at(10) < at(2) - 18, `far below by beat 10: ${at(10)}`);
    assert(at(27) > -14, `and back up to the farm: ${at(27)}`);
    assert(lay.legs[1].start === course.phrases[1][0] + AHEAD, 'each place lies ahead of its phrase');
    assert(lay.lips.filter((lip) => lip.head && lip.beat > course.beats + 40).length === 1, 'one great wall, well past the last note');
    assert(!layFor('river', course, 'a').lips.some((lip) => lip.head), 'nothing closes the great river');
    assert(layFor('sea', course, 'a').lips.length === 0, 'and the sea falls nowhere');
    for (const lip of lay.lips) for (let beat = lip.beat - 10; beat < lip.beat + 10; beat += 0.5) {
        for (let x = -80; x <= 80; x += 8) if (lay.face(x, beat) > 0.02) assert(lay.height(x, beat) >= lay.floorAt(x, beat) - 0.6, 'no water stands on a face');
    }
});

test('flight lay: nothing is built in a spiritual\'s or a Jewish song\'s land, no fir stands in the hills, and snow is winter\'s', async () => {
    const course = long(courseFrom(await grace()), 4);
    for (const world of ['river', 'hills']) for (const id of ['a', 'b', 'c', 'd', 'e']) {
        for (const leg of layFor(world, course, id).all) assert(!leg.build || ['boats', 'falls', 'dawn'].includes(leg.build), `${world}: ${leg.build}`);
    }
    for (const kind of ['pine', 'scots', 'firs', 'larch']) assert(!/pine|firs/.test(NATURE.hills.forest.instead[kind]), `${kind} in the hills`);
    for (const [name, nature] of Object.entries(NATURE)) if (name !== 'winter') assert(nature.snowline > 0.5, `${name}: snow only on the peaks`);
});

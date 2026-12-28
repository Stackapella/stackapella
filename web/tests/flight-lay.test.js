// The lay of the land under a flight (js/flight-world/lay.js; docs/fly-worlds-plan.md): the way stays open under every ring, the ground
// falls away in the first phrase and climbs back, no water stands on a cliff, and the rules of respect hold in what it's made of.
import { numbered } from '/js/flight-world/books.js';
import { heightsOf, unitOf } from '/js/flight-frame.js';
import { AHEAD, layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { NATURE } from '/js/flight-world/places.js';
import { journeyFor, seedOf, WORLDS } from '/js/flight-world/worlds.js';
import { needs } from '/js/flight-world/passes.js';
import { courseFrom, pathX, ringBeat } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const grace = () => fetch('/templates/amazing-grace.json').then((r) => r.json());
const layFor = (world, course, id) => {
    const seed = id.endsWith('c') ? numbered(seedOf(id)) : seedOf(id); // one in three in the newest book of chances
    return layOfTheLand({ course, journey: journeyFor(world, course, seed), seed, nature: NATURE[world], morning: morningFor(world, seed), BEAT, UNIT: unitOf(course) });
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
                const rim = course.tolerance * unitOf(course) + 0.62;
                for (const dx of [-rim, 0, rim]) {
                    const under = heightsOf(course)(note.midi - course.tolerance) - 0.62 - lay.height(pathX(beat) + dx, beat);
                    assert(under > 0.5, `${world} ${id}, ${course.beats} beats: ground ${under.toFixed(1)} under the rim at ${beat}`);
                }
            }
        }
    }
});

test('flight lay: the river is drawn level to the lip of its last drop, the banks where they were, and the water stays under what floats', async () => {
    const course = courseFrom(await grace());
    let [leaned, leans] = [0, 0];
    for (const world of Object.keys(WORLDS)) for (const id of ['a', 'b', 'c']) {
        const lay = layFor(world, course, `${world}-${id}`);
        for (let beat = course.beats - 9; beat < course.beats + 15; beat += 0.7) {
            const river = [];
            for (let x = -40; x <= 40; x += 2) {
                const [height, { y, bank }] = [lay.height(x, beat), lay.drawn(x, beat)];
                const shore = lay.shore(x, beat);
                if (beat < course.beats - 6 || beat > course.beats + 12 || (shore >= 0 && lay.face(x, beat) < 0.02)) assert(y === height && bank === 0, `${world} ${id}: the land at ${x}, ${beat.toFixed(1)} is as it was`);
                else if (shore < -3 && Math.abs(x - lay.path(beat)) < 12) river.push([height, y]);
            }
            if (river.length > 1) [leaned, leans] = [0, 1].map((k) => Math.max([leaned, leans][k], Math.max(...river.map((at) => at[k])) - Math.min(...river.map((at) => at[k]))));
        }
        const beat = course.beats + 0.5;
        const x = lay.path(beat) + 1;
        if (lay.shore(x, beat) < 0) assert(Math.abs(lay.waterAt(x, beat) - lay.height(x, beat)) < 1e-9 && lay.drawn(x, beat).y === lay.height(x, beat), `${world} ${id}: a boat there has its water under it`);
    }
    assert(leaned > 1.8 && leans < 1.5, `it leaned ${leaned.toFixed(2)} across, and leans ${leans.toFixed(2)}`);
});

test('flight lay: no bank comes between you and the plane or its next rings, all through the song', async () => {
    const course = courseFrom(await grace());
    for (const world of Object.keys(WORLDS)) for (const id of ['a', 'b', 'c']) {
        const lay = layFor(world, course, `${world}-${id}`);
        for (let beat = 1; beat < course.beats; beat += 1.3) for (const [x, y] of needs(course, beat, unitOf(course), BEAT)) {
            assert(lay.height(x, beat) < Math.max(y, lay.keel(beat)) - 0.3, `${world} ${id}: the ground is at ${lay.height(x, beat).toFixed(1)} at ${beat}, and something goes by at ${y.toFixed(1)}`);
        }
    }
});

test('flight lay: it is the plane that climbs: low notes are close to the ground and high ones far up, and the floor does not answer the tune', async () => {
    const course = courseFrom(await grace());
    for (const world of Object.keys(WORLDS)) for (const id of ['a', 'b', 'c']) {
        const lay = layFor(world, course, `${world}-${id}`);
        const at = (beat) => lay.height(pathX(beat), beat);
        const over = (midi) => { const list = course.notes.filter((note) => note.midi === midi).map((note) => heightsOf(course)(midi) - at(note.beat + note.length / 2)); return list.reduce((a, b) => a + b, 0) / list.length; };
        const midis = course.notes.map((note) => note.midi);
        const [low, high] = [over(Math.min(...midis)), over(Math.max(...midis))];
        assert(low > 2 && low < 4.8, `${world} ${id}: ${low.toFixed(1)} over the ground on the lowest note`);
        assert(high > 3 * low, `${world} ${id}: ${high.toFixed(1)} on the highest, ${low.toFixed(1)} on the lowest`);
        const grounds = Array.from({ length: Math.floor(course.beats) - 2 }, (_, beat) => at(beat)); // up to the last drop, whose ragged edge comes a beat or so before the song's end
        const span = heightsOf(course)(Math.max(...midis)) - heightsOf(course)(Math.min(...midis));
        assert(Math.max(...grounds) - Math.min(...grounds) < 0.3 * span, `${world} ${id}: the ground goes from ${Math.min(...grounds).toFixed(1)} to ${Math.max(...grounds).toFixed(1)}`);
    }
});

test('flight lay: a river falls only in the breath between two phrases, and the great fall is past the last note', async () => {
    const course = courseFrom(await grace());
    const lay = layFor('valley', course, 'amazing-grace');
    for (const lip of lay.lips.filter(({ up }) => !up)) assert(course.phrases.some(([start]) => Math.abs(lip.beat - start) < 3), `a fall at ${lip.beat}`);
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

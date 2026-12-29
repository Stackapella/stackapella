// Where a flight goes through the Light Tube (js/flight-world/tube-way.js; docs/fly-other-worlds-plan.md): by night, long enough to be flown into and out of, gone before the lights and fireworks of the end, with nothing
// built or walled in it; never in a song it isn't for, a flight numbered before it, or a singer's first few.
import * as THREE from 'three';
import { chooseLand, NEW } from '/js/flight-choice.js';
import { heightsOf } from '/js/flight-frame.js';
import { numbered } from '/js/flight-world/books.js';
import { tube as tubeAct } from '/js/flight-world/wonders/rare-sky-tube.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { NATURE } from '/js/flight-world/places.js';
import { heightsAlong, mayTube, tubeOf } from '/js/flight-world/tube-way.js';
import { FARTHER, wanderFor } from '/js/flight-world/wander.js';
import { bestOf, flightWith, stageFor } from '/js/flight-world/wonders/moments.js';
import { hourAt, journeyFor, worldFor } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const templates = Promise.all(['are-you-sleeping', 'row-row-row', 'twinkle-twinkle-little-star'].map((id) => fetch(`/templates/${id}.json`).then((r) => r.json())));
/** The first few flights of this song that have it, in `world`. */
const withOne = (course, world, count) => Array.from({ length: count }).reduce((all) => [...all, flightWith('lighttube', course, { from: (all.at(-1) ?? numbered(0)) + 1, world })], []);

test('the Light Tube is a rare moment of the tenth book: on no flight from before it, about one in thirty since, the one thing that happens there', async () => {
    let [met, all] = [0, 0];
    for (const template of await templates) {
        const course = courseFrom(template);
        const world = worldFor(course.song);
        for (let i = 0; i < 1200; i++) {
            const chance = Math.imul(i + 1, 2654435761) >>> 0;
            if (i < 200) for (let book = 0; book < 9; book++) assert(stageFor(world, course, book * 2 ** 32 + chance).tube === null, `book ${book + 1}, flight ${chance}`);
            const { tube, moments, wonders, planet } = stageFor(world, course, numbered(chance));
            all += 1;
            if (!tube) {
                assert(!planet, `${chance}: a planet by nothing`);
                continue;
            }
            met += 1;
            assert(moments.length === 1 && moments[0].name === 'lighttube' && moments[0].from === tube.from && moments[0].to === tube.gone && !wonders.length, `${chance}: something else happens`);
            const { beat } = bestOf(world, course, numbered(chance));
            assert(tube.closed(beat) === 1 && tube.open(beat) === 0, `${chance}: remembered from outside it`);
        }
    }
    assert(met / all > 0.02 && met / all < 0.05, `${met} of ${all}`);
});

test('nobody has it on their first flights, whatever the odds are by then', async () => {
    const course = courseFrom((await templates)[1]);
    let state = 7;
    const roll = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0);
    const has = (flight) => stageFor(worldFor(course.song), course, flight).tube !== null;
    for (let i = 0; i < 150; i++) for (const flown of [0, 1, 2]) assert(!has(chooseLand(course, { ...NEW, flown, dry: flown }, { roll })), `flight ${flown + 1}`);
});

test('it comes by night, lasts long enough, and leaves plain stars before the lights of the end', async () => {
    for (const template of await templates) {
        const course = courseFrom(template);
        const way = tubeOf(course);
        const spb = course.secondsPerBeat;
        const id = course.song.id;
        assert(way, `${id} has room for one`);
        assert(way.from * spb >= 11.9 && (way.to - way.from) * spb >= 8.9 && (way.to - way.from) * spb <= 25, `${id}: ${way.from * spb} to ${way.to * spb} s`);
        assert((course.calls.last - 3.5 - way.gone) * spb >= 2.9, `${id}: ${(course.calls.last - 3.5 - way.gone) * spb} s of plain stars`);
        assert(hourAt(way, way.from / course.beats) >= 0.859 && hourAt(way, 1) === 1 && way.hours.every(([p, h], i) => !i || (p > way.hours[i - 1][0] && h > way.hours[i - 1][1])), `${id}: it's night by then, and the day only ever goes on`);
        assert(way.closed(way.from) === 0 && way.open(way.to) === 0 && way.open(way.gone) === 1 && way.closed(way.to) === 1, 'it comes down, is whole, and is gone');
        for (let beat = way.from; beat <= way.gone; beat += 0.5) assert(way.steady(beat) === 1, `${id}: the picture leans at ${beat}`);
    }
});

test('a song too short for it and the end has none; nor have spirituals, laments and sacred songs', async () => {
    const [template] = await templates;
    const long = courseFrom(template);
    assert(tubeOf({ ...long, secondsPerBeat: long.secondsPerBeat * 0.4 }) === null, 'too short');
    for (const [id, genre] of [['amazing-grace', ['hymn', 'gospel']], ['go-down-moses', ['spiritual']], ['danny-boy', ['folk']], ['silent-night', ['christmas', 'carol']], ['loch-lomond', ['scottish', 'folk']], ['ye-banks-and-braes', ['folk']], ['adon-olam', ['jewish']], ['locus-iste', ['classical', 'sacred']]]) {
        assert(!mayTube({ id, genre }) && tubeOf({ ...long, song: { id, genre } }) === null, id);
    }
    assert(mayTube({ id: 'skye-boat-song', genre: ['scottish', 'folk'] }), 'a song it may be in');
    const [from, gone] = [tubeOf(long).from, tubeOf(long).gone];
    for (const how of [{ free: true }, { forks: [{}] }]) assert(tubeOf({ ...long, ...how }).from === from && tubeOf({ ...long, ...how }).gone === gone, 'the same beside a friend, sung freely or with a harmony');
});

test('no bridge, arch or wall of rock stands in it', async () => {
    let made = 0;
    for (const template of await templates) for (const world of ['valley', 'mountains', 'prairie', 'sea']) for (const [i, seed] of withOne(courseFrom(template), world, 9).entries()) {
        const course = courseFrom(template);
        const stage = stageFor(world, course, seed);
        const { from, gone } = stage.tube;
        const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed, FARTHER[world]), seed, nature: NATURE[world] ?? NATURE.valley, morning: morningFor(world, seed, true), today: { ...wanderFor(world, seed), canyon: i % 2 === 0 }, avoid: stage.avoid, herds: stage.herds, BEAT, UNIT: 0.7 });
        for (const pass of lay.passes) assert(pass.kind === 'skim' || pass.to < from || pass.from > gone, `${course.song.id} ${world} ${seed}: a ${pass.kind} at ${pass.from} to ${pass.to}, the tube ${from} to ${gone}`);
        made += 1;
    }
    assert(made > 100, `${made}`);
});

test('its way is the song\'s, level with the notes and never with the voice; with reduced motion it is nearly level', async () => {
    for (const template of await templates) {
        const course = courseFrom(template);
        const yOf = heightsOf(course);
        const [at, calm] = [heightsAlong(course), heightsAlong(course, true)];
        const [low, high] = [Math.min(...course.notes.map((n) => yOf(n.midi))), Math.max(...course.notes.map((n) => yOf(n.midi)))];
        const range = (of) => { const all = Array.from({ length: course.beats * 4 }, (_, i) => of(i / 4)); return [Math.min(...all), Math.max(...all)]; };
        const [[least, most], [flat, top]] = [range(at), range(calm)];
        assert(least >= low - 0.01 && most <= high + 0.01, 'between its lowest note and its highest');
        assert(top - flat < (most - least) * 0.4, `${top - flat} of ${most - least}`);
        for (const note of course.notes.filter(({ length }) => length >= 2)) assert(Math.abs(at(note.beat + note.length / 2) - yOf(note.midi)) < 2, `a long note at ${note.beat} hangs in the middle of it`);
    }
});

test('a device that can\'t keep up flies on under the stars, and one that falls behind inside it sees it open', async () => {
    const course = courseFrom((await templates)[1]);
    const way = tubeOf(course);
    const act = (still = false) => {
        const U = { uPlain: { value: 0 } };
        const { things: [mesh], run } = tubeAct({ scene: new THREE.Scene(), U, keep: (thing) => thing, still, course, BEAT: 3.5, aspect: 0.46, tube: way, planet: false, world: 'fair', sunset: 1 });
        return { U, mesh, at: (beat, dt = 0.05) => run(0, beat, null, null, still ? 0 : dt) };
    };
    const inside = (way.from + way.gone) / 2;
    const kept = act();
    kept.at(way.from - 1);
    assert(!kept.mesh.visible, 'before it');
    kept.at(inside);
    assert(kept.mesh.visible, 'inside it');
    kept.U.uPlain.value = 1;
    kept.at(inside);
    assert(kept.mesh.visible, 'never gone at a stroke');
    const opened = () => kept.mesh.material.uniforms.uWay.value.y;
    for (let t = 0, was = 0; t < 4; t += 0.05) {
        kept.at(inside);
        assert(opened() >= was && opened() - was < 0.05, 'by degrees');
        was = opened();
    }
    assert(!kept.mesh.visible, 'and gone in a few seconds');
    for (const still of [false, true]) {
        const plain = act(still);
        plain.U.uPlain.value = 1;
        for (let beat = way.from - 2; beat < way.gone; beat += 0.25) {
            plain.at(beat);
            assert(!plain.mesh.visible, `there at ${beat}`);
        }
    }
});

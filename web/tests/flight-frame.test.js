// Where a pitch is in Fly the Song's picture (js/flight-frame.js; docs/kite-game-plan.md, "Reading the height").
import { abreast, asideFor, asideOfGroup, distanceOf, frameOf, heightIn, heightsOf, midiAtHeight, NEAREST, radiusOf, reachOfRing, shiftOf, unitOf, viewOf } from '/js/flight-frame.js';
import { CLOSEST, reachOf, WIDEST } from '/js/flight-reach.js';
import { assert, test } from './harness.js';

const course = (...pitches) => ({ tolerance: CLOSEST, low: Math.min(...pitches) - 3, forks: [], notes: pitches.map((midi, i) => ({ beat: i, length: 1, midi })) });
const SCREENS = [[390, 844, 60], [360, 640, 60], [844, 390, 48], [1440, 900, 48]];

test('flight frame: the whole song is in the picture, its lowest note low and its highest high, each letter the same step, with all five lines', () => {
    for (const song of [course(62, 74), course(55, 76), course(60, 61, 63), course(60)]) for (const [width, height, lens] of SCREENS) {
        const frame = frameOf(song);
        const view = viewOf(frame, { width, height, lens });
        const at = (midi) => heightIn(view, frame, heightsOf(song)(midi));
        const pitches = song.notes.map((note) => note.midi);
        const [low, high] = [at(Math.min(...pitches)), at(Math.max(...pitches))];
        assert(high >= 75.99 && low <= height - (height < 500 ? 96 : 170) + 0.01 && low >= high, `${width} by ${height}: ${high} to ${low}`);
        const steps = [60, 62, 64, 65, 67, 69, 71, 72].map(at); // C major
        for (let i = 1; i < 8; i++) assert(Math.abs(steps[i - 1] - steps[i] - (steps[0] - steps[1])) < 1e-9 && steps[0] - steps[1] > 14, `${width} by ${height}: a step is a step, ${steps[0] - steps[1]}`);
        const lines = frame.lines.map((y) => heightIn(view, frame, y));
        assert(lines[1] >= 29.99 && lines[0] <= height - (height < 500 ? 80 : 118) + 0.01, `${width} by ${height}: the five lines from ${lines[1]} to ${lines[0]}`);
        assert(view.sinks > low + 10 && view.sinks <= height - (height < 500 ? 80 : 138), 'a voice under the song has somewhere to go, off the words');
        assert(view.distance >= NEAREST - 1e-9, 'never in close-up');
        const large = viewOf(frame, { width, height, lens, words: 157 }); // a reader's larger words
        assert(heightIn(large, frame, frame.lines[0]) <= height - 156.99, `${width} by ${height}: the lines are over a larger card of words`);
        const over = viewOf(frame, { width, height, lens, foot: height / 3 });
        const lowest = heightIn(over, frame, heightsOf(song)(Math.min(...pitches)));
        assert(lowest <= (height * 2) / 3 + 0.01 && over.sinks > lowest + 10 && over.sinks < (height * 2) / 3 + 43, `${width} by ${height}: over a video's words, ${lowest}`);
    }
});

test('flight frame: the lowest ring, as wide as a new singer has it, is over the words on every screen, and the highest note still under Back', () => {
    for (const song of [course(62, 74), course(60, 67, 69, 60), course(55, 76)]) for (const [width, height, lens] of SCREENS) {
        const words = height < 500 ? 59 : width > 700 ? 89 : 83;
        const open = { ...song, open: WIDEST };
        const frame = frameOf(open);
        const view = viewOf(frame, { width, height, lens, words });
        for (const [i, { midi }] of open.notes.entries()) {
            const foot = heightIn(view, frame, heightsOf(open)(midi) - reachOfRing(open, midi, reachOf(open, i, WIDEST)).down);
            assert(foot <= height - words - 7.99, `${width} by ${height}: ${midi}'s ring ends ${height - foot} px up, the words at ${words}`);
        }
        assert(heightIn(view, frame, frame.high) >= 75.99, `${width} by ${height}: the highest note`);
    }
});

test('flight frame: a step is the same size in every song and key, so the plane is as big on a narrow tune as on a wide one', () => {
    const wide = (song, [width, height, lens]) => viewOf(frameOf(song), { width, height, lens }).pixels * 1.54; // its wings (flight-plane.js)
    for (const screen of SCREENS) {
        const [narrow, octave] = [wide({ ...course(60, 62, 64, 65, 67, 69), key: 'C' }, screen), wide({ ...course(60, 72), key: 'C' }, screen)];
        assert(narrow > octave * 0.9, `${screen}: ${narrow} px across, an octave's ${octave}`);
    }
    assert(unitOf(course(60, 63)) === unitOf(course(55, 76)), 'one size');
});

test('flight frame: a note is drawn on one line, however high the eye and however wide the lens', () => {
    const song = course(55, 76);
    const frame = frameOf(song);
    const view = viewOf(frame, { width: 390, height: 844, lens: 60 });
    for (const eye of [frame.middle - 3, frame.middle + 1.1, frame.middle + 6]) for (const lens of [54, 60, 62.5]) for (const y of [frame.low, frame.middle, frame.high]) {
        // A level camera's own picture of it, moved up by the shift.
        const seen = (y - eye) / distanceOf(view, lens) / Math.tan((lens * Math.PI) / 360) + shiftOf(view, frame, eye);
        assert(Math.abs(((1 - seen) / 2) * 844 - heightIn(view, frame, y)) < 1e-6, `eye ${eye}, lens ${lens}, height ${y}`);
    }
});

test('flight frame: the song moves to another key at lift-off and the land under it needn\'t: every note keeps its height, only the lines move', () => {
    const tune = [62, 67, 71, 69, 66, 74];
    const at = (shift, key) => ({ ...course(...tune.map((midi) => midi + shift)), shift, key });
    const [before, after] = [at(0, 'G'), at(3, 'Bb')];
    tune.forEach((midi) => assert(Math.abs(heightsOf(before)(midi) - heightsOf(after)(midi + 3)) < 1e-9, `${midi}`));
    assert(unitOf(before) === unitOf(after) && frameOf(before).lines[0] !== frameOf(after).lines[0]);
    // The very same course, changed under the picture (kite.js, at lift-off).
    const heights = heightsOf(before);
    const was = heights(62);
    Object.assign(before, after);
    assert(Math.abs(heights(65) - was) < 1e-9 && frameOf(before).lines[0] === frameOf(after).lines[0], 'it answers for the key it is in');
    assert(Math.abs(midiAtHeight(before, heights(70.4)) - 70.4) < 1e-4, 'and back');
});

test('flight frame: a ring is one circle, a little bigger while it is open, and all that is seen through it counts', () => {
    const song = { ...course(60, 62, 64, 65, 67, 69, 71, 72), key: 'C' };
    const closest = song.tolerance * unitOf(song);
    for (const midi of [60, 62, 64, 65, 67, 69, 71, 72]) {
        let before = 0;
        for (const open of [1.1, 1.5, 2, WIDEST]) {
            const reach = reachOfRing(song, midi, { up: open, down: open });
            const radius = radiusOf(reach, closest);
            assert(typeof radius === 'number' && radius >= closest && radius >= before, `${midi} at ${open}: ${radius}`);
            assert(radius - 0.18 <= Math.min(reach.up, reach.down) + 0.001, `${midi} at ${open}: its opening, ${radius - 0.18}, past what counts, ${JSON.stringify(reach)}`);
            before = radius;
        }
        assert(before < 1.8 * closest, `${midi}: wide open it's still a ring among others, ${before / closest} of the closest`);
    }
    assert(radiusOf({ up: 3, down: closest }, closest) === closest, 'further one way only, it is no bigger: never an egg');
});

test('flight frame: a ring reaches just as far as a voice counts as in it, further on the side of a half step', () => {
    const song = { ...course(60, 72), key: 'C', tolerance: 1.1 };
    const at = heightsOf(song);
    for (const midi of [60, 61, 62, 64, 65, 67, 71, 72]) for (const tolerance of [1.1, 0.8, 0.5]) {
        const { up, down } = reachOfRing(song, midi, { up: tolerance, down: tolerance });
        for (let off = -2; off <= 2; off += 0.05) {
            if (Math.abs(Math.abs(off) - tolerance) < 0.01) continue;
            const y = at(midi + off) - at(midi);
            assert((Math.abs(off) <= tolerance) === (y <= up && y >= -down), `${midi} ${off.toFixed(2)} in ${tolerance}`);
        }
    }
    const [c, d, e] = [60, 62, 64].map((midi) => reachOfRing(song, midi));
    assert(Math.abs(d.up - d.down) < 1e-9 && e.up > e.down * 1.5 && c.down > c.up * 1.5, 'D is even, E reaches up to F, C down to B');
});

test('flight frame: on a phone the picture makes room for the staff at its right, and a wide screen has enough', () => {
    const aside = (width, start, ring) => asideFor({ width, start, ring });
    assert(aside(390, 274, 43) > 25 && aside(390, 274, 43) < 50, `a phone: ${aside(390, 274, 43)}`);
    assert(aside(1440, 1024, 70) === 0 && aside(844, 563, 22) === 0, 'a computer, and a phone on its side');
});

test("flight frame: with a friend's plane there, the two have the room between the clef and the notes, however the way bends", () => {
    const [width, start, from, pixels] = [390, 274, 50, 60]; // a phone's, as the picture has them
    const wing = 0.8 * pixels;
    for (const sides of [[-1], [-1, 1], [-1, 1, -2]]) {
        const { apart, middle } = abreast({ width, height: 844, pixels }, sides, { from, start });
        assert(sides.length > 1 || apart === 1.45, 'two have all the air they had');
        for (const x of [165, 195, 235]) { // where the bends take the singer's plane before the lens moves
            const at = x - asideOfGroup({ x, width, start, from, middle: middle * pixels });
            const all = [0, ...sides].map((side) => at + side * apart * pixels);
            assert(Math.min(...all) - wing >= from - 13 && Math.max(...all) + wing <= start + 13, `${sides.length} beside, from ${x} they're at ${all}`);
        }
    }
});

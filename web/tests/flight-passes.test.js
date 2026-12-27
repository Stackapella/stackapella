// Where the land comes round the way (js/flight-world/passes.js; docs/fly-worlds-plan.md, "Flying through things"): over many flights and songs,
// what goes through (the plane sung well off, the rings, the eye, and every look to the next two rings) clears what stands there.
import { numbered } from '/js/flight-world/books.js';
import { heightsOf, unitOf } from '/js/flight-frame.js';
import { footOf, rimOf } from '/js/flight-world/canyon.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { evened, PASSAGES } from '/js/flight-world/passages.js';
import { KINDS, needs, sides, under, washedIn } from '/js/flight-world/passes.js';
import { NATURE } from '/js/flight-world/places.js';
import { CANYON, FARTHER, THROUGH, wanderFor } from '/js/flight-world/wander.js';
import { stageFor } from '/js/flight-world/wonders/moments.js';
import { dice, journeyFor, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom, ringBeat } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
/** The songs in the app itself, one of them with its harmony, one sung five times over; then tunes made up to be awkward: wide leaps, quick or slow. */
const SONGS = ['amazing-grace', 'are-you-sleeping', 'happy-birthday', 'michael-row'];
const invented = (k) => {
    const roll = dice(k * 7919 + 5);
    const [notes, phrases] = [[], []];
    const span = 7 + Math.floor(roll() * 13);
    let [beat, midi] = [0, 60 + Math.floor(roll() * span)];
    for (let p = 0; p < 6 + Math.floor(roll() * 12); p++) {
        const from = beat;
        while (beat - from < 8 + Math.floor(roll() * 5)) {
            const length = [0.5, 1, 1, 1.5, 2][Math.floor(roll() * 5)];
            midi = Math.min(60 + span, Math.max(60, midi + Math.round((roll() - 0.5) * (roll() < 0.2 ? 24 : 7))));
            notes.push({ midi, beat, length });
            beat += length;
        }
        notes.at(-1).length += 1 + Math.floor(roll() * 3);
        beat = notes.at(-1).beat + notes.at(-1).length;
        phrases.push([from, beat]);
    }
    const midis = notes.map((note) => note.midi);
    return { notes, forks: [], phrases, beats: beat, low: Math.min(...midis) - 3, high: Math.max(...midis) + 3, tolerance: 1.1, secondsPerBeat: 60 / (56 + roll() * 90), countIn: 3, peak: notes[midis.indexOf(Math.max(...midis))] };
};
const again = (course, n) => ({
    ...course, beats: course.beats * n,
    notes: Array.from({ length: n }, (_, k) => course.notes.map((note) => ({ ...note, beat: note.beat + k * course.beats }))).flat(),
    phrases: Array.from({ length: n }, (_, k) => course.phrases.map(([a, b]) => [a + k * course.beats, b + k * course.beats])).flat(),
});
const songs = Promise.all(SONGS.map((id) => fetch(`/templates/${id}.json`).then((r) => r.json()))).then((list) => {
    const own = list.map((t) => courseFrom(t));
    return [...own, courseFrom(list[0], { harmony: true }), again(own[0], 5), ...Array.from({ length: 8 }, (_, k) => invented(k))];
});
const flights = async (many) => {
    const all = [];
    for (const [k, course] of (await songs).entries()) for (const world of Object.keys(WORLDS)) for (let i = 0; i < many; i++) {
        const chance = Math.imul(i * 97 + k * 7 + 1, 2654435761) >>> 0;
        const seed = i % 2 ? numbered(chance) : chance; // a flight of the first book of chances, one of the newest
        const today = wanderFor(world, seed);
        const morning = morningFor(world, seed, true);
        const avoid = stageFor(world, course, seed).avoid;
        all.push({ course, world, seed, today, lay: layOfTheLand({ course, journey: journeyFor(world, course, seed, FARTHER[world]), seed, nature: NATURE[world], morning, today, avoid, BEAT, UNIT: unitOf(course) }) });
    }
    return all;
};
const all = flights(5);

/** What a pass builds, as triangles' corners and the trees it plants, with no graphics. */
function solid({ lay, course, world }, pass, whole = false) {
    const shapes = { position: [], normal: [], color: [], extra: [] };
    const trees = [];
    PASSAGES[pass.kind]?.({ lay, course, BEAT, shapes, whole, winter: world === 'winter', sea: lay.sea, grow: { add: (kind, x, beat, size) => trees.push({ x, beat, tall: size * 1.26 }) }, rockColor: [1, 1, 1], grassColor: [1, 1, 1], spread: 0.2, taken() {}, tree: (x, beat, tall) => trees.push({ x, beat, tall }) }, pass);
    return { position: shapes.position, trees };
}

test('flight passes: most flights have one, no short song more than two, and none crowds the first phrase or the ending', async () => {
    let with_ = 0;
    for (const { course, world, seed, lay } of await all) {
        const { passes } = lay;
        with_ += passes.length ? 1 : 0;
        const seconds = course.beats * course.secondsPerBeat;
        const canyon = passes.some(({ kind }) => kind === 'canyon') ? 1 : 0; // a stretch of country, that others may stand at the end of
        assert(passes.length - canyon <= Math.max(1, Math.min(4, Math.round(seconds / 26 + 0.4))), `${world} ${seed}: ${passes.length} in ${seconds.toFixed(0)} s`);
        assert(new Set(passes.map(({ kind }) => kind)).size === passes.length, `${world} ${seed}: each once`);
        for (const pass of passes) {
            if (pass.kind === 'canyon') {
                // Its mouth may be near the start, since nothing of it is in the first picture; it's long, and never near the ending.
                assert(pass.from >= 7.5 && pass.to <= course.beats - 9, `${world} ${seed}: a canyon from ${pass.from} to ${pass.to} of ${course.beats}`);
                assert((pass.to - pass.from) * course.secondsPerBeat > 8.4, `${world} ${seed}: a canyon of only ${((pass.to - pass.from) * course.secondsPerBeat).toFixed(1)} s`);
                continue;
            }
            assert(pass.from >= 12 && pass.to <= course.beats - 7, `${world} ${seed}: ${pass.kind} from ${pass.from} to ${pass.to} of ${course.beats}`);
            assert(course.notes.some((note) => Math.abs(ringBeat(note) + 1.5 - pass.beat) < 0.01), `${world} ${seed}: ${pass.kind} opens on a note`);
        }
    }
    const long = (await all).filter(({ course }) => course.beats * course.secondsPerBeat > 40);
    assert(long.filter(({ lay }) => lay.passes.length).length / long.length > 0.8, `${long.filter(({ lay }) => lay.passes.length).length} of ${long.length} go through something (${with_} in all)`);
});

test('flight passes: a dozen flights of Amazing Grace go through different things in different places, and some through none', async () => {
    const [course] = await songs;
    const met = Array.from({ length: 600 }, (_, i) => {
        const seed = i + 1;
        const today = wanderFor('valley', seed);
        const avoid = stageFor('valley', course, seed).avoid;
        return layOfTheLand({ course, journey: journeyFor('valley', course, seed, FARTHER.valley), seed, nature: NATURE.valley, morning: morningFor('valley', seed, true), today, avoid, BEAT, UNIT: unitOf(course) }).passes;
    });
    const counts = {};
    for (const { kind } of met.flat()) counts[kind] = (counts[kind] ?? 0) + 1;
    for (const kind of Object.keys(THROUGH.valley)) assert(counts[kind] >= 36 && counts[kind] <= 280, `in six hundred flights: ${JSON.stringify(counts)}`);
    const none = met.filter((passes) => !passes.length).length;
    assert(none >= 20 && none <= 140, `${none} of six hundred with none`);
    assert(new Set(met.flat().map(({ beat }) => beat)).size >= 5, `where: ${[...new Set(met.flat().map(({ beat }) => beat))]}`);
    assert(new Set(met.slice(0, 12).flat().map(({ kind }) => kind)).size >= 4, `the first dozen: ${met.slice(0, 12).map((passes) => passes.map(({ kind, beat }) => `${kind} ${beat}`).join('+') || 'none').join(', ')}`);
});

test('flight passes: what flies or runs along with you goes through the opening, never the stone; and nothing stands in it', async () => {
    let gates = 0;
    for (const course of await songs) for (let seed = 1; seed <= 12; seed++) for (const world of ['valley', 'sea', 'prairie']) {
        const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed, FARTHER[world]), seed, nature: NATURE[world], morning: morningFor(world, seed, true), today: wanderFor(world, seed), BEAT, UNIT: unitOf(course) });
        for (const pass of lay.passes) {
            if (pass.kind === 'skim') continue;
            gates += pass.half ? 1 : 0;
            for (let beat = pass.from; beat <= pass.to; beat += 0.4) for (const dx of [-24, -11, 0, 11, 24]) for (const up of [4, 18, 40]) {
                const [x, y] = lay.through(lay.path(beat) + dx, up, beat, 1.3);
                const room = pass.half ? { left: pass.x - pass.half, right: pass.x + pass.half } : sides(pass, beat);
                assert(x > room.left + 1.2 && x < room.right - 1.2, `${world} ${seed} ${pass.kind}: ${x.toFixed(1)} between ${room.left.toFixed(1)} and ${room.right.toFixed(1)}`);
                if (pass.half) assert(y <= under(pass, x - pass.x) - 1.2, `${world} ${seed} ${pass.kind}: at ${y.toFixed(1)} it's in the arch`);
            }
            for (const dx of [-15, 15]) assert(lay.stone(lay.path(pass.beat) + dx, pass.beat, 6), `${pass.kind}: nothing's put there`);
        }
        assert(lay.through(5, 7, -20, 1).join() === '5,7', 'where there is nothing, nothing moves');
    }
    assert(gates > 12, `${gates} gates`);
});

test('flight passes: a canyon stands clear of the rest, deep in its middle and low where it opens, with room between its walls all the way', async () => {
    let seen = 0;
    const worlds = new Set();
    for (const { lay, course, world, seed } of await all) for (const pass of lay.passes.filter(({ kind }) => kind === 'canyon')) {
        seen += 1;
        worlds.add(world);
        const say = `${world} ${seed}`;
        assert(CANYON[world], `${say}: this world has canyons`);
        for (const other of lay.passes) if (other !== pass) assert(other.from > pass.to || other.to < pass.from, `${say}: ${other.kind} in its canyon`);
        const top = Math.max(...course.notes.map((note) => heightsOf(course)(note.midi)));
        const middle = (pass.from + pass.to) / 2;
        assert(Math.max(...[-1, 1].map((hand) => rimOf(course, lay.noise, pass, middle, hand))) > top, `${say}: deep in the middle`);
        for (const hand of [-1, 1]) assert(rimOf(course, lay.noise, pass, pass.to, hand) < top + 1.5, `${say}: where it opens you look out over it`);
        for (let beat = pass.from; beat < pass.to; beat += 0.5) {
            const room = sides(pass, beat);
            assert(footOf(pass, beat, -1) < room.left && footOf(pass, beat, 1) > room.right, `${say}: too narrow at ${beat}`);
        }
    }
    assert(seen > 30 && worlds.size >= 6, `${seen} canyons, in ${[...worlds]}`);
});

test('flight passes: each world has only what belongs to it', async () => {
    for (const [world, kinds] of Object.entries(THROUGH)) for (const kind of Object.keys(kinds)) {
        assert(KINDS[kind], `${kind} is one`);
        if (WORLDS[world].wild || world === 'sea') assert(!KINDS[kind].built, `${world}: nothing built, so no ${kind}`);
        assert(!KINDS[kind].sea || world === 'sea', `${world}: ${kind} stands in the sea`);
        if (world === 'sea') assert(kind === 'arch' || KINDS[kind].sea, `the sea has no ${kind}`);
    }
    for (const world of Object.keys(WORLDS)) assert(Object.keys(THROUGH[world] ?? {}).length, `${world} has its own`);
});

test('flight passes: everything that goes through a bridge or an arch goes through its opening, and no stone stands in it', async () => {
    let seen = 0;
    for (const flight of await all) for (const pass of flight.lay.passes.filter(({ half }) => half)) {
        seen += 1;
        for (const [x, y] of needs(flight.course, pass.beat, unitOf(flight.course), BEAT)) assert(y < under(pass, x - pass.x) - 1, `${flight.world} ${flight.seed} ${pass.kind}: ${x.toFixed(1)}, ${y.toFixed(1)} is in the stone`);
        const { position } = solid(flight, pass);
        assert(position.length > 300, `${pass.kind} is built`);
        for (let i = 0; i < position.length; i += 3) {
            const [x, y] = [position[i], position[i + 1]];
            const ground = flight.lay.height(x, pass.beat);
            if (y > ground && Math.abs(x - pass.x) < pass.half - 0.05) assert(!(y < under(pass, x - pass.x) - 0.1), `${flight.world} ${flight.seed} ${pass.kind}: stone at ${(x - pass.x).toFixed(2)}, ${y.toFixed(2)}, in the opening`);
        }
    }
    assert(seen > 100, `${seen} looked at`);
});

/** Of all that goes by, the lowest in each half unit across: thousands of looks, and the ground only has to be under those. */
const lowest = (points) => {
    const low = new Map();
    for (const point of points) { const at = Math.round(point[0] * 2); if (!(low.get(at)?.[1] <= point[1])) low.set(at, point); }
    return low.values();
};

test('flight passes: walls, rocks and trees keep back from all that goes by, and the ground keeps under it', async () => {
    let seen = 0;
    for (const flight of await all) for (const pass of flight.lay.passes.filter(({ half }) => !half)) {
        const { lay, course, world, seed } = flight;
        seen += 1;
        for (let beat = pass.from - 2; beat < pass.to + 3; beat += 1.7) for (const [x, y] of lowest(needs(course, beat, unitOf(course), BEAT))) {
            assert(lay.height(x, beat) < Math.max(y, lay.keel(beat)) - 0.3, `${world} ${seed} ${pass.kind}: the ground is at ${lay.height(x, beat).toFixed(1)}, and something goes by at ${y.toFixed(1)}`);
        }
        for (const note of course.notes) {
            const beat = ringBeat(note);
            if (beat < pass.from - 9 || beat > pass.to + 11) continue;
            const under3 = heightsOf(course)(note.midi - course.tolerance) - 0.62 - lay.height(lay.path(beat), beat);
            assert(under3 > 0.5, `${world} ${seed} ${pass.kind}: ${under3.toFixed(1)} under the rim at ${beat}`);
        }
        const { position, trees } = solid(flight, pass);
        for (let i = 0; i < position.length; i += 3) {
            const room = sides(pass, -position[i + 2] / BEAT);
            assert(position[i] < room.left || position[i] > room.right, `${world} ${seed} ${pass.kind}: rock at ${position[i].toFixed(1)}, between ${room.left.toFixed(1)} and ${room.right.toFixed(1)}`);
        }
        for (const { x, beat, tall } of trees) {
            const room = sides(pass, beat);
            assert(x + tall * 0.19 < room.left || x - tall * 0.19 > room.right, `${world} ${seed}: a tree at ${x.toFixed(1)}`);
        }
    }
    assert(seen > 100, `${seen} looked at`);
});

test('flight passes: in the game a bridge comes out of the haze from far away, and is not in the first picture; in a film it stands there from the first', () => {
    for (const secondsPerBeat of [0.35, 0.6, 0.75, 1.1]) {
        const bridge = (beat) => ({ kind: 'bridge', beat, half: 4 });
        const past = washedIn({ passes: [{ kind: 'canyon', beat: 12 }, bridge(30)], secondsPerBeat, BEAT });
        for (const beat of [12, 18, 30, 90]) {
            const [whole, none] = washedIn({ passes: [bridge(beat)], secondsPerBeat, BEAT });
            assert(whole / BEAT >= 7 && none > whole + BEAT, `whole ${whole.toFixed(0)} off, begun ${none.toFixed(0)} off`);
            assert(none <= Math.max(past[1], beat * BEAT + 26), `at ${beat} beats some of it is in the first picture`);
            assert(whole >= past[0] && none >= past[1], 'it comes later than past a canyon');
        }
        const film = washedIn({ passes: [bridge(30)], secondsPerBeat, BEAT, afar: true });
        assert(film[0] > 1000 * BEAT && film[1] > film[0], 'in a film some of it is still to come');
        // Past a canyon's bend it comes only as that straightens, in a film too: or you'd be seen flying at its pier.
        assert(`${washedIn({ passes: [{ kind: 'canyon', beat: 12 }, bridge(30)], secondsPerBeat, BEAT, afar: true })}` === `${past}`, 'it is seen through a canyon wall');
    }
    assert(washedIn({ passes: [], secondsPerBeat: 0.75, BEAT }).every(Number.isFinite), 'a flight with none');
});

test("flight passes: an arch's edge has no lone lump on it: a bump of one step is spread over its neighbors, and a slow swell stays", () => {
    const lump = evened(Array.from({ length: 41 }, (_, i) => (i === 20 ? 1.42 : 1)));
    assert(Math.max(...lump) < 1.16 && lump[18] > 1.02, `the lump is ${Math.max(...lump).toFixed(2)}`);
    const swell = Array.from({ length: 41 }, (_, i) => 1 + 0.4 * Math.sin(i / 6));
    assert(evened(swell).every((x, i) => i < 3 || i > 37 || Math.abs(x - swell[i]) < 0.03), 'a slow swell is flattened');
    assert(evened([2, 2, 2]).every((x) => x === 2), 'an even row is changed');
});

test('flight passes: from the eighth book on what has worn off an arch lies banked all round its feet, on land and in water, and out of the way', async () => {
    let arches = 0;
    for (const flight of await all) for (const pass of flight.lay.passes) {
        if (pass.kind !== 'arch') continue;
        arches += 1;
        const { lay, world, seed } = flight;
        const [bare, banked] = [false, true].map((whole) => solid(flight, pass, whole).position);
        const kept = new Set(Array.from({ length: bare.length / 3 }, (_, i) => bare.slice(i * 3, i * 3 + 3).join()));
        const bank = Array.from({ length: banked.length / 3 }, (_, i) => banked.slice(i * 3, i * 3 + 3)).filter((at) => !kept.has(at.join()));
        for (const e of [-1, 1]) {
            const own = bank.filter(([x]) => e * (x - pass.x) > 0);
            const [mx, mz] = [0, 2].map((i) => own.reduce((sum, at) => sum + at[i], 0) / own.length);
            const eighths = new Set(own.filter(([x, y, z]) => y < lay.height(x, -z / BEAT)).map(([x, , z]) => Math.floor((Math.atan2(z - mz, x - mx) / Math.PI) * 4)));
            assert(eighths.size >= 8, `${world} ${seed}: it goes into the ground on ${eighths.size} sides of 8`);
            for (const [x, y, z] of own) assert(e * (x - pass.x) > pass.half - 1.5 && y < Math.max(lay.height(x, -z / BEAT), lay.water(-z / BEAT)) + 3.5, `${world} ${seed}: out of the way and low, ${(e * (x - pass.x) - pass.half).toFixed(1)} from it`);
        }
    }
    assert(arches > 3, `${arches} arches`);
});

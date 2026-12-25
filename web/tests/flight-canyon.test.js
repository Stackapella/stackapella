// The Red Canyon (js/flight-world/canyon.js, `ribsOf`; formations.js; docs/fly-other-worlds-plan.md): over many flights and songs, one great formation of rock stands in it, on the ground and out of its walls,
// with room for the plane at every note sung near it, and it never hides the plane or a ring to come. It opens on open country.
import { chooseLand, flownNow, lookOf, NEW } from '/js/flight-choice.js';
import { heightsOf, unitOf } from '/js/flight-frame.js';
import { WIDEST, widestOf } from '/js/flight-reach.js';
import { carriedOver, FLAT, leftOf, ribsOf, thinOf } from '/js/flight-world/canyon.js';
import { FORMATIONS, LOWS } from '/js/flight-world/formations.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { ledgesOf, ledgesShown, SHOWN } from '/js/flight-world/ledges.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { PASSAGES, RIB } from '/js/flight-world/passages.js';
import { NATURE } from '/js/flight-world/places.js';
import { FARTHER, wanderFor } from '/js/flight-world/wander.js';
import { stageFor } from '/js/flight-world/wonders/moments.js';
import { journeyFor } from '/js/flight-world/worlds.js';
import { courseFrom, ringBeat } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const SONGS = ['amazing-grace', 'are-you-sleeping', 'row-row-row', 'twinkle-twinkle-little-star'];
const talls = ({ ribs }) => ribs.filter(({ over }) => over === null);
const lows = ({ ribs }) => ribs.filter(({ over }) => over !== null);
/** A red canyon in a flight of this template's, with what its course is made with (`how`), or nothing where the song has no room for one. */
function canyonIn(template, world, i, how = {}) {
    const course = courseFrom(template, { open: WIDEST, ...how });
    const seed = i * 97 + 26;
    const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed, FARTHER[world]), seed, nature: NATURE[world], morning: morningFor(world, seed, true), today: { ...wanderFor(world, seed), canyon: true, red: true }, avoid: stageFor(world, course, seed).avoid, BEAT, UNIT: unitOf(course) });
    const pass = lay.passes.find(({ kind }) => kind === 'canyon');
    const rock = { tall: Object.keys(FORMATIONS)[i % 4], low: Object.keys(LOWS)[(i + (i >> 2)) % 4], first: i % 3 ? 'tall' : 'low' };
    return pass && { world, seed, course, lay, how, pass: Object.assign(pass, { ribs: ribsOf({ pass, course, noise: lay.noise, water: lay.water, large: i % 2 === 0, rock, BEAT }) }) };
}
const canyons = Promise.all(SONGS.map((id) => fetch(`/templates/${id}.json`).then((r) => r.json()))).then((list) => list.flatMap((template) => ['valley', 'prairie', 'mountains'].flatMap((world) => Array.from({ length: 8 }, (_, i) => canyonIn(template, world, i))).filter(Boolean)));

/** The corners of its ribs' triangles. */
const built = ({ lay, course, pass }) => {
    const [shapes, ribs] = [0, 1].map(() => ({ position: [], normal: [], color: [], extra: [] }));
    PASSAGES.canyon({ lay, course, BEAT, shapes, ribs, grow: { add() {} }, rockColor: [1, 1, 1], grassColor: [1, 1, 1], taken() {} }, pass);
    assert(!shapes.extra.some((code, i) => i % 4 === 3 && code === RIB), 'the ribs are a sheet of their own');
    return Array.from({ length: ribs.position.length / 3 }, (_, i) => ribs.position.slice(i * 3, i * 3 + 3));
};

test('the Red Canyon: one great formation at most, at a longer note, with room for the plane and the ring at every note sung near it', async () => {
    const all = await canyons;
    assert(all.length > 40, `${all.length} canyons`);
    assert(all.every(({ pass }) => pass.ribs.length && talls(pass).length <= 1 && lows(pass).length <= 1), 'one of each at most, and never none');
    assert(all.filter(({ pass }) => talls(pass).length).length > all.length * 0.6 && all.filter(({ pass }) => pass.ribs.length === 2).length > all.length * 0.25, `${all.map(({ pass }) => pass.ribs.length)}`);
    for (const kind of [...Object.keys(FORMATIONS), ...Object.keys(LOWS)]) assert(all.some(({ pass }) => pass.ribs.some((rib) => rib.kind === kind)), `no ${kind}`);
    for (const { course, pass, world, seed } of all) for (const { index, beat, x, y, kind, at } of talls(pass)) {
        const note = course.notes[index];
        const heights = heightsOf(course);
        assert(beat === ringBeat(note) && y === heights(note.midi), 'where its ring is');
        assert(note.length * course.secondsPerBeat >= 1.1 || course.phrases.some(([a]) => Math.abs(a - note.beat) < 0.01), 'a longer note, or the first of a line');
        const near = course.notes.filter((one) => Math.abs(ringBeat(one) - beat) < 2).map((one) => heights(one.midi));
        for (let h = Math.min(...near); h <= Math.max(...near) + 0.01; h += 0.4) for (let a = 0; a < 16; a++) {
            const inside = at.solid(x + Math.cos(a * 0.3927) * 2, h + Math.sin(a * 0.3927) * 2);
            assert(inside < 0, `${course.song?.id} ${world} ${seed}: the ${kind} is ${inside.toFixed(2)} in the way at ${h.toFixed(1)}`);
        }
    }
});

test('the Red Canyon: a low formation lies under the tune, in any key and octave: no plane in its ring ever meets it, and one that is too low is carried over', async () => {
    let looked = 0;
    const templates = await Promise.all(SONGS.map((id) => fetch(`/templates/${id}.json`).then((r) => r.json())));
    const parts = templates.flatMap((template) => ['alto', 'tenor', 'bass'].flatMap((line) => [-5, 0, 4].flatMap((shift) => [0, 1, 2].map((i) => canyonIn(template, 'valley', i, { line, shift }))))).filter(Boolean);
    assert(parts.some(({ course }) => course.notes[0].midi < 55) && parts.flatMap(({ pass }) => lows(pass)).length > 15, 'the lower parts have some too');
    for (const flight of [...(await canyons), ...parts]) for (const rib of lows(flight.pass)) {
        const { course, lay, pass, world, seed } = flight;
        const named = `${course.song?.id} ${flight.how.line ?? ''} ${flight.how.shift ?? ''} ${world} ${seed}: the ${rib.kind}`;
        const y = heightsOf(course);
        const deep = built(flight).filter((point) => Math.abs(point[2] - rib.z) < 6 && Math.abs(point[0] - rib.x) < 2.2 && point[1] > rib.over - 2.2); // its rock under the way, as high as a plane could meet it
        const [near, far, top] = [-Math.max(...deep.map((p) => p[2])) / BEAT, -Math.min(...deep.map((p) => p[2])) / BEAT, Math.max(...deep.map((p) => p[1]))];
        assert(top < rib.over - 0.3, `${named} is ${top.toFixed(1)} high, and the plane carried at ${rib.over.toFixed(1)}`);
        assert(top > lay.water(rib.beat) + 2.4, `${named} is only a stone`);
        course.notes.forEach((note, i) => {
            const foot = y(note.midi) - widestOf(course, i).down * unitOf(course);
            for (let beat = note.beat; beat < note.beat + note.length; beat += 0.1) {
                const carried = carriedOver(pass.ribs, beat, lay.water(beat));
                looked += carried > -Infinity;
                // Its own ring's reach, but for the moment the voice is on its way up from the note before.
                if (beat > near - 0.15 && beat < far) assert(foot > top + 0.4, `${named}, ${top.toFixed(2)} high (${(rib.over - 0.9).toFixed(2)}), is in the way of note ${i}, ${foot.toFixed(2)} at its lowest, at ${beat.toFixed(1)}, the rock from ${near.toFixed(1)}`);
                if (Math.abs(beat - ringBeat(note)) < 0.3) assert(carried < foot + 0.35, `${named} lifts a plane that is in ring ${i}`);
            }
        });
        for (let beat = near; beat < far; beat += 0.05) assert(carriedOver(pass.ribs, beat, lay.water(beat)) > top + 0.25, `${named}: a plane goes into it at ${beat.toFixed(2)}, of ${near.toFixed(2)} to ${far.toFixed(2)}`);
        assert(carriedOver(pass.ribs, rib.beat + 3, 0) === -Infinity && carriedOver(pass.ribs, rib.beat - 2, 0) === -Infinity, 'and only there');
    }
    assert(looked > 200, `${looked} looks`);
});

test('the Red Canyon: the tall one and the low one are never one tangle: the farther comes once you are at the nearer', async () => {
    for (const { pass } of await canyons) {
        const [a, b] = pass.ribs;
        if (b) assert(b.beat - a.beat >= 7 && (a.over === null) !== (b.over === null) && b.comes <= a.z - b.z + 15 && b.comes > 34, `${b.beat - a.beat} beats apart, out of the haze at ${b.comes}`);
    }
});

test('the Red Canyon: a prairie\'s herd never runs into one, with rock across the way', async () => {
    const template = await fetch('/tests/templates/silent-night.json').then((r) => r.json()); // long enough for a herd and a canyon
    const course = courseFrom(template, { open: WIDEST });
    let met = 0;
    for (let i = 0; i < 40; i++) {
        const seed = i * 97 + 26;
        const { avoid, herds } = stageFor('prairie', course, seed);
        const meets = (its) => {
            const lay = layOfTheLand({ course, journey: journeyFor('prairie', course, seed, FARTHER.prairie), seed, nature: NATURE.prairie, morning: morningFor('prairie', seed, true), today: { ...wanderFor('prairie', seed), canyon: true, red: true }, avoid, herds: its, BEAT, UNIT: unitOf(course) });
            const pass = lay.passes.find(({ kind }) => kind === 'canyon');
            return pass !== undefined && herds.some((herd) => pass.to > herd.from && pass.from < herd.to);
        };
        met += meets([]);
        assert(!meets(herds), `${seed}: the herd runs through its rock`);
    }
    assert(met > 3, `${met} of them would have met`);
});

test('the Red Canyon: nothing built or arched is near its ends', async () => {
    for (const { lay, pass, world, seed } of await canyons) for (const other of lay.passes) assert(other === pass || other.from > pass.to + 14 || other.to < pass.from - 14, `${world} ${seed}: a ${other.kind} by it`);
});

test('the Red Canyon: its formation stands on the ground and grows out of the walls, and is built of few enough pieces', async () => {
    for (const flight of await canyons) for (const { x, z, at, kind, over } of flight.pass.ribs) {
        const points = built(flight).filter((point) => Math.abs(point[2] - z) < 9);
        const named = `${flight.course.song?.id} ${flight.world} ${flight.seed}: the ${kind}`;
        const [across, up] = [0, 1].map((i) => points.map((point) => point[i]));
        const reach = (list) => list.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);
        const water = flight.lay.water(-z / BEAT);
        assert(reach(up)[0] < water + 0.5, `${named} hangs ${(reach(up)[0] - water).toFixed(1)} over the river`);
        assert(points.some((point) => point[0] < x - 4 && point[1] < water + 1) && points.some((point) => point[0] > x + 4 && point[1] < water + 1), `${named} has a foot on each bank`);
        assert(reach(across)[0] < x - 4 && reach(across)[1] > x + 4 && at.top > water + (over === null ? 14 : 5), `${named} is great`);
        assert(points.length / 3 < 12000, `${named}: ${points.length / 3} triangles`);
    }
});

test('the Red Canyon: each of its formations is laid the farthest first, so a thin one, which has no depth, never shows its far side over its near', async () => {
    for (const one of (await canyons).filter(({ pass }) => pass.ribs.length).slice(0, 6)) {
        const corners = built(one);
        const each = one.pass.ribs.length;
        let back = 0; // how often the next triangle is farther than the last: once, where the nearer formation begins
        for (let i = 3; i < corners.length; i += 3) if (corners[i][2] + corners[i + 1][2] + corners[i + 2][2] < corners[i - 3][2] + corners[i - 2][2] + corners[i - 1][2] - 1e-6) back++;
        assert(back < each, `${one.world} ${one.seed}: ${back} steps back in ${each}`);
    }
});

test('the Red Canyon: no rib ever hides the plane or either of the next two notes, from anywhere the eye may be', async () => {
    let looked = 0;
    for (const { course, pass } of (await canyons).filter((_, i) => i % 3 === 0)) {
        const y = heightsOf(course);
        for (let beat = pass.from; beat < pass.to + 1; beat += 0.35) for (const up of [-1.5, 1, 3]) for (const back of [11, 16]) {
            const now = course.notes.findLast((note) => note.beat <= beat) ?? course.notes[0];
            const plane = [0, y(now.midi), -beat * BEAT, 1.35];
            const next = course.notes.filter((note) => ringBeat(note) > beat).slice(0, 2).map((note) => [0, y(note.midi), -ringBeat(note) * BEAT, 2]);
            const eye = [0, y(now.midi) * 0.3 + up, plane[2] + back];
            const seen = [plane, ...next];
            for (const rib of pass.ribs) for (const [x, h, z, r] of seen) {
                if (rib.z <= z + 0.8 || rib.z >= eye[2] - 0.5) continue; // it's no nearer than what's to be seen
                const k = (eye[2] - rib.z) / (eye[2] - z);
                for (let a = 0; a < 8; a++) for (const out of [0, 0.6, 0.98]) {
                    const at = [eye[0] + (x + Math.cos(a) * r * out - eye[0]) * k, eye[1] + (h + (Math.sin(a) * r * out) / (h === plane[1] && z === plane[2] && rib.over !== null ? FLAT : 1) - eye[1]) * k, rib.z];
                    looked += 1;
                    if (1 - k > 0.07 && rib.at.solid(at[0], at[1]) > 0) assert(leftOf(at, eye, seen, rib) < 0.01, `at ${beat.toFixed(2)} a rib stands before what's to be seen`);
                }
            }
        }
    }
    assert(looked > 5000, `${looked} looks`);
});

test('the Red Canyon: a rib has lost its ink line and its depth before the first of it goes, and is whole in between', async () => {
    let [whole, gone] = [0, 0];
    for (const { course, pass } of (await canyons).filter((_, i) => i % 3 === 0)) {
        const y = heightsOf(course);
        for (const rib of pass.ribs) for (let beat = rib.beat - 14; beat < rib.beat + 9; beat += 0.25) for (const back of [11, 16, 24]) {
            const now = course.notes.findLast((note) => note.beat <= beat) ?? course.notes[0];
            const next = course.notes.filter((note) => ringBeat(note) > beat).slice(0, 2).map((note) => [0, y(note.midi), -ringBeat(note) * BEAT, 2]);
            const seen = [[0, y(now.midi), -beat * BEAT, 1.35], ...next];
            const eye = [0, y(now.midi) * 0.3 + 1, -beat * BEAT + back];
            assert(beat < rib.beat + 6 || thinOf(rib, eye, seen[0][2], []) === null, 'once gone by it never comes back, whatever is asked of it'); // index.js, `ribbed`
            if (eye[2] > -24) continue; // the first picture's haze is over it still
            const thin = thinOf(rib, eye, seen[0][2], seen);
            whole += thin === 0;
            for (let across = -9; across <= 11; across += 1) for (let up = -1; up < 22; up += 1.5) {
                if (rib.at.solid(rib.x + across, up) <= 0) continue;
                const at = [rib.x + across, up, rib.z];
                const left = leftOf(at, eye, seen, rib);
                gone += left < 0.5;
                if (thin === null) assert(eye[2] - rib.z > rib.comes || left < 0.01, `gone at ${beat} with ${left} left`);
                else assert(left > 0.99 || thin === 1, `${left} of it left at ${beat}, and still ${thin} thin`);
            }
        }
    }
    assert(whole > 120 && gone > 500, `${whole} whole, ${gone} gone`);
});

test('the Red Canyon: a ledge is as long as its note and at its height, there with that note and the one before it and no sooner, with gold only as far as it is sung', async () => {
    const { course, pass } = (await canyons)[0];
    const ledges = ledgesOf({ pass, course });
    assert(ledges.length > 4, `${ledges.length} ledges`);
    for (const one of ledges) {
        const note = course.notes[one.index];
        assert(one.beat === note.beat && one.to === note.beat + note.length && one.y === heightsOf(course)(note.midi), 'the note, in stone');
        assert(one.from === course.notes[one.index - 1].beat, 'it comes as the note before it begins');
    }
    const shown = ledgesShown(ledges, course.secondsPerBeat);
    const out = Array.from({ length: SHOWN }, () => ({}));
    const step = 0.05;
    const long = ledges.reduce((a, b) => (b.to - b.beat > a.to - a.beat ? b : a));
    const at = (beat, good) => shown.update({ beat, dt: step * course.secondsPerBeat, hold: { note: course.notes.findLast((note) => note.beat <= beat), good } }, out);
    for (let beat = pass.from; beat < pass.to; beat += step) {
        const half = (long.beat + long.to) / 2;
        const ahead = at(beat, beat > half ? 0 : 1).filter(({ index, on }) => on > 0 && course.notes[index].beat > beat);
        assert(ahead.length <= 1, `${ahead.length} to come at ${beat}`);
        for (const { index, sung } of out) if (index >= 0) assert(sung <= Math.max(beat, course.notes[index].beat) + step, 'never ahead of the voice');
        const mine = out.find(({ index }) => index === long.index);
        if (mine && beat > half + 0.2 && beat < long.to) assert(Math.abs(mine.sung - half) < 0.2, `let go halfway, it stops there: ${mine.sung}, not ${half}`);
    }
    const again = at(long.beat - 0.5, 0).find(({ index }) => index === long.index);
    assert(!again || again.sung === long.beat, 'gone back to before it, it is there to be sung again');
});

test('the Red Canyon: about half the canyons where red rock belongs, never before its own book, and never in a singer\'s first three flights', async () => {
    const from = 5 * 2 ** 32;
    const count = (world, base) => Array.from({ length: 2000 }, (_, i) => wanderFor(world, base + ((i * 2654435761) >>> 0))).reduce((t, { canyon, red }) => ({ canyon: t.canyon + canyon, red: t.red + red, lost: t.lost + (red && !canyon) }), { canyon: 0, red: 0, lost: 0 });
    for (const world of ['valley', 'hills', 'mountains', 'prairie']) {
        const { canyon, red, lost } = count(world, from);
        assert(red / canyon > 0.42 && red / canyon < 0.58 && !lost, `${world}: ${red} of ${canyon}`);
    }
    for (const world of ['winter', 'sea', 'highlands', 'river', 'blossom']) assert(count(world, from).red === 0, world);
    for (let book = 0; book < 5; book++) assert(count('prairie', book * 2 ** 32).red === 0, `book ${book + 1}`);
    const { course } = (await canyons)[0];
    let i = 0;
    const roll = () => (Math.imul(++i, 2654435761) ^ (i << 7)) >>> 0;
    const flown = (many) => Array.from({ length: 40 }, () => chooseLand(course, { ...NEW, flown: many }, { roll }));
    assert(flown(2).every((flight) => lookOf('valley', course, flight).through !== 'red canyon'), 'not while they are new');
    assert(flown(9).some((flight) => lookOf('valley', course, flight).through === 'red canyon'), 'and then it comes');
});

test('the Red Canyon: flight after flight, never the great rock of the last canyon again, nor its low one, as far back as a device remembers', async () => {
    const { course } = (await canyons)[0];
    let i = 0;
    const roll = () => (Math.imul(++i, 2654435761) ^ (i << 9)) >>> 0;
    let record = { ...NEW, flown: 9 };
    const met = [];
    for (let flight = 0; flight < 90; flight++) {
        const land = chooseLand(course, record, { roll });
        const { rock } = lookOf('valley', course, land);
        if (rock) met.push({ ...rock, flight });
        record = flownNow(record, course, land);
    }
    assert(met.length > 8, `${met.length} Red Canyons in 90 flights`);
    met.forEach((rock, at) => assert(!at || rock.flight - met[at - 1].flight > 7 || (rock.tall !== met[at - 1].tall && rock.low !== met[at - 1].low), `${rock.tall} and ${rock.low} after ${met[at - 1]?.tall} and ${met[at - 1]?.low}`));
    for (const kind of Object.keys(FORMATIONS)) assert(met.some(({ tall }) => tall === kind), `never ${kind}`);
});

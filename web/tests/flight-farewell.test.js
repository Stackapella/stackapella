// The night's farewell (js/flight-world/wonders/farewell.js).
import * as THREE from 'three';
import { alongWith, APART, farewellFor, greatest, programme, scattered, seenRising, sendOff, SKYFUL, STARRY } from '/js/flight-world/wonders/farewell.js';
import { finale } from '/js/flight-world/wonders/finale.js';
import { dice } from '/js/flight-world/worlds.js';
import { assert, test } from './harness.js';

test('flight farewell: fireworks for a song they suit, falling stars for a lullaby, a lament or a prayer', () => {
    for (const id of ['hallelujah-chorus', 'and-the-glory-of-the-lord']) assert(farewellFor({ id, genre: ['classical', 'sacred'] }) === 'fireworks', id);
    for (const id of ['silent-night', 'silent-night-uk', 'danny-boy', 'in-the-bleak-midwinter']) assert(farewellFor({ id, genre: [] }) === 'stars', id);
    assert(farewellFor({ id: 'some-motet', genre: 'Sacred' }) === 'stars', 'church music by its genre');
    assert(['fireworks', 'stars'].includes(farewellFor(undefined)), 'a song unknown never breaks it');
});

test('flight farewell: more notes caught, more fireworks; in order, and dark before the stars are left alone', () => {
    const counts = [0, 0.5, 1].map((share) => programme(share, 6.4).length);
    assert(counts[0] === 5 && counts[1] > counts[0] && counts[2] === 13, `${counts}`);
    for (const share of [0, 0.3, 1, NaN]) {
        const shots = programme(share, 6.4);
        shots.forEach((shot, i) => assert(shot.at >= 0 && shot.at <= 6.4 - 1.1 - 1.7 + 1e-9 && (!i || shot.at > shots[i - 1].at), `${share}: ${i} at ${shot.at}`));
        assert(shots.at(-1).big, 'the last is a great one');
    }
});

test('flight farewell: a firework for every ring caught, across the sky in the order it was sung; none for one missed', () => {
    const rings = Array.from({ length: 28 }, (_, i) => ({ u: i / 27, phrase: Math.floor(i / 7), harmony: i === 5 }));
    const sky = sendOff(rings);
    assert(sky.length === 28 && sky.every(({ ring }, i) => ring === i), 'one each');
    assert(sky.every(({ x, y, size }, i) => Math.abs(x) <= 1 && y >= 0 && y <= 1 && size > 0.6 && (!i || i % 7 === 0 || x > sky[i - 1].x)), 'a line at a time, each from one side to the other');
    // On a tall phone, in half heights: no two within a line and the next touch while they're whole rings.
    sky.forEach((a, i) => sky.slice(i + 1, i + 11).forEach((b, j) => assert(Math.hypot((a.x - b.x) * 0.55, (a.y - b.y) * 0.76) > 0.2, `${i} and ${i + 1 + j} have sky of their own`)));
    assert(new Set(sky.map(({ y }) => y.toFixed(2))).size > 12 && Math.max(...sky.map(({ size }) => size)) > 1.4 * Math.min(...sky.map(({ size }) => size)), 'out of their rows, and of many sizes');
    assert(JSON.stringify(sendOff(rings)) === JSON.stringify(sky), 'the same every time');
    assert(new Set([sky[0], sky[8], sky[15], sky[22]].map(({ paints }) => paints.join())).size === 4, 'each phrase its own color');
    assert(sky[5].paints.join() !== sky[4].paints.join(), 'and the harmony its own');
    const page = sendOff(rings, 7, true);
    page.forEach((a, i) => page.slice(i + 1).forEach((b) => assert(Math.hypot((a.x - b.x) * 0.55, (a.y - b.y) * 0.76) > 0.12, 'all at once, every one has a place of its own')));
    assert(sendOff([]).length === 0 && sendOff([], 7, true).length === 0, 'none caught, none');
    const long = sendOff(Array.from({ length: 130 }, (_, i) => ({ u: i / 129 })));
    assert(long.length <= SKYFUL && long.length > SKYFUL / 2, `a long song's go up a few to each: ${long.length}`);
});

test('flight farewell: two voices each have their own sky and color, and the biggest where they met', () => {
    const sky = sendOff(['theirs', 'mine', 'met', 'theirs', 'mine'].map((voice, i) => ({ u: i / 4, voice })));
    const of = (voice) => sky.filter((one) => one.voice === voice);
    assert(Math.min(...of('theirs').map(({ y }) => y)) > Math.max(...of('mine').map(({ y }) => y)), 'one above the other');
    assert(of('met')[0].size > 1.4 * Math.max(...of('theirs').map(({ size }) => size)), 'the biggest');
    assert(new Set(sky.map(({ paints }) => paints.join())).size === 3, 'three colors');
});

test('the farewell: the last great firework grows with the rings caught, from two thirds of itself to the whole', () => {
    assert(Math.abs(greatest(0) - 2 / 3) < 1e-9 && greatest(1) === 1 && greatest(1.4) === 1, 'from two thirds to the whole');
    for (let k = 1; k <= 28; k++) {
        const more = greatest(k / 28) - greatest((k - 1) / 28);
        assert(more > 0 && more < 0.03, `never a jump: ${k} rings, ${more}`);
    }
    assert(greatest(NaN) === greatest(0), 'and with nothing to count, the least');
});

test('flight farewell: in a song of any length every ring caught goes up, in its own firework or a neighbor\'s, once', () => {
    for (const count of [0, 1, 5, 36, 37, 73, 96, 97, 160, 247]) {
        const rings = Array.from({ length: count }, (_, i) => ({ u: i / Math.max(1, count), phrase: Math.floor(i / 7) }));
        for (const sky of [sendOff(rings, 7), scattered(rings, dice(count + 1))]) {
            const gone = sky.flatMap(({ ring }, i) => [ring, ...alongWith(sky, count)[i]]);
            assert(gone.length === count && gone.every((ring, i) => ring === i), `${count} rings: ${gone.length} of them, in the order they were sung`);
        }
    }
});

test('flight farewell: a quiet song\'s rings are seen going up one at a time, never in a bunch', () => {
    for (const count of [1, 9, 43, 96]) {
        const roll = dice(count);
        const leaves = Array.from({ length: count }, (_, i) => 1.5 * (i / count) + 0.2 * roll());
        const seen = seenRising(leaves);
        const up = leaves.filter((_, i) => seen[i]).sort((a, b) => a - b);
        assert(up.length >= Math.min(count, 5) && up.every((at, i) => !i || at - up[i - 1] >= APART - 1e-9), `${count}: ${up}`);
    }
});

test("flight farewell: a quiet song's rings are a star each, strewn unevenly, and never a row, a line or a pattern", () => {
    const rings = (n) => Array.from({ length: n }, (_, i) => ({ u: i / n, phrase: Math.floor(i / 6) }));
    const [wide, high] = [0.42, 0.76]; // a phone's, in half heights
    const seen = { rows: 0, lines: 0, alone: [], sizes: [], heights: [] };
    for (let flight = 1; flight <= 40; flight++) {
        const sky = scattered(rings(22), dice(flight * 7919), [wide, high]);
        assert(sky.length === 22 && sky.every(({ ring }, i) => ring === i), 'one for each ring caught, in the order they were sung');
        assert(sky.every(({ x, y, size }) => Math.abs(x) <= 1 && y >= 0 && y <= 1 && size >= 0.25 && size <= 1), 'in the picture');
        const at = sky.map(({ x, y }) => [x * wide, y * high]);
        const way = (a, b) => [b[0] - a[0], b[1] - a[1]];
        seen.sizes.push(Math.max(...sky.map(({ size }) => size)) / Math.min(...sky.map(({ size }) => size)));
        seen.heights.push(...sky.map(({ y }) => y));
        seen.alone.push(...at.map((a) => Math.min(...at.filter((b) => b !== a).map((b) => Math.hypot(...way(a, b))))));
        // Three in a row, as far apart: close enough together to be seen as one thing.
        at.forEach((mid) => at.forEach((a, i) => at.slice(i + 1).forEach((b) => {
            const [one, two] = [way(mid, a), way(mid, b)];
            const [p, q] = [Math.hypot(...one), Math.hypot(...two)];
            if (!p || !q || p > 0.2 || q > 0.2 || p / q > 1.25 || q / p > 1.25) return;
            if ((one[0] * two[0] + one[1] * two[1]) / p / q < -0.985) seen.lines += 1;
        })));
        for (let y = 0; y < 1; y += 0.04) if (sky.filter((one) => one.y >= y && one.y < y + 0.04).length > 5) seen.rows += 1;
    }
    const near = seen.alone.toSorted((a, b) => a - b);
    assert(seen.lines / 40 < 6 && seen.rows / 40 < 0.25, `${seen.lines} lines and ${seen.rows} rows in 40 skies`);
    assert(near[Math.floor(near.length * 0.9)] / near[Math.floor(near.length * 0.1)] > 2, 'here two close together, there one alone');
    assert(seen.heights.filter((y) => Math.abs(y - 0.5) < 0.25).length / seen.heights.length > 0.55, 'thicker toward the middle');
    assert(seen.sizes.every((most) => most > 1.8 && most <= 4), 'small ones and great ones');
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    assert(same(scattered(rings(22), dice(5)), scattered(rings(22), dice(5))) && !same(scattered(rings(22), dice(5)), scattered(rings(22), dice(6))), 'a flight has its own, the same each time it is watched');
    assert(!scattered([], dice(1)).length && scattered(rings(1), dice(1)).length === 1 && scattered(rings(300), dice(1)).length <= STARRY, 'none, one, or a long song');
    const two = scattered(['theirs', 'mine', 'met', 'theirs', 'mine'].map((voice, i) => ({ u: i / 5, voice })), dice(3));
    assert(Math.min(two[0].y, two[3].y) > Math.max(two[1].y, two[4].y) && two[2].big, 'two singers each have their own part of the sky');
});

test('farewell: with less motion there is one painted sky, great ones of three kinds and clear of one another, all in the picture, and fewer for less', () => {
    const [lanes, inks] = [() => new THREE.Vector4(), () => new THREE.Color()].map((one) => [0, 0, 0].map(one));
    const U = { uFlash: { value: new THREE.Color() }, uBurst: { value: lanes }, uBurstInk: { value: inks }, uDawn: { value: 0 }, uNoise: { value: null }, uNight: { value: 1 } };
    const sky = (share, aspect) => {
        const scene = new THREE.Scene();
        const show = finale(scene, U, { kind: 'fireworks', phone: true, still: true, roll: () => 0.4, keep: (x) => x });
        const rings = Array.from({ length: 12 }, (_, i) => ({ at: i, px: 0, py: 0.1, r: 0.2, size: 1, paints: [0xffc659, 0xf2673f] }));
        show.begin({ rings, share, seconds: 6, center: new THREE.Vector3(), right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), tall: 1, aspect });
        show.update(0);
        const { geometry, visible } = scene.children[0];
        const { aAt, aOwn } = geometry.attributes;
        return { visible, all: Array.from({ length: geometry.instanceCount }, (_, i) => ({ x: aAt.getX(i), y: aAt.getY(i), r: aAt.getZ(i), when: aOwn.getX(i), hand: aOwn.getW(i) })) };
    };
    for (const aspect of [0.46, 1.6]) {
        const { visible, all } = sky(1, aspect);
        assert(visible && all.length === 4 && all.every(({ when }) => when === 0), `there at once: ${all.length}`);
        assert(new Set(all.map(({ hand }) => hand.toFixed(1))).size === 3, 'a flower, a willow and a ring');
        assert(all.every(({ x, y }) => Math.abs(x) < aspect && y > 0 && y < 1), 'their middles in the picture');
        all.forEach((a, i) => all.slice(0, i).forEach((b) => assert(Math.hypot(a.x - b.x, a.y - b.y) > 0.6 * Math.max(a.r, b.r), `${i} on another at ${aspect}`)));
    }
    assert(sky(0.1, 0.46).all.length === 1 && sky(0.5, 0.46).all.length === 2, 'and fewer for less');
});

// The rare animals that are painted, not built of parts (js/flight-world/wonders/rare-guests-plate.js and the files that use it): each drawing is whole, soft at its edges and
// inside its sheet, and in a flight of the eighth book or later (books/8.js, `whole`) it's all in an upright picture.
import * as THREE from 'three';
import { hides } from '/js/flight-world/trees.js';
import { greatSkies, openTo } from '/js/flight-world/wonders/moments.js';
import { outside, standing } from '/js/flight-world/wonders/rare-guests-kit.js';
import { hindPlates } from '/js/flight-world/wonders/rare-guests-hinds.js';
import { mistPlate } from '/js/flight-world/wonders/rare-guests-mist.js';
import { atOnce, curve, plate, sheet, stroke } from '/js/flight-world/wonders/rare-guests-plate.js';
import { owlPlates } from '/js/flight-world/wonders/rare-guests-owl.js';
import { stagPlate } from '/js/flight-world/wonders/rare-guests-stag.js';
import { beating, swanPlates } from '/js/flight-world/wonders/rare-guests-swans.js';
import { inTheOpen, wholly } from '/js/flight-world/wonders/rare-sky-paint.js';
import { bake, keeper, outOfWords } from '/js/flight-world/life/rig.js';
import { foxClips } from '/js/flight-world/wonders/rare-guests-land.js';
import { bookOf, BOOKS } from '/js/flight-world/books.js';
import { wordsBand } from '/js/flight-words.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, close, test } from './harness.js';

/** How much of a sheet a field covers, and how much of that touches the sheet's edge. */
function covers(on, field) {
    let edge = 0;
    const all = field.reduce((sum, one) => sum + one, 0);
    const { wide, high } = on;
    for (let x = 0; x < wide; x++) edge += field[x] + field[(high - 1) * wide + x];
    for (let y = 0; y < high; y++) edge += field[y * wide] + field[y * wide + wide - 1];
    return { share: all / (wide * high), edge };
}

test('flight wild: a sheet is filled inside its lines, and paint run into it keeps its weight', () => {
    const on = plate(64, 64, [-1, -1, 1, 1]);
    const round = atOnce(on.inside(curve([[0.5, 0], [0, 0.5], [-0.5, 0], [0, -0.5]])));
    close(covers(on, round).share, (Math.PI * 0.25) / 4, 0.03, 'a round drop');
    close(covers(on, atOnce(on.run(round, 0.1))).share, covers(on, round).share, 0.005, 'the same, run');
    assert(covers(on, atOnce(on.inside(stroke([[-0.5, 0, 0.2], [0.5, 0, 0.2]])))).share > 0.04, 'and a stroke is as wide as it says');
});

test('flight wild: a sheet is painted a little at a time while a flight is made, never all of it in one go, and comes out the same', () => {
    const keep = (one) => one;
    for (const [name, plates, cols] of [['the deer', hindPlates(96, 102), 3], ['the swans', swanPlates(92, 88), 4], ['the owl', owlPlates(132, 99), 4], ['the stag', stagPlate(180, 238), 1], ['the whale', mistPlate(320, 160), 1]]) {
        const whole = sheet({ keep }, plates, cols);
        let steps = null;
        const parted = sheet({ keep, later: (all) => { steps = all; } }, plates, cols);
        assert(whole.image.data.some((x) => x > 0) && whole.version > 0, `${name}: painted here, with nowhere to put it off to`);
        assert(steps && !parted.version && parted.image.data.every((x) => x === 0), `${name}: an empty sheet till then, that isn't sent`);
        const dots = whole.image.data.length / 4;
        let stops = 0;
        while (!steps.next().done) stops += 1;
        assert(stops > dots / 3000, `${name}: a stop every few rows: ${stops} for ${dots} dots`);
        assert(parted.version === 1 && parted.image.data.every((x, i) => x === whole.image.data[i]), `${name}: the same picture`);
    }
});

test('flight wild: the whale of mist and the white stag are whole on their sheets, three washes and their darks', () => {
    const [whale, stag] = [mistPlate(384, 192), stagPlate(290, 384)];
    const [[body, , , darks], [all, shade, , marks]] = [atOnce(whale.draw(0)), atOnce(stag.draw(0))];
    for (const [name, on, field, least] of [['the whale', whale.on, body, 0.1], ['the stag', stag.on, all, 0.1]]) {
        const { share, edge } = covers(on, field);
        assert(share > least && share < 0.6, `${name} fills ${share.toFixed(2)} of its sheet`);
        assert(edge < 0.5, `${name} isn't cut by its sheet: ${edge.toFixed(2)}`);
    }
    assert(shade.some((x) => x > 0.5) && marks.some((x) => x < 0.3) && marks.some((x) => x > 0.8), 'the stag has its shade, its eyes and its crown');
    assert(darks.some((x) => x < 0.3), 'the whale has its eye');
});

test('flight wild: the hillside\'s deer go from the grass to looking at you in even steps, and their feet never move', () => {
    const { on, many, draw } = hindPlates(144, 153);
    const poses = Array.from({ length: many }, (_, k) => atOnce(draw(k)));
    const head = poses.map(([all]) => { let top = 0; atOnce(on.each((i, x, y) => { if (all[i] > 0.5 && x > 0.3) top = Math.max(top, y); return 0; })); return top; });
    head.forEach((y, i) => assert(i === 0 || y >= head[i - 1] - 0.03, `its head only goes up: ${head.map((one) => one.toFixed(2))}`));
    assert(head[0] < 1.1 && head.at(-1) > 1.4, 'from under its back to well over it');
    for (const [all, , , marks] of poses) {
        const { share, edge } = covers(on, all);
        assert(share > 0.15 && share < 0.6 && edge < 0.5, `whole on its sheet: ${share.toFixed(2)}, ${edge.toFixed(2)}`);
        assert(marks.some((x) => x < 0.25) && marks.some((x) => x > 0.65), 'with its darks and its pale places');
        atOnce(on.each((i, x, y) => { assert(y > 0.35 || x > 0.3 || Math.abs(all[i] - poses[0][0][i]) < 0.02, 'its hind feet are where they were'); return 0; }));
    }
});

test('flight wild: what has legs is gone before an upright picture\'s foot can cut it', () => {
    const camera = new THREE.PerspectiveCamera(60, 0.46, 0.1, 900);
    camera.position.set(0, 4, 0);
    camera.updateMatrixWorld();
    const seen = [60, 24, 14, 11, 8, 5, -3].map((far) => standing(camera, { x: 0, y: 0, z: -far }));
    assert(seen[0] === 1 && seen[1] === 1 && seen.at(-1) === 0 && seen.at(-2) === 0, `${seen}`);
    seen.forEach((one, i) => assert(i === 0 || one <= seen[i - 1], 'and only ever less as it nears'));
});

test('flight wild: from the eighth book on what is great stands whole in the picture, and the flights before it are as they were', () => {
    assert(!BOOKS.slice(0, 7).some((book) => book.whole) && BOOKS.slice(7).every((book) => book.whole), 'only new flights are told to');
    assert(bookOf(26).whole === undefined && bookOf().whole === true, 'by their number');
    assert(outside(24, 3, 1.5) === 0 && outside(24, -3.4, 1.5) > 1 && outside(24, 9, 1.5) > 1, 'a phone has more room to the right of the way than to its left');
    const table = { comet: { stage: 'sky', tier: 'rare' }, rays: { stage: 'sky', tier: 'often' }, stag: { stage: 'land', tier: 'legend' }, mistwhale: { stage: 'land', tier: 'legend' } };
    const told = (...names) => greatSkies({ table, moments: names.map((name) => ({ name })) }).length > 0;
    assert(told('comet') && told('mistwhale') && !told('rays', 'stag'), 'the song\'s own place leaves the sky to what is great in it, and only to that');
});

test('flight wild: the swans are whole in every place of their wingbeat, which goes round without a jump, and open their wings before it', () => {
    const { on, many, draw } = swanPlates(104, 98);
    const poses = Array.from({ length: many }, (_, k) => atOnce(draw(k)));
    assert(poses.length === 11 && poses[8] === poses[0], 'the beat, its first again, the wings opening, and on the water');
    const top = poses.map(([all, , , marks]) => {
        const { share, edge } = covers(on, all);
        assert(share > 0.08 && share < 0.5 && edge < 0.5, `whole on its sheet: ${share.toFixed(2)}, ${edge.toFixed(2)}`);
        assert(marks.some((x) => x < 0.3) && marks.some((x) => x > 0.6), 'its dark and its orange');
        let most = -9;
        atOnce(on.each((i, x, y) => { if (all[i] > 0.5 && x < 0.6) most = Math.max(most, y); return 0; }));
        return most;
    });
    top.slice(0, 8).forEach((y, i) => assert(Math.abs(y - top[(i + 1) % 8]) < 0.75, `its wings go no further than a wing goes: ${top.map((one) => one.toFixed(2))}`));
    assert(beating(0.3, 0) === 10 && beating(0.3, 0.5) === 9 && beating(2.25) === 2 && beating(-0.25) === 6, 'on the water, opening, and beating');
});

test('flight wild: what is great in the sky stands whole in an upright picture, right of the way, whichever way it turns', () => {
    const camera = new THREE.PerspectiveCamera(60, 0.46, 0.1, 900);
    camera.projectionMatrix.elements[8] = 0.4; // moved left for the staff
    for (const bend of [0, 0.8, -0.8]) {
        const kit = { whole: true, spb: 0.6, lay: { path: (b) => bend * b } };
        for (const half of [0.09, 0.2, 0.3]) {
            const { x, size } = wholly(kit, camera, 40, 0, { from: -1, to: 5, half });
            const turn = Math.atan((kit.lay.path(44) - (kit.lay.path(40) * 0.85 + kit.lay.path(43) * 0.15)) / 54);
            const place = (a) => camera.projectionMatrix.elements[0] * Math.tan(a - turn) - 0.4;
            const [left, right] = [place(x - half * size), place(x + half * size)];
            assert(left > -1 && right < 1, `all of it: ${left.toFixed(2)} to ${right.toFixed(2)}`);
            assert(right - left < 1.5, 'and no wider than about 70% of the picture');
            if (half < 0.1) assert(place(x) > 0.05 && place(x) < 0.45, `right of the middle: ${place(x).toFixed(2)}`);
        }
        assert(wholly({ ...kit, whole: false }, camera, 40, 0, { from: -1, to: 5 }) === null, 'a flight already shared keeps its own place');
    }
    camera.aspect = 1.7;
    assert(wholly({ whole: true }, camera, 40, 0, { from: -1, to: 5 }) === null, 'and a wide picture has room');
});

/** A picture with words in it from a third of the way across to its right edge, a little over its middle. */
function wordy(on = 1) {
    const camera = new THREE.PerspectiveCamera(60, 0.46, 0.1, 900);
    camera.updateMatrixWorld();
    return { camera, U: { uBand: { value: new THREE.Vector4(-0.3, 0.05, 0.25, on) } } };
}
const heightAt = (camera, x, y, z) => new THREE.Vector3(x, y, z).project(camera).y;

test('flight wild: what flies keeps out of the words, over or under them, and is where it was with none there or left of the plane', () => {
    const { camera, U } = wordy();
    const r = 0.6;
    const half = (r * camera.projectionMatrix.elements[5]) / 14;
    for (let y = -4; y < 6; y += 0.25) for (const way of [-1, 1]) {
        const at = heightAt(camera, 2, outOfWords(U, camera, 2, y, -14, r, way), -14);
        assert(way > 0 ? at - half > 0.25 - 0.001 : at + half < 0.05 + 0.001, `clear of them from ${y}: ${at.toFixed(2)}`);
    }
    close(outOfWords(U, camera, -3.4, 1, -14, 0.2, 1), 1, 0.001, 'left of the plane');
    close(outOfWords(U, camera, 2, 6, -14, r, 1), 6, 0.05, 'well over them');
    assert(outOfWords(wordy(0).U, camera, 2, 1, -14, r, 1) === 1, 'no words');
    assert(outOfWords({}, camera, 2, 1, -14, r, 1) === 1, 'nor a picture that has never had any');
});

test('flight wild: a bird that climbs through where the words are goes past them in one quick, smooth move', () => {
    const { camera, U } = wordy();
    const keeps = keeper(U);
    let [last, behind, frames, jump] = [null, 0, 0, 0];
    for (let i = 0; i < 360; i++) {
        const y = -3 + i / 50;
        const now = keeps(camera, 2, y, -14, 0.4, 1 / 60);
        const at = heightAt(camera, 2, now, -14);
        if (at > 0.05 && at < 0.25) behind += 1 / 60;
        if (last !== null) jump = Math.max(jump, Math.abs(now - last));
        [last, frames] = [now, frames + 1];
    }
    assert(behind < 0.5, `behind them for ${behind.toFixed(2)} s`);
    assert(jump < 0.12, `no jump: ${jump.toFixed(3)} in a frame`);
});

test('flight wild: one that flies beside the plane is never carried through the words by the tune', () => {
    const { camera, U } = wordy();
    const keeps = keeper(U, true);
    let behind = 0;
    for (let i = 0; i < 1200; i++) {
        const now = keeps(camera, 2, 0.9 + 1.8 * Math.sin(i / 25), -14, 0.4, 1 / 60); // up and down over all of them
        const at = heightAt(camera, 2, now, -14);
        if (at > 0.05 && at < 0.25) behind += 1;
    }
    assert(!behind, `behind them in ${behind} frames`);
});

test('flight wild: where the words are goes with the song, softly, and is nowhere in a hum', () => {
    const song = (lyric) => courseFrom({ id: 'x', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: [60, 60, 67, 67, 60, 60].map((pitch, i) => ({ beat: i * 2, length: 2, pitch, lyric })) }, range: { low: 60, high: 72 } }] });
    const band = wordsBand(song('la'));
    const one = band(1);
    assert(one.on > 0.99 && one.high - one.low < 8, `there while it's sung: ${JSON.stringify(one)}`);
    for (let beat = -2; beat < 14; beat += 0.02) {
        const [a, b] = [band(beat), band(beat + 0.02)];
        for (const k of ['low', 'high']) assert(Math.abs(a[k] - b[k]) < 0.5, `never a jump at ${beat.toFixed(2)}`);
        assert(a.high >= a.low, 'a foot and a top');
    }
    assert(band(30).on < 0.01, 'and gone once the last is sung');
    assert(wordsBand(song(null))(6).on === 0, 'a hum has none');
});

test('flight wild: a herd told to fades with its shadow by how high its feet are, and one that isn\'t is drawn as it was', () => {
    const made = (stands) => { const scene = new THREE.Scene(); bake({}, foxClips(), { keep: (one) => one, stands }).herd(scene, 1); return scene.children.map(({ material }) => material); };
    const [told, asWas] = [made(true), made(false)];
    assert(told.length === 2 && told.every(({ vertexShader }) => vertexShader.includes('vFeet = feet.w')), 'the animal and its shadow');
    assert(told[0].fragmentShader.includes('vFeet'), 'its paint goes with it');
    assert(asWas.every(({ vertexShader, fragmentShader }) => !(vertexShader + fragmentShader).includes('vFeet')), 'a flight already shared');
});

test('flight wild: a tree is in the way only where it stands before what is great, and over more of it than its feet', () => {
    const sight = { eye: { x: 0, y: 5, z: 12 }, x: 4, y: 1, z: -28, r: 2 };
    const tree = (x, z, h = 7) => ({ x, beat: -z / 3.5, y: 0, w: h, h });
    const inWay = (one) => hides(one, sight, 3.5);
    assert(inWay(tree(2, -8)) && inWay(tree(4, -27)), 'between the eye and it');
    assert(!inWay(tree(-6, -8)) && !inWay(tree(11, -8)), 'to either side, it may stay');
    assert(!inWay(tree(4, -40)) && !inWay(tree(0.5, 10)), 'and beyond it, or behind the eye');
    assert(!inWay(tree(2, -8, 1.2)), 'and a low bush hides nothing');
});

test('flight wild: the owl is whole in its beat, glides on the first drawing of it, and its face is a pale heart that has two eyes only when it has come round', () => {
    const { on, many, draw } = owlPlates(198, 149);
    const poses = Array.from({ length: many }, (_, k) => atOnce(draw(k)));
    assert(poses.length === 12 && poses[8] === poses[0], 'the beat, its first again, and three of its head');
    poses.forEach(([all], k) => { const { share, edge } = covers(on, all); assert(share > (k > 8 ? 0.02 : 0.08) && edge < 0.5, `${k}: whole on its sheet: ${share.toFixed(2)}, ${edge.toFixed(2)}`); });
    const eyes = ([, , , marks]) => { let [left, right] = [0, 0]; atOnce(on.each((i, x) => { if (marks[i] < 0.2) x < 0 ? left++ : right++; return 0; })); return [left, right]; };
    const [behind, , face] = poses.slice(9).map(eyes);
    assert(behind[0] + behind[1] === 0 && face[0] > 4 && Math.abs(face[0] - face[1]) <= 2, `no eyes behind its head, and two alike in its face: ${behind}, ${face}`);
});

test('flight wild: what wants the sky to itself is over the highest note sung while it is there, and under the picture\'s top', () => {
    const camera = new THREE.PerspectiveCamera(60, 0.46, 0.1, 900);
    const e = camera.projectionMatrix.elements;
    e[8] = 0.4;
    const kitOf = (midi) => ({ whole: true, spb: 0.6, UNIT: 0.5, lay: { path: () => 0 }, U: { uPlaneDist: { value: 12 } }, range: { brink: () => 0.05 }, course: { low: 60, notes: [{ beat: 40, midi, length: 2 }, { beat: 90, midi: 90 }] } });
    const upOf = (tan) => tan / Math.hypot(1, tan);
    const [low, high] = [61, 66].map((midi) => inTheOpen(kitOf(midi), { from: -1, to: 5, wide: 0.13, tall: 0.1 })(camera, 40, 0));
    for (const [one, midi] of [[low, 61], [high, 66]]) {
        assert(one.up - 0.1 * one.size >= upOf(((midi - 60) * 0.5) / 12) && one.up + 0.1 * one.size <= upOf(1 / e[5]), `clear of ${midi}: ${one.up.toFixed(3)}`);
        const x = e[0] * Math.tan(one.x) - 0.4;
        assert(x > 0.1 && x < 0.5, `between six and seven tenths across: ${x.toFixed(2)}`);
    }
    assert(high.up >= low.up && inTheOpen({ ...kitOf(61), whole: false }, { from: -1, to: 5, wide: 0.13, tall: 0.1 })(camera, 40, 0) === null, 'and in the books before the eighth it is where it was');
});

test('flight wild: where the fox runs there is no farmyard for it to be behind, and everywhere else there is as before', () => {
    const stage = { moments: [{ name: 'fox', beat: 20 }] };
    const farm = (start, stop, build = 'farm') => openTo(stage, { build, start, stop });
    assert(farm(12, 24) === null && farm(30, 42, 'hay') === null, 'not beside it, nor where it runs to');
    assert(farm(36, 48) === 'farm' && farm(0, 12) === 'farm', 'before and after');
    assert(farm(12, 24, 'boats') === 'boats', 'a boat hides nothing');
    assert(openTo({ moments: [{ name: 'comet', beat: 20 }] }, { build: 'farm', start: 12, stop: 24 }) === 'farm', 'and only for the fox');
});

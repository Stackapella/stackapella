// A line's own light (js/flight-world/line-lights.js): it gathers ring by ring, opens with the line's last one, and is gone as the next begins; a long last note's as the note ends, with the gold round the plane going out before it (js/flight-world/lets-go.js).
import * as THREE from 'three';
import { DRIED, FLIES, flownAt } from '/js/flight-world/lets-go.js';
import { endingOf, gatheredAt, heldFor, lineLights } from '/js/flight-world/line-lights.js';
import { northernUniforms } from '/js/flight-world/northern.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

// Three lines of three notes, a beat a second: at 0, 1 and 2 (`last` long), and a line every 5 (`every`).
const song = (last = 1, every = 5) => {
    const notes = [0, every, 2 * every].flatMap((at) => [[at, 1, 60], [at + 1, 1, 62], [at + 2, last, 64]]).map(([beat, length, pitch]) => ({ beat, length, pitch, lyric: 'la' }));
    return courseFrom({ id: 'x', key: 'C', tempo: 60, timeSignature: '4/4', sections: [{ phrases: [0, 1, 2].map((line) => [line * every, (line + 1) * every]) }], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 72 }, guide: { notes } }] });
};

/** The song's lights as they'd be drawn, sung throughout but from `quiet`, with the rings in `missed` never caught: how much there is at each moment, how wide it's open, how much of the ring's gold is on its way out and how much cooler the land is. */
function lit(course, { missed = [], still = false, north = false, past = 0, from = 0, quiet = Infinity } = {}) {
    const U = { uNoise: { value: null }, uNight: { value: 1 }, uHeld: { value: 0 }, uStars: { value: 1 } };
    northernUniforms(U);
    let painted = 0;
    const bake = { sheet: () => ({ texture: {} }), brush: () => Object.assign(() => painted++, { dispose() {} }) };
    const scene = new THREE.Scene();
    const show = lineLights(scene, U, { course, bake, keep: (x) => x, still, phone: true, aspect: 0.5, seed: 1, north });
    const ring = scene.children.find(({ material }) => material.uniforms.uCool);
    const state = flight(course);
    const [camera, plane] = [new THREE.PerspectiveCamera(50, 0.5, 0.1, 100), new THREE.Vector3(0, 0, -10)];
    const seen = [];
    course.notes.forEach((note, i) => { if (note.beat < from) state.rings[i].state = 'through'; });
    for (let beat = from; beat < course.beats + past; beat += 1 / 60) {
        const over = beat >= course.beats;
        course.notes.forEach((note, i) => { if (beat >= note.beat + 0.2 && state.rings[i].state === 'ahead') state.rings[i].state = missed.includes(i) ? 'missed' : 'through'; });
        state.heard = beat < quiet ? 64 : null;
        show({ state: over ? null : state, beat, dt: 1 / 60, camera, plane, night: 1 });
        seen.push({ beat, much: U.uVeil.value.x ? U.uNorth.value.x : 0, wide: U.uVeil.value.x ? U.uVeil.value.y : 0, gold: ring.visible ? ring.material.uniforms.uMuch.value : 0, cool: ring.visible ? ring.material.uniforms.uCool.value : 0, warm: ring.visible ? ring.material.uniforms.uHeart.value.w : 0, finale: show.finale(), painted });
    }
    return seen;
}
const most = (seen, from, to, what = 'much') => Math.max(...seen.filter(({ beat }) => beat >= from && beat < to).map((at) => at[what]));

test('line lights: a line\'s last ring lets its light go, whatever was missed before it', () => {
    const course = song();
    assert(course.phrases.length === 3, `three lines: ${course.phrases.length}`);
    const { rings } = flight(course);
    rings[0].state = 'through';
    rings[1].state = 'missed';
    assert(!gatheredAt(course, rings, 2).let, 'not before it');
    rings[2].state = 'through';
    assert(gatheredAt(course, rings, 3).let, 'let go');
    assert(gatheredAt(course, rings, 5).line === 1 && !gatheredAt(course, rings, 5).let, 'and the next line begins its own');
});

test('line lights: they open with a line\'s last ring, are gone soon after the next begins, and each line\'s is grander', () => {
    const seen = lit(song(), { past: 6 });
    assert(most(seen, 0, 2.1) === 0 && most(seen, 2.3, 4) > 0.4, 'with the last ring, never before it');
    assert(most(seen, 5.35, 7.1) === 0 && most(seen, 10.35, 12.1) === 0, 'gone before the next line\'s first ring is over');
    assert(most(seen, 2, 5) < most(seen, 7, 10), 'line by line');
    assert(most(seen, 12, 99) === 0 && most(seen, 13, 14, 'gold') > 0.75, 'and the song\'s last one lets its gold go over the valley, with no light of its own on top');
    assert(most(seen, song().beats + 4, 99) === 0, 'and the song\'s last one melts by itself once it is over');
    const jumps = seen.slice(1).map(({ much }, i) => Math.abs(much - seen[i].much));
    assert(Math.max(...jumps) < 0.12, `never a flash: ${Math.max(...jumps)}`);
});

test('line lights: a line sung with a ring missed has a smaller one, one with its last ring missed has none, and nothing says so', () => {
    const [all, less, none] = [lit(song()), lit(song(), { missed: [0] }), lit(song(), { missed: [2] })];
    assert(most(less, 2, 5) > 0 && most(less, 2, 5) < most(all, 2, 5), 'smaller');
    assert(most(none, 0, 7) === 0 && most(none, 7, 10) > 0, 'none, and the next line has its own');
});

test('line lights: a flight come to in the middle (a shared one whose picture was late) begins with none of the lines before', () => {
    const seen = lit(song(), { from: 4.2 });
    assert(most(seen, 4, 7.1) === 0 && most(seen, 7.3, 10) > 0.4, 'only its own');
});

test('line lights: its brush has been used on every sheet before the song (a phone stalls on a first use in the middle of one)', () => {
    assert(lit(song())[0].painted >= 3, 'all of them');
});

test('line lights: with reduced motion they only come and go, and on a flight with the northern lights the last line leaves the sky to them', () => {
    const still = lit(song(), { still: true, past: 1 });
    assert(most(still, 2.6, 4) > 0.4 && most(still, song().beats + 0.05, 99) === 0, 'there, and gone from the one still picture at the end');
    for (const last of [1, 3]) assert(most(lit(song(last), { still: true }), 12.6, 12.9) > 0.4, 'the song\'s last one too, however short');
    const north = lit(song(), { north: true });
    assert(most(north, 2, 5) > 0 && most(north, 12, 15) === 0, 'theirs');
});

test('line lights: a last note counts as held from a little over a second, and wholly so from three', () => {
    assert(heldFor(0.5) === 0 && heldFor(1.2) === 0, 'a short one is as it was');
    assert(heldFor(1.6) > 0 && heldFor(1.6) < heldFor(2.2) && heldFor(2.2) < heldFor(3), 'more the longer it is');
    assert(heldFor(3) === 1 && heldFor(8) === 1, 'and no more after that');
});

test('line lights: a short last note\'s light opens as it is caught, a held one\'s as the note ends and never before, and it goes over the next line\'s first second', () => {
    const short = endingOf(song(1), 0, { caught: 2.1 });
    assert(short.long === 0 && short.opens === 2.1 && short.gone === null, 'short');
    const held = endingOf(song(2.6, 5), 0, { caught: 2.1 });
    assert(held.long > 0.5 && Math.abs(held.opens - 4.6) < 0.001, `opens as it ends: ${held.opens}`);
    assert(held.melts >= 5 && held.gone > held.melts && held.gone <= 6.01, `gone in the next line's first second: ${held.gone}`);
    const close = endingOf(song(3), 0, { caught: 2.1 });
    assert(close.long === 1 && Math.abs(close.opens - 5) < 0.001 && close.gone <= 6.5, 'the next line at once: the same, in the time there is');
    const alone = endingOf(song(3, 12), 0, { caught: 2.1 });
    assert(alone.gone < 8, 'and with a long rest after it, it goes by itself');
});

test('line lights: a held note let go early opens its light there, for as much of it as was sung, and never for none', () => {
    const [whole, half, soon] = [undefined, 4, 2.6].map((left) => endingOf(song(3, 8), 0, { caught: 2.1, left }));
    assert(half.long < whole.long && half.opens === 4 && half.gone < whole.gone, 'smaller, and there');
    assert(soon.long > 0.3 && soon.long < half.long && soon.opens === 2.6, 'hardly sung, smaller still');
});

test('line lights: the song\'s last note, held, is the greatest: it gathers as it\'s sung, lets go as it ends, and its light stays till the first ring is up', () => {
    const course = song(3);
    const { long, opens } = endingOf(course, 2, { caught: 12.1 });
    assert(long === 1 && opens === 15, `as the note ends: ${opens}`);
    const seen = lit(course, { past: 3, north: true });
    assert(most(seen, 14, 15, 'cool') > 0 && most(seen, 11.6, 14.9, 'gold') === 0 && most(seen, 15.02, 15.4, 'gold') > 0 && seen.some(({ finale }) => finale?.grand), 'it gathers');
    assert(seen.filter(({ finale }) => finale && !finale.grand).every(({ finale }) => finale.line < 2), 'and no other line has it');
    assert(most(seen, 15.05, 15.2, 'warm') > 0.3 && most(seen, 15.3, 15.35, 'warm') > 0.3, 'its heart is there as the rings begin');
    assert(most(seen, 16.3, 18, 'warm') === 0 && most(seen, 16.3, 18, 'gold') === 0, 'and gone after them');
    const missed = lit(course, { past: 3, north: true, missed: [8] });
    assert(missed.every(({ beat, gold, warm }) => beat < 12 || (!gold && !warm)), 'nothing for one that was missed');
    const early = lit(course, { past: 3, north: true, quiet: 13 });
    assert(most(early, 13, 13.6, 'warm') > 0 && most(early, 13, 14, 'gold') < most(seen, 15, 16, 'gold'), 'let go early, it goes then, and smaller');
    assert(lit(course, { past: 3, north: true, still: true }).every(({ warm }) => !warm), 'and with less motion nothing flies out');
});

test('line lights: however short the song\'s last note is, sung to its end it has an ending that is plainly seen, and no other line\'s short one has any', () => {
    for (const last of [0.4, 1, 1.5]) {
        const course = song(last);
        const { long, opens } = endingOf(course, 2, { caught: 12.2 });
        assert(Math.abs(long - 0.55) < 1e-9 && Math.abs(opens - 12 - last) < 1e-9, `${last}: ${long}, as it ends`);
        const seen = lit(course, { past: 3, north: true });
        const gold = seen.filter(({ gold }) => gold > 0.05);
        assert(gold.length > 0.6 * 60 && Math.max(...gold.map((at) => at.gold)) > 0.75 && (last > 1.2 || most(seen, 0, 12, 'gold') === 0), `${last}: ${gold.length} frames of it, ${Math.max(...gold.map((at) => at.gold))}`);
        const cool = seen.map((at) => at.cool);
        assert(cool.every((x, i) => !i || x - cool[i - 1] < 0.02), 'and the land never blinks before it');
        assert(endingOf(course, 2, { caught: 12.05, left: 12 + last / 2 }).long < long, 'let go early, less');
        assert(lit(course, { past: 3, north: true, missed: [8] }).every(({ beat, gold }) => beat < 12 || !gold), 'missed, none');
    }
    assert(endingOf(song(1), 1, { caught: 7.1 }).long === 0, 'a line inside the song keeps its own');
});

test('line lights: the rings on the tail let theirs go as a held note ends, or as it was left', () => {
    const course = song(3, 8);
    const { rings } = flight(course);
    rings[2].state = 'through';
    assert(!gatheredAt(course, rings, 4.9).let && gatheredAt(course, rings, 5.1).let, 'as it ends');
    assert(gatheredAt(course, rings, 3.6, 3.5).let, 'or as it was left');
    rings[2].state = 'missed';
    assert(!gatheredAt(course, rings, 5.1).let, 'and a missed one never does');
});

test('line lights: a held note gathers at the plane while it is sung, its gold goes out as it ends, and its light opens behind that', () => {
    const [short, held] = [lit(song(1, 8)), lit(song(2.6, 8))];
    assert(most(short, 0, 18, 'gold') === 0 && short.every(({ beat, finale }) => beat >= 18 || !finale), 'a short one inside the song has none');
    assert(most(held, 0, 4.55) === 0 && most(held, 0, 4.55, 'gold') === 0, 'nothing of it in the sky or on its way before the note ends');
    const during = held.filter(({ beat, finale }) => beat < 4.55 && finale).map(({ finale }) => finale.gathers);
    assert(during.length > 100 && during.every((now, i) => !i || now >= during[i - 1]) && during.at(-1) > 0.95, 'more and more of it, all the way');
    assert(most(held, 0, 3.5, 'cool') === 0 && most(held, 4.4, 4.55, 'cool') > 0.05, 'the land cooler in the last second only');
    assert(most(held, 4.62, 4.8, 'gold') > 0.8 && most(held, 4.95, 5.3) > 0.4 && most(held, 4.95, 5.1, 'wide') > 1.2, 'out, and the light open behind it');
    assert(most(held, 4.6 + DRIED + 0.05, 9, 'gold') === 0, 'and nothing left in front');
    const jumps = held.slice(1).map((at, i) => Math.abs(at.much - held[i].much));
    assert(Math.max(...jumps) < 0.25, `opened quickly, but never in one frame: ${Math.max(...jumps)}`);
});

test('line lights: a held note missed has none of it, one let go early has a smaller one, there, and with reduced motion nothing flies', () => {
    const missed = lit(song(2.6, 8), { missed: [2] });
    assert(most(missed, 0, 7.9, 'gold') === 0 && most(missed, 0, 7.9, 'cool') === 0 && most(missed, 0, 7.9) === 0, 'missed');
    const [held, left] = [lit(song(2.6, 8)), lit(song(2.6, 8), { quiet: 3.4 })];
    assert(most(left, 3.65, 4, 'gold') > 0.3 && most(held, 3.65, 4, 'gold') === 0, 'as it was let go');
    assert(most(left, 0, 8, 'gold') < most(held, 0, 8, 'gold') && most(left, 0, 8) < most(held, 0, 8), 'smaller');
    const still = lit(song(2.6, 8), { still: true });
    assert(most(still, 0, 24, 'gold') === 0 && most(still, 0, 24, 'cool') === 0 && still.every(({ finale }) => !finale) && most(still, 5, 6) > 0.4, 'only its light, in the far sky');
});

test('line lights: the ring that lets go only ever goes outward, with no jump, and is past the edges in half a second', () => {
    const flown = Array.from({ length: 40 }, (_, i) => flownAt((i / 39) * FLIES));
    assert(flown[0] === 0 && flown.at(-1) === 1 && FLIES <= 0.5 && flownAt(FLIES / 2) > 0.4, 'from the plane to past the edges');
    const steps = flown.slice(1).map((now, i) => now - flown[i]);
    assert(steps.every((step) => step > 0) && Math.max(...steps) < 2.2 / 39, 'outward, and never in a jump');
});

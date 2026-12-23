// The way back to a note, painted (js/flight-way.js): the drop shows for a voice that's really off, holds still, and goes once it's right; and it's drawn only when there's something to tell.
import * as THREE from 'three';
import { dropRule, flightWay } from '/js/flight-way.js';
import { courseFrom, flight, step, wayTo } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const DT = 1 / 60;
/** What the drop says at each 60th of a second of `voice(seconds)`, semitones off or null. */
function told(voice, seconds = 2) {
    const rule = dropRule();
    return Array.from({ length: Math.round(seconds * 60) }, (_, i) => ({ at: i * DT, ...rule(voice(i * DT), DT) }));
}
const turns = (seen) => seen.filter(({ on }, i) => i && on !== seen[i - 1].on).length;

test('flight way: the drop shows under a quarter of a second after a voice goes off, and never within a quarter of a semitone', () => {
    for (const off of [0.5, -0.5, 3, -7]) {
        const seen = told(() => off);
        const came = seen.find(({ on }) => on);
        assert(came.at > 0.1 && came.at < 0.25 && came.off === off, `${off}: it came at ${came.at}, saying ${came.off}`);
    }
    for (const off of [0, 0.25, -0.25]) assert(told(() => off).every(({ on }) => !on), `${off}: that is in tune`);
    const back = told((at) => (at < 1 ? -1 : -0.2));
    assert(back.find(({ at, on }) => at > 0.5 && !on).at < 1.05, 'and it goes the moment the voice is right');
});

test('flight way: a voice wavering at the edge never makes it flicker, nor a passing slide or a breath', () => {
    assert(turns(told((at) => 0.3 + 0.04 * Math.sin(at * 40))) === 0, 'between the two edges, not up: it stays away');
    assert(turns(told((at) => (at < 0.5 ? 0.6 : 0.3 + 0.04 * Math.sin(at * 40)))) === 1, 'and up, it stays');
    assert(told((at) => (at < 0.12 ? -2 : 0)).every(({ on }) => !on), 'a slide on its way to the note is told nothing');
    assert(turns(told((at) => (at > 1 && at < 1.1 ? null : -1))) === 1, 'a breath leaves it as it was');
});

/** The way as the scene gives it, counted from the right edge, where the staff is, `more` over a flat voice on a bar to sing. How many pieces are drawn after a second. */
function drawn(options, more = {}) {
    const way = flightWay({ uNoise: { value: null }, uNight: { value: 0 } }, { keep: (one) => one, ...options });
    const now = { up: { way: 'higher' }, off: -2, voiced: true, holding: false, plane: { x: 195, y: 420, clear: 40 }, note: { x: 195, y: 360 }, bar: { x: 90, y: 360 }, voiceY: 420, unit: 1, width: 390, height: 844, dt: DT, ...more };
    for (let i = 0; i < 60; i++) way.update(now);
    const { mesh } = way;
    const spots = mesh.geometry.attributes.position;
    const [count, places] = [mesh.geometry.drawRange.count / 6, []];
    for (let i = 0; i < count; i++) places.push(new THREE.Box3().setFromPoints([0, 1, 2, 3].map((j) => new THREE.Vector3((0.5 - spots.getX(i * 4 + j) * 0.5) * now.width, (0.5 - spots.getY(i * 4 + j) * 0.5) * now.height, 0))));
    const looks = Array.from({ length: count }, (_, i) => mesh.geometry.attributes.aLook.getX(i * 4));
    way.rest();
    assert(!mesh.visible, 'and at rest, nothing');
    return { shown: count > 0, looks, places };
}

test('flight way: the drop stands under the bar for a flat voice and over it for a sharp one, never on the plane, and nothing shows in tune or in silence', () => {
    const flat = drawn({ air: false });
    assert(flat.looks.join() === '1', `the drop alone: ${flat.looks}`);
    const middle = ({ places }) => (places[0].min.y + places[0].max.y) / 2;
    assert(middle(flat) > 360, 'flat is under the bar');
    assert(middle(drawn({ air: false }, { off: 2, up: { way: 'lower' }, voiceY: 300 })) < 360, 'sharp is over it');
    for (const x of [90, 120, 150, 190]) assert(drawn({ air: false }, { bar: { x, y: 360 } }).places[0].max.x <= 195 - 40 + 6, `a bar that ends at ${x}: clear of the plane's ring`);
    const signed = drawn({ air: false }, { bar: { x: 90, y: 360, past: 13 }, off: -0.4, voiceY: 366 });
    assert(signed.places[0].min.x > 90 + 13 - 6, `level with a bar that has a sign: clear of the sign: ${signed.places[0].min.x}`);
    assert(!drawn({}, { up: null, off: 0.1 }).shown, 'in tune');
    assert(!drawn({}, { up: null, off: null, voiced: false }).shown, 'in silence');
});

test('flight way: with reduced motion there is the drop alone, and a held note that slips has its bar back, in gold', () => {
    assert(drawn({}).looks.includes(0), 'the air by the plane');
    assert(!drawn({ still: true }).looks.includes(0), 'and none of it with reduced motion');
    const held = drawn({ still: true }, { holding: true, bar: { x: 90, y: 360, gold: true } });
    assert(held.looks.join() === '2,1', `the held note's bar, and the drop beside it: ${held.looks}`);
    assert(!drawn({ still: true }, { holding: true, bar: null }).shown, 'gone once the next note is nearly due');
});

test('flight way: a voice on a harmony is told the way to the harmony, not to the tune', () => {
    const notes = (pitch) => ({ notes: [0, 4].map((beat) => ({ beat, length: 4, pitch, lyric: 'la' })) });
    const course = courseFrom({ id: 'x', key: 'C', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 79 }, guide: notes(67) }, { key: 'alto', range: { low: 55, high: 72 }, guide: notes(60) }] }, { harmony: true });
    assert(course.forks.length > 0, 'the course has a harmony to take');
    const state = flight(course);
    for (let beat = 0; beat < 3; beat += DT) step(state, course, { beat, midi: 58.2, dt: DT });
    const to = wayTo(state, course, 3);
    assert(state.lane > 0.5 && course.forks.includes(to.note) && to.way === 'higher', `on its way, a little under it: ${state.lane}, ${to.way}`);
});

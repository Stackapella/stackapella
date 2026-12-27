// How long a note is, told round the plane by the one time (js/flight-hang.js, js/flight-held.js); and written notes, which stay at the staff's start while they're sung.
import * as THREE from 'three';
import { flightHeld } from '/js/flight-held.js';
import { dabbed, hangsAt, noDab, paintedAt, timeOf } from '/js/flight-hang.js';
import { flightNotes } from '/js/flight-notes.js';
import { staffOf } from '/js/flight-staff.js';
import { flightWriting } from '/js/flight-written.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = (notes, tempo = 60) => courseFrom({ id: 'x', tempo, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: notes.map(([beat, length, pitch, lyric]) => ({ beat, length, pitch, ...(lyric ? { lyric } : {}) })) } }] });
const first = (course, beat) => hangsAt(course, beat)[0];

test('flight, a note that hangs: at the tip from its beat to its end, and nothing there in a rest', () => {
    const course = song([[0, 1, 60], [1, 3, 64], [5, 2, 67]]);
    for (const [index, note] of course.notes.entries()) {
        for (const beat of [note.beat, note.beat + note.length / 2, note.beat + note.length - 0.01]) assert(first(course, beat).index === index && first(course, beat).in === 1, `${index} at ${beat}`);
        assert(first(course, note.beat - 0.05).index !== index || first(course, note.beat - 0.05).in < 1, `${index}: not there before its beat`);
    }
    assert(hangsAt(course, 4.2).every((one) => one.index !== 1), 'its going is the cue to stop');
    assert(hangsAt(course, 4.2).every((one) => one.in < 1), 'so the tip is empty in the rest');
    assert(hangsAt(course, 7.01).length === 0, 'none after the last');
    const run = song([[0, 0.5, 60, 'a'], [0.5, 0.5, 62, 'b'], [1, 0.5, 64, 'c'], [1.5, 1, 65, 'd']], 130);
    for (const note of run.notes) assert(first(run, note.beat + 1e-6).in > 0.9999, `all the way in on its beat, in a quick run too: ${first(run, note.beat + 1e-6).in}`);
});

test('flight, a note that hangs: the next waits its turn, comes in for its beat, and never jumps', () => {
    for (const course of [song([[0, 2, 60], [2, 1, 67], [3, 4, 60], [8, 2, 64]], 90), song([[0, 0.5, 60], [0.5, 0.5, 62], [1, 0.5, 64], [1.5, 0.5, 65], [2, 2, 67]], 120)]) {
        const pace = course.secondsPerBeat;
        let before = new Map();
        for (let beat = -3.001; beat < 11; beat += 1 / 60 / pace) {
            const now = new Map(hangsAt(course, beat).map((one) => [one.index, one.in]));
            assert([...now.values()].filter((at) => at === 1).length <= 1, `${beat}: one at the tip`);
            for (const [index, at] of now) if (before.has(index)) assert(at >= before.get(index) - 1e-9 && at - before.get(index) < 0.13, `${beat}: ${index} from ${before.get(index)} to ${at}`);
            before = now;
        }
    }
});

test('flight, a note that hangs: the same pitch again is two notes, and a syllable sung on is one', () => {
    const two = song([[0, 2, 60], [2, 2, 60]]);
    const gap = Array.from({ length: 40 }, (_, i) => 1.6 + i * 0.01).filter((beat) => !hangsAt(two, beat).some((one) => one.in === 1));
    assert(two.notes.length === 1 || (gap.length >= 8 && gap.length <= 14), `a gap between them: ${gap.length}`);
    const one = song([[0, 1, 60, 'Twin-'], [1, 1, 60, 'kle']]);
    assert(one.notes.length === 1 && first(one, 0.99).in === 1 && first(one, 1.01).in === 1, 'never off the tip for a syllable');
    assert(first(one, 0.9).press === 0 && first(one, 1.01).press > 0.9 && first(one, 1.5).press === 0, 'only touched as it begins');
});

test('flight, a note that hangs: how much is sung goes evenly from none to all, just as it goes; a quick one only comes and goes', () => {
    const course = song([[0, 4, 60, 'one'], [4, 1, 64, 'two'], [5, 0.5, 67, 'three']]);
    assert(Math.abs(first(course, 2).spent - 0.5) < 1e-9 && first(course, 3.99).spent > 0.99, 'a long one');
    assert(Math.abs(first(course, 4.5).spent - 0.5) < 1e-9 && first(course, 4.99).spent > 0.98, 'a short one, the same');
    assert(first(course, 5.1).brief === 1 && first(course, 1).brief === 0, 'quick, and not');
});

test('flight, a note that hangs, as drawn: still there once it is caught, gold while it is held, then gone, and only the next one waits in a rest', () => {
    const template = { id: 'x', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: [{ beat: 0, length: 2, pitch: 60, lyric: 'one' }, { beat: 4, length: 2, pitch: 64, lyric: 'two' }] } }] };
    const course = courseFrom(template);
    const staff = staffOf(course);
    const notes = flightNotes({ uTrue: { value: 0 }, uClef: { value: 0 } }, course, { keep: (one) => one, written: flightWriting(template) });
    const state = flight(course);
    const { aLook, aHold } = notes.mesh.geometry.attributes;
    const heads = () => Array.from({ length: notes.mesh.geometry.drawRange.count / 6 }, (_, i) => i * 4).filter((i) => aLook.getX(i) === 7 && Math.round(aLook.getW(i)) === 1).map((i) => aHold.getX(i));
    const to = (from, till) => {
        for (let beat = from; beat < till; beat += 1 / 60) {
            if (beat >= 0.3) state.rings[0].state = 'through';
            const on = beat >= 0.3 && beat < 2 ? 1 : 0;
            notes.update({ state, beat, width: 390, height: 844, heightOf: (midi) => 800 - (midi - 50) * 20, levelOf: (step) => 500 - step * 20, staff, hold: on ? { note: course.notes[0], on } : { note: null, on: 0 }, dt: 1 / 60 });
        }
        return heads();
    };
    to(-2, 0.2);
    assert(to(0.2, 1.9).some((gold) => gold > 0.95), 'gold while it is held');
    assert(notes.heads.length === 2 && notes.heads[0].spent > 0.9 && notes.heads[0].x < notes.heads[1].x, 'and where each is, for the words under them');
    const rest = to(1.9, 2.6);
    assert(rest.length > 0 && rest.every((gold) => gold === 0) && notes.heads.length === 1, `gone, and only the next one waits: ${JSON.stringify(rest)}`);
});

test('flight held: as it is seen, the ring has a plane on its note in its middle, high and low and on the way out', () => {
    const course = song([[0, 2, 60], [3, 1, 67]]);
    const eye = new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 100);
    eye.position.set(1, 4, 9);
    eye.updateMatrixWorld();
    for (const height of [-3, 0, 4, 9]) {
        const scene = new THREE.Scene();
        const light = flightHeld({ uNight: { value: 0 }, uDusk: { value: 0 } }, { scene, keep: (one) => one, round: true });
        const hold = { note: course.notes[0], midi: 60, sits: 0, good: 1, on: 1, held: 0, grown: 0, left: 1, ended: null };
        const at = new THREE.Vector3(-0.5, height, 0);
        const off = () => light.at().clone().project(eye).sub(at.clone().project(eye));
        for (let frame = 0; frame < 30; frame += 1) light.update(hold, { at, yOf: () => height, radius: 1, eye: eye.position, facing: eye.quaternion, next: null, beat: frame / 60, pace: 1, wave: { on: 0, swing: 0, level: null }, time: timeOf(course, 0, frame / 60), dt: 1 / 60 });
        assert(Math.hypot(off().x, off().y) < 1e-6 && off().z > 0, `at ${height} it is off by ${off().x}, ${off().y}, and beyond it: ${off().z}`);
    }
});

test('flight held: the ring is painted round as its note goes by, closes in the frame the note is gone, and never spins for a short one', () => {
    const drawn = (long, stops = Infinity) => {
        const course = song([[0, long, 60], [long + 1, 1, 67]]);
        const scene = new THREE.Scene();
        const light = flightHeld({ uNight: { value: 0 }, uDusk: { value: 0 } }, { scene, keep: (one) => one, round: true });
        const hold = { note: course.notes[0], midi: 60, sits: 0, good: 1, on: 1, held: 0, grown: 0, left: 1, ended: null };
        const seen = [];
        for (let frame = 0; frame <= long * 60; frame += 1) {
            const beat = frame / 60;
            hold.left = long - beat;
            hold.ended = null;
            if (hold.note && beat >= stops) Object.assign(hold, { note: null, ended: { note: course.notes[0] }, through: stops > long * 0.6 ? course.notes[0] : null });
            light.update(hold, { at: new THREE.Vector3(), yOf: () => 0, radius: 1, eye: new THREE.Vector3(0, 0, 5), facing: new THREE.Quaternion(), next: null, beat, pace: 1, wave: { on: 0, swing: 0, level: null }, time: timeOf(course, 0, beat), dt: 1 / 60 });
            const u = scene.children.find((one) => one.visible)?.material.uniforms;
            if (u) seen.push({ spent: u.uSpent.value, color: u.uColor.value, there: timeOf(course, 0, beat).left > 1e-6 });
        }
        return seen;
    };
    const seen = drawn(2);
    assert(seen.every(({ spent }, i) => !i || spent >= seen[i - 1].spent) && Math.abs(seen[60].spent - 0.5) < 0.01, 'it goes round with the time, half way at half of it');
    const closed = seen.findIndex(({ spent }) => spent > 1 - 1e-6);
    const gone = seen.findIndex(({ there }) => !there);
    assert(closed === gone && closed === 120, `closed in frame ${closed}, gone in ${gone}`);
    const quick = drawn(0.6);
    assert(quick[0].spent > 0.4 && quick.at(-1).spent === 1, `a short one begins with some of it painted: ${quick[0].spent}`);
    const speed = (all) => Math.max(...all.slice(1).map(({ spent }, i) => spent - all[i].spent)) * 60;
    assert(speed(quick) < 1 && speed(drawn(0.9)) < 1 && paintedAt({ held: 0, left: 2 }) === 0, `never quicker than once round in a second: ${speed(quick)}`);
    // Let go a moment early, for a breath: it closes, softly, and only then goes. Let go in the middle, it's left as it is.
    const early = drawn(2, 1.5);
    assert(early.at(-1).spent === 1 && early.slice(1).every(({ spent }, i) => spent - early[i].spent < 0.05), 'it closes, and not in one frame');
    assert(drawn(2, 0.8).at(-1).spent < 0.5, 'and one let go half way does not');
});

test('flight hang: the gold begins as soon as a voice is inside the ring, whole before the catch, and dries in 0.15 seconds if it leaves first', () => {
    for (const fps of [30, 60, 120]) {
        const [dab, dt] = [noDab(), 1 / fps];
        assert(dabbed(dab, 0, dt).much === 0, 'nothing till it is inside');
        let near = 0;
        for (let i = 0; i < fps * 0.1; i++) dabbed(dab, (near += dt), dt);
        assert(dab.long === 1 && dab.much === 1, `${fps} a second: ${dab.long}, ${dab.much} a tenth of a second on`);
        // The voice off: it holds its length and only pales.
        let gone = 0;
        while (dab.much > 0 && gone < 1) [gone] = [gone + dt, dabbed(dab, near, dt)];
        assert(gone > 0.12 && gone < 0.27 && dab.long === 1, `${fps} a second: dry after ${gone.toFixed(2)}`);
        // And back: from its beginning again.
        dabbed(dab, (near += dt), dt);
        assert(dab.long < 0.5, 'the old one wetted again');
    }
    // A screen quicker than the rules: a frame with no step of them is no voice that left.
    const dab = noDab();
    for (let i = 1; i <= 40; i++) dabbed(dab, Math.floor(i / 2) / 60, 1 / 120);
    assert(dab.much === 1, `${dab.much} on a quick screen`);
});

// The northern lights over a song's own night (js/flight-world/northern.js).
import { ALONE, lightsAt, northernLights, northernUniforms, soaring } from '/js/flight-world/northern.js';
import { LIGHT } from '/js/flight-victory.js';
import { assert, test } from './harness.js';

const FIELDS = ['much', 'near', 'tall', 'rose'];
// Amazing Grace's last line, as beats: "was blind but now I see", the last word held.
const course = { beats: 48, secondsPerBeat: 0.75, phrases: [[0, 24], [24, 36], [36, 48]], notes: [36, 37, 39, 40, 42, 43].map((beat) => ({ beat })) };
const from = 30 * course.secondsPerBeat;
const over = course.beats * course.secondsPerBeat;
const light = LIGHT + ALONE;
/** The lights `s` seconds into the song and on past its end. */
const at = (s) => lightsAt(course, { beat: Math.min(course.beats, s / course.secondsPerBeat), after: Math.max(0, s - over), dawn: Math.min(1, Math.max(0, (s - over - light) / 9)) });

test('northern lights: a dark sky as the last line begins, a breath before the last note, and that note brings them', () => {
    for (let beat = 0; beat <= 39; beat += 0.5) assert(lightsAt(course, { beat }).much === 0, `none at beat ${beat}`);
    const [now, see, held] = [41, 43, 48].map((beat) => lightsAt(course, { beat }).much);
    assert(now > 0 && now < see && see < 0.2 && held > 0.4 && held < 0.7, `${now}, ${see}, ${held}`);
});

test('northern lights: they stand back for the fireworks, have the sky alone, and are gone before the sun is up', () => {
    const show = at(over + 4).much;
    assert(show > 0.1 && show < 0.3, `${show} behind the fireworks`);
    for (let after = 9.1; after < light; after += 0.2) assert(at(over + after).much > 0.95, `all there, ${after} s after`);
    assert(light - 9.1 > 3.5, 'for long enough to be looked at');
    assert(lightsAt(course, { beat: 48, after: light + 4, dawn: 0.4 }).much === 0, 'and gone by the sun');
});

test('northern lights: nothing flashes, and nothing jumps', () => {
    let was = at(from);
    for (let s = from; s < over + light + 9; s += 1 / 60) {
        const now = at(s);
        for (const field of FIELDS) {
            assert(Number.isFinite(now[field]) && now[field] >= 0, `${field} at ${s}`);
            assert(Math.abs(now[field] - was[field]) * 60 < 0.8, `${field} goes no faster than breath at ${s}: ${(now[field] - was[field]) * 60} a second`);
        }
        was = now;
    }
});

test('northern lights: the plane is out of the picture while they have the sky, and sails in as the first light comes, before it comes home', () => {
    assert(!soaring(light - 1.5, light) && !soaring(light + 2.7, light), 'not in the seconds they have alone, nor once it comes home');
    const there = Array.from({ length: 60 * 20 }, (_, i) => soaring(i / 60, light)).filter(Boolean);
    assert(there.length > 3.5 * 60, 'long enough to be seen');
    assert(there[0][0] > 1.2 && there.at(-1)[0] < -1.2, `it comes and goes out of the picture: ${there[0]}, ${there.at(-1)}`);
    there.forEach((one, i) => i && assert(Math.hypot(one[0] - there[i - 1][0], one[1] - there[i - 1][1]) * 60 < 0.9, `never in a hurry: ${i}`));
});

test('northern lights: in the game their sheet is painted a part now and then, never twice in a row, and each melts into the next without a step', () => {
    for (const each of [1 / 60, 1 / 30]) {
        const U = { uNoise: {}, uHeld: { value: 0 }, uStars: { value: 1 } };
        for (const name of ['uRim', 'uFill', 'uCloudLit']) U[name] = { value: { lerp() {} } };
        northernUniforms(U);
        let made = 0;
        const painted = [];
        const bake = { sheet: () => ({ texture: `sheet ${++made}` }), brush: () => (sheet) => painted.push(sheet.texture) };
        const move = northernLights(U, { course, bake, keep: (one) => one, phone: true, seed: 5 });
        assert(painted.length === 1, 'once before the song, whole');
        let [newest, before, melt] = [U.uNorthSheet.value, U.uNorthWas.value, 1];
        let [frames, busy, changes] = [0, 0, 0];
        for (let s = from; s < over + light; s += each) {
            const count = painted.length;
            move({ beat: Math.min(course.beats + 1, s / course.secondsPerBeat), dt: each, dawn: 0, camera: null, plane: null });
            const now = painted.length - count;
            if (s / course.secondsPerBeat < 43 - 6) assert(!now, 'none till the last line is well begun');
            else {
                frames += 1;
                busy += now;
                assert(now <= 1, 'a part at a time');
            }
            if (now) assert(![U.uNorthSheet.value, U.uNorthWas.value].includes(painted.at(-1)), 'and never on a sheet that is seen');
            if (U.uNorthSheet.value !== newest) {
                changes += 1;
                assert(melt > 0.9 && U.uNorthWas.value === newest && U.uNorthMelt.value < 0.1, `a new one starts where the last was: ${melt}, ${U.uNorthMelt.value}`);
            } else assert(U.uNorthWas.value === before && U.uNorthMelt.value - melt < 0.1, `it melts slowly: ${melt} to ${U.uNorthMelt.value}`);
            [newest, before, melt] = [U.uNorthSheet.value, U.uNorthWas.value, U.uNorthMelt.value];
        }
        assert(changes > 25 && busy / (frames * each) < 8, `${busy} parts in ${frames} frames, ${changes} sheets`);
    }
});

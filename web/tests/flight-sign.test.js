// The sign by the plane, "Higher" or "Lower" (js/flight-sign.js): soon enough to use, gone once the voice is right, never over anything there is to read.
import { flightSign, NEARLY, signPlace } from '/js/flight-sign.js';
import { WIDEST } from '/js/flight-reach.js';
import { courseFrom, flight, step, WAY_SECONDS } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = (notes) => courseFrom({ id: 'x', key: 'C', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 72 }, guide: { notes: notes.map(([beat, length, pitch]) => ({ beat, length, pitch, lyric: 'la' })) } }] });
/** The sign at each 60th of a second (a beat is a second here), `sing(beat)` a pitch or null: `[{ beat, way }]`, `way` null for none. */
function signs(course, sing, to = course.beats) {
    const state = flight(course);
    const sign = flightSign();
    const seen = [];
    for (let beat = 0; beat < to; beat += 1 / 60) {
        step(state, course, { beat, midi: sing(beat), dt: 1 / 60 });
        seen.push({ beat, way: sign.at(state, course, beat)?.way ?? null });
    }
    return seen;
}
const first = (seen, way) => seen.find((one) => one.way === way)?.beat ?? null;

test('flight sign: held off the note it comes in under half a second, and goes as the voice reaches the ring', () => {
    const course = song([[0, 4, 64]]);
    const seen = signs(course, (beat) => (beat < 1.5 ? 61 : 64));
    const came = first(seen, 'higher');
    assert(came >= WAY_SECONDS - 0.03 && came < 0.5, `it came at ${came}`);
    const gone = seen.findLast(({ way }) => way).beat;
    assert(gone > 1.45 && gone < 1.75, `and went at ${gone}, the voice right from 1.5`);
    assert(first(seen, 'lower') === null, 'only ever the one way');
    assert(signs(course, (beat) => (beat < 1.5 ? 61 : 63.2)).findLast(({ way }) => way).beat < 1.85, 'in the ring is right: not only on its middle');
});

test('flight sign: nobody nearly there is told, nor when there is no time left to use it, nor once the ring is caught', () => {
    const near = 64 - 1.1 - NEARLY + 0.05;
    assert(signs(song([[0, 4, 64]]), () => near).every(({ way }) => !way), 'at the edge of the ring, the picture says it');
    assert(signs(song([[0, 0.6, 64], [0.6, 0.6, 71]]), (beat) => (beat < 0.6 ? 61 : 71)).every(({ way }) => !way), 'a quick note is over before a word could help');
    assert(signs(song([[0, 4, 64]]), (beat) => (beat < 1 ? 64 : 60)).every(({ way }) => !way), 'caught, it has nothing more to ask');
    assert(signs(song([[0, 4, 64]]), () => null).every(({ way }) => !way), 'and silence is no voice to tell');
});

test('flight sign: into the next note the count starts again when the way turns round, and goes on when it is the same', () => {
    const turned = signs(song([[0, 2, 67], [2, 2, 60]]), () => 63.5);
    assert(turned.filter(({ beat }) => beat > 1 && beat < 1.95).every(({ way }) => way === 'higher'), 'under the first');
    assert(turned.filter(({ beat }) => beat > 2.02 && beat < 2 + WAY_SECONDS - 0.02).every(({ way }) => !way), 'nothing while the voice may be on its way down');
    assert(first(turned, 'lower') < 2.6, 'then over the second');
    const same = signs(song([[0, 2, 64], [2, 2, 67]]), () => 61);
    assert(same.filter(({ beat }) => beat > 1 && beat < 3.9).every(({ way }) => way === 'higher'), 'under both: it stays, and never blinks');
    const breathy = signs(song([[0, 4, 64]]), (beat) => (beat > 1.5 && beat < 1.65 ? null : 61));
    assert(breathy.filter(({ beat }) => beat > 1 && beat < 3.9).every(({ way }) => way === 'higher'), 'nor for a gap in a breathy voice');
});

test('flight sign: clear of the plane, the rings, the notes, Back and the words, on every screen, for every reach', () => {
    const box = (x, y, w, up, down = up) => ({ left: x - w, right: x + w, top: y - up, bottom: y + down });
    let [placed, all, hopped] = [0, 0, 0];
    for (const [wide, tall, from, unit, foot] of [[360, 640, 100, 13, 118], [390, 844, 120, 18, 118], [844, 390, 219, 8, 80], [768, 1024, 246, 20, 118], [1440, 900, 380, 18, 118]]) {
        const room = { left: from + 8, right: wide - 8, top: 68, bottom: tall - foot - 8 };
        for (const way of ['higher', 'lower']) for (const reach of [1.1, WIDEST]) {
            let last = null;
            for (let off = 1.5; off < 8; off += 0.25) {
                const [x, y] = [wide * 0.5, (room.top + room.bottom) / 2 + (way === 'higher' ? 1 : -1) * off * unit * 0.5];
                const plane = box(x, y, 28, 18);
                const ring = box(x + 4, y + (way === 'higher' ? -1 : 1) * off * unit, 20 + reach * unit * 0.6, reach * unit + 5);
                const [w, h] = wide < 640 ? [84, 62] : [128, 44]; // on a phone the arrow is over the word
                const at = signPlace({ way, plane, rings: [ring], room, size: { w, h }, last });
                const mine = box(at.x, at.y, w / 2, h / 2);
                assert(way === 'higher' ? at.y <= y : at.y >= y || at.y > room.bottom - h, `${wide}x${tall} ${way} ${off}: on the side to go`);
                assert(mine.left >= room.left - 0.01 && mine.right <= room.right + 0.01 && mine.top >= room.top - 0.01 && mine.bottom <= room.bottom + 0.01, `${wide}x${tall} ${way} ${off}: outside its room, ${JSON.stringify(mine)}`);
                all += 1;
                if (at.slot) {
                    placed += 1;
                    for (const other of [plane, ring]) assert(mine.left >= other.right || mine.right <= other.left || mine.top >= other.bottom || mine.bottom <= other.top, `${wide}x${tall} ${way} ${off}: ${at.slot} over something`);
                }
                if (last && at.slot !== last) hopped += 1;
                last = at.slot;
            }
        }
    }
    assert(placed / all > 0.97, `a clear place nearly always: ${placed} of ${all}`);
    assert(hopped < all * 0.05, `and it stays there: ${hopped} of ${all}`);
});

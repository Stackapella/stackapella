// The start screen's hold on the first picture (js/flight-world/start-lens.js): the plane whole and clear of the button, the ring clear of both and of the words.
import { boxOf, startLens } from '/js/flight-world/start-lens.js';
import { assert, test } from './harness.js';

/** A plane the shape of ours: its nose up and to the right, its keel at the bottom. */
const planeIn = ({ left, top, right, bottom }) => [[left, top + (bottom - top) * 0.36], [right, top], [left + (right - left) * 0.6, bottom], [left + (right - left) * 0.34, top + (bottom - top) * 0.84]];
const box = (left, top, right, bottom) => ({ left, top, right, bottom });
const SHEETS = {
    phone: { width: 390, height: 844, horizon: 320, plane: planeIn(box(41, 602, 188, 738)), ring: { x: 188, y: 440, size: 130 }, title: box(45, 81, 345, 232), button: box(16, 656, 374, 740) },
    'phone, two lines under the button': { width: 390, height: 844, horizon: 320, plane: planeIn(box(41, 602, 188, 738)), ring: { x: 188, y: 440, size: 130 }, title: box(45, 81, 345, 232), button: box(16, 612, 374, 696) },
    'small phone': { width: 320, height: 568, horizon: 216, plane: planeIn(box(33, 405, 132, 497)), ring: { x: 154, y: 296, size: 107 }, title: box(40, 72, 280, 206), button: box(16, 372, 304, 440) },
    'small phone, more said': { width: 320, height: 568, horizon: 216, plane: planeIn(box(33, 405, 132, 497)), ring: { x: 154, y: 296, size: 107 }, title: box(40, 72, 280, 206), button: box(16, 336, 304, 420) },
    'phone on its side': { width: 844, height: 390, horizon: 160, plane: planeIn(box(206, 278, 299, 336)), ring: { x: 383, y: 217, size: 126 }, title: box(204, 10, 639, 122), button: box(222, 226, 622, 286) },
    laptop: { width: 1280, height: 720, horizon: 295, plane: planeIn(box(312, 512, 483, 619)), ring: { x: 581, y: 403, size: 190 }, title: box(300, 72, 980, 210), button: box(440, 532, 840, 616) },
    'laptop, a line more under the button': { width: 1280, height: 720, horizon: 295, plane: planeIn(box(312, 512, 483, 619)), ring: { x: 581, y: 403, size: 190 }, title: box(300, 72, 980, 210), button: box(440, 490, 840, 574) },
    tablet: { width: 768, height: 1024, horizon: 389, plane: planeIn(box(150, 730, 400, 896)), ring: { x: 370, y: 534, size: 256 }, title: box(150, 98, 618, 240), button: box(184, 836, 584, 920) },
};
/** The same sheet with its peak on the left. */
const mirrored = (at) => {
    const over = (b) => ({ ...b, left: at.width - b.right, right: at.width - b.left });
    return { ...at, plane: at.plane.map(([x, y]) => [at.width - x, y]), ring: { ...at.ring, x: at.width - at.ring.x }, title: over(at.title), button: over(at.button) };
};
const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test('flight start lens: the plane is whole on the sheet and clear of the button, on any screen and either hand', () => {
    for (const [name, sheet] of Object.entries(SHEETS)) {
        for (const at of [sheet, mirrored(sheet)]) {
            const made = startLens(at);
            assert(made, `${name}: covered, so the lens moves`);
            const { plane } = made;
            assert(!meet(plane, at.button), `${name}: clear of the button: ${JSON.stringify(plane)}`);
            assert(plane.left >= 16 && plane.right <= at.width - 16 && plane.bottom <= at.height - 16, `${name}: whole: ${JSON.stringify(plane)}`);
            assert(plane.right - plane.left >= 0.6 * (boxOf(at.plane).right - boxOf(at.plane).left) - 0.01, `${name}: still a big plane`);
        }
    }
});

test("flight start lens: the ring is whole too, over neither the words nor the button, on the side the plane points", () => {
    for (const [name, sheet] of Object.entries(SHEETS)) {
        for (const at of [sheet, mirrored(sheet)]) {
            const { ring, plane } = startLens(at);
            const r = ring.size / 2;
            const about = { left: ring.x - r, right: ring.x + r, top: ring.y - r, bottom: ring.y + r };
            assert(ring.size >= 50, `${name}: big enough to read: ${ring.size}`);
            assert(!meet(about, at.title) && !meet(about, at.button), `${name}: clear of the words and the button: ${JSON.stringify(about)}`);
            assert(about.left >= 16 && about.right <= at.width - 16, `${name}: whole: ${JSON.stringify(about)}`);
            const middle = (plane.left + plane.right) / 2;
            assert(at === sheet ? ring.x >= middle - 1 : ring.x <= middle + 1, `${name}: ahead of the plane`);
        }
    }
});

test('flight start lens: on a wide screen the ring stays between the words and the button when there is room, as large as it was', () => {
    const at = SHEETS['laptop, a line more under the button'];
    const { ring } = startLens(at);
    assert(ring.size === at.ring.size, `its own size: ${ring.size}`);
    assert(ring.x > at.title.left && ring.x < at.title.right, `under the words, not beside them: ${ring.x}`);
});

test('flight start lens: with nothing in the way the picture stays as it was composed', () => {
    const computer = { width: 1400, height: 1020, horizon: 418, plane: planeIn(box(305, 724, 549, 880)), ring: { x: 636, y: 571, size: 212 }, title: box(331, 97, 1068, 236), button: box(500, 832, 900, 916) };
    assert(startLens(computer) === null, 'left alone');
});

test('flight start lens: on a phone\'s side, with the words down the right, the plane and its ring are whole at the left, whichever way it points', () => {
    const large = SHEETS['phone on its side'];
    const small = { width: 568, height: 320, horizon: 131, plane: planeIn(box(139, 228, 201, 276)), ring: { x: 258, y: 178, size: 104 } };
    const words = (at) => ({ title: box(at.width * 0.46, 10, at.width - 14, 130), button: box(at.width * 0.48, 200, at.width - 30, 252) });
    for (const sheet of [large, small]) {
        for (const at of [sheet, { ...sheet, plane: sheet.plane.map(([x, y]) => [sheet.width - x, y]), ring: { ...sheet.ring, x: sheet.width - sheet.ring.x } }]) {
            const { title, button } = words(at);
            const { plane, ring, zoom } = startLens({ ...at, title, button, beside: true });
            const [left, right] = [Math.min(plane.left, ring.x - ring.size / 2), Math.max(plane.right, ring.x + ring.size / 2)];
            assert(left >= 33 && right <= Math.min(title.left, button.left) - 13, `${at.width}: ${left} to ${right}`);
            assert(zoom >= 0.6 && plane.bottom <= at.height - 33 && ring.size >= 58, JSON.stringify({ zoom, plane, ring }));
        }
    }
    const roomy = { ...large, title: box(500, 10, 830, 130), button: box(500, 220, 830, 270), beside: true };
    assert(startLens(roomy) === null, 'with nothing in the way it stays as it was composed');
});

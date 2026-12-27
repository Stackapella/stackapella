// The night's strokes (js/flight-world/brush.js): laid past the edge of every picture, or its last stroke is drawn out in a bar.
import { nightSky, nightWide } from '/js/flight-world/brush.js';
import { dice } from '/js/flight-world/worlds.js';
import { assert, test } from './harness.js';

// The farthest round the sky a flight looks on each screen, measured over whole flights with their endings.
const SEEN = [[390, 844, 0.39], [360, 720, 0.417], [375, 667, 0.462], [320, 568, 0.46], [768, 1024, 0.664], [1024, 1366, 0.675], [844, 390, 0.81], [1440, 900, 0.664]];

test('flight night: the strokes go past the edge of every picture', () => {
    for (const [width, height, seen] of SEEN) assert(nightWide(width / height) > seen, `${width} by ${height} sees ${seen}, and they end at ${nightWide(width / height).toFixed(3)}`);
});

test('flight night: every great star is whole inside the sheet, and every upright screen has the same ones near the way', () => {
    for (let seed = 1; seed < 60; seed++) for (const side of [-1, 1]) {
        const sky = (aspect) => nightSky({ side, star: [side * 0.13, 0.42], wide: nightWide(aspect), dice: dice(seed) });
        const narrow = sky(390 / 844);
        for (const [width, height] of SEEN.filter(([w, h]) => w < h)) {
            const wide = nightWide(width / height);
            const { stars, curls } = sky(width / height);
            for (const { x, r } of stars) assert(Math.abs(x) + r < wide, `${seed} at ${width} by ${height}: a star at ${x.toFixed(2)} of ${wide.toFixed(2)}`);
            const near = (of) => JSON.stringify(of.filter(({ x }) => Math.abs(x) <= 0.36));
            assert(near(stars) === near(narrow.stars) && curls.length >= 2, `${seed} at ${width} by ${height}: other stars than on a narrow phone`);
        }
    }
});

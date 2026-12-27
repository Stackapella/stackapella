// The struck bar of Fly the Song (js/flight-bells.js) as the chime of a ring caught.
import { chimeBar, hertz, noise } from '/js/flight-bells.js';
import { CHIME_TOP } from '/js/flight-chimes.js';
import { assert, test } from './harness.js';

const RATE = 24000;
/** How much of `hz` there is in `samples`. */
function much(samples, hz) {
    let [re, im] = [0, 0];
    samples.forEach((x, i) => {
        re += x * Math.cos((2 * Math.PI * hz * i) / RATE);
        im += x * Math.sin((2 * Math.PI * hz * i) / RATE);
    });
    return Math.hypot(re, im);
}

test('flight bells: a caught ring\'s chime is its own note, short, and ends in silence', () => {
    for (const midi of [59, 72, 84, CHIME_TOP]) {
        const chime = chimeBar(RATE, midi, noise());
        assert(chime.length / RATE < 0.3 && Math.abs(chime.at(-1)) < 1e-4 && Math.abs(Math.max(...chime.map(Math.abs)) - 1) < 1e-6, `${midi}: ${chime.length / RATE} s, ends at ${chime.at(-1)}`);
        assert(much(chime, hertz(midi)) > 5 * much(chime, hertz(midi + 6)), `${midi} is what's heard`);
    }
    assert(hertz(CHIME_TOP) < 2100, 'and never a whistle');
});

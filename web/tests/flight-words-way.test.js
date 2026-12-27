// Where the words will be in the picture, and what stands there not being there then (js/flight-world/words-way.js).
import { wordsWay } from '/js/flight-world/words-way.js';
import { courseFrom, pathX } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const PHONE = { width: 320, height: 568, top: 84 };
const notes = (lyric, from = 0) => Array.from({ length: 8 }, (_, i) => ({ beat: from + i * 2, length: 2, pitch: [60, 64, 67, 64][i % 4], lyric }));
const song = (list) => courseFrom({ id: 'x', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: list }, range: { low: 60, high: 72 } }] });
/** A thing `far` beats on from a beat, `down` px in the picture, a horse's size. */
const thing = (way, at, down, { far = 9, aside = 5 } = {}) => {
    const [x, z] = [pathX(at + far) + aside, -(at + far) * BEAT];
    const y = [...Array(400)].map((_, i) => 12 - i * 0.1).find((up) => way.seen(at, x, up, z)[1] >= down);
    return { x, y, z, tall: 2.2, wide: 2.4 };
};

/** How far down the picture the word is that's sung at a beat, and one there to be read: where a thing stood still would be behind it. */
const heights = (way, at) => Array.from({ length: 56 }, (_, i) => i * 10).filter((down) => way.behind(at, thing(way, at, down)) > 0.3);

test('flight words way: a thing where a word goes by is behind it, and one over or under them all isn\'t', () => {
    const way = wordsWay(song(notes('lullaby')), PHONE, BEAT);
    const seen = Array.from({ length: 30 }, (_, i) => heights(way, 4 + i * 0.2)).flat();
    assert(seen.length > 5, `some of the time, somewhere: ${seen}`);
    assert(!seen.some((down) => down < 90 || down > 470), `never at the picture's top or foot: ${seen}`);
    const [at, down] = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 4 + i * 0.5).map((when) => [when, heights(way, when)[0]]).find(([, one]) => one);
    assert(way.behind(at, { ...thing(way, at, down), tall: 0.1, wide: 0.1 }) === 0, 'and a speck is nothing');
    assert(wordsWay(song(notes(null)), PHONE, BEAT).behind(at, thing(way, at, down)) === 0, 'a hum has no words');
});

test('flight words way: what goes along there is gone before a word reaches it, comes back once it\'s clear, and never blinks', () => {
    const way = wordsWay(song([...notes('lullaby'), ...notes('lullaby', 40)]), PHONE, BEAT);
    for (const down of [200, 250, 300]) {
        const one = {};
        let [shown, was, behind, changed] = [null, null, 0, -9];
        const { y } = thing(way, 5, down);
        for (let beat = -1; beat < 58; beat += 1 / 30) {
            way.at(beat, 1 / 30);
            const here = { x: pathX(beat + 9) + 5, y, z: -(beat + 9) * BEAT, tall: 2.2, wide: 2.4 };
            const there = way.holds(one, here);
            if (was !== null) assert(Math.abs(there - was) < 0.09, `softly at ${beat.toFixed(2)}`);
            if (way.behind(beat, here) > 0.3) behind = Math.max(behind, there);
            if (one.shown !== shown) {
                if (shown === false) assert(beat - changed > 0.5, `gone for a while, not for a blink, at ${beat.toFixed(2)}`);
                [shown, changed] = [one.shown, beat];
            }
            was = there;
            if (beat > 24 && beat < 34) assert(there === 1, 'there between the lines');
        }
        assert(behind < 0.1, `behind them, ${behind} of it was there`);
    }
});

test('flight words way: a leap is made where no word is over it, or not at all', () => {
    const way = wordsWay(song(notes('la')), PHONE, BEAT);
    const at = (down) => (beat) => thing(way, beat, down);
    const good = way.clearest([250, 520], (down, beat) => at(down)(beat), 6, 7);
    assert(good === 520 || good === 250, 'one of them');
    assert(way.waits(at(good), 6, 7) < 0.05, 'and it\'s clear');
    assert(way.clearest([250], () => thing(way, 6, 250), 6, 7) === null || way.waits(() => thing(way, 6, 250), 6, 7) < 0.05, 'none when there is none');
});

test('flight words way: another size of picture is taken in', () => {
    const way = wordsWay(song(notes('la')), PHONE, BEAT);
    const before = way.seen(6, pathX(12), 0, -12 * BEAT);
    way.fits({ width: 1440, height: 900, top: 84 });
    assert(way.seen(6, pathX(12), 0, -12 * BEAT)[0] > before[0] * 2, 'and everything is elsewhere in it');
});

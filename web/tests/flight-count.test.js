// The end's count of the rings caught, one more as each goes up (js/flight-count.js): in the game, on a shared flight's page and in a saved video.
import { countAt, countLeft, countSteps, emptyAt, HOLD, pressed, roundNumber } from '/js/flight-count.js';
import { opensAt, victoryOf } from '/js/flight-victory.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const MANY = [1, 2, 3, 5, 17, 28, 36, 60, 190];

test('ring count: it rises to the rings caught, never ahead of the sky, and is on the last with the last', () => {
    for (const caught of MANY) {
        const steps = countSteps(caught);
        steps.forEach(({ at, n }, i) => {
            const open = Array.from({ length: caught }, (_, k) => opensAt(k, caught)).filter((when) => when <= at + 1e-9).length;
            assert(n <= open, `${caught}: says ${n} at ${at}, with ${open} open`);
            assert(Math.abs(opensAt(n - 1, caught) - at) < 1e-9, `${caught}: ${n} is not with its own ring`);
            assert(!i || n > steps[i - 1].n, `${caught}: ${n} after ${steps[i - 1]?.n}`);
        });
        assert(steps[0].n === 1 && Math.abs(steps[0].at - opensAt(0, caught)) < 1e-9, `${caught}: it begins with the first ring`);
        assert(steps.at(-1).n === caught && Math.abs(steps.at(-1).at - opensAt(caught - 1, caught)) < 1e-9, `${caught}: it lands with the last`);
    }
});

test('ring count: every number stays long enough to be read, and the count comes in small steps', () => {
    for (const caught of MANY) {
        const steps = countSteps(caught);
        const short = steps.filter(({ at }, i) => i && at - steps[i - 1].at < HOLD - 1e-9);
        assert(!short.length, `${caught}: ${JSON.stringify(short)}`);
    }
    const steps = countSteps(28);
    const leap = Math.max(...steps.slice(1).map(({ n }, i) => n - steps[i].n));
    assert(leap <= 3 && steps.length >= 14, `${leap} at once, ${steps.length} numbers`);
});

test('ring count: the numbers go by with the chimes', async () => {
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    const state = { rings: course.notes.map((_, i) => ({ state: i % 3 ? 'through' : 'missed' })), forks: course.forks.map(() => ({ state: 'ahead' })) };
    const caught = state.rings.filter((ring) => ring.state === 'through').length;
    const chimes = victoryOf(course, state).filter(({ kind }) => kind === 'chime').slice(0, caught).map(({ at }) => at);
    assert(countSteps(caught).at(-1).at === chimes.at(-1) && countSteps(caught)[0].at === chimes[0], 'the first and the last');
    assert(countLeft(caught, 0) > chimes.at(-1) && countLeft(caught, 9) < 0 && countLeft(caught, null) === 0, 'the last is read before the card comes, and with no picture nothing is waited for');
});

test('ring count: what it says at any moment', () => {
    const steps = countSteps(17);
    assert(countAt(steps, 0).n === 0 && countAt(steps, 0).since === null, 'nothing yet');
    const end = countAt(steps, 60);
    assert(end.n === 17 && end.landed, 'it stops at what was caught');
    assert(countAt([], 5).n === 0, 'none caught');
});

test('ring count: a number is pressed on once and never springs back', () => {
    for (const landed of [false, true]) {
        const sizes = Array.from({ length: 80 }, (_, i) => pressed({ since: i / 60, landed }).size);
        assert(sizes.every((size, i) => size >= 1 && (!i || size <= sizes[i - 1])) && sizes.at(-1) === 1, `${landed}: ${sizes.slice(0, 9)}`);
    }
    assert(pressed({ since: 0, landed: true }).size > pressed({ since: 0, landed: false }).size, 'the last is the greater');
    assert(pressed({ since: 0, landed: true }).warm === 1 && !pressed({ since: 0, landed: false }).warm, 'and the warm one');
});

test('ring count: what\'s seen is in the middle from the first ring on, and slides over as a digit comes', () => {
    assert(emptyAt([], 1) === 0 && emptyAt(countSteps(9), 0) === 0, 'one digit, all along');
    for (const [caught, room] of [[24, 1], [190, 2]]) {
        const steps = countSteps(caught);
        assert(emptyAt(steps, steps[0].at) === room && emptyAt(steps, steps.at(-1).at + 1) === 0, `${caught}: ${room} at first, none at the end`);
        let was = room;
        for (let t = 0; t < steps.at(-1).at + 1; t += 1 / 60) {
            const now = emptyAt(steps, t);
            assert(now <= was + 1e-9 && was - now < 0.45, `${caught}: from ${was} to ${now} in a frame`);
            was = now;
        }
    }
    const ten = countSteps(24).find(({ n }) => n > 9).at;
    assert(emptyAt(countSteps(24), ten) === 1 && emptyAt(countSteps(24), ten + 0.2) === 0, 'it begins with the digit');
});

test('ring count: the number has its own place in any language\'s words', () => {
    const { before, after } = roundNumber((n) => `${n} de 28 aros`, 28);
    assert(before === '' && after === ' de 28 aros');
    assert(roundNumber((n) => `Rings: ${n}`, 9).before === 'Rings: ');
});

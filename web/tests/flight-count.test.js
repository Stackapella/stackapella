// The end's count of the rings caught, one more as each goes up (js/flight-count.js): in the game, on a shared flight's page, in a saved video and in the film.
import { countAt, countLeft, countSheet, countSteps, HOLD, pressed, roundNumber, showCount } from '/js/flight-count.js';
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

test('ring count: the number has its own place in any language\'s words', () => {
    const { before, after } = roundNumber((n) => `${n} de 28 aros`, 28);
    assert(before === '' && after === ' de 28 aros');
    assert(roundNumber((n) => `Rings: ${n}`, 9).before === 'Rings: ');
});

test('ring count: only the number changes on the sheet, and only in its own place', () => {
    for (const title of [null, 'Amazing Grace']) {
        const sheet = countSheet({ said: (n) => `${n} of 28 rings`, caught: 28, title, width: 600, k: 0.5 });
        const seen = [1.3, 1.6, 2, 2.4, 60].map((at) => {
            const { canvas } = sheet.at(at);
            return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        });
        const { width, height } = seen[0];
        let [left, right] = [width, 0];
        for (const { data } of seen.slice(1)) {
            for (let i = 0; i < data.length; i += 4) {
                if (Math.abs(data[i] - seen[0].data[i]) < 9) continue; // more than a canvas's own rounding
                const x = (i / 4) % width;
                [left, right] = [Math.min(left, x), Math.max(right, x)];
            }
        }
        assert(right > left && right - left < width * 0.25 && height > 0, `${title}: changes from ${left} to ${right} of ${width}`);
    }
});

test('ring count: on a page it is for the eye alone, follows the picture\'s clock, and goes', async () => {
    const host = document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position: fixed; width: 390px; display: flex; bottom: 0;' }));
    try {
        let seconds = null;
        const off = showCount(host, { said: (n) => `${n} of 28 rings`, caught: 17, since: () => seconds });
        const canvas = host.querySelector('canvas');
        const frames = async () => { for (let i = 0; i < 3; i++) await new Promise((next) => requestAnimationFrame(next)); };
        await frames();
        assert(canvas.getAttribute('aria-hidden') === 'true' && canvas.dataset.ringCount === '0' && canvas.style.opacity === '0', 'nothing before the end');
        const at = JSON.stringify(canvas.getBoundingClientRect());
        for (const [when, n] of [[1.25, 1], [2.73, 17], [9, 17]]) {
            seconds = when;
            await frames();
            assert(Number(canvas.dataset.ringCount) === n, `${canvas.dataset.ringCount} at ${when}`);
            assert(JSON.stringify(canvas.getBoundingClientRect()) === at, 'it moved');
        }
        await new Promise((done) => off(done));
        assert(!host.childElementCount, 'gone');
    } finally {
        host.remove();
    }
});

test('ring count: the card comes with the first ring and says 1, never a 0 to a singer who caught some', () => {
    const { at, steps } = countSheet({ said: (n) => `${n} of 24 rings`, caught: 24, width: 600, k: 0.5 });
    assert(at(steps[0].at - 0.12).alpha === 0 && at(steps[0].at + 0.1).alpha === 1, 'it comes as the first opens');
    const [early, first] = [steps[0].at - 0.05, steps[0].at + 0.09].map((when) => {
        const { canvas } = at(when);
        return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    });
    let changed = 0;
    for (let i = 0; i < early.length; i += 4) changed += Math.abs(early[i] - first[i]) > 90 ? 1 : 0;
    assert(changed < 400, `the same number before it opens as with it: ${changed}`);
});

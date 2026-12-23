// How Fly the Song's end card comes, in the game and on a shared flight's page (js/flight-cards.js): after the win, or at a tap or a key; and the
// picture before a new land going back to paper (js/flight-wash.js, `lifted`).
import { endCard, goes, settles } from '/js/flight-cards.js';
import { lifted } from '/js/flight-wash.js';
import { assert, test } from './harness.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function card() {
    const it = { over: true, shown: 0 };
    return Object.assign(it, { end: endCard({ waited: () => it.over && !it.shown, show: () => (it.shown += 1) }) });
}
const key = (name) => new KeyboardEvent('keydown', { key: name, cancelable: true });

test('flight cards: the end card waits for the win, and a tap brings it once', async () => {
    const it = card();
    it.end.afterWin();
    assert(it.shown === (still ? 1 : 0), 'the first rings have the sky to themselves');
    it.end.now();
    it.end.now();
    await wait(1800);
    assert(it.shown === 1, `${it.shown} times`);
    const waited = card();
    waited.end.afterWin();
    await wait(1800);
    assert(waited.shown === 1, 'with no tap it comes by itself');
});

test('flight cards: where the rings are still being counted, by a slow picture, the card waits for the last of them, and never for good', async () => {
    if (still) return;
    const it = card();
    let left = 0.1;
    it.end.afterWin(() => left);
    await wait(250);
    assert(!it.shown, 'over the count');
    left = 0;
    await wait(250);
    assert(it.shown === 1, 'once it has landed');
    const stuck = card();
    stuck.end.afterWin(() => 0.1);
    await wait(3600);
    assert(stuck.shown === 1, 'a picture that stands still keeps nobody waiting');
});

test('flight cards: a new flight, or one still flying, brings none', async () => {
    const it = card();
    it.end.afterWin();
    it.end.off();
    await wait(still ? 0 : 1800);
    assert(it.shown === (still ? 1 : 0), 'the flight was begun again');
    const flying = card();
    flying.over = false;
    flying.end.now();
    assert(!flying.shown, 'a tap in the middle of a flight');
});

test('flight cards: a key brings it and presses nothing on it; Shift alone does not', () => {
    const it = card();
    const press = (name) => {
        const event = key(name);
        document.body.addEventListener('keydown', it.end.keyed, { once: true });
        document.body.dispatchEvent(event);
        return event;
    };
    press('Shift');
    assert(!it.shown, 'Shift');
    assert(press('Enter').defaultPrevented && it.shown === 1, 'Enter');
    assert(!press('Enter').defaultPrevented && it.shown === 1, 'the next is the button\'s own');
});

test('flight cards: one that leaves is nobody\'s, and one that comes is', async () => {
    const el = document.body.appendChild(document.createElement('div'));
    try {
        await new Promise((done) => goes(el, done));
        assert(el.inert, 'leaving');
        await new Promise((done) => settles(el, done));
        assert(!el.inert && getComputedStyle(el).opacity === '1', 'there');
    } finally {
        el.remove();
    }
});

test('flight cards: the picture before a new land fades as a copy, and nothing of it stays', async () => {
    const box = document.body.appendChild(document.createElement('div'));
    const canvas = box.appendChild(Object.assign(document.createElement('canvas'), { width: 4, height: 4 }));
    try {
        let drawn = 0;
        lifted(canvas, () => (drawn += 1));
        const copies = box.querySelectorAll('canvas').length - 1;
        assert(copies === (still || document.hidden ? 0 : 1) && drawn === copies, `${copies} copies, drawn ${drawn} times`);
        await wait(600);
        assert(box.children.length === 1, 'gone');
    } finally {
        box.remove();
    }
});

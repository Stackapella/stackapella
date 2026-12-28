// The end card halfway open on a phone held upright (js/flight-half-card.js): what the end is for is in sight and works, and the rest comes in one move, as it's asked for.
import { halfCard, halfOf } from '/js/flight-half-card.js';
import { assert, close, test } from './harness.js';

const frames = async (n) => {
    for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
};
/** A sky with the card at its foot, 8 px over it: `above` px of words, the two buttons, `under` px more of it. */
function laid({ above = 240, under = 300, gap = 12, main = true } = {}) {
    const sky = document.createElement('div');
    sky.style.cssText = 'position: fixed; inset: 0; overflow: clip;';
    sky.innerHTML = `<div style="position: absolute; bottom: 8px; left: 0; right: 0;"><div class="fly-sheet" tabindex="-1" style="position: relative; display: flex; flex-direction: column; gap: ${gap}px; padding: 0; margin: 0; max-width: none; max-height: none; min-height: 0; border: 0;">
        <p style="flex: none; height: ${above}px; margin: 0"></p>${main ? '<div class="fly-pair is-main" style="flex: none; height: 48px; margin: 0"><button data-watch>Watch</button></div>' : ''}<div style="flex: none; height: ${under}px; margin: 0"><button data-again style="margin-top: 90px">Again</button></div></div></div>`;
    document.body.append(sky);
    const wrap = sky.firstElementChild;
    const card = wrap.firstElementChild;
    return { sky, wrap, card, main: card.querySelector('.is-main'), top: () => card.getBoundingClientRect().top };
}

test('half card: it stops where what comes next has begun, and only where there is enough more of it', () => {
    for (const [with_, holds] of [[{}, true], [{ under: 40 }, false], [{ main: false }, false]]) {
        const { sky, card, main } = laid(with_);
        const half = halfOf(card);
        assert((half !== null) === holds, `${JSON.stringify(with_)}: ${half}`);
        if (holds) assert(half - card.lastElementChild.offsetTop >= 20 && half - card.lastElementChild.offsetTop <= 40 && main.offsetTop + 48 < half, `the next of it isn't begun: ${half}`);
        sky.remove();
    }
});

test('half card: the buttons are in the picture and the rest is not; what comes on it further down moves nothing, and further up it makes room', async () => {
    const { sky, wrap, card, main, top } = laid();
    const half = halfCard({ wrap, rest: () => assert(false, 'nobody asked') });
    try {
        const at = top();
        assert(main.getBoundingClientRect().bottom < innerHeight && card.lastElementChild.getBoundingClientRect().top < innerHeight - 20 && card.lastElementChild.getBoundingClientRect().bottom > innerHeight, 'where it stops');
        card.append(Object.assign(document.createElement('p'), { style: 'flex: none; height: 60px; margin: 0' }));
        await frames(3);
        close(top(), at, 0.6, 'a row at its end');
        card.prepend(Object.assign(document.createElement('p'), { style: 'flex: none; height: 30px; margin: 0' }));
        await frames(3);
        close(top(), at - 42, 0.6, 'a badge over the buttons');
        card.prepend(Object.assign(document.createElement('p'), { style: 'flex: none; height: 20.3px; margin: 0' }));
        await frames(3);
        const down = new DOMMatrix(getComputedStyle(wrap).transform).m42;
        assert(down > 0 && down === Math.round(down), `moved by a part of a pixel the pieces of its paper show a line: ${down}`);
    } finally {
        half.off();
        sky.remove();
    }
    assert(!wrap.style.transform && !card.style.overflowY, 'and off, nothing is left of it');
});

test('half card: a swipe, a key and the focus further down ask for the rest; a button does only its own', () => {
    const asks = (does) => {
        const it = laid();
        let asked = 0;
        const half = halfCard({ wrap: it.wrap, rest: () => (asked += 1) });
        assert(it.sky.style.touchAction === 'none', 'a finger is ours, not the browser\'s');
        does(it);
        half.leave();
        assert(!it.sky.style.touchAction, 'and the browser has it back');
        it.sky.dispatchEvent(new WheelEvent('wheel', { deltaY: 40, bubbles: true }));
        const held = !!it.wrap.style.transform;
        it.sky.remove();
        assert(held, 'left as it is');
        return asked;
    };
    const finger = (sky, ...ys) => ys.forEach((clientY, i) => sky.dispatchEvent(new PointerEvent(i ? 'pointermove' : 'pointerdown', { clientY, bubbles: true })));
    const reached = (on) => on.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); // a page nobody looks at has no focus of its own to give
    const key = (on, name) => on.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
    assert(asks(({ sky }) => finger(sky, 400, 390, 360, 300)) === 1, 'a swipe up, once');
    assert(asks(({ sky }) => finger(sky, 400, 410, 500)) === 0, 'and none down');
    assert(asks(({ sky }) => finger(sky, 400, 385)) === 0, 'nor for a finger that only rests');
    assert(asks(({ card }) => key(card, 'ArrowDown')) === 1 && asks(({ card }) => key(card, 'Shift')) === 0, 'a key');
    assert(asks(({ card }) => key(card.querySelector('[data-watch]'), 'Enter')) === 0, 'Enter on a button presses it');
    assert(asks(({ card }) => reached(card)) === 0, 'the card has the focus as it opens');
    assert(asks(({ card }) => reached(card.querySelector('[data-again]'))) === 1 && asks(({ card }) => reached(card.querySelector('[data-watch]'))) === 0, 'reached with the keyboard');
});

test('half card: the rest is drawn up once, and nothing is left of it', async () => {
    const { sky, wrap, card } = laid();
    const half = halfCard({ wrap, rest: () => {} });
    try {
        let there = 0;
        await new Promise((done) => {
            half.rise(() => (there += 1, done()));
            half.rise(() => (there += 1));
        });
        await frames(2);
        close(card.getBoundingClientRect().bottom, innerHeight - 8, 0.6, 'whole');
        assert(there === 1 && !wrap.style.transform && !wrap.getAnimations().length, `told ${there} times`);
    } finally {
        sky.remove();
    }
});

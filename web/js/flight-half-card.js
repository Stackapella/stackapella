// Fly the Song's end card on a phone held upright, opened halfway first (views/kite.js): the stars, the count and what the end is for (Watch, Share) stand at the
// foot of the sky, and over them the plane comes home to the sunrise. Once it's down, or at a tap, a swipe or a key, the same sheet rises to show the rest of it.
// It's the card itself, whole and laid out, moved down: every button on it works, and a screen reader reads all of it.

const BEGUN = 32; // px of what comes next that are seen at the picture's foot: there's more of it, and it's drawn up from there
const WORTH = 72; // px: with less than this left to show, it isn't stopped halfway
const RISES = 750; // ms
const SWIPE = 24; // px up

/** How tall the first half is, px from the card's top; null for a card with nothing to stop at, or too little under it. */
export function halfOf(card) {
    const main = card?.querySelector('.fly-pair.is-main');
    if (!main) return null;
    let next = main.nextElementSibling;
    while (next && !next.offsetHeight) next = next.nextElementSibling;
    if (!next) return null;
    const half = next.offsetTop + BEGUN;
    return card.offsetHeight - half < WORTH ? null : half;
}

/** What holds the card at the foot of the picture, put so that only `half` px of it is seen: moved by whole pixels, since by a part of one the pieces of its paper's edge show a line. */
export const lowered = (card, half) => `translateY(${Math.round(card.getBoundingClientRect().height - half)}px)`;

/**
 * Holds the card `wrap` halfway; `rest()` is asked for as they tap it away from its buttons, swipe up, scroll or press a key. Answers `{ rise(done), off(), leave() }`:
 * the rest of it comes, drawn up in one move; `off` puts it there at once; `leave` when the card goes as it is.
 */
export function halfCard({ wrap, rest }) {
    const card = wrap.querySelector('.fly-sheet');
    let half = halfOf(card);
    let from = null;
    let moving = null;
    const ears = new AbortController();
    const { signal } = ears;
    const place = () => (wrap.style.transform = lowered(card, half));
    const within = wrap.parentElement;
    place();
    card.style.overflowY = 'hidden'; // a swipe opens it, never scrolls what can't be seen yet
    within.style.touchAction = 'none'; // nor is it the browser's own, which would take it from us a few px on
    // A badge or a row that comes above the buttons makes the half taller.
    const sized = new ResizeObserver(() => {
        if (moving) return;
        half = halfOf(card) ?? card.offsetHeight;
        place();
    });
    sized.observe(card);
    within.addEventListener('pointerdown', (event) => (from = event.clientY), { signal });
    within.addEventListener('pointermove', (event) => from !== null && from - event.clientY > SWIPE && ((from = null), rest()), { signal });
    for (const ends of ['pointerup', 'pointercancel']) within.addEventListener(ends, () => (from = null), { signal });
    within.addEventListener('wheel', (event) => event.deltaY > 0 && rest(), { signal, passive: true });
    // Any key but one that presses a button of its own.
    document.addEventListener('keydown', (event) => !['Shift', 'Control', 'Alt', 'Meta'].includes(event.key) && !(['Enter', ' '].includes(event.key) && event.target.closest('button, a')) && rest(), { signal });
    // Reached with the keyboard or a reader's own cursor, what's still out of the picture comes into it.
    card.addEventListener('focusin', (event) => event.target !== card && event.target.getBoundingClientRect().bottom > innerHeight && rest(), { signal });

    /** Nothing more is heard, and it stays where it is: a card that's leaving. */
    function leave() {
        ears.abort();
        sized.disconnect();
        within.style.touchAction = '';
    }
    function off() {
        leave();
        moving?.cancel();
        wrap.style.transform = '';
        card.style.overflowY = '';
    }
    return {
        off,
        leave,
        rise(done) {
            if (moving) return;
            const ends = () => (off(), done?.());
            if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches || !wrap.animate) return ends();
            moving = wrap.animate([{ transform: wrap.style.transform }, { transform: 'none' }], { duration: RISES, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)', fill: 'both' });
            moving.finished.then(ends, () => {});
        },
    };
}

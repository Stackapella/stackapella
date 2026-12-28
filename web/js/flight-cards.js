// How Fly the Song's cards come and go, in the game (views/kite.js) and on a shared flight's page (public/flight-page.js): as the rest is painted,
// never between two frames. With less motion asked for, or nobody looking, at once.

export const CARD_MS = 600; // a card settling
export const STILL_FIRST = 2.5; // seconds a phone's sky is looked at with less motion, its fireworks painted, before the card covers it
const WIN_FIRST = 1600; // the win has the page to itself this long (ms) before the end card settles in: the first rings are up, the plane over them
const LATE = 3; // and this many seconds more at the most, where a slow picture is still counting its rings
export const STIRS = 0.45; // a flight watched: how long the plane lifts its nose from the grass (s), as it does for a voice, never in one frame

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function eased(el, frames, ms, done, delay = 0) {
    if (still() || document.hidden || !el.animate) return done();
    el.animate(frames, { duration: ms, delay, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'both' }).finished.then((it) => (done(), it.cancel()), done);
}
/** `delay`, ms: once what was there before is nearly gone, so the two are never read through each other. */
export function comes(el, done = () => {}, delay = 0) {
    el.inert = false;
    eased(el, [{ opacity: 0 }, { opacity: 1 }], 200, done, delay);
}
/** From a little lower. */
export function settles(el, done = () => {}) {
    el.inert = false;
    eased(el, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], CARD_MS, done);
}
/** One that's leaving is nobody's: not read, focused or tapped. */
export function goes(el, done = () => {}) {
    el.inert = true;
    eased(el, [{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], 300, done);
}

/**
 * The end card waits for the win (`afterWin`), or comes at once where there's none (`now`). A tap or a key before that brings it: nobody waits for
 * a button. `waited()`: the flight is over and its card isn't there yet; `show(hurried)`: brings it, and the focus with it; `hurried` when it was asked for, not waited for.
 */
export function endCard({ waited, show }) {
    let timer = 0;
    function come(hurried) {
        clearTimeout(timer);
        if (waited()) show(hurried);
    }
    const now = () => come(true);
    return {
        now,
        /** `left()`: the seconds of the win still to be seen by the picture's own clock, where its rings are counted first (flight-count.js): slow on a slow phone. */
        afterWin(left = null) {
            clearTimeout(timer);
            if (still() && !left) return now();
            const from = performance.now();
            const wait = (seconds) => (timer = setTimeout(() => { // for the card, never audio
                const more = left?.() ?? 0;
                if (more > 0.02 && performance.now() - from < (first + LATE) * 1000) wait(more);
                else come(false);
            }, seconds * 1000));
            const first = left?.() ?? WIN_FIRST / 1000;
            wait(first);
        },
        /** The key that brings it presses nothing on it: the focus is there before the key is up. */
        keyed(event) {
            if (!waited() || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
            if (['Enter', ' ', 'Tab'].includes(event.key) && !event.target.closest('button, a')) event.preventDefault();
            now();
        },
        off: () => clearTimeout(timer),
    };
}

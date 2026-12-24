// The end's count of the rings caught (Hillel, 2026-12-23: "should it animate counting up as the rings go up like in a video game?"): one more as each
// ring opens in the sky and its note sounds, by the very times those go by (flight-victory.js), never a clock of its own. The game and a shared flight's page
// (`showCount`), a saved video (flight-film.js) and the film of Amazing Grace all count by it, on one sheet of paper that never moves.

import { goes } from './flight-cards.js';
import { INK, numberOn, RED, titleOn } from './flight-paper.js';
import { opensAt } from './flight-victory.js';

export const HOLD = 0.083; // seconds a number stays at the least: the last rings open 2 or 3 frames apart, and that would be a flicker
const PRESS = 0.1; // how long a number takes to be pressed on the paper
const LAST = 0.42; // and the last one, that all of them came to
export const DRIES = 1.1; // the last one's ink goes on warm, and dries

/**
 * What the count says, and from when: `[{ at, n }]`, in seconds from the song's end. Each number comes as its own ring opens, and the last with the last;
 * where they open quicker than can be read, some are passed over (found from the last one back, so none is short and the landing is no leap).
 */
export function countSteps(caught) {
    if (!caught) return [];
    const steps = [{ at: opensAt(caught - 1, caught), n: caught }];
    for (let i = caught - 2; i > 0; i--) {
        const at = opensAt(i, caught);
        if (steps[0].at - at >= HOLD) steps.unshift({ at, n: i + 1 });
    }
    if (caught === 1) return steps;
    const first = { at: opensAt(0, caught), n: 1 };
    return [first, ...steps.filter(({ at }) => at - first.at >= HOLD)];
}

/** The count `seconds` after the song's end: `{ n, since, landed }`, `since` how long it has said so (null before the first ring). */
export function countAt(steps, seconds) {
    const step = steps.findLast(({ at }) => seconds >= at);
    if (!step) return { n: 0, since: null, landed: !steps.length };
    return { n: step.n, since: seconds - step.at, landed: step === steps.at(-1) };
}

/** How a number arrives: `{ size, warm }`, its size against its own (1) and how much of the warm ink is still wet (0 to 1). A stamp: down at once and still, never back up. */
export function pressed({ since, landed }) {
    if (since === null) return { size: 1, warm: 0 };
    const left = Math.max(0, 1 - since / (landed ? LAST : PRESS));
    return { size: 1 + (landed ? 0.2 : 0.07) * left ** 3, warm: landed ? Math.max(0, 1 - since / DRIES) : 0 };
}

/** `said(n)`, the words with a number in them, as `{ before, after, most }`: what's round the number, in any language, and the largest it comes to. */
export function roundNumber(said, most) {
    const mark = '\u0001';
    const [before, after = ''] = said(mark).split(mark);
    return { before, after, most };
}

const COMES = 0.1; // seconds before the first ring opens: the card comes with it, and says 1. Never a 0 to a singer who has just caught them all
const FADES = 0.16;
const RESTS = 0.6; // and the number they came to has this long to be read before the game's end card, which says it again

/** Seconds until the count has been read and what comes after it may come, `since` the song's end by the picture's own clock (null: there's no picture any more). */
export const countLeft = (caught, since) => (since === null ? 0 : opensAt(caught - 1, caught) + RESTS - since);

/**
 * The count on its sheet, for a canvas: `said(n)` the words with a number in them, under `title` if there is one (else they're the sheet's own title). The
 * sheet is written once with the number's place left open, as wide as `caught` is; only the number changes. `at(seconds)`, from the song's end: the canvas
 * to lay down, whole, and `alpha`, how far it has come.
 */
export function countSheet({ said, caught, title = null, width, k = 1, seed = 2 }) {
    const steps = countSteps(caught);
    const first = steps[0]?.at ?? opensAt(0, 1); // none caught: it says so, then
    const words = roundNumber(said, caught);
    const places = {};
    const margin = 40 * k;
    const make = (height) => Object.assign(document.createElement('canvas'), { width: Math.round(width + 60 * k), height });
    const written = make(Math.round(900 * k));
    const height = titleOn(written.getContext('2d'), { title: title ?? words, line: title ? words : null, x: written.width / 2, top: margin, width, k, seed, places });
    const canvas = make(Math.ceil(height + 2 * margin));
    const g = canvas.getContext('2d');
    return {
        canvas, margin, height, steps,
        at(seconds) {
            const now = countAt(steps, Math.max(seconds, steps[0]?.at ?? seconds));
            g.clearRect(0, 0, canvas.width, canvas.height);
            g.drawImage(written, 0, 0);
            numberOn(g, title ? places.line : places.title, now.n, { ...pressed(now), ink: title ? RED : INK });
            return { canvas, alpha: Math.min(1, Math.max(0, (seconds - first + COMES) / FADES)) };
        },
    };
}

/**
 * The count on a page, in `host`, as the rings go up: `since()` is the picture's own seconds since the song's end (kite-watercolor.js), null before. Only
 * for the eye: the end card after it says the number once to everyone. Answers `off()`, which takes it away.
 */
export function showCount(host, { said, caught, since }) {
    const dpr = Math.min(3, devicePixelRatio || 1);
    const wide = Math.min(host.clientWidth || innerWidth, 320);
    const sheet = countSheet({ said, caught, width: wide * dpr, k: 0.3 * dpr });
    const { canvas } = sheet;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.ringCount = 0;
    Object.assign(canvas.style, { width: `${canvas.width / dpr}px`, height: `${canvas.height / dpr}px`, flex: 'none', opacity: 0 });
    host.append(canvas);
    let raf = requestAnimationFrame(function frame() {
        raf = requestAnimationFrame(frame);
        if (!host.isConnected) return void cancelAnimationFrame(raf);
        const seconds = since();
        if (seconds === null) return;
        canvas.style.opacity = sheet.at(seconds).alpha;
        canvas.dataset.ringCount = countAt(sheet.steps, seconds).n;
        if (seconds > sheet.steps.at(-1).at + DRIES) cancelAnimationFrame(raf); // all of them, and dry: nothing more to draw
    });
    let gone = false;
    return function off(done = () => {}) {
        if (gone) return;
        gone = true;
        cancelAnimationFrame(raf);
        goes(canvas, () => (canvas.remove(), done()));
    };
}

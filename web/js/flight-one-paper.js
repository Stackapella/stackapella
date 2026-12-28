// The end's one paper (Hillel, 2026-12-25: "I'm not a fan of how there's two separate UI elements ... can we ... combine them with some beautiful way?", and of the
// three ways shown: "i think i like B, stars filling"): the ring count and the end card are the same sheet. The real card is there from the song's end, small: its
// paper stars and, under them, its own number counting. Each ring that opens in the sky drops its gold into them; then the sheet is drawn down from under the
// stars, and the number goes to its own row. Nothing is swapped for anything, so nothing can jump.
//
// All of it is one clock, the picture's own (`since`), and one frame: transform, opacity and a clip, nothing read back from the page while it moves. In the
// game (views/kite.js) and on a shared flight's page (public/flight-page.js); a saved video draws the same by the same times (flight-film-paper.js).

import { COMES, countAt, countSteps, DRIES, emptyAt, FADES, pressed } from './flight-count.js';
import { RED } from './flight-paper.js';
import { opensAt } from './flight-victory.js';

export const SMALL = 0.74; // the size of the sheet while it counts, against the card's
const SMALLER = 0.62; // and on a phone held upright, at the foot of the sky
export const FALLS = 0.62; // seconds a ring's gold takes from the sky to the stars
const SOAKS = 0.16; // and then to run into the paint that's there
const TORN = 20; // px the torn edge reaches outside the sheet's box
const EDGE = 30; // px of the torn foot that goes ahead of the sheet as it's drawn down
const READ = 42; // px: how tall the counting number is on the card, before the sheet's own size
const FALLING = 48; // px across: a ring's gold

export const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const part = (t, from, to) => clamp((t - from) / (to - from));
const eases = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
export const lands = (k) => 1 - (1 - k) ** 3;
const px = (v) => `${v}px`;

/** The sheet `t` seconds after it began to be drawn down: how far down it is, how far the number is on its way to its row, how much of the words is there (all 0 to 1), and whether it's `whole`. */
export const drawnDown = (t) => ({ down: eases(part(t, 0, 0.95)), glides: eases(part(t, 0.08, 0.72)), words: part(t, 0.55, 0.9), whole: t >= 1.06 });

/** The gold of the rings caught, a drop for each number counted: `[{ at, ring, share, bend }]`, when its ring opens, which one it is, and how much of all the gold there is in it. */
export const goldOf = (caught) => countSteps(caught).map(({ at, n }, i, all) => ({ at, ring: n - 1, share: (n - (all[i - 1]?.n ?? 0)) / caught, bend: i % 2 ? 1 : -1 }));
/** Which of `won` stars a drop falls into, from the first to the last. */
export const cupOf = ({ ring }, caught, won) => Math.min(won - 1, Math.floor((ring / caught) * won));
/** How full each of `won` stars is `seconds` after the song's end, 0 to 1: one after another. */
export function filledAt(gold, seconds, won) {
    const full = won * gold.reduce((sum, drop) => sum + drop.share * part(seconds, drop.at + FALLS, drop.at + FALLS + SOAKS), 0);
    return Array.from({ length: won }, (_, i) => (full > won - 1e-6 ? 1 : clamp(full - i)));
}
/** A drop `k` of the way (0 to 1) `from` its ring in the sky `to` its star, in an arc: `{ x, y, size, alpha }`. */
export function fallen(k, from, to, bend) {
    const along = k ** 1.4;
    const over = [mix(from.x, to.x, 0.45), Math.min(from.y, to.y) - 40 - 30 * bend];
    const at = (a, b, c) => (1 - along) ** 2 * a + 2 * along * (1 - along) * b + along ** 2 * c;
    return { x: at(from.x, over[0], to.x), y: at(from.y, over[1], to.y), size: mix(1.25, 0.45, along), alpha: Math.max(0, Math.min(1, 4 * k, 8 * (1 - k))) };
}
/** The wet top of the paint in star `i`, `level` full: points across it, as shares of the star's own box. */
export const wetEdge = (level, seconds, i) => Array.from({ length: 13 }, (_, j) => [j / 12, 0.88 - 0.8 * level + (level > 0.02 ? 0.026 : 0) * Math.sin(j * 1.1 + seconds * 9 + i)]);

const div = (style, ...inside) => {
    const el = document.createElement('div');
    Object.assign(el.style, { position: 'absolute', ...style });
    el.append(...inside);
    return el;
};

/**
 * `wrap` holds the card (`.fly-sheet`) and its stars (`[data-flight-stars]`, their paint `[data-paint]`), and stands in what holds the sky. On the card: the rings'
 * row `[data-told=rings]` with its number `[data-tally]`, and `[data-late]`, what's written on it as it opens. `caught` rings; `since()` the picture's seconds
 * since the song's end, null with no picture any more; `opened(i)`, where ring i opens on the screen (0 to 1); `foot()`: the small sheet waits at the foot of the
 * sky, in the middle (a phone held upright), not where the card's top is.
 * `low()`: how far down the card stays when it's open, px, where only its first half is to be seen (flight-half-card.js); 0, all of it.
 * Answers `{ open(done), off() }`: opens it by itself; `off` puts the card there whole, at once.
 */
export function onePaper({ wrap, caught, since, opened = () => null, foot = () => false, low = () => 0 }) {
    const card = wrap.querySelector('.fly-sheet');
    const told = card.querySelector('[data-told="rings"]');
    const tally = told.querySelector('[data-tally]');
    const says = tally.closest('dd, p'); // the words the number is in
    const late = [...card.querySelectorAll('[data-late]')];
    const best = told.querySelector('.fly-new-best'); // said once it's all counted
    const steps = countSteps(caught);
    const gold = goldOf(caught);
    const first = steps[0].at;
    const touched = new Set();
    const set = (el, style) => (touched.add(el), Object.assign(el.style, style));

    let size = null; // the card as laid out, and where all of it is in what holds the sky
    let kept = null; // where the card's top was first: the small sheet stays there whatever comes on the card meanwhile
    let paints = []; // the stars' own, new when the screen is turned
    let parts = null; // { rig, under, edge, ink, small, whole }: the torn foot, and the shadows
    let openedAt = null;
    let done = null;

    const sky = div({ inset: 0, pointerEvents: 'none', zIndex: 5, overflow: 'hidden' });
    sky.setAttribute('aria-hidden', 'true');
    wrap.parentElement.append(sky);
    const drops = gold.map((drop) => {
        const el = div({ width: px(FALLING), height: px(FALLING), left: px(-FALLING / 2), top: px(-FALLING / 2), background: 'radial-gradient(closest-side, rgb(255 214 120 / 0.28) 30%, rgb(255 240 190 / 0.95) 46%, rgb(255 205 100 / 0.75) 56%, rgb(255 190 80 / 0.25) 72%, rgb(255 190 80 / 0) 100%)', opacity: 0 });
        sky.append(el);
        return { ...drop, el, from: null, seen: false };
    });

    /** The card's own paper with nothing on it, moved so that `y` of it is at the top of what shows it. */
    function blank(y) {
        const copy = card.cloneNode(false);
        for (const { name } of [...copy.attributes]) if (!['class', 'style'].includes(name)) copy.removeAttribute(name);
        Object.assign(copy.style, { position: 'absolute', left: px(TORN), top: px(-y), width: px(size.w), height: px(size.h), minWidth: 0, maxWidth: 'none', maxHeight: 'none', margin: 0, clipPath: 'none', boxShadow: 'none', overflow: 'visible', transform: 'none' });
        return copy;
    }

    /** Two corners of that paper, from `y` down, to lie under it: made small, a hair of the sky shows where the torn edge's pieces meet, and these, a little larger, meet further in. */
    function corners(copy, y) {
        const across = TORN + 22;
        const box = (x) => `M${x} ${y}h${across}v${across}h${-across}z`;
        return Object.assign(copy.style, { borderImageSlice: '84 fill', borderImageWidth: '42px', clipPath: `path('${box(-TORN)}${box(size.w - 22)}')` }), copy; // 72 and 36px on the card (input.css, `.fly-sheet`)
    }

    function measure() {
        const was = [wrap, told, says].map((el) => el.style.transform);
        [wrap, told, says].forEach((el) => (el.style.transform = 'none'));
        card.style.overflowY = '';
        const sees = wrap.parentElement.getBoundingClientRect();
        const at = wrap.getBoundingClientRect();
        // The count made large counts as more to scroll: with a scrollbar that takes room (a computer's), the rows were laid out narrower until the card opened, and it jumped.
        const scrolls = card.scrollHeight > card.clientHeight + 1;
        const own = card.getBoundingClientRect(); // to the part of a pixel, so the torn foot lies exactly on the card
        paints = [...wrap.querySelectorAll('[data-paint]')];
        const cups = paints.map((paint) => paint.getBoundingClientRect()).map((r) => ({ x: r.left + r.width / 2 - sees.left, y: r.top + r.height * 0.42 - sees.top }));
        const words = document.createRange();
        words.selectNodeContents(says);
        const wide = words.getBoundingClientRect().width;
        const digit = tally.parentElement.getBoundingClientRect().width / String(caught).length;
        // Its own word is under the number, and stays; on one line with it (a phone's side), or in the same words (a shared flight's page), all of it moves.
        const [rows, under] = [says.getBoundingClientRect(), told.querySelector('dt')?.getBoundingClientRect()];
        const apart = says !== told && !(under && under.top < rows.bottom - 4 && under.bottom > rows.top + 4);
        [wrap, told, says].forEach((el, i) => (el.style.transform = was[i]));
        set(card, { overflowY: scrolls ? 'scroll' : 'hidden' });

        const [w, h] = [own.width, own.height];
        const line = { x: told.offsetLeft, y: told.offsetTop, w: told.offsetWidth, h: told.offsetHeight - (best ? best.offsetHeight + 5 : 0) };
        const much = Math.min(READ / parseFloat(getComputedStyle(tally).fontSize), (w - 40) / wide);
        const head = parseFloat(getComputedStyle(card).paddingTop); // where the words begin, under the stars
        const atFoot = foot();
        const sheet = Math.min(h, Math.round(head + line.h * much + 20)); // how tall the small sheet is, in the card's own px
        const top = own.top - sees.top;
        if (kept?.wide !== innerWidth) kept = { top, wide: innerWidth }; // turned: from where it is now
        size = { low: low(card), w, h, left: own.left - at.left, top: own.top - at.top, x: own.left - sees.left + w / 2, y: top, line, much, head, sheet, digit, apart, cups, width: sees.width, height: sees.height, little: atFoot ? SMALLER : SMALL, waits: atFoot ? { x: sees.width / 2, y: sees.height - 22 - sheet * SMALLER } : { x: own.left - sees.left + w / 2, y: kept.top } };
        build();
    }

    function build() {
        parts?.rig.remove();
        parts?.under.remove();
        const { w, h, left, top, sheet } = size;
        const small = div({ left: 0, top: 0, width: px(w), height: px(sheet), boxShadow: '0 12px 24px rgb(20 14 30 / 0.45)' });
        const whole = div({ inset: 0, boxShadow: '0 14px 26px rgb(30 18 14 / 0.36)', opacity: 0 });
        const edge = div({ left: px(-TORN), top: px(h + TORN - EDGE), width: px(w + 2 * TORN), height: px(EDGE), overflow: 'hidden' }, corners(blank(h + TORN - EDGE), h - 22), blank(h + TORN - EDGE));
        const ink = div({ left: px(-2), top: px(h - 78), width: px(w + 4), height: px(80), opacity: 0, background: 'linear-gradient(to top, var(--fly-white) 35%, rgb(from var(--fly-white) r g b / 0))' }); // no word is cut by the edge: it comes up out of the paper
        const heads = corners(blank(0), -TORN);
        heads.style.left = 0;
        const box = { left: px(left), top: px(top), width: px(w), height: px(h), pointerEvents: 'none' };
        const [rig, under] = [div({ ...box, zIndex: 1 }, ink, edge), div({ ...box, zIndex: -1 }, whole, small, heads)];
        rig.inert = true;
        [rig, under].forEach((el) => el.setAttribute('aria-hidden', 'true'));
        parts = { rig, under, edge, ink, small, whole };
        wrap.append(rig, under);
    }

    /** The rings' gold on its way down to the stars, wherever the small sheet has them (`seen`), and how full they are of it. */
    function pour(seconds, seen) {
        for (const drop of drops) {
            const k = (seconds - drop.at) / FALLS;
            const falls = k >= 0 && k < 1 && !!paints.length;
            if (falls) {
                drop.from ??= opened(drop.ring) ?? { x: 0.6, y: 0.2 };
                const { x, y, size: much, alpha } = fallen(k, { x: drop.from.x * size.width, y: drop.from.y * size.height }, seen(size.cups[cupOf(drop, caught, paints.length)]), drop.bend);
                Object.assign(drop.el.style, { transform: `translate(${px(x)}, ${px(y)}) scale(${much})`, opacity: alpha });
            } else if (drop.seen) drop.el.style.opacity = 0;
            drop.seen = falls;
        }
        filledAt(gold, seconds, paints.length).forEach((level, i) => {
            const clipPath = level === 1 ? 'none' : `polygon(${wetEdge(level, seconds, i).map(([x, y]) => `${(100 * x).toFixed(1)}% ${(100 * y).toFixed(1)}%`).join(',')},100% 100%,0 100%)`;
            if (paints[i].style.clipPath !== clipPath) set(paints[i], { clipPath });
        });
    }

    let over = false;
    function show(seconds) {
        const t = openedAt === null ? 0 : (performance.now() - openedAt) / 1000;
        const { w, h, left, top, x, y, line, much, head, sheet, digit, apart, little, waits } = size;
        const count = countAt(steps, Math.max(seconds, first));
        const { size: press, warm } = pressed(count);
        if (tally.textContent !== String(count.n)) tally.textContent = count.n;
        set(tally, { transform: `scale(${press})`, color: warm ? `color-mix(in srgb, ${RED} ${Math.round(100 * warm)}%, currentcolor)` : '' });

        const { down, glides, words, whole } = drawnDown(t);
        const foot = mix(sheet, h, down); // how far down the sheet's box is
        set(card, { clipPath: `inset(${px(-TORN)} ${px(-TORN)} ${px(h - foot - TORN + EDGE - 4)} ${px(-TORN)})` });
        parts.edge.style.transform = parts.ink.style.transform = `translateY(${px(foot - h)})`;
        parts.ink.style.opacity = Math.min(part(t, 0.1, 0.3), 1 - part(t, 0.85, 1.05));
        parts.small.style.opacity = 1 - part(t, 0, 0.25);
        parts.whole.style.opacity = part(t, 0.75, 1);
        const from = [w / 2 - line.x - line.w / 2, head + (line.h * much) / 2 - line.y - line.h / 2];
        const empty = (emptyAt(steps, Math.max(seconds, first)) * digit) / 2; // what's seen of the words is in the middle
        const large = mix(much, 1, glides);
        set(told, { transformOrigin: `50% ${px(line.h / 2)}`, transform: `translate(${px(from[0] * (1 - glides) - (apart ? 0 : empty * large))}, ${px(from[1] * (1 - glides))}) scale(${large})` });
        if (apart) set(says, { transform: empty ? `translateX(${px(-empty)})` : 'none' });
        late.forEach((el) => set(el, { opacity: words }));
        if (best) set(best, { opacity: part(t, 0.6, 0.9) });

        const comes = lands(part(seconds, first - COMES, first - COMES + 2 * FADES));
        const scale = mix(little, 1, down);
        const [dx, dy] = [(waits.x - x) * (1 - down), (waits.y - y) * (1 - down) + size.low * down + 10 * (1 - comes)];
        set(wrap, { transformOrigin: `${px(left + w / 2)} ${px(top)}`, transform: `translate(${px(dx)}, ${px(dy)}) scale(${scale})`, opacity: comes });
        pour(seconds, (cup) => ({ x: x + dx + (cup.x - x) * scale, y: y + dy + (cup.y - y) * scale }));
        if (openedAt !== null && whole && seconds > steps.at(-1).at + DRIES * 0.5) off(true);
    }
    /** With the picture gone there's nothing more to count: all of it is said. */
    const now = () => since() ?? opensAt(caught - 1, caught) + 9;

    const sized = new ResizeObserver(() => {
        if (over || (Math.abs(card.offsetHeight - size.h) <= 0.6 && Math.abs(card.offsetWidth - size.w) <= 0.6 && kept.wide === innerWidth && Math.abs(wrap.parentElement.clientHeight - size.height) <= 1)) return;
        measure();
        show(now());
    });
    let raf = requestAnimationFrame(function frame() {
        raf = requestAnimationFrame(frame);
        if (!wrap.isConnected) return off();
        show(now());
    });
    function off(ended = false) {
        if (over) return;
        over = true;
        cancelAnimationFrame(raf);
        sized.disconnect();
        sky.remove();
        const { rig, under } = parts;
        const gone = () => [rig, under].forEach((el) => el.remove());
        if (ended) requestAnimationFrame(() => requestAnimationFrame(gone)); // the card is whole under them before they go, so nothing is seen to be drawn
        else gone();
        for (const el of touched) for (const key of ['transform', 'transformOrigin', 'clipPath', 'opacity', 'color', 'overflowY']) el.style[key] = '';
        tally.textContent = caught;
        if (ended) done?.();
    }

    measure();
    [card, wrap.parentElement].forEach((el) => sized.observe(el));
    show(since() ?? 0);
    return {
        open(then) {
            done = then;
            measure();
            openedAt = performance.now();
            show(now());
        },
        off: () => off(),
    };
}

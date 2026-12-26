// Fly the Song's card on a public page (server/resources/views/site/_fly-pitch.blade.php): the first line of Twinkle flown by
// itself over a painting of the game's own land, in the game's own view from behind the plane, and the card's two counts. The card
// works without this: the painting, the words at their notes' heights and a link.
// - A red line comes from a mic and grows with the singing, up and down through the words, each as high as its note, and reaches the
//   plane with the last. The plane is always level with the line's end. For each word a ring comes from far over the water, violet, at
//   most two at a time, and turns gold as the plane goes through.
// - It's drawn on a canvas over the one painting, only once the page has finished its own work, and only while enough of it is in
//   view and the tab is looked at. It goes round TURNS times and rests on its last frame; its pause button stops it for good.
// - It never disturbs what the visitor came for: while a player on the page sounds it holds still, and once the page's tool has been
//   used it rests for good. With less motion, saved data or a slow connection there's one finished picture and nothing moves.
// - It makes no sound and never asks for the mic.
// Tested in tests/fly-pitch.test.js.
import { countAnon } from './count.js';

export const TURNS = 3;

/** Twinkle's first line, in semitones over its first note: a ring for each word, as the game joins them. */
export const LINE = [0, 7, 9, 7];

// The times of one flight, in seconds: before the first word, from word to word, and after the last until it begins again.
export const IN = 1.7;
export const WORD = 1.15;
const REST = 2.6;
export const WHOLE = IN + WORD * 3 + REST;
/** The frame it rests on: through the last ring, every word sung. */
export const STILL = IN + WORD * 3 + 0.34;

// A player's own marks, which are empty: the page's words for them (data-loading="Loading..") aren't one.
const SOUNDING = '[data-playing=""], [data-loading=""], [data-state="playing"], [data-state="starting"]';
const PAPER = '#fbf4e6';
const EDGE = '#4a1f1a';
const TIP = '#e2432f';
const RED = '#cf3a22';
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/** Whether this visitor's browser should get the movement at all. */
export function wantsMotion({ reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, connection = navigator.connection } = {}) {
    return !reduced && !connection?.saveData && !/2g/.test(connection?.effectiveType ?? '');
}

/** The two paintings (css/fly-pitch.css shows them, cut to fit): their size, where the cut holds them, and the houses and boats in them. */
const PAINTINGS = {
    wide: { size: [1600, 655], hold: 0.42, things: [[0, 440, 675, 522], [582, 526, 622, 618], [720, 438, 748, 478], [820, 478, 858, 528], [872, 400, 962, 498], [1000, 525, 1052, 618]] },
    tall: { size: [780, 825], hold: 0.3, things: [[0, 575, 250, 700], [300, 565, 335, 612], [410, 615, 455, 670], [472, 535, 565, 640]] },
};

/** The free place for a disc of `r` nearest to (`x`, `y`) on the painting as it's shown at `w` by `h`: on no house and no boat. */
export function clear(x, y, r, w, h, { size: [pw, ph], hold, things }, left = 0, turned = false) {
    const scale = Math.max(w / pw, h / ph);
    const [dx, dy] = [(w - pw * scale) / 2, (h - ph * scale) * hold];
    const boxes = things.map(([a, b, c, d]) => [...(turned ? [pw - c, pw - a] : [a, c]), b, d]).map(([a, c, b, d]) => [a * scale + dx, b * scale + dy, c * scale + dx, d * scale + dy]);
    const free = (px, py) => px >= left + r + 8 && py <= h - r - 24 && boxes.every(([a, b, c, d]) => Math.hypot(px - clamp(px, a, c), py - clamp(py, b, d)) > r + 3);
    for (let far = 0; far < 160; far += 4) for (let i = 0; i < 16; i++) {
        const [px, py] = [x + Math.cos(i * Math.PI / 8) * far, y + Math.sin(i * Math.PI / 8) * far];
        if (free(px, py)) return [px, py];
    }
    return [x, y];
}

/** How far a ring opens as it goes: the room kept clear round the plane is as wide. */
const OPEN = 1.5;

/** The smallest ring worth flying through: with less room than that beside the words there is no flight, only the painting. */
const LEAST = 12;

/**
 * Where everything stands on a painting `w` by `h`, `left` of it under the paper slip: the mic, the plane, and a place for each word,
 * whose slips are `wide` each. On a phone the words stand as close as their heights let them, so the plane and its ring have the rest.
 * Null where they'd leave it too little: a window under about 250 px (a page zoomed far in, or the 1 px a browser shrinks it to while it
 * takes a picture of the whole page). `tall` says which painting is shown, `turned` that it's shown the other way round (site/_fly-pitch).
 */
export function layout(w, h, left = 0, wide = [82, 82, 54, 46], { tall = w < 768, turned = false } = {}) {
    const room = w - left;
    const small = room < 560;
    const [low, high] = small ? [0.59, 0.27] : [0.62, 0.25];
    const y = (semi) => h * mix(low, high, semi / 9);
    const disc = small ? (room < 360 ? 15 : 18) : 26;
    const painting = PAINTINGS[tall ? 'tall' : 'wide'];
    if (!small) {
        const ring = Math.min(clamp(room * 0.092, 56, 88), (y(9) - 6) / OPEN);
        if (ring < LEAST) return null;
        return {
            w, h, small, disc, ring, x: left + room * 0.7, heights: LINE.map(y), plane: ring * 0.8, line: 8.5,
            words: [0.16, 0.28, 0.4, 0.492].map((at, i) => [left + room * at, y(LINE[i])]),
            mic: clear(left + Math.max(48, room * 0.065), h * 0.78, disc, w, h, painting, left, turned), far: left + room * 0.61,
        };
    }
    const spots = [];
    let edge = left + 6 + 2 * disc + 5; // where the next word may begin
    wide.forEach((it, i) => {
        spots.push([edge + it / 2, y(LINE[i])]);
        edge = i === 0 ? edge + it / 2 + 8 : edge + it - (i === 1 ? 17 : 8);
    });
    const from = spots[3][0] + wide[3] / 2 + 5;
    const ring = Math.min(46, (w - 8 - from) / 2 / OPEN, (y(9) - 4) / OPEN);
    if (ring < LEAST) return null;
    const x = Math.min((from + w - 8) / 2, w - 26 - ring);
    return { w, h, small, disc, ring, x, heights: LINE.map(y), plane: ring * 0.86, line: 5.5, words: spots, mic: clear(left + 6 + disc, h * 0.64, disc, w, h, painting, left - 4, turned), far: mix(from, x, 0.45) };
}

/** The plane's height at `t`: up to each word's note by its time, holding it there. */
export function height(t, l) {
    const s = (t - IN) / WORD;
    if (s < 0) return mix(l.h * 0.66, l.heights[0], ease((t - 0.2) / (IN - 0.7)));
    const i = Math.min(3, Math.floor(s));
    if (i === 3) return mix(l.heights[3], l.h * 0.66, ease((after(t) - 1.45) / 1.1)); // and down again, to where it begins
    return mix(l.heights[i], l.heights[i + 1], ease((s - i - 0.3) / 0.62));
}

/** After the last word, in seconds. */
const after = (t) => t - IN - WORD * 3;

/** How far along the words the song is at `t`. */
function along(t, l) {
    const s = (t - IN) / WORD;
    if (s < 0) return mix(l.mic[0], l.words[0][0], clamp(t / IN));
    const i = Math.min(3, Math.floor(s));
    return i === 3 ? l.words[3][0] : mix(l.words[i][0], l.words[i + 1][0], s - i);
}

function poly(g, points, fill, stroke = null, width = 1) {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}

/** The game's plane from behind, as the player sees it: `r` half its width, `up` how much it climbs (-1 to 1), `lean` its bank. */
function plane(g, x, y, r, up, lean) {
    const nose = [0.03, -0.78 - 0.3 * up];
    const [left, right, notch] = [[-1, 0.13], [1, 0], [0, 0.2]];
    const on = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
    g.save();
    g.translate(x, y);
    g.rotate(lean);
    g.scale(r, r);
    g.lineJoin = 'round';
    poly(g, [nose, left, notch], PAPER);
    poly(g, [nose, notch, right], '#ece2d2');
    poly(g, [left, on(left, nose, 0.3), on(left, notch, 0.38)], TIP);
    poly(g, [right, on(right, nose, 0.3), on(right, notch, 0.38)], TIP);
    g.strokeStyle = 'rgb(74 31 26 / .5)';
    g.lineWidth = 0.022;
    for (const at of [on(left, notch, 0.52), notch, on(notch, right, 0.48)]) { g.beginPath(); g.moveTo(...nose); g.lineTo(...at); g.stroke(); }
    poly(g, [nose, left, notch, right], null, EDGE, 0.055);
    g.restore();
}

/** A red line of paint through `points`, wide at the mic, near us, and thinner on its way to the plane. */
function ribbon(g, points, width) {
    if (points.length < 3) return;
    const [over, under] = [[], []];
    points.forEach(([x, y], i) => { // its two edges, so that it narrows without a seam
        const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const by = Math.hypot(dx, dy) || 1;
        const half = (width * mix(1.2, 0.62, i / points.length)) / 2;
        over.push([x + (dy / by) * half, y - (dx / by) * half]);
        under.push([x - (dy / by) * half, y + (dx / by) * half]);
    });
    g.lineJoin = g.lineCap = 'round';
    const edge = new Path2D();
    [...over, ...under.reverse()].forEach(([x, y], i) => (i ? edge.lineTo(x, y) : edge.moveTo(x, y)));
    edge.closePath();
    g.strokeStyle = 'rgb(255 249 235 / .55)';
    g.lineWidth = width * 0.6;
    g.stroke(edge);
    g.strokeStyle = '#8e2414';
    g.lineWidth = width * 0.22;
    g.stroke(edge);
    g.fillStyle = RED;
    g.fill(edge);
    g.strokeStyle = 'rgb(255 170 140 / .5)';
    g.lineWidth = width * 0.2;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y - width * 0.12) : g.moveTo(x, y - width * 0.12)));
    g.stroke();
}

/** The same points without their corners, `times` over; both ends stay. */
function smooth(points, times) {
    for (let n = 0; n < times; n++) points = points.map((at, i) => (i === 0 || i === points.length - 1 ? at : [(points[i - 1][0] + 2 * at[0] + points[i + 1][0]) / 4, (points[i - 1][1] + 2 * at[1] + points[i + 1][1]) / 4]));
    return points;
}

/** Light round (`x`, `y`): `stops` of how far out, in rings, its color and how strong. */
function glow(g, x, y, r, stops) {
    const far = stops.at(-1)[0];
    const light = g.createRadialGradient(x, y, 0, x, y, r * far);
    for (const [at, color, strong] of stops) light.addColorStop(at / far, `rgb(${color} / ${strong})`);
    g.fillStyle = light;
    g.beginPath();
    g.arc(x, y, r * far, 0, 7);
    g.fill();
}

/**
 * A painted ring, violet to come, and gold once flown through: the gold is painted round it, never mixed with the violet (that's brown).
 * Each stands on any sky by an edge, pale round the violet and dark round the gold, and by light of its own color: pale light half gone
 * is gray over the dark wood.
 */
function ring(g, brushes, x, y, r, { gold = 0, alpha = 1, turn = 0 } = {}) {
    if (alpha <= 0 || !brushes.every((brush) => brush.complete && brush.naturalWidth)) return;
    const paint = (brush, edge, wide) => {
        g.save();
        g.globalAlpha = alpha;
        g.strokeStyle = edge;
        g.lineWidth = Math.max(1.2, r * wide);
        for (const at of [0.7, 0.9]) { g.beginPath(); g.arc(x, y, r * at, 0, 7); g.stroke(); }
        g.translate(x, y);
        g.rotate(turn);
        g.drawImage(brush, -r, -r, 2 * r, 2 * r);
        g.restore();
    };
    g.globalAlpha = alpha * (1 - gold);
    glow(g, x, y, r, [[0.6, '150 126 238', 0], [0.8, '150 126 238', 0.6], [1.3, '150 126 238', 0]]);
    g.globalAlpha = alpha * gold;
    glow(g, x, y, r, [[0, '255 243 204', 0.93], [0.6, '255 234 176', 0.92], [0.75, '255 212 116', 0.75], [1.3, '255 200 90', 0]]);
    g.globalAlpha = 1;
    if (gold < 1) paint(brushes[0], '#fffaf0', 0.075);
    if (gold <= 0) return;
    g.save();
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, r * 1.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * gold);
    g.closePath();
    g.clip();
    paint(brushes[1], '#8a4a10', 0.035);
    g.restore();
}

/** Flecks of gold paint off a ring just flown through; `age` 0 to 1. */
function flecks(g, x, y, r, age, seed) {
    if (age <= 0 || age >= 1) return;
    for (let i = 0; i < 16; i++) {
        const a = i * 2.4 + seed;
        const far = r * (1 + (0.12 + ((i * 37) % 10) / 26) * ease(age * 1.3));
        g.globalAlpha = 1 - age;
        g.fillStyle = i % 3 ? '#ffcf4d' : '#fffbe9';
        g.strokeStyle = 'rgb(125 63 10 / .7)';
        g.lineWidth = 1;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * far, y + Math.sin(a) * far + age * age * r * 0.3, r * 0.06, r * 0.04, a, 0, 7);
        g.fill();
        g.stroke();
    }
    g.globalAlpha = 1;
}

/** The mic the red line comes from, on a disc of the game's paper, with sound off it while something is sung. */
function mic(g, [x, y], r, sung) {
    if (sung !== null) for (let i = 0; i < 3; i++) {
        const k = (sung * 1.1 + i / 3) % 1;
        g.strokeStyle = `rgb(255 251 240 / ${0.95 * (1 - k)})`;
        g.lineWidth = r * 0.11;
        g.beginPath();
        g.arc(x, y, r * (1.12 + k * 0.85), -2.3, -0.75);
        g.stroke();
    }
    g.save();
    g.fillStyle = PAPER;
    g.shadowColor = 'rgb(40 20 50 / .4)';
    g.shadowBlur = 10;
    g.shadowOffsetY = 3;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.restore();
    g.strokeStyle = g.fillStyle = '#3a2b28';
    g.lineWidth = r * 0.11;
    g.lineCap = 'round';
    g.beginPath();
    g.roundRect(x - r * 0.2, y - r * 0.56, r * 0.4, r * 0.72, r * 0.2);
    g.fill();
    g.beginPath();
    g.arc(x, y - r * 0.08, r * 0.4, 0.15, Math.PI - 0.15);
    g.moveTo(x, y + r * 0.34);
    g.lineTo(x, y + r * 0.56);
    g.stroke();
}

/** Whether the song has reached its last word, and the line the plane: 0 to 1. */
const joined = (t) => ease(after(t) / 0.32);

/** The red line at `t`: from the mic through the words, as far as the song has got, and with the last of them on to the plane's tail. */
function line(t, l, [tx, ty]) {
    const points = [];
    const over = l.small ? 5 : 8; // it passes just over the words
    for (let q = 0; q <= t; q += 0.04) {
        const x = along(q, l);
        if (points.length && x <= points.at(-1)[0]) continue;
        points.push([x, mix(l.mic[1], height(q, l) - over, ease(q / (IN * 0.62)))]);
    }
    const [ex, ey] = points.at(-1) ?? l.mic;
    const reach = tx - ex;
    const on = (k) => [ex + reach * k, ey + (ty - ey) * ease(k) + Math.sin(Math.PI * clamp((k - 0.6) / 0.4)) * l.plane * 0.5 + Math.sin((ex + reach * k) * 0.03 - t * 3.2) * l.line * 0.35 * Math.sin(Math.PI * k)];
    const end = joined(t);
    for (let k = 0.04; k < end; k += 0.04) points.push(on(k));
    if (end > 0) points.push(on(end));
    return smooth(points, 14);
}

/** The plane's own tail, as in the game: it hangs back until the line reaches it. */
function tail(t, l, [tx, ty], v) {
    const long = l.plane * 1.5 * (after(t) < 1 ? 1 - joined(t) : ease((after(t) - 1.4) / 0.6));
    const points = [];
    for (let k = 1; k >= 0; k -= 0.06) points.push([tx - long * 0.86 * k + Math.sin(t * 3.4 - k * 5) * l.plane * 0.12 * k, ty + long * (0.3 - v * 0.6) * k ** 1.3 + Math.cos(t * 2.8 - k * 4) * l.plane * 0.06 * k]);
    return points;
}

/** One frame: `t` seconds into a flight, on `g`; `sung(i, k)` is told how much of each word has been sung. */
export function draw(g, l, t, brushes, sung = () => {}) {
    const { x } = l;
    const y = height(t, l);
    const v = (height(t + 0.05, l) - height(t - 0.05, l)) / 0.1 / l.h; // down is positive
    const up = clamp(-v * 1.5, -1, 1);
    const lean = clamp(Math.sin(t * 1.4) * 0.05 + v * 0.16, -0.2, 0.2);
    const foot = [x - Math.sin(lean) * l.plane * 0.2, y + l.plane * 0.17];
    // The rings: the one to sing and the one after it, no more, from far off over the water.
    for (let n = 3; n >= 0; n--) {
        const away = (IN + WORD * n - t) / WORD;
        if (away <= 0 || away > 2) continue;
        const near = 1 / (1 + away * 1.25);
        ring(g, brushes, mix(l.far, x, near), mix(l.h * 0.49, l.heights[n], 0.35 + 0.65 * near), l.ring * near, { alpha: clamp((2 - away) / 0.7) * (away > 1 ? 0.75 : 1), turn: n * 1.3 });
    }
    // The one just flown through opens out past us and goes, in gold; the last one stays.
    for (let n = 0; n < 4; n++) {
        const age = (t - IN - WORD * n) / 0.8;
        if (age < 0 || (age >= 1 && n < 3)) continue;
        const over = n === 3 ? ease(clamp((t - STILL - 0.9) / 0.7)) : ease(age);
        ring(g, brushes, x, l.heights[n], l.ring * (n === 3 ? 1.04 + over * (OPEN - 1.04) : 1 + age * (OPEN - 1)), { gold: clamp(age / 0.2), alpha: n === 3 ? 1 - over : 1 - ease((age - 0.6) / 0.4), turn: n * 1.3 });
        flecks(g, x, l.heights[n], l.ring, age, n);
    }
    if (joined(t) < 0.9 || after(t) > 1.45) ribbon(g, tail(t, l, foot, v), l.line * 0.8);
    const whole = line(t, l, foot);
    const sofar = whole.slice(Math.floor(whole.length * ease((after(t) - 1.05) / 1))); // the last of it follows the plane out
    ribbon(g, sofar, l.line);
    if (joined(t) === 0 && sofar.length) { // where the voice is now
        g.fillStyle = '#fffaf0';
        g.strokeStyle = RED;
        g.lineWidth = l.line * 0.5;
        g.beginPath();
        g.arc(...sofar.at(-1), l.line * 0.75, 0, 7);
        g.fill();
        g.stroke();
    }
    mic(g, l.mic, l.disc, t > IN - 0.5 && t < STILL + 0.8 ? t : null);
    plane(g, x, y + Math.sin(t * 2.1) * 2, l.plane, up, lean);
    LINE.forEach((_, i) => {
        const since = t - IN - WORD * i;
        sung(i, since < 0 || since > (i < 3 ? WORD : 1.5) ? 0 : clamp(since / 0.24));
    });
}

/** Runs `fn` once the page has loaded and has a moment. */
function afterPage(fn) {
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 600));
    if (document.readyState === 'complete') idle();
    else addEventListener('load', idle, { once: true });
}

/**
 * The flight on `card`: its first frame is drawn once it's nearly in view, and it moves while it's in view, in a tab that's looked at, with
 * nothing on the page sounding. Returns { rest(), get time(), get moving() }; rest() is for good.
 */
export function flight(card, { turns = TURNS, moves = wantsMotion() } = {}) {
    const pic = card.querySelector('[data-fly-pitch-pic]');
    const canvas = card.querySelector('[data-fly-pitch-canvas]');
    const slip = card.querySelector('[data-fly-pitch-slip]');
    const words = [...card.querySelectorAll('[data-fly-pitch-word]')];
    const pause = card.querySelector('[data-fly-pitch-pause]');
    const g = canvas.getContext('2d');
    const brushes = [];
    const END = WHOLE * (turns - 1) + STILL;
    let place = null;
    let time = moves ? 0 : END;
    let [raf, last, seen, over] = [0, 0, false, !moves];

    function size() {
        // The ticket's postcard leans, so it's measured as it lies, and its words are never on it.
        const ticket = card.classList.contains('fly-pitch-ticket');
        const [box, by] = [ticket ? { width: pic.clientWidth, height: pic.clientHeight } : pic.getBoundingClientRect(), slip.getBoundingClientRect()];
        if (!box.width) return;
        const ratio = Math.min(2, devicePixelRatio || 1);
        const beside = !ticket && by.top < box.bottom - 60 && by.bottom <= box.bottom; // the slip lies on the painting; on a narrow screen it's under it
        place = layout(box.width, box.height, beside ? by.right - box.left : 0, words.map((word) => word.offsetWidth), { tall: matchMedia('(max-width: 767px)').matches, turned: card.classList.contains('fly-pitch-turned') });
        [canvas.width, canvas.height] = [Math.round(box.width * ratio), Math.round(box.height * ratio)];
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        if (!place) { delete card.dataset.drawn; return; } // no room: the painting alone, without its words (css/fly-pitch.css)
        words.forEach((word, i) => { word.style.left = `${place.words[i][0].toFixed(1)}px`; word.style.top = `${place.words[i][1].toFixed(1)}px`; });
        paint();
        again(); // on it goes, if it had stopped for want of room
    }

    function paint() {
        if (!place) return;
        g.clearRect(0, 0, place.w, place.h);
        draw(g, place, time >= END ? STILL : time % WHOLE, brushes, (i, k) => words[i].style.setProperty('--sung', k.toFixed(2)));
        card.dataset.drawn = '';
    }

    const may = () => place && seen && !over && !document.hidden;
    function frame(now) {
        raf = 0;
        if (!may()) return;
        if (document.querySelector(SOUNDING)) { last = 0; return; }
        if (last) time += Math.min(0.05, (now - last) / 1000);
        last = now;
        paint();
        if (time >= END) rest();
        else go();
    }
    function go() {
        if (!raf && may()) { if (pause) pause.hidden = false; raf = requestAnimationFrame(frame); }
    }
    function again() { last = 0; go(); }

    const near = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        card.dataset.near = ''; // its lettering, its torn edge and the button's ring come now, not with the page (css/fly-pitch.css)
        for (const name of ['pitch-ring', 'pitch-ring-gold']) {
            const image = new Image();
            image.addEventListener('load', paint);
            image.src = `/icons/fly/${name}.webp`;
            brushes.push(image);
        }
        new ResizeObserver(size).observe(pic);
        document.fonts?.ready.then(size); // the words are as wide as their own letters
        if (!moves) return;
        view.observe(pic);
        sound.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-playing', 'data-loading', 'data-state'] });
        document.addEventListener('visibilitychange', again);
    }, { rootMargin: '600px 0px' });
    const view = new IntersectionObserver((entries) => { seen = entries.at(-1).intersectionRatio >= 0.45; again(); }, { threshold: [0, 0.45] });
    const sound = new MutationObserver(again); // a player that starts or stops anywhere on the page

    function rest() {
        over = true;
        cancelAnimationFrame(raf);
        raf = 0;
        if (pause) pause.hidden = true;
        for (const observer of [view, sound]) observer.disconnect();
        document.removeEventListener('visibilitychange', again);
    }

    pause?.addEventListener('click', rest);
    afterPage(() => near.observe(pic));
    return { rest: () => { rest(); time = END; paint(); }, get time() { return time; }, get moving() { return raf !== 0; } };
}

/** `used`: the page's tool has been used already (fly-pitch-soon.js), so it rests from the start. */
export function flyPitch(card, { used = false } = {}) {
    const family = card.dataset.flyPitch;
    const seen = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        countAnon(`fly_pitch_shown:${family}`);
    }, { threshold: 0.5 });
    seen.observe(card.querySelector('[data-fly-pitch-pic]'));
    card.querySelector('[data-fly-pitch-go]').addEventListener('click', () => countAnon(`fly_pitch_tap:${family}`));

    const flown = flight(card);
    if (used) flown.rest();
    const tool = document.querySelector('[data-tool]');
    if (tool) for (const kind of ['pointerdown', 'keydown']) tool.addEventListener(kind, () => flown.rest(), { once: true, capture: true });
    return flown;
}

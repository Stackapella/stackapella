// The paper stars of a flight of Fly the Song: how many it won, and how they're cut and painted (docs/kite-game-plan.md, "The stars"). For the end card
// (components/flight-stars.js), a shared flight's page (public/flight-page.js) and a saved video (flight-film-paper.js); nothing here needs the app's words.

import { PAPER } from './flight-paper.js';

const [TWO, THREE] = [0.5, 0.9]; // of the rings, with what the voice adds
const ADDS = { tune: 0.15, held: 0.05 }; // the most each adds
const IN_TUNE = [0.5, 0.9]; // of what was sung: where it begins to add, and adds all it can
const HELD = [1, 3]; // seconds, the same
const between = ([from, to], x) => Math.min(1, Math.max(0, ((x ?? 0) - from) / (to - from)));
const [GOLD, LIGHT, DEEP, EDGE] = ['#f2ae2b', '#ffd873', '#d9771f', '#a8511b'];

/** One star for flying it, two for half of it, three for nearly all: `stars` of `rings` caught, `tune` 0 to 1 or null, `longest` in seconds. */
export function starsFor({ stars, rings, tune = null, longest = 0 }) {
    if (!rings) return 0;
    const share = stars / rings;
    if (share >= 1) return 3;
    const all = share + ADDS.tune * between(IN_TUNE, tune) + ADDS.held * between(HELD, longest);
    return stars && all >= THREE - 1e-9 ? 3 : stars && all >= TWO - 1e-9 ? 2 : 1;
}

/** A small generator, so a star is the same every time. */
export function dice(seed) {
    let at = seed * 7919 + 13;
    return () => ((at = (Math.imul(at, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}

/** A star's outline round the middle, `r` px to its points: corners rounded, edges a little uneven, as cut with scissors. `rough` more, for a wet edge. */
function outline(r, random, rough = 0) {
    const corner = Array.from({ length: 10 }, (_, i) => {
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        const far = r * (i % 2 ? 0.53 : 1) * (1 + (random() - 0.5) * (0.03 + rough));
        return [far * Math.cos(angle), far * Math.sin(angle)];
    });
    const path = new Path2D();
    const along = ([ax, ay], [bx, by], k) => [ax + (bx - ax) * k, ay + (by - ay) * k];
    corner.forEach((point, i) => {
        const before = corner[(i + 9) % 10];
        const after = corner[(i + 1) % 10];
        const round = i % 2 ? 0.12 : 0.2;
        const from = along(point, before, round);
        path[i ? 'lineTo' : 'moveTo'](...from);
        path.quadraticCurveTo(...point, ...along(point, after, round));
    });
    path.closePath();
    return path;
}

export const sheet = (size) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const g = canvas.getContext('2d');
    g.translate(size / 2, size / 2);
    return [canvas, g];
};

/** The paper star, `size` px across with its shadow. */
export function paperStar(size, seed = 1) {
    const [canvas, g] = sheet(size);
    const path = outline(size * 0.41, dice(seed));
    g.fillStyle = PAPER;
    for (const [drop, blur] of [[0.03, 0.07], [0.01, 0.015]]) {
        Object.assign(g, { shadowColor: 'rgba(50, 30, 40, 0.3)', shadowOffsetY: size * drop, shadowBlur: size * blur });
        g.fill(path);
    }
    g.shadowColor = 'transparent';
    Object.assign(g, { strokeStyle: 'rgba(150, 110, 70, 0.4)', lineWidth: size * 0.01 });
    g.stroke(path);
    return canvas;
}

/** Its paint: gold laid wet in many thin washes, pooled dark at its edge, a bloom of light where the brush was fullest, and grain in the paper. */
export function starPaint(size, seed = 1) {
    const [canvas, g] = sheet(size);
    const random = dice(seed + 40);
    const r = size * 0.33; // the paper left round it is the star's rim
    const inside = outline(r, dice(seed), 0.02);
    g.save();
    g.clip(inside);
    const base = g.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.05, 0, 0, r * 1.05);
    base.addColorStop(0, LIGHT);
    base.addColorStop(0.55, GOLD);
    base.addColorStop(1, DEEP);
    g.fillStyle = base;
    g.fillRect(-r, -r, 2 * r, 2 * r);
    for (let i = 0; i < 26; i++) {
        const [x, y] = [(random() - 0.5) * r * 1.7, (random() - 0.5) * r * 1.7];
        const wide = r * (0.18 + 0.5 * random());
        const wash = g.createRadialGradient(x, y, wide * 0.55, x, y, wide);
        const color = [LIGHT, DEEP, GOLD, LIGHT][i % 4];
        wash.addColorStop(0, `${color}26`);
        wash.addColorStop(0.86, `${color}40`); // a wash dries darker at its rim
        wash.addColorStop(1, `${color}00`);
        g.fillStyle = wash;
        g.fillRect(-r, -r, 2 * r, 2 * r);
    }
    for (const [width, alpha] of [[0.3, '1c'], [0.17, '30'], [0.07, '66']]) {
        Object.assign(g, { strokeStyle: `${EDGE}${alpha}`, lineWidth: r * width });
        g.stroke(outline(r, dice(seed), 0.02));
    }
    for (let i = 0; i < 260; i++) {
        g.fillStyle = random() > 0.5 ? 'rgba(255, 246, 214, 0.2)' : 'rgba(150, 74, 20, 0.13)';
        g.beginPath();
        g.arc((random() - 0.5) * 2 * r, (random() - 0.5) * 2 * r, size * (0.003 + 0.007 * random()), 0, 7);
        g.fill();
    }
    g.restore();
    return canvas;
}

/** The drops that leave the brush as it comes down. */
export function starDrops(size, seed = 1) {
    const [canvas, g] = sheet(size);
    const random = dice(seed + 90);
    for (let i = 0; i < 13; i++) {
        const angle = (Math.PI * 2 * (i + 0.6 * random())) / 13;
        const far = size * (0.33 + 0.14 * random());
        g.fillStyle = [GOLD, LIGHT, DEEP][i % 3];
        g.globalAlpha = 0.9;
        g.beginPath();
        g.ellipse(far * Math.cos(angle), far * Math.sin(angle), size * (0.012 + 0.016 * random()), size * 0.011, angle, 0, 7);
        g.fill();
    }
    return canvas;
}

export const TURNS = [-10, 0, 9]; // degrees: laid down by hand
/** How wide star `i` is, px: the middle one larger. */
export const starWide = (size, i) => Math.round(size * (i === 1 ? 1.5 : 1));
/** `canvas` over the whole of `host`. */
export function laidOn(host, canvas) {
    Object.assign(canvas.style, { position: 'absolute', inset: 0, width: '100%', height: '100%' });
    host.append(canvas);
    return canvas;
}

/** The row of three on a page without the app, `won` of them painted: how large they are and where they stand is the page's own (css/flight.css, `.fs-three`). */
export function starRow(won, across = 260) {
    const row = Object.assign(document.createElement('div'), { className: 'fs-three' });
    row.setAttribute('aria-hidden', 'true'); // the line under them says it
    row.dataset.flightStars = won;
    TURNS.forEach((turn, i) => {
        const star = row.appendChild(document.createElement('span'));
        star.style.rotate = `${turn}deg`;
        laidOn(star, paperStar(across, i + 1));
        if (i < won) laidOn(star, starPaint(across, i + 1)).dataset.paint = i;
    });
    return row;
}

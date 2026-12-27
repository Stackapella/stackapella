// The end's one paper (flight-one-paper.js) as a saved video draws it, on a canvas: the small sheet with its paper stars and the rings counted under them, each
// ring's gold falling into the stars as it opens, and then the sheet drawn down with the song's name on it. By the same times, and nothing in it that isn't the picture's own clock.

import { COMES, countAt, countSteps, emptyAt, FADES, pressed, readAt, roundNumber } from './flight-count.js';
import { clamp, cupOf, drawnDown, fallen, FALLS, filledAt, goldOf, lands, mix, part, SMALL, wetEdge } from './flight-one-paper.js';
import { numberOn, paperOn, RED, sayOn, titleOn, wideOf } from './flight-paper.js';
import { paperStar, starPaint, starWide, TURNS } from './flight-star.js';
import { opensAt } from './flight-victory.js';

const STAR = 124; // px of the video: the two smaller ones
const APART = 14;
const INSIDE = 62; // how far down the sheet the stars reach
const MUCH = 1.85; // the counting number, against its size on the whole sheet, and never so large that its words pass the paper's sides
const BESIDE = 42; // px of paper left at each side of them
const EDGE = 60; // the sheet's torn foot, moved down with it
const ROOM = 40; // round the sheet, for its shadow
const DROP = 118; // px across: a ring's gold

/** Where it lies in a video, `{ x, top, scale, width }` in px of one 1080 across its short side: at the left and small, so the house with its lit windows is seen beside it; and over what an app writes along an upright video's foot. `width`: the most it may be wide, before `scale`. */
export const PLACE = { tall: { x: 340, top: 1290, scale: 0.7, width: 860 }, wide: { x: 370, top: 660, scale: 0.72, width: 860 } };
export const SHEET_GOES = 6.9; // seconds after the song's end, so the end of the night is seen whole

const board = (width, height) => Object.assign(document.createElement('canvas'), { width: Math.ceil(width), height: Math.ceil(height) });

function goldDrop() {
    const canvas = board(DROP, DROP);
    const g = canvas.getContext('2d');
    const shine = g.createRadialGradient(DROP / 2, DROP / 2, 0, DROP / 2, DROP / 2, DROP / 2);
    for (const [at, color] of [[0.3, '255, 214, 120, 0.28'], [0.46, '255, 240, 190, 0.95'], [0.56, '255, 205, 100, 0.75'], [0.72, '255, 190, 80, 0.25'], [1, '255, 190, 80, 0']]) shine.addColorStop(at, `rgba(${color})`);
    g.fillStyle = shine;
    g.fillRect(0, 0, DROP, DROP);
    return canvas;
}

/**
 * `said(n)` the words with the number in them (null: there were no rings to catch), `caught` of them, `won` stars, `title` the song, `width` the most it may be wide.
 * `draw(g, { x, top, seconds, opened, sees, alpha })`: its middle at `x` and the sheet's top edge at `top`, `seconds` after the song's end; `opened(i)`, where ring i
 * opens in the picture (0 to 1), and `sees`, how large that is, `{ width, height }`. `height`: the whole sheet's.
 */
export function filmPaper({ said, caught, won, title, width }) {
    const steps = countSteps(caught);
    const gold = goldOf(caught);
    const first = steps[0]?.at ?? opensAt(0, 1);
    const opens = caught ? readAt(caught) : -Infinity; // none caught: the whole sheet at once, and no show
    const words = said && roundNumber(said, caught);
    const stars = won ? TURNS.map((turn, i) => ({ turn, wide: starWide(STAR, i), paper: paperStar(starWide(STAR, i), i + 1), paint: i < won ? starPaint(starWide(STAR, i), i + 1) : null })) : [];
    const across = stars.reduce((sum, star) => sum + star.wide, 0) + 2 * APART;
    let left = -across / 2;
    for (const [i, star] of stars.entries()) {
        Object.assign(star, { x: left + star.wide / 2, y: INSIDE - star.wide / 2 - (i === 1 ? STAR * 0.12 : 0) }); // from the middle of the sheet's top edge
        left += star.wide + APART;
    }

    // The sheet, its title, and where its line goes, each apart: the paper is drawn down over nothing, and the title comes up on it.
    let shape = null;
    let line = null;
    const written = board(width + 2 * ROOM, 1200);
    const height = titleOn(written.getContext('2d'), {
        title, line: words, x: written.width / 2, top: ROOM, width, head: won ? INSIDE - 18 : 0, least: across + 60,
        lay: (_, at) => (shape = at),
        say: (g, counted, x, y) => (line = { font: g.font, wide: wideOf(g, counted), digit: (wideOf(g, counted) - wideOf(g, { ...counted, most: '' })) / String(caught).length, tall: parseFloat(g.font.match(/([\d.]+)px/)[1]), y: y - ROOM }),
    });
    const paper = board(shape.w + 2 * ROOM, height + 2 * ROOM);
    paperOn(paper.getContext('2d'), { ...shape, x: paper.width / 2, y: ROOM });
    const large = line ? Math.min(MUCH, (shape.w - 2 * BESIDE) / line.wide) : 1;
    const small = Math.min(height, INSIDE + (line?.tall ?? 0) * large + 58);
    const drop = goldDrop();
    const froms = new Map();

    function sheetOn(g, foot) {
        const all = paper.height;
        if (foot >= height) return g.drawImage(paper, -paper.width / 2, -ROOM);
        const cut = ROOM + foot - EDGE;
        g.drawImage(paper, 0, 0, paper.width, cut, -paper.width / 2, -ROOM, paper.width, cut);
        const end = ROOM + height - EDGE;
        g.drawImage(paper, 0, end, paper.width, all - end, -paper.width / 2, cut - ROOM, paper.width, all - end);
    }

    return {
        height, small,
        /** In its own place in a video (PLACE), till it has gone. */
        placed(g, { seconds, opened, sees }) {
            const { x, top, scale } = PLACE[sees.height > sees.width ? 'tall' : 'wide'];
            const px = Math.min(sees.width, sees.height) / 1080;
            const k = scale * px;
            g.save();
            g.scale(k, k);
            this.draw(g, { x: (x * px) / k, top: (top * px) / k, seconds, opened, sees: { width: sees.width / k, height: sees.height / k }, alpha: clamp((SHEET_GOES - seconds) / 0.7) });
            g.restore();
        },
        draw(g, { x, top, seconds, opened = () => null, sees, alpha = 1 }) {
            const comes = lands(part(seconds, first - COMES, first - COMES + 2 * FADES));
            if (!comes || alpha <= 0) return;
            const { down, glides, words: seen } = drawnDown(seconds - opens);
            const foot = mix(small, height, down);
            const scale = mix(SMALL, 1, down);
            const y = top + 20 * (1 - comes);
            g.save();
            g.translate(x, y);
            g.scale(scale, scale);
            g.globalAlpha = alpha * comes;
            sheetOn(g, foot);
            if (seen) {
                g.globalAlpha = alpha * comes * seen;
                g.drawImage(written, -written.width / 2, -ROOM);
            }
            g.globalAlpha = alpha * comes;
            if (words) {
                const count = countAt(steps, Math.max(seconds, first));
                const middle = line.y - line.tall * 0.32;
                const much = mix(large, 1, glides);
                g.save();
                g.translate(0, Math.min(mix((INSIDE + small) / 2, middle, glides), foot - mix((small - INSIDE) / 2, height - middle, glides))); // never ahead of the sheet it's on
                g.scale(much, much);
                Object.assign(g, { font: line.font, fillStyle: RED, textAlign: 'center', textBaseline: 'alphabetic' });
                numberOn(g, sayOn(g, words, (-emptyAt(steps, Math.max(seconds, first)) * line.digit) / 2, line.tall * 0.32), count.n, { ...pressed(count), ink: RED });
                g.restore();
            }
            const levels = filledAt(gold, seconds, won);
            stars.forEach((star, i) => {
                g.save();
                g.translate(star.x, star.y);
                g.rotate((star.turn * Math.PI) / 180);
                const half = star.wide / 2;
                g.drawImage(star.paper, -half, -half);
                const level = caught ? levels[i] : 1;
                if (star.paint && level > 0) {
                    if (level < 1) {
                        g.beginPath();
                        for (const [across, down] of wetEdge(level, seconds, i)) g.lineTo(across * star.wide - half, down * star.wide - half);
                        g.lineTo(half, half);
                        g.lineTo(-half, half);
                        g.clip();
                    }
                    g.drawImage(star.paint, -half, -half);
                }
                g.restore();
            });
            g.restore();
            for (const one of gold) {
                const k = (seconds - one.at) / FALLS;
                if (k < 0 || k >= 1 || !won) continue;
                if (!froms.has(one.ring)) froms.set(one.ring, opened(one.ring) ?? { x: 0.6, y: 0.2 });
                const from = froms.get(one.ring);
                const cup = stars[cupOf(one, caught, won)];
                const at = fallen(k, { x: from.x * sees.width, y: from.y * sees.height }, { x: x + cup.x * scale, y: y + cup.y * scale }, one.bend);
                const wide = DROP * at.size;
                g.globalAlpha = clamp(alpha * at.alpha);
                g.drawImage(drop, at.x - wide / 2, at.y - wide / 2, wide, wide);
            }
            g.globalAlpha = 1;
        },
    };
}

// The card with a flight's words at the picture's foot, drawn as flight-lyrics.js says: on a page (`wordsCard`: singing, watching again, with a
// friend, and a shared flight's own page) and on a canvas (`paintWords`: a flight's video). Nothing here keeps time: each frame says its beat.
//
//   const card = wordsCard(place, course, { still, tall });    `place` an element as wide as the card may be; `tall()` the picture's height, px
//   card.show(beat)      each frame; card.hide(); card.away()
//
//   const sheet = wordsFor(g, course, { width })               on a canvas; `width` px for the words
//   paintWords(g, sheet, beat, { x, top })                     each frame: the card's middle and its top

import { FILM, LOW, lyricLook, lyricSheet, PAGE, strokePath } from './flight-lyrics.js';
import { CARD, flightFaces, INK as WRITTEN, paperOn, SONG, SONG_WEIGHT } from './flight-paper.js';

const INK = { ahead: WRITTEN, next: '#5c4a46', sung: '#6f5c54' }; // still to sing, the row after, and done
const WASH = 'rgba(140, 110, 210, 0.26)'; // the word's place, washed in
const WET = 'rgba(118, 84, 200, 0.46)'; // what's sung of it: the rings' violet, and never over 0.5, or the letters are lost in it
const FOOT = '#43278f'; // the line along its foot: told without color
const SIDES = 16; // px of paper either side of the longest row

/** The reader's own text size, 1 to 1.4. */
const textSize = () => Math.max(1, Math.min(1.4, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1));
/** How much of the picture's foot the card can take, px, with a little air over it. */
export const wordsRoom = (height) => (height < 500 ? 8 + 75 * textSize() : 20 + 101 * textSize());

/** Measures in the words' own face on any 2D canvas. */
function measuring(g) {
    const kept = new Map();
    const wide = (text, size) => {
        const key = `${size} ${text}`;
        if (!kept.has(key)) {
            g.font = `${SONG_WEIGHT} ${size}px ${SONG}`;
            kept.set(key, g.measureText(text).width);
        }
        return kept.get(key);
    };
    wide.again = () => kept.clear();
    return wide;
}

const make = (style, inside = []) => {
    const el = document.createElement('div');
    Object.assign(el.style, style);
    el.append(...inside);
    return el;
};

export function wordsCard(place, course, { still = false, tall = () => innerHeight } = {}) {
    const wide = measuring(document.createElement('canvas').getContext('2d'));
    const paper = make({ ...CARD, position: 'relative', boxSizing: 'content-box', margin: '-1px auto', overflow: 'hidden', fontFamily: SONG, fontWeight: SONG_WEIGHT });
    paper.setAttribute('aria-hidden', 'true'); // read below, a row at a time and never aloud by itself
    paper.setAttribute('translate', 'no');
    const read = document.createElement('p');
    Object.assign(read.style, { position: 'absolute', width: '1px', height: '1px', margin: '-1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' });
    read.setAttribute('translate', 'no');
    place.replaceChildren(paper, read);
    let sheet = null;
    let rows = new Map(); // by index: its element, its words' and their paint
    let on = null;
    let last = null; // the last beat shown
    let fading = null;
    const settle = () => {
        fading?.cancel();
        fading = null;
    };
    /** The card comes and goes as the rest is painted, never in one frame; what's read aloud is there and gone at once. */
    function fade(there) {
        const from = fading ? getComputedStyle(paper).opacity : there ? 0 : 1;
        settle();
        const moves = !still && paper.animate;
        paper.style.display = there || moves ? 'block' : 'none';
        if (!moves) return;
        const now = (fading = paper.animate([{ opacity: from }, { opacity: there ? 1 : 0 }], { duration: there ? 200 : 300, easing: 'ease', fill: 'both' }));
        now.onfinish = () => {
            if (fading !== now) return;
            if (!there) paper.style.display = 'none';
            settle();
        };
    }

    /** One row, its words where they stay. */
    function rowOf(index) {
        const { size } = sheet;
        const words = sheet.rows[index].words.map((word) => {
            const el = make({ position: 'absolute', left: `${word.x}px`, top: `${-size * 0.65}px`, width: `${word.w}px`, textAlign: 'center', fontSize: `${size}px`, lineHeight: `${size * 1.3}px`, whiteSpace: 'pre' });
            el.textContent = word.text;
            return el;
        });
        const el = make({ position: 'absolute', left: '50%', top: 0, width: 0, height: 0, transformOrigin: '0 0', willChange: 'transform' }, words);
        paper.append(el);
        return { el, words, paint: new Map(), said: '' };
    }
    /** A word's paint: its place, and over it what's sung, uncovered by moving a window along it (transforms only, a frame costs nothing). */
    function paintOf(row, index, i) {
        const word = sheet.rows[index].words[i];
        const { pad, height, foot, under } = sheet.paint;
        const w = word.w + 2 * pad;
        const shape = `path('${strokePath(w, height, index * 3 + i)}')`;
        const over = { position: 'absolute', left: 0, top: 0, width: `${w}px`, height: `${height}px` };
        const line = make({ position: 'absolute', left: 0, right: 0, bottom: `${under}px`, height: `${foot}px`, background: FOOT });
        const wet = make({ ...over, clipPath: shape, background: WET }, [line]);
        const run = make({ ...over, overflow: 'hidden' }, [wet]);
        const el = make({ position: 'absolute', left: `${word.x - pad}px`, top: `${-height / 2}px`, width: `${w}px`, height: `${height}px` }, [make({ ...over, clipPath: shape, background: WASH }), run]);
        row.el.prepend(el);
        return { el, run, wet, w };
    }

    function lay() {
        const room = place.clientWidth - 2 * SIDES;
        const height = tall();
        if (room <= 0) return;
        const larger = textSize();
        const sizes = Object.fromEntries(Object.entries(height < 500 ? LOW : PAGE).map(([name, px]) => [name, name === 'least' || name === 'pad' ? px : px * larger]));
        sheet = lyricSheet(course, { wide, width: Math.min(room, 640), ...sizes, still });
        rows = new Map();
        const there = on !== null;
        on = null;
        settle();
        paper.replaceChildren();
        Object.assign(paper.style, { width: `${Math.ceil(sheet.width) + 2 * SIDES}px`, height: `${sheet.height}px`, display: 'none' });
        read.textContent = '';
        if (last !== null) show(last);
        if (there) settle(); // measured again, not come again
    }

    function show(beat) {
        last = beat;
        const look = sheet && lyricLook(sheet, beat);
        if (!look) return hide(beat);
        if (on !== look.row) {
            if (on === null) fade(true);
            read.textContent = sheet.rows.slice(look.row, look.row + 2).map((row) => row.words.map(({ text }) => text).join(' ')).join(' ');
            on = look.row;
        }
        const seen = new Set();
        for (const { index, y, scale, alpha, words } of look.rows) {
            seen.add(index);
            if (!rows.has(index)) rows.set(index, rowOf(index));
            const row = rows.get(index);
            const how = `translateY(${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
            if (row.how !== how) row.el.style.transform = row.how = how;
            if (row.alpha !== alpha) row.el.style.opacity = row.alpha = alpha;
            const ahead = index > look.row ? INK.next : INK.ahead;
            const said = ahead + words.map(({ now, sung }) => Number(now) + 2 * Number(sung)).join('');
            if (row.said === said) continue;
            words.forEach(({ sung }, i) => (row.words[i].style.color = sung ? INK.sung : ahead));
            row.words.forEach((el, i) => (el.dataset.word = words[i].now ? 'now' : words[i].sung ? 'sung' : 'ahead'));
            row.said = said;
        }
        for (const [index, row] of rows) if (!seen.has(index)) {
            row.el.remove();
            rows.delete(index);
        }
        const wet = new Set();
        for (const { row: index, word, to, alpha } of look.paint) {
            const row = rows.get(index);
            if (!row) continue;
            if (!row.paint.has(word)) row.paint.set(word, paintOf(row, index, word));
            const paint = row.paint.get(word);
            wet.add(paint);
            const off = (to - paint.w).toFixed(1);
            if (paint.off !== off) {
                paint.run.style.transform = `translateX(${off}px)`;
                paint.wet.style.transform = `translateX(${-off}px)`;
                paint.off = off;
            }
            if (paint.alpha !== alpha) paint.el.style.opacity = paint.alpha = alpha;
        }
        for (const row of rows.values()) for (const [word, paint] of row.paint) if (!wet.has(paint)) {
            paint.el.remove();
            row.paint.delete(word);
        }
    }

    function hide(beat = null) {
        last = beat;
        if (on === null) return;
        on = null;
        fade(false);
        read.textContent = '';
    }

    let laidAt = '';
    const sized = new ResizeObserver(() => {
        const now = `${place.clientWidth} ${tall() < 500}`;
        if (now === laidAt) return;
        laidAt = now;
        lay();
    });
    sized.observe(place);
    laidAt = `${place.clientWidth} ${tall() < 500}`;
    lay();
    let here = true;
    flightFaces().then((come) => {
        if (!here || !come) return;
        wide.again(); // measured in the app's own face till now
        lay();
    });
    return {
        show,
        hide,
        away() {
            here = false;
            sized.disconnect();
            read.textContent = ''; // the card goes with its place, which fades (views/kite.js)
        },
    };
}

export const wordsFor = (g, course, { width, still = false, ...sizes }) => lyricSheet(course, { wide: measuring(g), width, ...FILM, ...sizes, still });

/** The card painted at `beat`, its middle at `x` and its top at `top`; nothing when there's nothing to sing. */
export function paintWords(g, sheet, beat, { x, top, alpha = 1 }) {
    const look = lyricLook(sheet, beat);
    if (!look) return;
    const { size, paint: brush } = sheet;
    const sides = (SIDES * size) / 26;
    const [width, height] = [sheet.width + 2 * sides, sheet.height];
    g.save();
    g.translate(x, top);
    g.globalAlpha = alpha;
    paperOn(g, { x: 0, y: 0, w: width, h: height, radius: 38, k: size / FILM.big, seed: 3 });
    g.beginPath();
    g.rect(-width / 2, 0, width, height);
    g.clip();
    Object.assign(g, { font: `${SONG_WEIGHT} ${size}px ${SONG}`, textAlign: 'center', textBaseline: 'middle' });
    for (const row of look.rows) {
        g.save();
        g.translate(0, row.y);
        g.scale(row.scale, row.scale);
        for (const { word, to, alpha: wet } of look.paint.filter((paint) => paint.row === row.index)) {
            const { x: from, w } = sheet.rows[row.index].words[word];
            const stroke = new Path2D(strokePath(w + 2 * brush.pad, brush.height, row.index * 3 + word));
            g.save();
            g.globalAlpha = alpha * row.alpha * wet;
            g.translate(from - brush.pad, -brush.height / 2);
            g.clip(stroke);
            g.fillStyle = WASH;
            g.fillRect(0, 0, w + 2 * brush.pad, brush.height);
            g.fillStyle = WET;
            g.fillRect(0, 0, to, brush.height);
            g.fillStyle = FOOT;
            g.fillRect(0, brush.height - brush.under - brush.foot, to, brush.foot);
            g.restore();
        }
        g.globalAlpha = alpha * row.alpha;
        sheet.rows[row.index].words.forEach(({ text, x: from, w }, i) => {
            const { sung } = row.words[i];
            g.fillStyle = sung ? INK.sung : row.index > look.row ? INK.next : INK.ahead;
            g.fillText(text, from + w / 2, 0);
        });
        g.restore();
    }
    g.restore();
}

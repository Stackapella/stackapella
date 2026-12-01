// A chord diagram's drawing, with no Vue and no words of its own (docs/play-along-plan.md, item 3): the grid and the
// layout() the app's components/chord-box.js draws as a Vue template, and chordSvg(), the same drawing as an SVG string for
// the public site's chord pages (js/public/song-chords.js), which have no Vue. Strings upright and frets across, the nut at
// the top or the first fret's number beside it, open and muted marks above, a dot per fretted string with its finger, a
// barre as one bar. Left-handed mirrors the strings in the data, never by a CSS transform, so the numbers read right.

import { drawnOrder } from './chord-shapes.js';

// The grid, in viewBox units: a string every 10, a fret every 12, room above for o and x and beside for "5fr".
export const SX = 10;
export const FY = 12;
export const LEFT = 21;
export const RIGHT = 5;
export const TOP = 12;
export const DOT = 8;

/** The frets the diagram shows: four, or five when the shape reaches further. */
const shownFrets = (shape) => {
    const fretted = shape.frets.filter((f) => f > 0);
    const reach = fretted.length ? Math.max(...fretted) - shape.base + 1 : 1;
    return Math.max(4, Math.min(5, reach));
};

/** The drawing's parts, in viewBox units. Pure, so the tests read it. */
export function layout(shape, { leftHanded = false } = {}) {
    const n = shape.frets.length;
    const rows = shownFrets(shape);
    const order = drawnOrder(n, leftHanded);
    const x = (i) => LEFT + order.indexOf(i) * SX;
    const y = (fret) => TOP + (fret - shape.base + 0.5) * FY;
    const width = LEFT + (n - 1) * SX + RIGHT;
    const height = TOP + rows * FY + 4;
    const barre = shape.barre
        ? { x: Math.min(x(shape.barre.from), x(shape.barre.to)) - DOT / 2, y: y(shape.barre.fret) - DOT / 2, w: Math.abs(x(shape.barre.to) - x(shape.barre.from)) + DOT, finger: shape.barre.finger }
        : null;
    const dots = [];
    const marks = [];
    shape.frets.forEach((f, i) => {
        if (f < 0) marks.push({ kind: 'muted', x: x(i), string: i });
        else if (f === 0) marks.push({ kind: 'open', x: x(i), string: i });
        else if (!(shape.barre && f === shape.barre.fret && i >= shape.barre.from && i <= shape.barre.to)) dots.push({ x: x(i), y: y(f), finger: shape.fingers[i], string: i });
    });
    return {
        width,
        height,
        nut: shape.base === 1,
        base: shape.base,
        strings: order.map((i) => ({ x: x(i), string: i })),
        frets: Array.from({ length: rows + 1 }, (_, k) => TOP + k * FY),
        left: LEFT,
        right: LEFT + (n - 1) * SX,
        dots,
        marks,
        barre,
    };
}

/** A muted string's x above the nut, as a path. */
export function mutedPath(x) {
    const r = DOT / 2 - 1;
    const cy = TOP - 6;
    return `M${x - r} ${cy - r}L${x + r} ${cy + r}M${x + r} ${cy - r}L${x - r} ${cy + r}`;
}

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * The diagram as an SVG string, as components/chord-box.js draws it: `label` its spoken name (the caller's words), `base`
 * the words beside a shape up the neck ("5fr"), `fingers` whether the dots carry their finger numbers.
 */
export function chordSvg(shape, { leftHanded = false, fingers = true, label = '', base = String(shape.base) } = {}) {
    const box = layout(shape, { leftHanded });
    const finger = (n, cx, cy) => (fingers ? `<text class="cb-finger" x="${cx}" y="${cy + 2.2}" text-anchor="middle" font-size="6.2" font-weight="700" style="fill: var(--chord-finger, var(--color-panel, #fff))">${n}</text>` : '');
    const parts = [
        box.nut
            ? `<rect class="cb-nut" x="${box.left - 1}" y="${box.frets[0] - 2.5}" width="${box.right - box.left + 2}" height="3" rx="1" fill="currentColor"></rect>`
            : `<text class="cb-base" x="${box.left - (DOT / 2 + 1.5)}" y="${box.frets[0] + FY / 2 + 2.5}" text-anchor="end" font-size="7" fill="currentColor">${escape(base)}</text>`,
        ...box.frets.map((y, k) => `<line class="cb-fret" x1="${box.left}" x2="${box.right}" y1="${y}" y2="${y}" stroke="currentColor" stroke-width="0.8" opacity="${k === 0 && box.nut ? 0 : 0.6}"></line>`),
        ...box.strings.map((s) => `<line class="cb-string" x1="${s.x}" x2="${s.x}" y1="${box.frets[0]}" y2="${box.frets.at(-1)}" stroke="currentColor" stroke-width="0.9"></line>`),
        ...box.marks.map((m) =>
            m.kind === 'open'
                ? `<rect class="cb-open" x="${m.x - (DOT / 2 - 1)}" y="${TOP - 6 - (DOT / 2 - 1)}" width="${DOT - 2}" height="${DOT - 2}" rx="${DOT / 2 - 1}" fill="none" stroke="currentColor" stroke-width="1"></rect>`
                : `<path class="cb-muted" d="${mutedPath(m.x)}" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" fill="none"></path>`,
        ),
        box.barre
            ? `<g class="cb-barre-group"><rect class="cb-barre" x="${box.barre.x}" y="${box.barre.y}" width="${box.barre.w}" height="${DOT}" rx="${DOT / 2}" style="fill: var(--chord-dot, currentColor)"></rect>${finger(box.barre.finger, box.barre.x + DOT / 2, box.barre.y + DOT / 2)}</g>`
            : '',
        ...box.dots.map((d) => `<g><rect class="cb-dot" x="${d.x - DOT / 2}" y="${d.y - DOT / 2}" width="${DOT}" height="${DOT}" rx="${DOT / 2}" style="fill: var(--chord-dot, currentColor)"></rect>${finger(d.finger, d.x, d.y)}</g>`),
    ];
    return `<svg class="chord-box" role="img" aria-label="${escape(label)}" viewBox="0 0 ${box.width} ${box.height}"${leftHanded ? ' data-left-handed=""' : ''} focusable="false"><title>${escape(label)}</title>${parts.join('')}</svg>`;
}

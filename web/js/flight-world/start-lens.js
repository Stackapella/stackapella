// The start screen's own hold on the first picture (views/kite.js; Hillel's design, 2026-12-23): the plane whole on its grass, clear of the
// button, with the ring it's going to ahead of it. The picture itself (opening.js) is composed for the bare sheet; here only the lens moves over
// it, back a little and up or aside, by where the page's words really stand: a phone's height, a longer language, one more line under the
// button. Once the first note is asked for it eases back to the picture's own. Nothing here draws or reads the page.

const GAP = 14; // between the plane and the button, its shadow in it
const EDGE = 34; // the sheet's torn edge
const BACK = 68; // under the Back pill
const FAR = 0.8; // as far back as the lens goes on a tall sheet: the plane stays the big thing in the grass
const RING = 58; // a ring smaller than this over the plane says less than one beside it
const between = (low, x, high) => Math.min(high, Math.max(low, x));

/** The outline round points `[x, y]`, in order. */
function hull(points) {
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => {
        const out = [];
        for (const p of list) {
            while (out.length > 1 && turn(out.at(-2), out.at(-1), p) <= 0) out.pop();
            out.push(p);
        }
        return out.slice(0, -1);
    };
    return [...half(sorted), ...half(sorted.reverse())];
}
/** How far a place is from a round-ended button; under 0 inside it. */
function fromPill([x, y], { left, right, top, bottom }) {
    const r = Math.min(bottom - top, right - left) / 2;
    return Math.hypot(x - between(left + r, x, right - r), y - between(top + r, y, bottom - r)) - r;
}
/** The nearest an outline comes to the button. */
function nearest(outline, button) {
    let near = Infinity;
    outline.forEach((a, i) => {
        const b = outline[(i + 1) % outline.length];
        for (let k = 0; k < 16; k++) near = Math.min(near, fromPill([a[0] + ((b[0] - a[0]) * k) / 16, a[1] + ((b[1] - a[1]) * k) / 16], button));
    });
    return near;
}
export const boxOf = (points) => ({ left: Math.min(...points.map((p) => p[0])), right: Math.max(...points.map((p) => p[0])), top: Math.min(...points.map((p) => p[1])), bottom: Math.max(...points.map((p) => p[1])) });

/** The plane and the ring together between the sheet's edge and `end`, whichever way the plane is pointed. */
function leftOf(end, { width, height, plane, ring }) {
    const box = boxOf(plane);
    const [cx, cy] = [width / 2, height / 2];
    const from = Math.min(box.left, ring.x - ring.size / 2);
    const to = Math.max(box.right, ring.x + ring.size / 2);
    const zoom = between(0.6, (end - EDGE) / (to - from), 1);
    const at = (px) => cx + (px - cx) * zoom;
    const x = Math.max(EDGE - at(from), Math.min(0, end - at(to)));
    const down = (py) => cy + (py - cy) * zoom;
    const y = Math.min(0, height - EDGE - down(box.bottom));
    if (zoom === 1 && !x && !y) return null;
    return {
        zoom, x, y,
        ring: { x: at(ring.x) + x, y: down(ring.y) + y, size: ring.size * zoom },
        plane: { left: at(box.left) + x, right: at(box.right) + x, top: down(box.top) + y, bottom: down(box.bottom) + y },
    };
}

/**
 * All in CSS px on the picture: `plane`, points of it `[x, y]` as the bare picture has it; `horizon`, how far down that lies; `ring`,
 * `{ x, y, size }` across its outside; `title` and `button`, where they stand. Gives the lens (`zoom`, 1 as composed, less is further back;
 * `x`, `y`, how far the picture is moved, right and down) and the ring's place through it, or null when nothing is in the way.
 * `beside`: the words and the button stand together down the right (a phone on its side), and the plane and its ring are whole in what's left.
 */
export function startLens({ width, height, plane, horizon, ring, title, button, beside = false }) {
    if (beside) return leftOf(Math.min(title.left, button.left) - GAP, { width, height, plane, ring });
    const apart = Math.hypot(ring.x - between(title.left, ring.x, title.right), ring.y - between(title.top, ring.y, title.bottom)) - ring.size / 2;
    if (nearest(hull(plane), button) >= 8 && fromPill([ring.x, ring.y], button) >= ring.size / 2 && apart >= 0) return null;
    const box = boxOf(plane);
    const [cx, cy] = [width / 2, height / 2];
    const tall = width < height;
    const lens = { zoom: 1, x: 0, y: 0 };
    const through = (px, py) => [cx + (px - cx) * lens.zoom + lens.x, cy + (py - cy) * lens.zoom + lens.y];
    if (tall) {
        // Over the button, with the far land still under the song's name when there's room for both.
        const foot = button.top - GAP;
        lens.zoom = between(FAR, (foot - title.bottom - 36) / Math.max(1, box.bottom - horizon), 1);
        lens.y = Math.min(0, foot - through(0, box.bottom)[1]);
    } else {
        // Beside the button, on the side the picture has it.
        const right = box.left + box.right > width;
        const free = (right ? width - button.right : button.left) - GAP - EDGE;
        lens.zoom = between(0.6, free / (box.right - box.left), 1);
        const [l, r] = [through(box.left, 0)[0], through(box.right, 0)[0]];
        lens.x = right ? Math.max(0, button.right + GAP - l) : Math.min(0, button.left - GAP - r);
        lens.y = Math.min(0, height - EDGE - through(0, box.bottom)[1]);
    }
    const set = { left: through(box.left, 0)[0], right: through(box.right, 0)[0], top: through(0, box.top)[1], bottom: through(0, box.bottom)[1] };
    const [x, y] = through(ring.x, ring.y);
    const size = ring.size * lens.zoom;
    const ahead = ring.x >= (box.left + box.right) / 2 ? 1 : -1; // the way the plane is pointed
    const at = { x, y, size };
    if (tall) {
        const over = set.top - title.bottom - 16;
        if (over >= RING) Object.assign(at, { size: Math.min(size, over), y: title.bottom + 8 + over / 2 });
        else {
            at.size = Math.min(size, button.top - title.bottom - 20);
            at.y = title.bottom + 10 + at.size / 2;
            at.x = ahead > 0 ? Math.min(set.right + 6 + at.size / 2, width - EDGE - at.size / 2) : Math.max(set.left - 6 - at.size / 2, EDGE + at.size / 2);
        }
    } else if (y + size / 2 > button.top - 8 || y - size / 2 < title.bottom + 4) {
        // Between the words and the button when it fits there, as large as it was or nearly: whole, and where the plane is pointed.
        const room = button.top - title.bottom - 12;
        if (room >= 0.8 * size) {
            at.size = Math.min(size, room);
            at.y = between(title.bottom + 4 + at.size / 2, y, button.top - 8 - at.size / 2);
            return { ...lens, ring: at, plane: set };
        }
        // Else beside the words, over the plane.
        const over = set.top - BACK - 8;
        at.size = Math.min(size, Math.max(RING, over));
        at.y = set.top - 4 - Math.max(at.size, over) / 2;
        at.x = ahead > 0 ? Math.min(set.right, title.left - 8 - at.size / 2) : Math.max(set.left, title.right + 8 + at.size / 2);
        // The plane under it, never past it.
        const past = ahead > 0 ? between(0, (set.left + set.right) / 2 - at.x + 10, Math.max(0, set.left - EDGE)) : -between(0, at.x + 10 - (set.left + set.right) / 2, Math.max(0, width - EDGE - set.right));
        lens.x -= past;
        set.left -= past;
        set.right -= past;
    }
    return { ...lens, ring: at, plane: set };
}

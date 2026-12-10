// Sheet music that turns its pages on a phone (Hillel, 2026-12-10: "should the sheet music turn pages instead of one very
// long scroll?" yes): a song's engraved systems in pages that fit the screen, each page whole systems, broken where a phrase
// ends whenever one does, as a page of printed music is. While it plays, the page turns by itself as the last note before
// the next page sounds, from the lit notes (which follow the audio clock: nothing here keeps time), and a swipe turns it
// too. Pure, and shared: the song page's score (public/score.js), a part page's sheet (public/part-sheet.js) and a
// lesson's stave (components/read-stave.js).

const EPSILON = 1e-6;

/**
 * Each system's span in the song's beats, from its drawn notes and words (each carries `data-beat` and `data-length`):
 * `{ from, to }`, or null for a system with nothing timed in it. A note tied over from the system before keeps its first
 * beat, so a beat that system already had doesn't start this one; and a system ends where the next begins.
 */
export function spansOf(systems) {
    let before = new Set();
    return joined(systems.map((el) => {
        const beats = new Set();
        let from = Infinity;
        let to = -Infinity;
        for (const it of el.querySelectorAll('[data-beat]')) {
            const beat = Number(it.dataset.beat);
            const length = Number(it.dataset.length ?? 0);
            if (!Number.isFinite(beat)) continue;
            beats.add(beat);
            if (!before.has(beat)) from = Math.min(from, beat);
            to = Math.max(to, beat + (Number.isFinite(length) ? length : 0));
        }
        before = beats;
        return from === Infinity ? null : { from, to };
    }));
}

/** Spans whose ends meet: each system's `to` the next one's `from`, so a tie or a word running on doesn't overlap them. */
export function joined(spans) {
    return spans.map((span, i) => {
        const next = spans.slice(i + 1).find(Boolean);
        return span && next ? { from: span.from, to: Math.max(span.from, next.from) } : span;
    });
}

/**
 * The beats a phrase ends on: from a song's sections (`sections[].phrases`, [start, end] in beats), or, where the song
 * carries none (a song page's score has only the notes), its tune's breaths (`br` on a note: a breath before it).
 */
export function phraseEnds(template) {
    const phrased = (template?.sections ?? []).flatMap((s) => (s.phrases ?? []).map(([, end]) => end));
    if (phrased.length) return phrased;
    const parts = template?.parts ?? [];
    const tune = parts.find((p) => p.melody) ?? parts[0];
    return (tune?.guide?.notes ?? []).filter((n) => n.br && n.beat > 0).map((n) => n.beat);
}

/**
 * Whether a page may end after system `i`: a phrase ends between its last note and the next system's first (a beat
 * either side, as a phrase's end and a system's last note's end needn't meet exactly), or it's the last.
 */
function breathes(spans, ends, i) {
    if (i >= spans.length - 1) return true;
    const here = spans[i];
    const next = spans[i + 1];
    if (!here || !next) return true;
    return ends.some((end) => end >= here.to - 1 - EPSILON && end <= next.from + 1 + EPSILON);
}

/** How many of the systems' ends (the last's aside) fall where a phrase ends: a page can turn there. */
export const phraseBreaks = (spans, ends) => spans.slice(0, -1).filter((_, i) => breathes(spans, ends, i)).length;

/**
 * The pages: `[[first, last], ...]` system indexes, each as many whole systems as fit `room` (px) by `heights`, ending
 * where a phrase ends when one does in that room, else at the last system that fits (a phrase longer than a page has
 * to turn somewhere). Never an empty page: a system taller than the room is a page of its own.
 */
export function pagesOf({ heights, room, spans = [], ends = [] }) {
    const pages = [];
    let first = 0;
    while (first < heights.length) {
        let used = 0;
        let fits = first;
        for (let i = first; i < heights.length; i++) {
            if (i > first && used + heights[i] > room) break;
            used += heights[i];
            fits = i;
        }
        // The last system in the room after which a phrase ends (the page's first too: a page of one system rather than a
        // turn mid-phrase); no phrase ends in the room: the page is as full as it can be.
        let last = fits;
        for (let i = fits; i >= first; i--) {
            if (breathes(spans, ends, i)) {
                last = i;
                break;
            }
        }
        pages.push([first, last]);
        first = last + 1;
    }
    return pages;
}

/** The page holding system `index`. */
export const pageOfSystem = (pages, index) => Math.max(0, pages.findIndex(([a, b]) => index >= a && index <= b));

/**
 * The page the music should be on, given the note sounding (`beat`, `length`) in system `index`: the next page once the
 * page's last note before it sounds, so it turns just before the next page's first bar. Else the system's own page.
 */
export function pageForNote(pages, spans, index, { beat, length = 0 }) {
    const page = pageOfSystem(pages, index);
    const next = pages[page + 1];
    const start = next ? spans[next[0]]?.from : null;
    if (start == null) return page;
    const last = spans[pages[page][1]];
    // Its last note: one in the page's last system that runs to the next page's start (half a beat short is a breath).
    return last && beat >= last.from - EPSILON && beat + length >= start - 0.5 - EPSILON ? page + 1 : page;
}

/**
 * A swipe on `el` turns the page: left for the next, right for the one before. Only a clear sideways swipe (a scroll stays
 * a scroll). Returns a function that stops listening.
 */
export function onSwipe(el, turn, { distance = 48 } = {}) {
    let start = null;
    const down = (event) => {
        start = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
    };
    const up = (event) => {
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        start = null;
        if (Math.abs(dx) >= distance && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
    };
    const cancel = () => {
        start = null;
    };
    // A sideways move stays the page's to read (else a phone takes it as a pan and cancels the pointer); scrolling down and
    // pinching still work.
    el.style.touchAction = 'pan-y pinch-zoom';
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', cancel);
        el.style.touchAction = '';
    };
}

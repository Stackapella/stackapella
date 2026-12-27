// A printed sheet's pages (js/views/score-sheet.js, js/views/print.js): a last bar alone on its line takes one more from
// the line before (js/print-score.js's `joinLast`), but never at the price of a page. The browser's print picks the paper
// after the sheet is drawn, so it's counted here on each paper: the page's own words measured at the paper's width, and
// the lines, and the rights (never split over two pages), at the height they'd print. Tested in tests/print-score.test.js.

const MM = 96 / 25.4;
const MARGIN = 12; // the page's margin (css/input.css's @page)
const PAPERS = [[210, 297], [215.9, 279.4], [215.9, 355.6]]; // A4, Letter, Legal: mm

/** The pages `blocks` ([{ gap, height }], a gap dropped at a page's top) take, none split, on pages `room` tall. */
export function pagesTaken(blocks, room) {
    let [pages, used] = [1, 0];
    for (const { gap, height } of blocks) {
        if (used > 0 && used + gap + height > room + 0.5) [pages, used] = [pages + 1, 0];
        used += (used > 0 ? gap : 0) + height;
    }
    return pages;
}

/**
 * Whether `next` would print on more pages than `was` on any paper. Each is the sheet's lines, [{ width, height }] in the
 * score's own units, and `article` the sheet as drawn with either of them (its lines marked data-print-system), `gap` px
 * apart.
 */
export function takesMorePages(article, was, next, gap) {
    return PAPERS.some(([wide, tall]) => {
        const [width, room] = [(wide - 2 * MARGIN) * MM, (tall - 2 * MARGIN) * MM];
        // The title and credits over the lines and the rights under them, wrapped as this paper wraps them.
        const copy = article.cloneNode(true);
        copy.style.cssText += `;position:absolute;visibility:hidden;box-sizing:border-box;width:${width}px;max-width:none;padding:0`;
        const [first, ...rest] = copy.querySelectorAll('[data-print-system]');
        rest.forEach((el) => el.remove());
        first.replaceChildren();
        first.style.height = '1px'; // the first line's place, its margins its own
        article.after(copy);
        const [box, line] = [copy.getBoundingClientRect(), first.getBoundingClientRect()];
        copy.remove();
        const pages = (lines) => pagesTaken([
            { gap: 0, height: line.top - box.top },
            ...lines.map((sys, i) => ({ gap: i ? gap : 0, height: (sys.height * width) / sys.width })),
            { gap: 0, height: box.bottom - line.bottom },
        ], room);
        return pages(next) > pages(was);
    });
}

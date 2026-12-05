// Game mode's pixel face, sized again once it's in (ai-voice, 2026-12-03: a button's label sometimes drawn smaller than
// the same button elsewhere). The arcade sizes its faces by font-size-adjust (css/input.css, game:start), and when the
// pixel face swaps in after the screen has been laid out on the fallback, Chrome keeps the size it worked out for the
// fallback: "Open Thursday Singers" drew 140 px wide where it should be 210 (tests/flows/game_font_late.py holds the face
// to see it). Nothing in our code fits labels to a width; the fix is the browser's sizing: each element in the pixel
// face gets its font-size-adjust nudged by a hair and put back, which makes Chrome size the face afresh. Once per load of
// the face (its loadingdone, and document.fonts.ready for one already in), game mode only: the app's screen, and the public
// site's arcade pages (js/public/site.js calls it too; there's no #app there, so the page's body).

const FACE = /Stackapella Pixel/;

/** Sizes every element drawn in the pixel face again, against the face now loaded. */
export function refitFace(root = document.getElementById('app') ?? document.body) {
    if (!root || document.documentElement.dataset.skin !== 'game') return 0;
    const els = [...root.querySelectorAll('*')].filter((el) => FACE.test(getComputedStyle(el).fontFamily));
    const nudged = [];
    for (const el of els) {
        // Chrome before 127 has no font-size-adjust, so nothing to nudge (Sentry JAVASCRIPT-Q, Chrome 116).
        const adjust = parseFloat((getComputedStyle(el).fontSizeAdjust ?? '').replace(/[^0-9.]/g, ''));
        if (!adjust || el.style.fontSizeAdjust) continue;
        el.style.fontSizeAdjust = String(adjust + 0.0001);
        nudged.push(el);
    }
    void root.offsetWidth; // laid out at the nudged size: the face measured afresh
    for (const el of nudged) el.style.fontSizeAdjust = '';
    return nudged.length;
}

/** Refits whenever a load of the pixel face finishes. */
export function watchFace() {
    if (!document.fonts) return;
    document.fonts.addEventListener('loadingdone', (event) => {
        if (event.fontfaces.some((face) => FACE.test(face.family))) requestAnimationFrame(() => refitFace());
    });
    document.fonts.ready.then(() => requestAnimationFrame(() => refitFace()));
}

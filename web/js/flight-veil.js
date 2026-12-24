// What's behind an app window opened from Fly the Song (Share, its link, Plus, the mic's help): the painting as it stood, far out of focus and darkened,
// with the game's own cards out of sight (Hillel's redesign, 2026-12-24; docs/design-rules.md, "Fly the Song's look"). A still, made once as the window
// opens by drawing the picture very small and large again: a live blur would be worked out anew for every frame, which an ordinary phone feels.

const WINDOW = 'body > .fixed > :is([role="dialog"], [role="alertdialog"])';
const SMALL = 14; // px across the longer side at its smallest: how far out of focus it is
const LAID = 224; // and the still itself, stretched over the page

/** `from` as seen far out of focus: a small canvas in its shape. */
export function outOfFocus(from) {
    const long = Math.max(from.width, from.height) || 1;
    const drawn = (source, px) => {
        const to = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round((from.width * px) / long)), height: Math.max(1, Math.round((from.height * px) / long)) });
        const g = to.getContext('2d');
        Object.assign(g, { imageSmoothingEnabled: true, imageSmoothingQuality: 'high' });
        g.drawImage(source, 0, 0, to.width, to.height);
        return to;
    };
    let still = from;
    for (let px = LAID * 2; px > SMALL; px /= 2) still = drawn(still, px); // by halves, so no bright dot is skipped
    for (let px = SMALL; px < LAID; px *= 2) still = drawn(still, px); // and back the same way, so no square is seen
    return drawn(still, LAID);
}

/** Lays it under an app window for as long as one is open, until `off()`. `picture()`: the canvas with a frame drawn this very moment, or null when there's none. */
export function veilUnder(picture) {
    let veil = null;
    const lift = () => {
        veil?.remove();
        veil = null;
    };
    const look = () => {
        const open = document.querySelector(WINDOW)?.parentElement;
        if (!open) return lift();
        if (veil) return;
        veil = Object.assign(document.createElement('div'), { className: 'fly-veil' });
        veil.dataset.flyVeil = '';
        veil.setAttribute('aria-hidden', 'true');
        try {
            const from = picture();
            if (from) veil.append(outOfFocus(from));
        } catch (error) {
            console.info('Nothing of the picture behind the window', error?.message ?? error); // the plain dark one
        }
        open.before(veil);
    };
    const watching = new MutationObserver(look);
    watching.observe(document.body, { childList: true });
    look();
    return () => {
        watching.disconnect();
        lift();
    };
}

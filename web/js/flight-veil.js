// What's behind an app window opened from Fly the Song (Share, its link, Plus, the mic's help): the painting itself, sharp, with the game's own cards out
// of sight (docs/design-rules.md, "Share and Plus, from a flight"): after a flight its own night sky, else the picture as it stood. A still, made once as
// the window opens, so an ordinary phone draws nothing more while it's up. Darkened by css/input.css, `.fly-veil`.

const WINDOW = 'body > .fixed > :is([role="dialog"], [role="alertdialog"])';
const LONGEST = 2200; // px across the longer side: as sharp as a large screen shows it
const STARS = [[8, 12, 0], [21, 31, 1.1], [34, 8, 2.3], [47, 22, 0.6], [59, 11, 1.8], [72, 27, 2.9], [84, 9, 0.3], [93, 36, 1.5]]; // from the left and the top, %, and when each begins, s

/** `from` as it is now, on a canvas of its own. */
export function sharpStill(from) {
    const much = Math.min(1, LONGEST / (Math.max(from.width, from.height) || 1));
    const to = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(from.width * much)), height: Math.max(1, Math.round(from.height * much)) });
    const g = to.getContext('2d');
    Object.assign(g, { imageSmoothingEnabled: true, imageSmoothingQuality: 'high' });
    g.drawImage(from, 0, 0, to.width, to.height);
    return to;
}

/**
 * Lays it under an app window for as long as one is open, until `off()`. `picture()`: `{ still, night }`, a canvas for this alone and whether it's
 * the night's, which has a few stars that twinkle; or null when there's none.
 */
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
            const seen = picture();
            if (seen) veil.append(seen.still);
            if (seen?.night) {
                veil.dataset.flyVeil = 'night';
                for (const [left, top, after] of STARS) {
                    const star = document.createElement('i');
                    Object.assign(star.style, { left: `${left}%`, top: `${top}%`, animationDelay: `${-after}s` });
                    veil.append(star);
                }
            }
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

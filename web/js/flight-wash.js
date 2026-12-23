// The first picture washing in over bare paper (docs/kite-game-plan.md, "The opening"): sky first, a brush coming down the sheet
// (flight-world/paper.js uLaid); and the one before it going back to that paper. For the game's start (views/kite.js) and a shared flight's page (public/flight-page.js).

const WASH_MS = 2200;
const THERE = 0.68; // of the way: all of it is there, and only its last depth to come

/** Washes `scene` in from where its `layFrom` left it, a frame at a time while `going()`. Resolves once it's all there, or stopped; it dries on by itself. `ms`: how long it takes. */
export function washed(scene, going, ms = WASH_MS) {
    return new Promise((resolve) => {
        let from = null;
        const step = (now) => {
            if (!going()) return resolve();
            from ??= now;
            const k = Math.min(1, (now - from) / ms);
            scene.lay(1 - (1 - k) ** 1.5);
            if (k >= THERE) resolve();
            if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    });
}

/**
 * The picture that's there fades, and leaves the paper under it bare. It's a copy that fades, so its own canvas can be made ready for the next at once, and
 * nothing waits for this. `draw`: draws it once more, to be copied.
 */
export function lifted(canvas, draw) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden || !canvas.animate) return;
    const { opacity } = getComputedStyle(canvas);
    const copy = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
    draw();
    copy.getContext('2d').drawImage(canvas, 0, 0);
    copy.setAttribute('aria-hidden', 'true');
    Object.assign(copy.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' });
    canvas.after(copy);
    const gone = () => copy.remove();
    copy.animate([{ opacity }, { opacity: 0 }], { duration: 300, easing: 'ease', fill: 'both' }).finished.then(gone, gone);
}

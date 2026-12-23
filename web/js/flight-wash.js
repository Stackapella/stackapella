// The first picture washing in over bare paper (docs/kite-game-plan.md, "The opening"): sky first, a brush coming down the sheet
// (flight-world/paper.js uLaid). For the game's start (views/kite.js) and a shared flight's page (public/flight-page.js).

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

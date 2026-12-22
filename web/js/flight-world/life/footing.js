// Where an animal can stand (docs/design-rules.md): never on ground so steep it would hang there. Whatever grazes, looks up or drinks asks here
// first (life.js, `resting`), and where there's no level ground for it, it isn't in that flight.

/** The steepest an animal stands on, as a rise over a run: about 24 degrees. */
export const STANDS = 0.45;

/** How steep the ground is under something standing at `x`, `beat`: the worst of the four ways off it. */
export function steepAt(lay, x, beat, BEAT) {
    const step = 1.1;
    const y = lay.height(x, beat);
    return Math.max(...[[step, 0], [-step, 0], [0, step], [0, -step]].map(([dx, dz]) => Math.abs(lay.height(x + dx, beat + dz / BEAT) - y))) / step;
}

export const canStand = (lay, x, beat, BEAT) => steepAt(lay, x, beat, BEAT) <= STANDS;

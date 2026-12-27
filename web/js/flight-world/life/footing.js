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

/** How far up from the water the land is dry for sure: the painted edge wanders up to 1.35 either side of `lay.shore` (land.js). */
export const DRY = 1.6;

/** Whether something standing at `x`, `beat` has dry ground under it and a step to each side. */
export const isDry = (lay, x, beat, BEAT) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => lay.shore(x + dx, beat + dz / BEAT) >= DRY);

export const canStand = (lay, x, beat, BEAT) => steepAt(lay, x, beat, BEAT) <= STANDS;

// part1 (docs/part1-test-plan.md): a new singer who came from a song or part link. Arm a is today's app. Arm b goes straight
// to Sing on the part they came for, guide on, and Home leads with that song's card from the first open, guests too: their
// part stays next until they've sung it through, then the next part as today (js/arrived-song.js, js/song-thread.js). Drawn
// in Home's openLinked (views/projects.js), the one place these arrivals come in, so only they are counted.

import { experiment, keptArm } from '../experiments.js';
import { loadAuthConfig } from '../stores/account.js';

export const PART1 = 'part1';
/** The links that bring someone for a song: a song page, and a part page's ways in. */
export const PART1_REFS = ['song-page', 'part-page', 'part-sung', 'part-back'];

/** This device's arm, drawn now if it may join (an arrival from one of PART1_REFS): 'a', 'b' or null (not in it). */
export async function drawPart1(ref) {
    if (!PART1_REFS.includes(ref)) return keptArm(PART1);
    // The running experiments come with auth.config: asked for first, so the arrival is drawn rather than sent past it.
    await loadAuthConfig().catch((error) => console.info('part1: no config, the control', error?.message ?? error));
    const { arm, ready } = experiment(PART1);
    return ready ? arm : null;
}

/** Whether this device is in the comparison, in either arm: until its read, Home's cards stay for both as they were when it began. */
export const inPart1 = () => keptArm(PART1) !== null;

/** Arm b, as drawn at the arrival (or previewed with ?x=part1-b). */
export const part1B = () => keptArm(PART1) === 'b';

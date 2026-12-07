// Your first song's parts and its line (docs/first-song-plan.md): which they are and how long, with no stores or words.

/** The four parts, in the order they're sung: one a day. */
export const PARTS = ['held', 'tune', 'low', 'high'];
/** The line: 12 beats at 80, nine seconds. */
export const LINE = { bpm: 80, beats: 12, time: '3/4' };
export const LINE_SECONDS = (LINE.beats * 60) / LINE.bpm;

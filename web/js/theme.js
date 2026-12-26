// Design tokens the canvas needs (the same values as css/input.css), and the words for musical
// things (keys, default part names), in the person's language.

import { t } from './i18n.js';
import { drawnKeyNote } from './note-names.js';

export const PART_COLORS = ['#f2a06b', '#c9b456', '#93c26e', '#4ccfb0', '#3ec5e2', '#7db0f7', '#b9a3f5', '#e58fcb'];


/** The name a new part gets: Melody, Harmony 1... then "Part 7". The singer can rename it. */
export function defaultPartName(index) {
    // Hillel: "don't auto name tracks melody, harmony, etc. Just name the Track 1 by default and
    // enable the user to rename the tracks."
    return t('parts.default.track', { number: index + 1 });
}

/** "G" as "G", "Em" as "E minor". */
export function keyLabel(key) {
    return key.endsWith('m') ? t('music.minorKey', { note: drawnKeyNote(key.slice(0, -1)) }) : drawnKeyNote(key);
}

/** "G major" or "E minor", for the key picker. */
export function keyChoiceLabel(key) {
    return key.endsWith('m') ? t('music.minorKey', { note: drawnKeyNote(key.slice(0, -1)) }) : t('music.majorKey', { note: drawnKeyNote(key) });
}

export const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].flatMap((note) => [note, `${note}m`]);

// 9/8 (2026-12-26, Blessed Assurance) and 12/8 (2026-12-10, Mozart's Lacrimosa as printed), choices for people's own songs
// too: 3 and 4 dotted-quarter beats a bar.
export const TIME_SIGNATURES = ['4/4', '3/4', '6/8', '2/4', '9/8', '12/8'];

// Beats per bar lives in js/theory.js (no imports), so arrange.js reaches it without Vue.
export { beatsPerBar } from './theory.js';

// A key moved by semitones lives in js/song-key.js (no Vue), so the sheet music writers reach it from a public page.
export { transposeKey } from './song-key.js';

export function formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

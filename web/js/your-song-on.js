// Your first song's switch (docs/first-song-plan.md), on its own so lesson 1's first screen can ask it without the song stores
// js/your-song.js needs. On since the 2026-12-12 launch; ?yoursong=1 previews it in a tab where it's off.

import { session } from './storage.js';

/** The launch's one switch. */
export const YOUR_SONG = true;
/** With it, lesson 1 opens on hearing the chord first, with no reading screen (experiment mic2's arm b). Off alone if first notes fall. */
export const HEAR_FIRST = true;
/** Kept on this device: when lesson 1 ended with the song and no part of it theirs (no mic, or no note). */
export const SONG_OFFERED = 'stackapella.songOffered';
const PREVIEW = 'stackapella.yourSong'; // this tab previews it: '1'

/** Whether Your first song is on here: launched, or previewed in this tab (?yoursong=1, and 0 to stop). */
export function yourSongOn() {
    const asked = new URLSearchParams(location.search).get('yoursong');
    if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');
    return YOUR_SONG || session.get(PREVIEW) === '1';
}

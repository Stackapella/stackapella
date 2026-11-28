// Day one's note, kept for day 7 (docs/first-week-plan.md change 4; Hillel's yes, 2026-11-23): the last 2 seconds of
// lesson 1's held note, kept in this device's own database (the `meta` store, never synced, never sent), so the first
// week's card can play "day one beside today". Deleted on day 14, when the card is put away (Got it), and with
// everything else when the device is cleared.

import { get, put, remove } from './db.js';

const KEY = 'dayOneNote';
const KEEP_DAYS = 14;
const DAY = 86400000;

/** Keeps day one's note once: `clip` { samples, sampleRate }, `note` (MIDI) and when. A later lesson 1 never replaces it. */
export async function keepDayOne(clip, note, at = Date.now()) {
    if (!clip?.samples?.length || typeof note !== 'number') return;
    if (await get('meta', KEY).catch(() => null)) return;
    await put('meta', { samples: clip.samples, sampleRate: clip.sampleRate, note, at }, KEY);
}

/** Day one's note, or null (none kept, or past day 14, when it goes). */
export async function dayOneNote(at = Date.now()) {
    const kept = await get('meta', KEY).catch(() => null);
    if (!kept) return null;
    if (at - kept.at >= KEEP_DAYS * DAY) {
        await forgetDayOne();
        return null;
    }
    return kept;
}

export const forgetDayOne = () => remove('meta', KEY).catch((error) => console.warn('Day one\'s note was not deleted', error));

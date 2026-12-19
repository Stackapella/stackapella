// Your first song's thread on Home (docs/first-song-plan.md, days 2 to 4): the song under way, read from this device, and the
// card that says it. It's the first line of Amazing Grace, or the song a song or part page brought them to
// (js/arrived-song.js), whichever they sang last. With the song off (js/your-song-on.js), only a song already begun carries on:
// the first song with a part kept, or the song this device's Home already led with; nobody new is offered one.

import { markRaw, reactive } from 'vue';
import { arrivalPart, arrivalSong } from './already-sing.js';
import { part1B } from './experiments/part1.js';
import { allWords } from './i18n.js';
import { local } from './storage.js';
import { SONG_OFFERED, yourSongOn } from './your-song-on.js';

const DAY = 86400000;
const LEADS_DAYS = 14; // after the last part sung, as long as its emails go; then the song is among Your songs, and Home is as it was
const OFFERED_DAYS = 7; // and with nothing sung
const SEEN = 'stackapella.songCard'; // '1' while this device's Home has the card, so the next load keeps its place

/** `song`: `{ sung, next }` while a part is still to sing (and an arrived song's `project`, `title` and `parts`; the first song's `song` is its project's id), else null. `Card`: how it's drawn, in with it. */
export const songThread = reactive({ read: false, song: null, Card: null });

/** The song leads Home: it's under way, or it was here last time and isn't read yet. */
export const songLeads = () => (songThread.read ? !!songThread.song : local.get(SEEN) === '1');

/** The song Home leads with: theirs while a part is left to sing, or none sung yet once lesson 1 has told them of it. Pure. */
export function leading(song, offeredAt, now = Date.now()) {
    if (song) return song.next && now - song.at < LEADS_DAYS * DAY ? song : null;
    return offeredAt && now - offeredAt < OFFERED_DAYS * DAY ? { sung: [], next: 'held' } : null;
}

/** Of the first song and the one they arrived at, the one Home leads with: whichever was sung last. Pure. */
export function leadingOf(first, arrived, offeredAt, now = Date.now()) {
    const begun = [first, arrived].filter((song) => song && leading(song, 0, now)).sort((a, b) => b.at - a.at)[0];
    return begun ?? (arrived ? null : leading(first, offeredAt, now)); // (a song of theirs kept: lesson 1's isn't offered over it)
}

/**
 * The song they arrived at, with a part of it theirs, or null. In part1's arm b (docs/part1-test-plan.md) it counts from the
 * first open, nothing sung yet, the part they came for next until it's theirs.
 */
async function arrived() {
    const id = arrivalSong();
    if (!id) return null;
    const [{ arrivedSong }, { loadProjects, projects }, { learning }] = await Promise.all([import('./arrived-song.js'), import('./stores/projects.js'), import('./stores/learning.js')]);
    if (!projects.loaded) await loadProjects();
    const part = arrivalPart();
    const came = part1B() && part?.song === id ? part : null;
    return arrivedSong(id, projects.list, learning.progress?.range ?? null, came);
}

/** Whether this device keeps a project of the first song (a part of it sung), from the projects Home has loaded anyway. */
async function firstSongKept() {
    const { loadProjects, projects } = await import('./stores/projects.js');
    if (!projects.loaded) await loadProjects();
    return projects.list.some((project) => project.yourSong);
}

/** Reads the song, and the card with it. */
export async function readSongThread() {
    try {
        const on = yourSongOn();
        // Off: a song already under way here carries on (its project kept on this device, or Home led with it last time);
        // nothing new is offered or picked up, and nobody else's Home reads the song's store.
        // part1's arm b leads with the song they came for, the switch off as it is.
        if (!on && local.get(SEEN) !== '1' && !part1B() && !(await firstSongKept())) {
            songThread.read = true;
            return;
        }
        const { yourSong } = await import('./your-song.js');
        const mine = await yourSong();
        if (mine) local.set(SONG_OFFERED, ''); // begun: deleted later, it isn't offered again
        const song = leadingOf(mine, await arrived(), on ? Number(local.get(SONG_OFFERED)) : 0);
        if (song && !songThread.Card) {
            const [{ SongCard }] = await Promise.all([import('./components/song-end.js'), allWords()]);
            songThread.Card = markRaw(SongCard);
        }
        songThread.song = song;
        local.set(SEEN, song ? '1' : '');
    } catch (error) {
        console.error('Your first song could not be read', error);
    }
    songThread.read = true;
}

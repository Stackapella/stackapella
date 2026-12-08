// Your first song's thread on Home (docs/first-song-plan.md, days 2 to 4): the song under way, read from this device, and the
// card that says it. Nothing is read, and nothing changes, with the song off (js/your-song-on.js).

import { markRaw, reactive } from 'vue';
import { allWords } from './i18n.js';
import { local } from './storage.js';
import { SONG_OFFERED, yourSongOn } from './your-song-on.js';

const DAY = 86400000;
const LEADS_DAYS = 14; // after the last part sung, as long as its emails go; then the song is among Your songs, and Home is as it was
const OFFERED_DAYS = 7; // and with nothing sung
const SEEN = 'stackapella.songCard'; // '1' while this device's Home has the card, so the next load keeps its place

/** `song`: `{ sung, next }` while a part is still to sing, else null. `Card`: how it's drawn, in with it. */
export const songThread = reactive({ read: false, song: null, Card: null });

/** The song leads Home: it's under way, or it was here last time and isn't read yet. */
export const songLeads = () => (songThread.read ? !!songThread.song : yourSongOn() && local.get(SEEN) === '1');

/** The song Home leads with: theirs while a part is left to sing, or none sung yet once lesson 1 has told them of it. Pure. */
export function leading(song, offeredAt, now = Date.now()) {
    if (song) return song.next && now - song.at < LEADS_DAYS * DAY ? song : null;
    return offeredAt && now - offeredAt < OFFERED_DAYS * DAY ? { sung: [], next: 'held' } : null;
}

/** Reads the song, and the card with it. */
export async function readSongThread() {
    if (!yourSongOn()) return;
    try {
        const { yourSong } = await import('./your-song.js');
        const mine = await yourSong();
        if (mine) local.set(SONG_OFFERED, ''); // begun: deleted later, it isn't offered again
        const song = leading(mine, Number(local.get(SONG_OFFERED)));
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

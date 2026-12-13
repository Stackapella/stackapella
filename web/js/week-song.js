// One song for the week (docs/retention-batch-2026-11-30.md item 4; ai-marketing's words): on the singer's first return
// (days 1 to 6), Home's course card asks once to pick a song to sing by next week, from three in their range (carols while
// it's their season); the pick becomes the card's second line, and a lesson end offers its next phrase for seven days, then
// nothing (no "time's up"). Kept on this device only: the song and part, the day picked and the next phrase; never sent.
import { askAllowed, readLedger } from './ask-ledger.js';
import { local } from './storage.js';
import { yourSongOn } from './your-song-on.js';

const KEY = 'stackapella.weekSong'; // { song, part, title, partName, picked: 'YYYY-MM-DD', phrase: next to sing (from 0), total?, sungOn? }
const ASKED = 'stackapella.weekSongAsked'; // '1' once the ask has been answered (a pick or Not now)
const DAY = 86400000;
export const ASK = 'week_song'; // its name in the ask ledger
export const WEEK_DAYS = 7;
export const localDay = (at = Date.now()) => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);


/** The pick, or null. */
export function weekSong() {
    try {
        const kept = JSON.parse(local.get(KEY) || 'null');
        return kept?.song && kept.part ? kept : null;
    } catch (error) {
        console.info('The song for the week was unreadable', error?.message ?? error);
        return null;
    }
}

/** The pick while its week lasts (the day picked and six more), else null. */
export function weekSongNow(at = Date.now(), kept = weekSong()) {
    if (!kept?.picked) return null;
    const days = Math.round((Date.parse(localDay(at)) - Date.parse(kept.picked)) / DAY);
    return days >= 0 && days < WEEK_DAYS ? kept : null;
}

/**
 * Whether the ask is due: a return on days 1 to 6, nothing picked, never answered, and the ask ledger's day free for it
 * (js/ask-ledger.js: one ask a day across install, reminders and accounts; the UX look, 2026-12-01). `allowed` for the tests.
 * Never with your first song on (`quiet`, for the tests): their song is already started (a pick already made runs out its week).
 */
export function weekSongAskDue({ days, picked = !!weekSong(), asked = local.get(ASKED) === '1', allowed = askAllowed(ASK, readLedger()), quiet = yourSongOn() }) {
    return !quiet && Number.isInteger(days) && days >= 1 && days <= 6 && !picked && !asked && allowed;
}

/** A song picked: kept for the week, from its first phrase. */
export function pickWeekSong({ song, part }, { title = song.title, partName = part.name, at = Date.now() } = {}) {
    local.set(KEY, JSON.stringify({ song: song.id, part: part.key, title, partName, picked: localDay(at), phrase: 0 }));
    local.set(ASKED, '1');
}

/** Not now: the ask doesn't come again. */
export function weekSongNotNow() {
    local.set(ASKED, '1');
}

/** The next phrase went to be sung: the line moves on (`total`, the song's phrases, once known: past it, the whole song). */
export function weekSongSung(total = null, at = Date.now()) {
    const kept = weekSong();
    if (!kept) return;
    const phrase = Math.min((kept.phrase ?? 0) + 1, Number.isInteger(total) ? total : Infinity);
    local.set(KEY, JSON.stringify({ ...kept, phrase, sungOn: new Date(at).toDateString(), ...(Number.isInteger(total) ? { total } : {}) }));
}

/** The song's phrase count, once read (Home's line says "phrase 2 of 4"); kept only for the same pick. */
export function weekSongTotal(song, total) {
    const kept = weekSong();
    if (kept?.song === song && Number.isInteger(total) && total > 0 && kept.total !== total) local.set(KEY, JSON.stringify({ ...kept, total }));
}

/** Whether every phrase has been sung once: the line becomes "sing it through". */
export const weekSongWhole = (kept) => Number.isInteger(kept?.total) && kept.phrase >= kept.total;

/**
 * Opens the week's song (a lesson's end, Home's Today line): its own copy (or a new one) in Sing on the next phrase, part by
 * part; every phrase in, the whole song with the others (?arrival=sung). Loaded on the tap, so neither carries any of it.
 * Counted as week_song_sing. Rejects when it couldn't open.
 */
export async function openWeekSong() {
    const kept = weekSongNow();
    if (!kept) return;
    const [{ count }, { loadTemplate, phrases }, { loadProjects, projects, startFromTemplate }, { ownCopy }, { navigate }] = await Promise.all([import('./usage.js'), import('./templates.js'), import('./stores/projects.js'), import('./group-songs.js'), import('./router.js')]);
    count('week_song_sing');
    if (!projects.loaded) await loadProjects();
    const template = await loadTemplate(kept.song);
    const project = ownCopy(kept.song) ?? (await startFromTemplate(template, { focusKey: kept.part }));
    const whole = weekSongWhole(kept);
    if (!whole) weekSongSung(phrases(template)?.length ?? null);
    const part = encodeURIComponent(kept.part);
    navigate(`/p/${encodeURIComponent(project.id)}/sing?part=${part}` + (whole ? '&arrival=sung' : `&phrase=${Math.min(kept.phrase, Math.max(0, (phrases(template)?.length ?? 1) - 1))}`));
}

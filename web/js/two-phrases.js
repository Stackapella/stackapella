// Tomorrow's two phrases (docs/next-features-2026-11-29.md item 4): after a song take, the one or two phrases sung least
// well become tomorrow's, named as Sing names them ("phrases 2 and 3"), with about how long they take. From the next day Home's card for that song opens
// Sing on the first of them (its phrase practice, ?part=&phrase=), and the wrap's calendar entry names them. Kept on
// this device only (stackapella.tomorrowPhrases, one entry a song), and gone after 7 days or once a later take of the
// part replaces it. Pure but for the storage at the end.

import { t } from './i18n.js';
import { local } from './storage.js';

const KEY = 'stackapella.tomorrowPhrases';
const KEEP_DAYS = 7;
const MOST = 2; // phrases a day
const STEADY = 90; // a phrase at or over this with no trouble isn't one to go over
const PASSES = 6; // a phrase sung about this many times, listening and singing: "about N minutes"

/** A day on the device's clock, as YYYY-MM-DD. */
export const dayOf = (at) => {
    const d = new Date(at);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * The phrases to go over tomorrow, from a take's review (report.js phraseReview: `[{ index, percent, troubles }]`) and the
 * song's phrases (`[{ startBeat, endBeat, startSeconds, endSeconds }]`): the lowest one or two that had trouble or fell
 * under STEADY, in the song's order, and about how many minutes they take. Null when the take went well throughout.
 * Phrases, not bars: Sing's report and Coach number the phrases ("Phrase 2"), and most singers don't read bar numbers.
 */
export function pickPhrases(review = [], phrases = []) {
    const weak = review
        .filter((p) => phrases[p.index] && (p.troubles?.length || p.percent < STEADY))
        .sort((a, b) => a.percent - b.percent || (b.troubles?.length ?? 0) - (a.troubles?.length ?? 0))
        .slice(0, MOST)
        .map((p) => p.index)
        .sort((a, b) => a - b);
    if (!weak.length) return null;
    const seconds = weak.reduce((sum, i) => sum + Math.max(0, (phrases[i].endSeconds ?? 0) - (phrases[i].startSeconds ?? 0)), 0);
    return { phrases: weak, minutes: Math.max(1, Math.round((seconds * PASSES) / 60)) };
}

/** "phrase 3", or "phrases 2 and 3": Sing's own numbers (1-based). */
export function phrasesWords(indices = []) {
    const [a, b] = indices.map((i) => i + 1);
    return b === undefined ? t('twoPhrases.phrase', { n: a }) : t('twoPhrases.phrases', { a, b });
}

/** The report's line: tomorrow's phrases, and about how long they take. */
export const tomorrowLine = (pick) => (pick ? t('twoPhrases.tomorrow', { phrases: phrasesWords(pick.phrases), minutes: pick.minutes }) : '');

function read() {
    try {
        return JSON.parse(local.get(KEY) || '{}') ?? {};
    } catch (error) {
        console.info('Tomorrow\'s phrases were unreadable', error?.message ?? error);
        return {};
    }
}

/** A take's pick kept for the song's project (or, with none, that project's entry dropped: the part went well). */
export function keepTomorrow({ projectId, title, partKey, pick, at = Date.now() }) {
    if (!projectId) return;
    const all = read();
    if (pick) all[projectId] = { title, partKey, phrases: pick.phrases, minutes: pick.minutes, day: dayOf(at), at };
    else if (all[projectId]?.partKey === partKey) delete all[projectId];
    else return;
    for (const [id, entry] of Object.entries(all)) if (at - (entry.at ?? 0) > KEEP_DAYS * 86400000) delete all[id];
    local.set(KEY, JSON.stringify(all));
}

/** A project's phrases for today: kept on an earlier day, within 7 days; else null. */
export function tomorrowFor(projectId, now = Date.now()) {
    const entry = read()[projectId];
    if (!entry || entry.day >= dayOf(now) || now - entry.at > KEEP_DAYS * 86400000) return null;
    return entry;
}

/** The newest entry kept today, for the wrap's calendar entry (read on the day: "Go over phrases 2 and 3 in Amazing Grace"); else ''. */
export function calendarLine(now = Date.now()) {
    const today = Object.values(read()).filter((e) => e.day === dayOf(now)).sort((a, b) => b.at - a.at)[0];
    return today ? t('twoPhrases.calendar', { phrases: phrasesWords(today.phrases), song: today.title ?? '' }) : '';
}

/** Sing's address on the first of them: the part, Coach on that phrase. */
export const phraseAddress = (projectId, entry) => `/p/${encodeURIComponent(projectId)}/sing?part=${encodeURIComponent(entry.partKey)}&phrase=${entry.phrases[0]}`;

// Your first harmony line (docs/first-week-plan.md change 5): the alto's first line of Michael, Row the Boat Ashore
// (beats 0 to 16: A4 held through the tune, B flat on "lu-", then back), sung over the singer's own kept tune, by days
// 5 to 7. Offered in two existing places, at most once a day between them: the chord-again result from day 4 (3 of 5
// seconds or more), and Home's Michael, Row card once its tune is kept. Sing opens on the alto, that phrase, part by
// part (its Coach: hear it, learn it with the guide, then sing it over the tune), its take kept as any take is.

import { local } from './storage.js';
import { count } from './usage.js';
import { yourSongOn } from './your-song-on.js';

export const H1 = { templateId: 'michael-row', tuneKey: 'soprano', partKey: 'alto', phrase: 0 };
export const CHORD_SECONDS_FOR_IT = 3; // the chord-again result that opens the offer: held 3 of 5 seconds or more
export const FROM_DAY = 3; // days since the start (0 on day one): day 4 on

const OFFERED = 'stackapella.h1Offered'; // the day an offer last showed, and where
const today = () => new Date().toDateString();

/** A project's parts with takes (stores/projects.js yourParts): the tune kept, the line not yet sung. Pure. */
export const tuneKept = (project) => project?.template?.id === H1.templateId && (project.yourParts ?? []).includes(H1.tuneKey);
export const lineSung = (project) => project?.template?.id === H1.templateId && (project.yourParts ?? []).includes(H1.partKey);

/**
 * Whether the offer may show at `place` ('chord' or 'home') now: at most one place a day (the one that showed first
 * keeps it), never once the line is sung, nor with your first song on (`quiet`), which does the same. Pure on the record it's given.
 */
export function offerAllowed(place, { sung = false, record = null, day = today(), quiet = yourSongOn() } = {}) {
    if (sung || quiet) return false;
    return !record || record.day !== day || record.place === place;
}

/** The offer is on screen at `place`: today's slot kept for it, counted once a day (h1_shown:<place>). */
export function offerShown(place) {
    let record = null;
    try {
        record = JSON.parse(local.get(OFFERED) || 'null');
    } catch (error) {
        console.info('The harmony line record was unreadable', error?.message ?? error);
    }
    if (record?.day === today() && record.place === place) return;
    local.set(OFFERED, JSON.stringify({ day: today(), place }));
    count(`h1_shown:${place}`);
}

/** The record (for offerAllowed). */
export function offerRecord() {
    try {
        return JSON.parse(local.get(OFFERED) || 'null');
    } catch (error) {
        console.info('The harmony line record was unreadable', error?.message ?? error);
        return null;
    }
}

/** Sing's address for the line: the alto, its first phrase, part by part (Sing's ?part= and ?phrase= hooks). */
export const lineAddress = (projectId) => `/p/${encodeURIComponent(projectId)}/sing?part=${H1.partKey}&phrase=${H1.phrase}&h1=1`;

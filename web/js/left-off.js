// Where a singer left off, kept on this device for week one's returning days (docs/retention-batch-2026-11-30.md, item 3):
// the free course's lesson they stopped in, at its step, and the last song part they sang, at its phrase. Home's Today line
// reads them on a return in days 1 to 6 (js/home-today.js weekOnePick). Never sent anywhere; a category of nothing.

import { local } from './storage.js';
import { dayOf } from './course.js';

const LESSON = 'stackapella.lessonStopped'; // { id, step, day }: a free course lesson left before its end
const SONG = 'stackapella.songLeft'; // { projectId, partKey, next, day }: a song part sung, and its next phrase (index)

function read(key) {
    try {
        return JSON.parse(local.get(key) || 'null');
    } catch (error) {
        console.info('A left-off record was unreadable', error?.message ?? error);
        return null;
    }
}

/** A lesson reached `step` (past its first): kept as the one stopped in, until it ends. */
export function lessonReached(id, step) {
    if (!id || !(step > 0)) return;
    local.set(LESSON, JSON.stringify({ id, step, day: dayOf() }));
}

/** The lesson ended (or was left from its start): nothing stopped in it any more. */
export function lessonEnded(id) {
    if (read(LESSON)?.id === id) local.set(LESSON, '');
}

export const lessonStopped = () => read(LESSON);

/** A song part's take: the phrase to sing next (an index), or null when the take reached the song's end. */
export function songSung(projectId, partKey, next) {
    if (!projectId || !partKey) return;
    local.set(SONG, JSON.stringify({ projectId, partKey, next, day: dayOf() }));
}

export const songLeft = () => read(SONG);

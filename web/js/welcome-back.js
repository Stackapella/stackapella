// Our host's welcome back (docs/human-voice-plan.md; the coordinator, 2026-12-11): on Home, the first visit on a day after a day
// or more away, one short spoken line over the lead card. back-3 after a week or more away, else back-1 and back-2 in turn.
// Once a day: played or skipped it's gone for the day, and a later tab that day never has it. Only for someone who has sung
// before, only in English (no Spanish host yet), and only when the clip is recorded: no recording, no row. Switched off until
// her three takes are accepted; ?welcomeback=1 previews it in a tab while it's off, read as the app starts.

import { daysAway } from './asks.js';
import { local, session } from './storage.js';
import { learning } from './stores/learning.js';

/** The one switch. */
export const WELCOME_BACK = true; // on since 2026-12-14, with unit 1 voices (docs/decisions.md)
const PREVIEW = 'stackapella.welcomeBackPreview'; // this tab previews it: '1'
const DAY = 'stackapella.welcomeBack'; // the last local day it was offered here (YYYY-MM-DD), nothing else
const TURN = 'stackapella.welcomeBackTurn'; // the last of back-1 and back-2 offered: '1' or '2'
const TAB = 'stackapella.welcomeBackSlot'; // this tab's line, until it's played or skipped ('' once it has been)

export const BACK = ['stackapella-course.back-1', 'stackapella-course.back-2', 'stackapella-course.back-3'];
export const LONG_AWAY = 7; // days: then back-3, the line for a long gap

const asked = new URLSearchParams(location.search).get('welcomeback');
if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');

export const welcomeBackOn = () => WELCOME_BACK || session.get(PREVIEW) === '1';

const localDay = (at = Date.now()) => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Pure: the line for a visit `away` days after the last, `turn` the last of the pair offered; null for no line. */
export function backLine(away, turn) {
    if (!(away >= 1)) return null;
    if (away >= LONG_AWAY) return BACK[2];
    return turn === '1' ? BACK[1] : BACK[0];
}

/** Whether they've sung before: a lesson with stars. */
const sungBefore = () => Object.values(learning.progress.lessons ?? {}).some((lesson) => lesson?.stars);

/**
 * This tab's line, or null: settled on the first ask (the day and the turn kept then), the same line after that until it's
 * played or skipped (welcomeBackDone).
 */
export function welcomeBackSlot(now = Date.now()) {
    if (!welcomeBackOn()) return null;
    const kept = session.get(TAB);
    if (kept !== null) return kept || null;
    if (!learning.loaded || !sungBefore() || local.get(DAY) === localDay(now)) return null;
    const slot = backLine(daysAway(now), local.get(TURN));
    if (!slot) return null;
    local.set(DAY, localDay(now));
    if (slot !== BACK[2]) local.set(TURN, slot === BACK[0] ? '1' : '2');
    session.set(TAB, slot);
    return slot;
}

// The row and its player (components/welcome-back.js), for a tab that may have a line: back after a day or more, known as the app
// starts. Home's own load brings it (main.js), so it's there from Home's first drawing and nothing moves; a first visit, or a
// second look on the same day, never loads it.
let row = null;
let coming = null;

/** The row's component, or null: this tab has no line, or it didn't come (then Home is as it is without one). */
export const welcomeBackRow = () => row;

/** Loads the row for a tab that may have a line. Never fails. */
export function loadWelcomeBack({ away = daysAway(), load = () => import('./components/welcome-back.js') } = {}) {
    if (!welcomeBackOn() || !(away >= 1)) return Promise.resolve();
    coming ??= load().then(
        (m) => {
            row = m.WelcomeBack;
        },
        (error) => console.info('The welcome back did not load', error?.message ?? error),
    );
    return coming;
}

/** Played to its end or skipped: gone for the day. */
export const welcomeBackDone = () => session.set(TAB, '');

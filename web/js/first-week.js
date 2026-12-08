// A singer's first week, and when it began: the one place that says (Hillel, 2026-12-08). `startedAt` is set only by
// Home's Start and "I already sing", so someone who came straight to a lesson, or who only sings songs, never had a date,
// and no date was read as week one for good. Here the date is also worked out from what's kept: the earliest lesson in any
// course, day practised, or song of their own. Nothing is written: `startedAt` still means the course was begun on Home
// (Start and "I already sing" show until then), and the experiments still read it.

import { reactive } from 'vue';

/**
 * Every new singer's week counts from the first time they sang, by whatever link. Off until 2026-12-16, with the first song
 * (js/your-song-on.js): until then someone without a date is dated only once a week has passed, so nobody's first seven
 * days change under the 12-13 to 12-15 reads.
 */
export const DATE_NEW_SINGERS = false;

export const WEEK = 7 * 86400000;

/** The earliest song of their own on this device (ms), or null: stores/learning.js and stores/projects.js keep it. */
export const ownSong = reactive({ at: null });

const real = (at) => Number.isFinite(at) && at > 0;
const earliest = (dates) => {
    const kept = dates.filter(real);
    return kept.length ? Math.min(...kept) : null;
};

/** When the earliest of these songs was made: their own, never a friend's shared with them. */
export const earliestSong = (projects) => earliest(projects.filter((p) => !p.shared && !p.deleted).map((p) => p.createdAt));

/** A day practised ('YYYY-MM-DD'), as the last moment of it here: never earlier than they really sang. */
function endOf(day) {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}

/**
 * When they first sang, as far as what's kept shows (ms), or null. A lesson sung again carries its latest date and a course
 * started over has no lessons, so the days practised, which both keep, count too.
 */
export function firstSang(progress, songAt = ownSong.at) {
    const courses = Object.values(progress?.courses ?? {}).map((course) => course?.lessons);
    const lessons = [progress?.lessons, ...courses].flatMap((kept) => Object.values(kept ?? {}).map((lesson) => lesson?.at));
    const days = Object.entries(progress?.practice ?? {}).filter(([, seconds]) => seconds > 0).map(([day]) => endOf(day));
    return earliest([...lessons, ...days, songAt]);
}

/**
 * When their first week began (ms), or null while that isn't known (read as week one). The course's start when there's one,
 * unless they'd sung for a week before it: pressing Start never puts them back in week one.
 */
export function weekStart(progress, now = Date.now(), { songAt = ownSong.at, everyone = DATE_NEW_SINGERS } = {}) {
    const began = progress?.startedAt || null;
    const sang = firstSang(progress, songAt);
    if (sang === null) return began;
    if (began) return everyone || began - sang >= WEEK ? Math.min(began, sang) : began;
    return everyone || now - sang >= WEEK ? sang : null;
}

/** Past their first week; nobody without a date is. */
export function pastFirstWeek(progress, now = Date.now(), options = {}) {
    const start = weekStart(progress, now, options);
    return start !== null && now - start >= WEEK;
}

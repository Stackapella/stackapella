// One path's merge (js/one-path.js; the contract's rule), on its own so course.js's progress merge, on every first screen,
// doesn't bring the rest of One path with it (the app prefetch budget, 2026-12-11). Pure.

export const PIECES = ['warmUp', 'lesson', 'song'];
export const FIRST_SONG = 'amazing-grace';
export const MAX_DAYS = 60; // the days kept (ai-backend's limit)

/** The days of a path as a map by date. */
const byDate = (days = []) => new Map(days.map((d) => [d.date, d]));
const earlier = (a, b) => (a && b ? Math.min(a, b) : (a ?? b ?? null));

/** The song a path's lines are of. */
export const songNow = (path) => path?.song ?? FIRST_SONG;

/** When a path's song was last ticked (ms), or 0. */
const lastSong = (path) => Math.max(0, ...(path?.days ?? []).map((d) => d.song ?? 0));

/**
 * Two devices' paths as one (the contract's rule): the higher round wins; within a round the earlier start, the later Not now,
 * and every date from both, each piece at its earlier time; another song on each, the one further along with its line (ticked
 * later, or just moved on), else the higher line.
 */
export function mergePath(mine, theirs) {
    if (!mine || !theirs) return mine ?? theirs ?? null;
    if ((mine.round ?? 1) !== (theirs.round ?? 1)) return (mine.round ?? 1) > (theirs.round ?? 1) ? mine : theirs;
    // Another song on each: the one ticked later; ticked at the same time, the one that just moved on (its line the lower).
    const later = lastSong(mine) - lastSong(theirs);
    const ahead = songNow(mine) === songNow(theirs) ? null : later ? (later > 0 ? mine : theirs) : (mine.phrase ?? 0) <= (theirs.phrase ?? 0) ? mine : theirs;
    const a = byDate(mine.days);
    const b = byDate(theirs.days);
    const days = [...new Set([...a.keys(), ...b.keys()])].sort().slice(-MAX_DAYS).map((date) => {
        const x = a.get(date) ?? {};
        const y = b.get(date) ?? {};
        return Object.fromEntries([['date', date], ...PIECES.map((p) => [p, earlier(x[p], y[p])]).filter(([, at]) => at)]);
    });
    const notNow = [mine.notNowAt, theirs.notNowAt].filter(Boolean);
    return {
        ...theirs,
        ...mine,
        startedAt: earlier(mine.startedAt, theirs.startedAt),
        notNowAt: notNow.length ? Math.max(...notNow) : null,
        ...(ahead ? { song: ahead.song ?? null, phrase: ahead.phrase ?? 0 } : { phrase: Math.max(mine.phrase ?? 0, theirs.phrase ?? 0) }),
        days,
    };
}

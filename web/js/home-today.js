// Home's "Today" line (docs/home-returning-plan.md, approved by Hillel 2026-11-01; shipped to all 2026-11-29, ret1 ended):
// one suggestion for a singer past their first week, inside the course card, the first that fits:
// back after a gap (a warm-up), stuck on one lesson (try it slower), the free course finished (a song
// in your range, then a course), or in game mode on a day with nothing else, today's challenge.
// Never a count of missed days, never a lost streak. Pure, unit-tested in tests/home-today.test.js;
// what it reads is this device's own (nothing sent but the anonymous counts).

export const AWAY_DAYS = 4; // days away that make a gap
export const STUCK_DAYS = 3; // days on the same next lesson
export const STUCK_PRACTICE = 2; // days sung in that time (so it's a struggle, not a break)
export const SLOWER = 0.85; // the slower try: a lesson's tempo, as Sing's slower speed

const DAY = 86400000;
const gap = (from, to) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / DAY));

/**
 * Where the next lesson's watch stands, from the one kept (`{ id, day }` or null): kept as it is
 * while the next lesson is the same, else started again today. Returns what to keep.
 */
export function watchNext(kept, lessonId, today) {
    return kept?.id === lessonId && kept.day ? kept : { id: lessonId, day: today };
}

/**
 * Whether the singer is stuck on `watch.id`: it has been the next lesson for STUCK_DAYS or more, and
 * they sang on STUCK_PRACTICE or more of those days (`practice`: 'YYYY-MM-DD' -> seconds), today
 * included. `said`: the lesson it was said for ({ id, day }), said once a lesson (all that day).
 */
export function isStuck(watch, practice, today, said = null) {
    if (!watch?.id || gap(watch.day, today) < STUCK_DAYS) return false;
    if (said?.id === watch.id && said.day !== today) return false;
    const sung = Object.entries(practice ?? {}).filter(([day, seconds]) => day >= watch.day && day <= today && seconds > 0).length;
    return sung >= STUCK_PRACTICE;
}

/**
 * The case for today, or null: 'gap', 'stuck', 'done' or 'daily', the first that fits.
 * - `away`: whole days since the app was last opened here (js/asks.js daysAway);
 * - `workoutOpen`: today's workout can still be had (Plus, or a free one not yet used today);
 * - `stuck`: from isStuck; `finished`: every lesson open to them has stars;
 * - `daily`: game mode's challenge is on and there is one today.
 */
export function todayCase({ away = 0, workoutOpen = false, stuck = false, finished = false, daily = false } = {}) {
    if (away >= AWAY_DAYS && workoutOpen) return 'gap';
    if (stuck && !finished) return 'stuck';
    if (finished) return 'done';
    if (daily) return 'daily';
    return null;
}

/**
 * Today has one pick (the whole-app UX review's item 14, Hillel, 2026-11-29): the line is Home's only
 * suggestion, the first that fits of: back after a gap (the workout), stuck on a lesson, tomorrow's phrases of a song
 * kept from an earlier day's take (`phrases`, the UX check of 2026-11-29: a pick, not a line of its own), the next part of a song
 * (`next`), the free course finished, today's song, else today's workout (`workout`, so the workout stays findable
 * once its band shows only when picked). todayCase is the order it replaced, kept for its tests. Pure.
 */
export function onePick({ away = 0, workoutOpen = false, stuck = false, phrases = false, next = false, finished = false, daily = false } = {}) {
    if (away >= AWAY_DAYS && workoutOpen) return 'gap';
    if (stuck && !finished) return 'stuck';
    if (phrases) return 'phrases';
    if (next) return 'next';
    if (finished) return 'done';
    if (daily) return 'daily';
    return workoutOpen ? 'workout' : null;
}

/**
 * Week one's returning days (days 1 to 6, never the arrival day) get the one pick too (docs/retention-batch-2026-11-30.md,
 * item 3), the first that fits: the free course's lesson they stopped in (`stopped`), tomorrow's phrases of a song kept
 * from an earlier day's take (`phrases`: the UX expert, 2026-12-01, one pick in week one too, not a line on the song's
 * card), the last song part sung's next phrase (`song`), today's song once the day's minutes are sung (`daily`, as week
 * one already had it), else today's workout once the free course's day is done (`dayDone`). Nothing on a return that has
 * none of these. Pure.
 */
export function weekOnePick({ stopped = false, phrases = false, song = false, daily = false, dayDone = false } = {}) {
    if (stopped) return 'resume';
    if (phrases) return 'phrases';
    if (song) return 'song';
    if (daily) return 'daily';
    return dayDone ? 'workout' : null;
}

/**
 * Home v2's plan for today (home-v2-spec.md section 2): its steps in order and which holds the one primary. `pick`: the
 * Today line's case (onePick or weekOnePick) or null; `lessonDone`: a lesson finished today; `pickDone`: the pick's own
 * record says done today; `finished`: no lesson waits; `director`: something else holds the page's one primary (your first song under way), so nothing here does.
 * Step 1 is the lesson and Step 2 the pick; back after days away (gap) the workout comes first. resume and stuck are
 * the lesson itself, so they ride inside its step (`carried`) and the plan is one step. The primary is the first step
 * not done today; both done, the lesson's (Next lesson). Pure.
 */
export function planSteps({ pick = null, lessonDone = false, pickDone = false, finished = false, director = false } = {}) {
    const carried = pick === 'resume' || pick === 'stuck';
    const steps = !pick || carried ? ['lesson'] : pick === 'gap' ? ['pick', 'lesson'] : ['lesson', 'pick'];
    if (director) return { steps, carried, primary: null };
    if (carried) return { steps, carried, primary: pick === 'stuck' ? 'pick' : 'lesson' };
    if (!pick) return { steps, carried, primary: finished ? null : 'lesson' };
    const done = { lesson: finished || lessonDone, pick: pickDone };
    return { steps, carried, primary: steps.find((step) => !done[step]) ?? (finished ? 'pick' : 'lesson') };
}

/** The step to pick a lesson up at: where it was left, never past its last scored step (`lastScored`), so it still earns stars. */
export const resumeAt = (step, lastScored) => (lastScored >= 0 ? Math.min(step, lastScored) : step);

export const PHRASE_SLACK = 0.5; // seconds a take may stop short of a phrase's end and still have sung it

/**
 * The phrase to sing next after a take (an index), or null once the song's end was reached: the one after the phrase sung
 * (`phrase`, Coach's), else the first the take didn't reach the end of (`ends`, each phrase's end in seconds; `upTo`, the take's).
 */
export function nextPhrase({ phrase = null, ends = [], upTo = 0 } = {}) {
    if (phrase !== null) return phrase + 1 < ends.length ? phrase + 1 : null;
    const at = ends.findIndex((end) => end > upTo + PHRASE_SLACK);
    return at >= 0 ? at : null;
}

/** The workout's band shows (arm b) only when the day's one pick is the workout. */
export const workoutPicked = (pick) => pick === 'gap' || pick === 'workout';

/** A lesson's exercise at the slower tempo (the stuck case's slower try), else as written. */
export function slowed(exercise, slower) {
    return slower && exercise ? { ...exercise, tempo: Math.round((exercise.tempo ?? 72) * SLOWER) } : exercise;
}

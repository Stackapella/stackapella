// The learner's course progress (docs/vocal-coaching-plan.md, "Storage"): kept on the device in the
// `learning` store (db.js), synced with the account from M4 (account.learning). The course itself
// is data (web/course/course.json); js/course.js holds its rules.

import { addSpent } from '../daily-cap.js';
import { placedProgress, START_UNIT } from '../already-sing.js';
import { reactive, watch } from 'vue';
import * as db from '../db.js';
import { api, askedIn } from '../api.js';
import { oneRun } from '../one-run.js';
import { fetchFile } from '../silence.js';
import { mockWanted } from '../api-mode.js';
import { addPractice, addXp, countDay, dayOf, emptyProgress, levelFor, mergeProgress, paysLessonXp, recordLesson, restartedCourse, starsFor, weekRing, xpFor } from '../course.js';
import { account } from './account.js';
import { rewards } from './appearance.js';
import { notSaved } from './session-live.js';
import { readStars } from '../new-here.js';
import { newBadges, tally, withBadges } from '../badges.js';
import { playSound } from '../sounds.js';
import { t } from '../i18n.js';
import { sayBadges } from '../game/modules.js';
import { count, countFor, tried } from '../usage.js';
import { askYes, first, goalMet } from '../funnel.js';
import { courseLessons, courseOf, recordCourseLesson, restartedCourseProgress } from '../courses.js';
import { recordBoss, unitOfBoss } from '../boss.js';
import { earliestSong, ownSong, pastFirstWeek } from '../first-week.js';
import { coursePart, lessonForPart, partsOf } from '../course-parts.js';
import { keepWithheld, withheldSongs, withholdCourse as withheldFrom } from '../withheld.js';
import { songPieces } from '../song-pieces.js';
import { yourSongOn } from '../your-song-on.js';

/** Singing in a lesson's song this long does the step that uses it (the lesson's checkUse, and Sing's Back to the lesson). */
export const SONG_USED_SECONDS = 20;
export const KEY_REACH = 6; // Lower and Higher go this many semitones either way from the note that fits
// `course` is the free course; `catalogue` lists the Plus courses and `courses` holds each live one's
// data by id (js/courses.js, docs/plus-courses-build-plan.md).
export const learning = reactive({ progress: emptyProgress(), course: null, catalogue: [], courses: {}, coursesLoaded: false, songs: null, cooldown: null, loaded: false, failed: false, epoch: 0, undoUntil: null, syncedFor: null });

const UNDO_DAYS = 30;

let loading = null;
// Saving is refused until the stored progress has been read: an empty start must never replace it.
let readOk = false;
// Another tab (the installed app beside a browser tab) saved: read its progress before going on.
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('stackapella.learning') : null;
if (tabs) tabs.onmessage = () => readProgress();

async function readProgress() {
    try {
        const kept = await db.get('learning', 'progress');
        const { placement, ...rest } = kept ?? {};
        // Before there was one way in, the first run's answer said the course had started.
        const progress = { ...emptyProgress(), ...rest, startedAt: rest.startedAt ?? (placement ? 1 : null) };
        // Before badges: what was already earned is given quietly, once (no burst of toasts).
        learning.progress = progress.badges ? progress : withBadges({ ...progress, badges: {} }, newBadges({ ...progress, badges: {} }));
        // The account's reset count this device has taken (a save from an older one is refused), and
        // a restart's snapshot while it can be undone.
        const reset = (await db.get('learning', 'reset')) ?? {};
        learning.epoch = reset.epoch ?? 0;
        learning.undoUntil = reset.undoUntil && reset.undoUntil > Date.now() ? reset.undoUntil : null;
        readOk = true;
        readStars(learning.progress); // whether they're owed the one line about stars and badges (js/new-here.js)
        // Someone who only sings songs has no lesson to be dated by: their earliest song, read only while it could matter.
        if (!pastFirstWeek(progress)) ownSong.at = earliestSong(await db.all('projects'));
    } catch (error) {
        console.error('Course progress could not be read', error);
    }
}

/** The free course's lessons finished with a star in `progress` (ids, at most 200), as auth.register's doneLessons takes them. */
export function starredLessons(progress) {
    return Object.entries(progress?.lessons ?? {})
        .filter(([id, lesson]) => (lesson?.stars ?? 0) > 0 && /^[A-Za-z0-9-]+$/.test(id))
        .map(([id]) => id)
        .slice(0, 200);
}

/**
 * What this device finished while signed out, for the sign-up mail (backend, 2026-11-12): it names the first lesson
 * still to do, so a guest who did lesson 1 isn't sent to lesson 1 again (their progress reaches the account only later).
 */
export async function doneLessons() {
    if (!readOk) await readProgress();
    return starredLessons(learning.progress);
}

/**
 * Loads the course and the learner's progress. A course that didn't load (offline, say) is tried
 * again on the next call, and `learning.failed` says so meanwhile.
 */
export function loadLearning() {
    // Not the Plus courses (a first lesson needs none of them, and on a slow line they'd hold up its
    // mic): the pages that show them call loadPlusCourses() themselves.
    loading ??= (async () => {
        const [course] = await Promise.all([fetchFile('/course/course.json').then((r) => (r.ok ? r.json() : null)).catch(() => null), readProgress()]);
        raw.course = course;
        learning.course = withholdCourse(course, appliedWithheld());
        learning.failed = !course;
        learning.loaded = true;
        if (!course) loading = null;
        return learning;
    })();
    return loading;
}

/** Song pieces on for this account (auth.config's `songPieces`, the song_pieces switch): off, lessons are read without them. */
const piecesOn = () => !!account.config?.songPieces;

/** A course as it's sung here: its song pieces only with their switch on, then the songs withheld here swapped or left out. */
const withholdCourse = (course, withheld) => withheldFrom(songPieces(course, piecesOn()), withheld);

// The courses as they came, so a change in what's withheld here (auth.config arriving, or a new list) reads them again
// (js/withheld.js: a withheld song's step sings its altSong, or is left out).
const raw = { course: null, courses: {}, applied: null };

/** The withheld songs the courses are read with now, remembered, so a config that says the same changes nothing. */
function appliedWithheld() {
    const withheld = withheldSongs(account.config);
    raw.applied = JSON.stringify([[...withheld].sort(), piecesOn()]);
    return withheld;
}

/** A lesson as its course came, before any withheld song was swapped (Learn's first-visit wait reads it). */
export function rawLesson(id) {
    for (const course of [raw.course, ...Object.values(raw.courses)]) {
        for (const unit of course?.units ?? []) {
            const found = unit.lessons?.find((l) => l.id === id) ?? (unit.boss?.id === id ? unit.boss : null);
            if (found) return found;
        }
    }
    return null;
}

function keepCourse(id, data) {
    raw.courses[id] = data;
    learning.courses[id] = withholdCourse(data, appliedWithheld());
}

// The courses read again only when the list differs from the one they were read with: auth.config arriving with the same
// list (an empty one, almost always) leaves them as they are, along with anything set on them since (a lesson's tests write
// their own steps in; week_a11y's loop step lost its lesson to the re-read).
watch(
    () => JSON.stringify([account.config?.withheldSongs ?? null, account.config?.songPieces ?? null]),
    () => {
        if (!account.config) return;
        keepWithheld(account.config);
        const withheld = withheldSongs(account.config);
        const key = JSON.stringify([[...withheld].sort(), piecesOn()]);
        if (key === raw.applied) return;
        raw.applied = key;
        if (raw.course) learning.course = withholdCourse(raw.course, withheld);
        for (const [id, data] of Object.entries(raw.courses)) learning.courses[id] = withholdCourse(data, withheld);
    },
);

const getJson = (path) => fetchFile(path).then((r) => (r.ok ? r.json() : null)).catch(() => null);

let coursesLoading = null;
let coolLoading = null;

/** The cool-down's lesson id (course/cooldown.json, the courses lead's): /cooldown opens it. */
export const COOL_DOWN = 'cool-down-1';

/** The cool-down (voice care's 2-minute, unscored lesson), loaded once, on its own page. */
export function loadCooldown() {
    coolLoading ??= getJson('/course/cooldown.json').then((data) => {
        learning.cooldown = data;
        if (!data) coolLoading = null; // not here (offline, or not yet in the content): asked again next time
        return data;
    });
    return coolLoading;
}
let firstSongLoading = null;

/** Your first song's part lessons (course/first-song.json, js/song-part.js), loaded once, as one is opened. */
export function loadFirstSong() {
    firstSongLoading ??= getJson('/course/first-song.json').then((data) => {
        learning.firstSong = data;
        if (!data) firstSongLoading = null; // not here (offline, or not yet in the content): asked again next time
        return data;
    });
    return firstSongLoading;
}

/**
 * The Plus courses, loaded once, by the pages that show them (a phone on a slow line opens its
 * first lesson without them): resolves once `learning.courses` and the catalogue are in.
 */
export function loadPlusCourses() {
    coursesLoading ??= loadCourses().finally(() => {
        learning.coursesLoaded = true;
    });
    return coursesLoading;
}

/**
 * The Plus courses: the catalogue, and each live course's lessons (a missing one is left out), each
 * kept as it arrives, so a course's page shows once its own file is in (Hillel's "blank for a
 * second": on a slow line, all of them is a few megabytes).
 */
async function loadCourses() {
    const catalogue = await loadPlusCatalogue();
    await Promise.all(catalogue.filter((c) => c.status === 'live' && c.file).map((c) => loadPlusCourse(c.id)));
}

let catalogueLoading = null;
const courseLoading = new Map();

/** The Plus courses' catalogue alone (course/plus/courses.json): their names, lines and order, none of their lessons. */
export function loadPlusCatalogue() {
    catalogueLoading ??= getJson('/course/plus/courses.json').then((data) => {
        if (!data) catalogueLoading = null; // tried again next time
        learning.catalogue = data?.courses ?? learning.catalogue;
        return learning.catalogue;
    });
    return catalogueLoading;
}

/**
 * One live course's lessons, kept as it arrives (Home's band shows three courses: it loads those three, not all 25 and
 * their 420 KB on a first visit's slow line: the speed pass, 2026-11-12). Resolves either way; a missing file stays out.
 */
export function loadPlusCourse(id) {
    if (learning.courses[id]) return Promise.resolve(learning.courses[id]);
    if (!courseLoading.has(id)) {
        courseLoading.set(id, (async () => {
            const entry = (await loadPlusCatalogue()).find((c) => c.id === id);
            const data = entry?.status === 'live' && entry.file ? await getJson(`/course/plus/${entry.file}`) : null;
            if (data) keepCourse(id, data);
            else courseLoading.delete(id);
            return data;
        })());
    }
    return courseLoading.get(id);
}

let songsLoading = null;

/**
 * The song courses (docs/song-courses-plan.md): their catalogue, course/songs/index.json, loaded
 * once when a song's page or one of their lessons asks; never with the Plus courses, so they show
 * nowhere else.
 */
export function loadSongCourses() {
    songsLoading ??= getJson('/course/songs/index.json').then((data) => {
        learning.songs = data?.courses ?? [];
        if (!data) songsLoading = null; // offline, say: the next ask tries again
    });
    return songsLoading;
}

/**
 * One song's course, found by its song's template id or by one of its lesson ids, loaded into
 * `learning.courses` beside the Plus courses (so findLesson finds its lessons): its catalogue entry,
 * or null when that song has no course.
 */
export async function loadSongCourse({ template = null, lessonId = null }) {
    await loadSongCourses();
    const entry = [...learning.songs]
        .sort((a, b) => b.prefix.length - a.prefix.length)
        .find((c) => (template && c.template === template) || (lessonId && lessonId.startsWith(`${c.prefix}-`)));
    if (!entry) return null;
    if (!learning.courses[entry.id]) {
        const data = await getJson(`/course/songs/${entry.file}`);
        if (data) keepCourse(entry.id, data);
    }
    return learning.courses[entry.id] ? entry : null;
}

async function save(progress) {
    if (!readOk) {
        console.error('Course progress not saved: what was kept could not be read');
        return;
    }
    // Badges earned by this change: kept once each, and said (between exercises, never mid-take).
    const earned = newBadges(progress);
    progress = withBadges(progress, earned);
    // Kept either way; said, and heard, only while stars and badges are on, and only what this change earned.
    if (rewards()) {
        if (!notSaved.any() && (earned.length || (progress.weeks?.streak ?? 0) > (learning.progress?.weeks?.streak ?? 0))) playSound('special');
        // One celebration at a time (game/badge-news.js): in a lesson, said once at its end; else one short toast.
        sayBadges(earned);
    }
    goalMet(weekRing(progress).met); // the funnel: the weekly goal met in the first week
    learning.progress = progress;
    try {
        await db.put('learning', JSON.parse(JSON.stringify(progress)), 'progress');
        tabs?.postMessage('saved');
    } catch (error) {
        console.error('Course progress was not saved', error);
    }
    sendSoon();
}

// ---- With the account (account.learning) ----------------------------------------------------------

let sendTimer = null;
const signedIn = () => !!account.me && !mockWanted();
/** Signed in, and the account's progress hasn't been asked for yet this visit (or is on its way): what's here may be short of it. */
export const progressComing = () => signedIn() && learning.syncedFor !== account.me.id;
// The same progress whatever order its keys came back in (the database keeps JSON in its own order).
const canonical = (value) => (Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])])) : value);
const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

function sendSoon() {
    if (!signedIn()) return;
    clearTimeout(sendTimer);
    sendTimer = setTimeout(() => syncLearning().catch((error) => console.warn('Course progress did not reach the account', error)), 3000);
}

/**
 * Brings the account's progress and this device's together (signing in, coming back to the app,
 * after a change): merged, kept here, and sent when the account's copy lacks something. A stale
 * version (another device saved first) merges with theirs and goes again.
 */
export async function syncLearning() {
    if (!signedIn()) return;
    return sendOnce();
}

// One that stands still is ended, and the next begins once it's over (js/one-run.js): it never keeps the progress from the account for good.
const sendOnce = oneRun(async (run) => {
    const who = account.me.id;
    const { show, update } = api.account.learning;
    const ask = (send) => run.outside(() => askedIn(run, send));
    try {
        await run.outside(loadLearning);
        if (!readOk) return;
        let theirs = (await ask(show)).data;
        // The course was started over on the account (on another device) since this device last heard: the account's
        // progress replaces this one, never merged (a merge would bring it all back).
        const step = epochStep(theirs.epoch ?? 0, learning.epoch);
        if (step === 'take') await takeTheirs(theirs);
        else if (step === 'adopt') await adoptEpoch(theirs.epoch ?? 0);
        for (let attempt = 0; attempt < 3; attempt++) {
            const merged = mergeProgress(learning.progress, Object.keys(theirs.progress ?? {}).length ? { ...emptyProgress(), ...theirs.progress } : null);
            if (!same(merged, learning.progress)) {
                learning.progress = merged;
                await db.put('learning', JSON.parse(JSON.stringify(merged)), 'progress');
                tabs?.postMessage('saved');
            }
            if (same(merged, theirs.progress)) return;
            try {
                await ask(() => update({ changeId: crypto.randomUUID(), version: theirs.version, epoch: learning.epoch, progress: JSON.parse(JSON.stringify(merged)) }));
                return;
            } catch (error) {
                if (error?.code === 'learning_reset' && error.current) {
                    await takeTheirs(error.current);
                    return;
                }
                if (error?.code !== 'version_conflict' || !error.current) throw error;
                theirs = error.current;
            }
        }
    } finally {
        learning.syncedFor = who;
    }
});

/**
 * What a sync does with the two epochs (start-over counts): 'take' the account's progress when it started over since this
 * device last heard; 'adopt' its epoch when this device started over where the account didn't (a guest who started over,
 * then signed up: taking the account's empty progress instead lost their whole first week), merging as usual; else 'merge'.
 */
export function epochStep(theirs, mine) {
    return theirs > mine ? 'take' : theirs < mine ? 'adopt' : 'merge';
}

/** The account's epoch as this device's, its progress kept (merged with the account's next). */
async function adoptEpoch(epoch) {
    learning.epoch = epoch;
    learning.undoUntil = null; // the device's own start-over isn't the account's to undo
    await db.put('learning', { epoch, undoUntil: null, snapshot: null }, 'reset');
    tabs?.postMessage('saved');
}

/** The account's progress as this device's, after a start-over (theirs is newer by its epoch). */
async function takeTheirs(theirs) {
    learning.progress = { ...emptyProgress(), ...(theirs.progress ?? {}) };
    learning.epoch = theirs.epoch ?? 0;
    learning.undoUntil = theirs.undoUntil ? Date.parse(theirs.undoUntil) : null;
    await db.put('learning', JSON.parse(JSON.stringify(learning.progress)), 'progress');
    await db.put('learning', { epoch: learning.epoch, undoUntil: learning.undoUntil, snapshot: null }, 'reset');
    tabs?.postMessage('saved');
}

/**
 * Starts the course over (Hillel): lessons and stars go; the note, range, badges, XP and songs
 * stay. Undoable for 30 days: the old progress is kept (here, and on the account by its reset).
 */
export async function restartCourse() {
    await loadLearning();
    const before = JSON.parse(JSON.stringify(learning.progress));
    const until = Date.now() + UNDO_DAYS * 86400 * 1000;
    if (signedIn()) {
        const { data } = await api.account.learning.reset({ body: { changeId: crypto.randomUUID() } });
        await takeTheirs({ ...data, progress: data.progress && Object.keys(data.progress).length ? data.progress : restartedCourse(before) });
        await db.put('learning', { epoch: learning.epoch, undoUntil: learning.undoUntil ?? until, snapshot: before }, 'reset');
        learning.undoUntil ??= until;
        return;
    }
    learning.progress = restartedCourse(before);
    learning.undoUntil = until;
    await db.put('learning', JSON.parse(JSON.stringify(learning.progress)), 'progress');
    await db.put('learning', { epoch: learning.epoch, undoUntil: until, snapshot: before }, 'reset');
    tabs?.postMessage('saved');
}

/** Brings back the course as it was before starting over (within 30 days). */
export async function undoRestart() {
    if (signedIn()) {
        const { data } = await api.account.learning.undoReset({ body: { changeId: crypto.randomUUID() } });
        await takeTheirs({ ...data, undoUntil: null });
        return;
    }
    const kept = await db.get('learning', 'reset');
    if (!kept?.snapshot) return;
    learning.progress = { ...emptyProgress(), ...kept.snapshot };
    learning.undoUntil = null;
    await db.put('learning', JSON.parse(JSON.stringify(learning.progress)), 'progress');
    await db.put('learning', { epoch: learning.epoch, undoUntil: null, snapshot: null }, 'reset');
    tabs?.postMessage('saved');
}

/** Units and lessons, flat, with each lesson's unit and its place. */
export function allLessons() {
    return (learning.course?.units ?? []).flatMap((unit, unitIndex) => unit.lessons.map((lesson, index) => ({ unit, unitIndex, lesson, index })));
}

/**
 * A lesson by id, in the free course or a Plus course. A Plus course's entry carries `course` (its
 * data) and its places within that course; the free course's has `course: null`.
 */
export function findLesson(id) {
    const free = allLessons().find((entry) => entry.lesson.id === id);
    if (free) return { ...free, course: null };
    // A unit's boss (docs/boss-round-plan.md): played like a lesson, after the unit's lessons, never one of them.
    const boss = unitOfBoss(learning.course?.units ?? [], id);
    if (boss) return { unit: boss.unit, unitIndex: boss.unitIndex, lesson: boss.unit.boss, index: boss.unit.lessons.length, course: null, boss: true };
    // The cool-down (docs/voice-care-plan.md): one standalone, unscored lesson, outside every course.
    const cool = learning.cooldown?.units?.[0];
    if (cool?.lessons?.[0]?.id === id) return { unit: cool, unitIndex: 0, lesson: cool.lessons[0], index: 0, course: null, cooldown: true };
    // Your first song's parts (js/song-part.js): lessons outside every course, as the cool-down is.
    const parts = learning.firstSong?.units?.[0];
    const at = parts?.lessons.findIndex((lesson) => lesson.id === id) ?? -1;
    if (at >= 0) return { unit: parts, unitIndex: 0, lesson: parts.lessons[at], index: at, course: null, cooldown: true, songPart: true };
    const course = courseOf(learning.courses, id);
    const entry = course ? courseLessons(course).find((l) => l.lesson.id === id) : null;
    if (!entry) return null;
    // A course with parts (course-parts.js): the lesson read for the singer's part.
    if (!partsOf(course)) return { ...entry, course };
    const part = coursePart(course, learning.progress, knownRange());
    return { ...entry, course, part, lesson: lessonForPart(entry.lesson, course, part) };
}

/** Picks the singer's part for a course with parts: kept with its progress, so it follows the account. */
export async function setCoursePart(course, part) {
    if (!partsOf(course)?.choose.includes(part)) return;
    await setCoursePersonal(course.id, { part });
}

/** A new record: `percent` beat a lesson's best kept from an earlier try (a first try is never a record). */
export const beatsBest = (had, percent) => had?.bestPercent !== null && had?.bestPercent !== undefined && percent !== null && percent !== undefined && percent > had.bestPercent;

/**
 * A lesson finished with its result: the best stars kept, XP added (with the day's cap), and the
 * practice time counted toward the weekly goal. Returns what to celebrate (`newBest`: it beat the
 * lesson's best percent from an earlier try). `again`: what this same finish was already paid for ({ stars, bonus }), when it's
 * sung again better before the lesson ends: only what's new is added, and nothing is counted twice.
 */
export async function finishLesson(lessonId, { percent, onTime = true, timing = 'estimated', seconds = 0, stars = null, bonus = 0, again = null }) {
    const level = levelFor(learning.progress.xp.total).level;
    const entry = findLesson(lessonId);
    // A Plus course's lessons are kept in its own place (progress.courses.<id>.lessons).
    const kept = (progress) => (entry?.course ? progress.courses?.[entry.course.id]?.lessons ?? {} : progress.lessons);
    const unitDone = (progress) => !!entry && entry.unit.lessons.every((l) => kept(progress)[l.id]);
    const unitWasDone = unitDone(learning.progress);
    const earned = stars ?? starsFor({ percent, onTime, timing });
    const newBest = beatsBest(kept(learning.progress)[lessonId], percent);
    let progress = entry?.course ? recordCourseLesson(learning.progress, entry.course.id, lessonId, { stars: earned, percent }) : recordLesson(learning.progress, lessonId, { stars: earned, percent });
    // A course with "replayXp": false pays nothing for a lesson sung again (its first finish pays as anywhere).
    const xp = paysLessonXp(entry?.course?.game, kept(learning.progress)[lessonId]?.stars ?? 0) ? addXp(progress, { kind: 'exercise', stars: earned, bonus, paid: again ? xpFor({ kind: 'exercise', ...again }) : 0 }) : { progress, gained: 0 };
    progress = addPractice(xp.progress, seconds);
    await save(progress);
    const now = levelFor(progress.xp.total);
    const outcome = { stars: earned, xp: xp.gained, level: now, levelledUp: now.level > level, newBest };
    if (again) return outcome; // the same finish, sung better: counted already
    count('lesson_done'); // once a finish: here, where it's recorded, never as the end screen shows again
    countFor(entry?.course ? 'pl_d' : 'fl_d', entry?.course ? entry.course.id : lessonId);
    if (earned > 0) tried('lesson'); // breadth: a lesson finished with a star
    if (earned > 0 && entry?.course) tried('course'); // and one in a course other than the free one
    if (entry?.course) countFor('cl_d', lessonId); // any other course's lesson, by its own id
    if (!unitWasDone && unitDone(progress)) count('unit_done');
    // A first lesson finished with a star in any course (the free one too), once on this device: a funnel kind, so it keeps
    // the ?ref= source a singer came with (a free tool's lesson line, tool-<tool>), which lesson_done never does.
    if (earned) first('f_course_lesson');
    if (!entry?.course) {
        // The funnel's first lessons and first unit (the free course only), each counted once on this device.
        const sung = Object.values(progress.lessons).filter((l) => l?.stars).length;
        if (sung >= 1) first('f_lesson1');
        // wall2 (docs/improvement-log.md row 12): a guest who finishes lesson 1 is drawn here, where the wall's timing
        // starts to differ (loaded late: experiments.js reads this store).
        if (sung >= 1 && !account.me && !yourSongOn()) import('../experiments.js').then(({ experiment }) => experiment('wall2'), (error) => console.info('wall2 not drawn', error?.message ?? error));
        if (sung >= 2) first('f_lesson2');
        if (sung >= 3) first('f_lesson3');
        if (entry && learning.course?.units?.[0] === entry.unit && unitDone(progress)) first('f_unit1');
    }
    return outcome;
}

/**
 * A unit's boss round finished at `percent` (docs/boss-round-plan.md): its best kept, and on the first win the XP and
 * the badges' count. No stars and no lesson (the course opens as before). Returns recordBoss's
 * `{ beaten, first, newBest, gained }` with the level, as a lesson's end shows it.
 */
export async function finishBoss(unitId, percent, at = Date.now()) {
    const level = levelFor(learning.progress.xp.total).level;
    const { progress, ...outcome } = recordBoss(learning.progress, learning.course?.units ?? [], unitId, percent, at);
    await save(progress);
    const now = levelFor(progress.xp.total);
    return { ...outcome, level: now, levelledUp: now.level > level };
}

const COUNTED = { part: 'parts', harmony: 'harmonies' };

/** XP for practising in Sing, recording a part, or finishing a harmony (feeds the weekly goal too). */
export async function earn(kind, { seconds = 0 } = {}) {
    await loadLearning();
    let { progress, gained } = addXp(learning.progress, { kind });
    if (COUNTED[kind]) progress = tally(progress, COUNTED[kind], { add: 1 });
    await save(seconds ? addPractice(progress, seconds) : progress);
    return gained;
}

/**
 * Something done that a badge counts: `add` to a count (notesLit, excellentTakes, shares, choirs,
 * openParts), or `best` for the highest (bestCombo).
 */
export async function counted(name, amount = {}) {
    await loadLearning();
    await save(tally(learning.progress, name, amount));
}


/** Time spent singing, toward the weekly goal (a day counts at 5 minutes). */
export async function practised(seconds) {
    if (!(seconds > 0)) return;
    await loadLearning();
    await save(addPractice(learning.progress, seconds));
}

/** Restart this course (a Plus course): only its lessons and stars go; the rest stays. */
export async function restartPlusCourse(courseId) {
    await loadLearning();
    await save(restartedCourseProgress(learning.progress, courseId));
}

/**
 * A Plus course's own values (a learner's baseline: courses-skills' Breath and stamina), merged into
 * `progress.courses.<id>.personal` and dated, so two devices keep the newer (js/courses.js).
 */
export async function setCoursePersonal(courseId, patch, at = Date.now()) {
    await loadLearning();
    const had = learning.progress.courses?.[courseId] ?? {};
    await save({ ...learning.progress, courses: { ...learning.progress.courses, [courseId]: { ...had, personal: { ...had.personal, ...patch }, personalAt: at } } });
}

/** Time spent in a capped course's lessons today (daily-cap.js), kept with its progress so it follows the account. */
export async function addCourseTime(courseId, seconds, now = Date.now()) {
    if (!(seconds > 0)) return;
    await loadLearning();
    const had = learning.progress.courses?.[courseId] ?? {};
    await save({ ...learning.progress, courses: { ...learning.progress.courses, [courseId]: { ...had, capDay: addSpent(had.capDay, seconds, now) } } });
}

/** The first Start: everyone begins at lesson 1. Returns its id. */
export async function startCourse() {
    if (!learning.progress.startedAt) await save({ ...learning.progress, startedAt: Date.now() });
    return learning.course.units[0].lessons[0].id;
}

/** "I already sing" passed (js/already-sing.js): the course starts at its unit, the units before it open and skipped. */
export async function placeCourse(unit = START_UNIT) {
    if (!learning.course) return;
    await save(placedProgress({ ...learning.progress, startedAt: learning.progress.startedAt ?? Date.now() }, learning.course.units, { unit }));
}

/** The learner's comfortable note (unit 1); the range so far takes it in (never a guess around it). */
export async function setHome(midi) {
    first('f_note'); // the funnel: the first note found on this device
    const home = Math.round(midi);
    const range = learning.progress.range ?? { low: home, high: home };
    await save({ ...learning.progress, home, range: { low: Math.min(range.low, home), high: Math.max(range.high, home) } });
}

/** Widens the range with notes sung steadily. */
export async function noteSung(low, high) {
    const range = learning.progress.range ?? { low, high };
    if (low >= range.low && high <= range.high) return;
    await save({ ...learning.progress, range: { low: Math.min(range.low, low), high: Math.max(range.high, high) } });
}

/**
 * Every singer has a range once it's known (Hillel, 2026-10-28), kept with the course's progress
 * (and the account's): `rangeSource` says how. 'measured' (sung: Find your voice, Find your range,
 * a range check), 'chosen' (set on Your voice), or 'picked' (a part picked on a song while no range
 * was known, so nothing asks again). `rangeAt` is when. A known range (a fifth or more) means no
 * part or range picker asks again.
 */
export const FIT_SPAN = 7;

/** The stored range when there's enough of it to fit parts to, else null. */
export function knownRange(progress = learning.progress) {
    const range = progress?.range;
    return range && range.high - range.low >= FIT_SPAN ? range : null;
}

/** A range check's answer, or Your voice's Change it ('chosen'): the singer's range from now on. */
export async function setRange(low, high, { source = 'measured' } = {}) {
    await loadLearning();
    const at = Date.now();
    const range = { low: Math.round(low), high: Math.round(high) };
    // The range over time (Brief F; js/progress-measures.js): a measured or chosen range kept by its day.
    const { withRange } = await import('../progress-measures.js');
    await save({ ...learning.progress, range, rangeSource: source, rangeAt: at, rangeHistory: withRange(learning.progress.rangeHistory, range, source, at) });
}

/** Settings' Clear my range: no range until they check it again (dated, so another device's older one never wins back). */
export async function clearRange() {
    await loadLearning();
    await save({ ...learning.progress, range: null, rangeSource: 'cleared', rangeAt: Date.now() });
}

/** A part picked while no range is known: its range is kept as the singer's ('picked'). Never over a known one. */
export async function pickRange(low, high) {
    await loadLearning();
    if (knownRange()) return false;
    await setRange(low, high, { source: 'picked' });
    return true;
}

/** Rehearsal plans (js/rehearsal-plan.js), kept with the progress so they follow the account; the course's reset keeps them. */
export async function setRehearsals(list) {
    await save({ ...learning.progress, rehearsals: list });
}

/** Today's chord-again result (js/chord-again.js), kept with the progress (numbers only), so it follows the account. */
export async function keepChordAgain(entry) {
    const { withResult } = await import('../chord-again.js');
    await save({ ...learning.progress, chordAgain: withResult(learning.progress?.chordAgain ?? [], entry) });
}

/** The kept warm-ups (js/stores/warmups.js), kept with the progress so they follow the account. */
export async function setWarmups(list) {
    await save({ ...learning.progress, warmups: list });
}

/** One path (js/one-path.js): the plan as it now is, kept with the progress so it follows the account. */
export async function setPath(path) {
    await save({ ...learning.progress, path });
}

export async function setGoal(days) {
    first('f_goal');
    askYes('goal');
    await save({ ...learning.progress, goal: days });
}

export async function workoutDone() {
    tried('warmup'); // breadth: a workout finished
    const { progress } = addXp(learning.progress, { kind: 'workout' });
    await save({ ...tally(countDay(progress), 'workouts', { add: 1 }), lastWorkout: dayOf() });
}

/** Lower or Higher on a lesson: its exercises move by this many semitones there from now on. */
export async function setLessonKey(lessonId, shift) {
    await save({ ...learning.progress, keys: { ...learning.progress.keys, [lessonId]: Math.max(-KEY_REACH, Math.min(KEY_REACH, shift)) } });
}

/** Too high or Too low in the workout: its exercises move by this many semitones from now on. */
export async function setWorkoutShift(shift) {
    await save({ ...learning.progress, workoutShift: Math.max(-7, Math.min(7, shift)) });
}

const RECENT = 10;
/** A scored take or exercise, for the workout's weak spot: what stood out, newest first. */
export async function remember({ percent, insights = [], tendency = null }) {
    if (percent === null || percent === undefined) return;
    await loadLearning();
    const recent = [{ at: Date.now(), percent, insights, tendency }, ...(learning.progress.recent ?? [])].slice(0, RECENT);
    await save({ ...learning.progress, recent });
}

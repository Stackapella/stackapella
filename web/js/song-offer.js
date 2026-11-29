// Song pieces, phase 2 (docs/song-snippets-plan.md sections 2 and 3; docs/build-plan-2026-11-23.md Brief I2): a lesson's
// song piece sung well enough offers the whole song, and the detour opens the song's course in the part they sang, at the
// lesson whose play step sings the same line, on the step after it. Behind auth.config's `songOffer` (live once it lands).
// The detour is kept on this device only (stackapella.songDetour) until they go back to the course or finish the song.
import { count } from './usage.js';
import { local, session as tabStorage } from './storage.js';
import { isSongPiece } from './song-pieces.js';
import { withheldSongs } from './withheld.js';

export const OFFER_LINE = 70; // percent on pitch: game mode's second star
const SHOWN_DAY = 'stackapella.songOfferDay'; // the day an offer last showed: at most one a day
const DETOUR = 'stackapella.songDetour';
const NEVER = new Set(['1-comfortable']); // the first lesson never offers one

/** The lesson's song piece and its index, or null. */
export function pieceOf(lesson) {
    const index = (lesson?.steps ?? []).findIndex(isSongPiece);
    return index < 0 ? null : { index, song: lesson.steps[index].exercise?.song ?? null };
}

const today = (now) => new Date(now).toDateString();

/**
 * The offer at this lesson's end, or null: { template, part, phrases, courseId, guest }. Needs the song piece sung at 70% or
 * better, the switch on, online, not lesson 1, not shown on another lesson end today (`here`: already shown on this one),
 * a live song course for that song the singer hasn't started, and the song not withheld here.
 */
export function songOfferFor({ lesson, results, progress, config, songs, me, online = true, here = false, now = Date.now(), shownDay = local.get(SHOWN_DAY) }) {
    if (!config?.songOffer || !online || !lesson || NEVER.has(lesson.id)) return null;
    const piece = pieceOf(lesson);
    const song = piece?.song;
    if (!song?.template) return null;
    const percent = results?.[piece.index]?.percent;
    if (typeof percent !== 'number' || percent < OFFER_LINE) return null;
    if (!here && shownDay === today(now)) return null;
    if (withheldSongs(config).has(song.template)) return null;
    const entry = (songs ?? []).find((c) => c.template === song.template);
    if (!entry || !(entry.status === 'live' || (entry.status === 'staff' && me?.staff))) return null;
    if (Object.keys(progress?.courses?.[entry.id]?.lessons ?? {}).length) return null; // started or finished there already
    return { template: song.template, part: song.part, phrases: song.phrases ?? [], courseId: entry.id, guest: !me };
}

/** The offer shown on a lesson end: today's one, counted once. */
export function offerShown({ guest }, now = Date.now()) {
    local.set(SHOWN_DAY, today(now));
    count(guest ? 'song_offer_ask_shown' : 'song_offer_shown');
}

/**
 * Where the detour lands in a loaded song course: the lesson in the part's unit whose play step sings exactly these
 * phrases, on the step after it ({ lessonId, step }); with no lesson holding that line, the part's first lesson.
 */
export function detourTarget(course, { template, part, phrases }) {
    const unit = (course?.units ?? []).find((u) => u.id === `${course.id}-${part}`) ?? course?.units?.[0];
    if (!unit?.lessons?.length) return null;
    const same = (a = [], b = []) => a.length === b.length && a.every((x, i) => x === b[i]);
    for (const lesson of unit.lessons) {
        const at = lesson.steps.findIndex((s) => s.kind === 'play' && s.exercise?.song?.template === template && s.exercise.song.part === part && same(s.exercise.song.phrases, phrases));
        if (at >= 0) return { lessonId: lesson.id, step: Math.min(at + 1, lesson.steps.length - 1), line: true };
    }
    return { lessonId: unit.lessons[0].id, step: 0, line: false };
}

/** Starts the detour: kept on this device, the song lesson set to open at its step (learn.js's resume place). */
export function startDetour({ from, courseId, template, part }, target) {
    local.set(DETOUR, JSON.stringify({ from, courseId, template, part, lessonId: target.lessonId, line: target.line, fresh: target.line, at: Date.now() }));
    if (target.step > 0) tabStorage.set(`stackapella.lesson.${target.lessonId}`, String(target.step));
}

/** The detour open now, or null. */
export function detour() {
    try {
        return JSON.parse(local.get(DETOUR) ?? 'null');
    } catch {
        return null;
    }
}

/** Whether a lesson (or a song course page's template) is part of the detour open now. */
export function inDetour({ lessonId = null, template = null } = {}, open = detour()) {
    if (!open) return false;
    return (lessonId && lessonId.startsWith(`${open.courseId}-`)) || (template && template === open.template);
}

/** "You can sing this line already": said once, on the detour's first lesson. Returns whether to say it now. */
export function sayLineOnce(lessonId) {
    const open = detour();
    if (!open?.fresh || open.lessonId !== lessonId) return false;
    local.set(DETOUR, JSON.stringify({ ...open, fresh: false }));
    return true;
}

/** Back to the course: the detour ends (counted), the course keeps its place. */
export function detourBack() {
    count('song_detour_back');
    local.remove(DETOUR);
}

/** The detour's song finished (its part's last lesson, the whole song): counted, and it ends. */
export function detourDone() {
    count('song_detour_done');
    local.remove(DETOUR);
}

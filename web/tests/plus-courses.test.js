// The Plus courses (js/courses.js): each course's own progress, the gates (staff before launch,
// lesson 1 free, units by stars), merging two devices, restarting one course, and the course files
// themselves (every lesson id unique, prefixed, and shaped like the free course's).
import { COURSE_GROUPS, courseLessons, courseOf, courseStanding, courseSummary, courseView, courseVisible, FREE_COURSE, groupCourses, guestLesson, GUEST_LESSONS, lessonAccess, lessonAfter, mergeCourses, nextCourses, nextInCourse, nextInGroup, recordCourseLesson, restartedCourseProgress } from '/js/courses.js';
import { clipLesson, forgetClipLessons, grantClipLesson } from '/js/clip-lessons.js';
import { emptyProgress, mergeProgress, recordLesson } from '/js/course.js';
import { local } from '/js/storage.js';
import { stepOf } from '/js/lesson-steps.js';
import { partsFor, validateTemplate } from '/js/templates.js';
import { assert, test } from './harness.js';

const course = {
    id: 'vibrato',
    units: [
        { id: 'v1', lessons: [{ id: 'vib-a' }, { id: 'vib-b' }, { id: 'vib-c' }] },
        { id: 'v2', lessons: [{ id: 'vib-d' }, { id: 'vib-e' }] },
    ],
};

test('plus courses: a course keeps its own lessons, apart from the free course\'s', () => {
    let p = recordLesson(emptyProgress(), 'a', { stars: 2, percent: 80 });
    p = recordCourseLesson(p, 'vibrato', 'vib-a', { stars: 3, percent: 95 }, 1000);
    assert(p.lessons.a.stars === 2 && !p.lessons['vib-a'], 'the free course\'s lessons are untouched');
    assert(p.courses.vibrato.lessons['vib-a'].stars === 3, 'kept in the course\'s own place');
    p = recordCourseLesson(p, 'vibrato', 'vib-a', { stars: 1, percent: 40 }, 2000);
    assert(p.courses.vibrato.lessons['vib-a'].stars === 3 && p.courses.vibrato.lessons['vib-a'].bestPercent === 95, 'a replay keeps the best');
    const view = courseView(p, 'vibrato');
    assert(view.lessons['vib-a'] && !view.lessons.a && view.testedOut.length === 0, 'the view holds only the course\'s lessons');
});

test('plus courses: while the account is still coming, nobody is read as a guest (no flash of courses for a member)', () => {
    const live = { id: 'vibrato', status: 'live' };
    assert(!courseVisible(live, null, { plusCourses: true }, false), 'the account not known yet: hidden, even with the guest feature on');
    assert(courseVisible(live, null, { plusCourses: true }, true), 'known to be a guest: shown');
    assert(!courseVisible(live, { plan: 'free', staff: null }, { plusCourses: true }, true), 'a member before launch: hidden, as before');
});

test('plus courses: staff see a live course before launch; the feature opens it to everyone', () => {
    const live = { id: 'vibrato', status: 'live' };
    assert(!courseVisible(live, null), 'signed out: none yet');
    assert(!courseVisible(live, null, { plusCourses: false }), 'signed out, the feature off: none');
    assert(courseVisible(live, null, { plusCourses: true }), 'signed out, the feature on: a guest can try it');
    assert(!courseVisible(live, { plan: 'plus', staff: null }), 'Plus alone, before launch: hidden');
    assert(courseVisible(live, { plan: 'free', staff: 'admin' }), 'staff, any plan');
    assert(courseVisible(live, { plan: 'free', staff: null, plusCourses: true }), 'once the feature is on');
    assert(!courseVisible({ id: 'counterpoint', status: 'soon' }, { staff: 'admin' }), 'a course coming soon stays hidden');
});

test('courses: every lesson is free signed in; a guest sings lesson 1 and then makes a free account; units open at two thirds of the stars', () => {
    let p = emptyProgress();
    // Hillel, 2026-11-06: "lets make all courses included with the free plan", then an account "after lesson 1 of any course".
    assert(GUEST_LESSONS === 1 && guestLesson(course, 'vib-a') && !guestLesson(course, 'vib-b') && !guestLesson(course, 'nope'), 'a guest\'s lesson is the first');
    assert(lessonAccess(course, 'vib-a', p).open && !lessonAccess(course, 'vib-a', p).needsAccount, 'lesson 1 for a guest');
    assert(lessonAccess(course, 'vib-b', p).needsAccount, 'lesson 2 needs a free account, signed out');
    assert(!lessonAccess(course, 'vib-b', p, { signedIn: true }).needsAccount && !lessonAccess(course, 'vib-b', p, { staff: true }).needsAccount, 'signed in on any plan, or staff');
    assert(!('plusOnly' in lessonAccess(course, 'vib-b', p, { signedIn: true })), 'no lesson needs Plus');
    assert(!lessonAccess(course, 'vib-d', p, { signedIn: true }).open, 'unit 2 waits for unit 1\'s stars');
    assert(lessonAccess(course, 'vib-d', p, { staff: true }).open, 'staff preview every unit');
    for (const id of ['vib-a', 'vib-b', 'vib-c']) p = recordCourseLesson(p, 'vibrato', id, { stars: 2, percent: 75 });
    assert(lessonAccess(course, 'vib-d', p, { signedIn: true }).open, '6 of 9 opens it');
    // The free course's stars never open a Plus course's unit.
    let q = emptyProgress();
    for (const id of ['vib-a', 'vib-b', 'vib-c']) q = recordLesson(q, id, { stars: 3, percent: 95 });
    assert(!lessonAccess(course, 'vib-d', q, { plus: true }).open, 'only the course\'s own stars count');
    assert(!lessonAccess(course, 'nope', p).open, 'a lesson not in the course');
});

test('courses: a lesson opened from a clip card on My parts opens past its unit\'s lock, signed in, that lesson alone', () => {
    const p = emptyProgress();
    forgetClipLessons();
    try {
        assert(!clipLesson('vib-d') && !lessonAccess(course, 'vib-d', p, { signedIn: true }).open, 'locked before the card\'s link');
        grantClipLesson('vib-d');
        assert(lessonAccess(course, 'vib-d', p, { signedIn: true }).open, 'open once the card opened it');
        assert(!lessonAccess(course, 'vib-d', p).open, 'never for a guest');
        assert(!lessonAccess(course, 'vib-e', p, { signedIn: true }).open, 'only the lesson it opened');
        grantClipLesson('vib-d');
        assert(JSON.parse(local.get('stackapella.clipLessons')).length === 1, 'kept once');
    } finally {
        forgetClipLessons();
    }
});

test('plus courses: the next lesson, the lesson after, and the card\'s summary', () => {
    let p = emptyProgress();
    assert(nextInCourse(course, p).lesson.id === 'vib-a', 'starts at lesson 1');
    p = recordCourseLesson(p, 'vibrato', 'vib-a', { stars: 1, percent: 50 });
    assert(nextInCourse(course, p).lesson.id === 'vib-b', 'then lesson 2');
    // Next leads a guest on to lesson 2, where a free account is asked for (learn.js's needsAccount); signed in it simply opens.
    assert(lessonAfter(course, 'vib-a', p).id === 'vib-b' && lessonAfter(course, 'vib-a', p, { signedIn: true }).id === 'vib-b', 'lesson 2, on any plan');
    assert(lessonAfter(course, 'vib-c', p, { signedIn: true }) === null, 'unit 2 still closed');
    const s = courseSummary(course, p);
    assert(s.done === 1 && s.total === 5 && s.stars === 1 && s.started, `summary: ${JSON.stringify(s)}`);
    assert(courseOf({ vibrato: course }, 'vib-e') === course && courseOf({ vibrato: course }, 'a') === null, 'the course of a lesson');
    assert(courseLessons(course)[3].unitIndex === 1 && courseLessons(course)[3].place === 3, 'flat, with unit and place');
});

test('plus courses: two devices merge each course lesson by lesson; restarting one keeps the rest', () => {
    const mine = { vibrato: { lessons: { 'vib-a': { stars: 3, bestPercent: 92, at: 5 } } } };
    const theirs = { vibrato: { lessons: { 'vib-a': { stars: 2, bestPercent: 95, at: 9 }, 'vib-b': { stars: 1, bestPercent: 40, at: 3 } } }, counterpoint: { lessons: { 'cp-a': { stars: 2, bestPercent: 70, at: 1 } } } };
    const merged = mergeCourses(mine, theirs);
    const a = merged.vibrato.lessons['vib-a'];
    assert(a.stars === 3 && a.bestPercent === 95 && a.at === 9, `best of each: ${JSON.stringify(a)}`);
    assert(merged.vibrato.lessons['vib-b'] && merged.counterpoint.lessons['cp-a'], 'nothing lost from either');
    assert(Object.keys(mergeCourses(undefined, undefined)).length === 0, 'none on either');
    let p = { ...emptyProgress(), xp: { total: 120, days: {} }, courses: merged };
    p = restartedCourseProgress(p, 'vibrato');
    assert(!p.courses.vibrato && p.courses.counterpoint && p.xp.total === 120, 'only that course goes');
});

test('plus courses: the course files are well formed, every lesson id unique and prefixed', async () => {
    const catalogue = await (await fetch('/course/plus/courses.json')).json();
    const free = await (await fetch('/course/course.json')).json();
    const seen = new Set(free.units.flatMap((u) => u.lessons.map((l) => l.id)));
    assert(Array.isArray(catalogue.courses) && catalogue.courses.length > 0, 'a list of courses');
    for (const entry of catalogue.courses) {
        assert(entry.id && entry.title?.en && entry.line?.en && ['live', 'soon'].includes(entry.status), `${entry.id}: id, title, line and status`);
        if (!entry.file) continue;
        const data = await (await fetch(`/course/plus/${entry.file}`)).json();
        assert(data.id === entry.id && data.units.length > 0, `${entry.id}: its file`);
        for (const unit of data.units) {
            assert(unit.id && unit.title?.en && unit.lessons.length > 0, `${entry.id}/${unit.id}: a unit`);
            for (const lesson of unit.lessons) {
                assert(lesson.id.startsWith(`${entry.prefix}-`), `${lesson.id}: starts with ${entry.prefix}-`);
                assert(!seen.has(lesson.id), `${lesson.id}: unique across every course`);
                seen.add(lesson.id);
                assert(lesson.title?.en && lesson.steps.length > 0, `${lesson.id}: a title and steps`);
                for (const step of lesson.steps) assert((['learn', 'try', 'play', 'home', 'record'].includes(step.kind) || !!stepOf(step.kind)), `${lesson.id}: a known step (${step.kind})`);
            }
        }
    }
});

test('plus courses: two devices\' progress keeps each Plus course, and adds nothing for a learner with none', () => {
    const a = recordCourseLesson(emptyProgress(), 'vibrato', 'vib-a', { stars: 2, percent: 80 }, 1);
    const b = recordCourseLesson(emptyProgress(), 'vibrato', 'vib-b', { stars: 3, percent: 95 }, 2);
    const merged = mergeProgress(a, b);
    assert(merged.courses.vibrato.lessons['vib-a'].stars === 2 && merged.courses.vibrato.lessons['vib-b'].stars === 3, 'both devices\' lessons');
    assert(!('courses' in mergeProgress(emptyProgress(), emptyProgress())), 'no courses key appears from nowhere (a sync would differ every time)');
});

test('plus courses: listen and choose counts each round\'s first answer, and a clip is its notes over its drone', async () => {
    const { choosePercent, playableRounds, renderClip } = await import('/js/ear-rounds.js');
    const waiting = { clips: [{ clip: 'breath.onset-hard' }, { notes: [{ beat: 0, length: 1, step: 0 }] }], answer: 0 };
    assert(playableRounds([waiting, { clips: [{ notes: [{ beat: 0, length: 1, step: 0 }] }], answer: 0 }]).length === 1, 'a round waiting for a recording is left out');
    const rounds = [{ answer: 0 }, { answer: 1 }, { answer: 2 }, { answer: 0 }];
    assert(choosePercent(rounds, [0, 1, 2, 0]) === 100 && choosePercent(rounds, [0, 0, 2, 1]) === 50, 'right of all');
    assert(choosePercent([], []) === null, 'no rounds, no percent');
    const clip = { notes: [{ beat: 0, length: 2, step: 0 }], drone: { step: 0 } };
    const plain = renderClip({ notes: clip.notes }, 57, { tempo: 60, sampleRate: 8000 });
    const under = renderClip(clip, 57, { tempo: 60, sampleRate: 8000 });
    assert(under.length >= plain.length && under.some((v, i) => v !== plain[i]), 'the drone is mixed in');
    const scooped = renderClip({ notes: [{ beat: 0, length: 2, step: 0, style: 'scoop' }] }, 57, { tempo: 60, sampleRate: 8000 });
    assert(scooped.some((v, i) => v !== plain[i]), 'a styled note is sung with its shape (a scoop), not plain');
});

test('plus courses: a self-check is done once recorded and every question answered, never scored', async () => {
    const { modelBeats, recordingPlays, selfCheckDone } = await import('/js/components/selfcheck.js');
    const sung = { url: 'https://example.com/a.m4a' };
    assert(recordingPlays('model', sung) && !recordingPlays('both', sung) && !recordingPlays('yours', sung) && !recordingPlays('model', null), 'a recorded model alone, never under your take in its own key');
    const { isScored, stepOf } = await import('/js/lesson-steps.js');
    const qs = [{ en: 'a' }, { en: 'b' }];
    assert(!selfCheckDone(false, qs, { 0: 'yes', 1: 'yes' }), 'not before recording');
    assert(!selfCheckDone(true, qs, { 0: 'yes' }), 'not with a question left');
    assert(selfCheckDone(true, qs, { 0: 'yes', 1: 'notYet' }), 'not yet is an answer');
    assert(modelBeats({ notes: [{ beat: 0, length: 2 }, { beat: 3, length: 1.5 }] }) === 4.5, 'the model\'s length');
    assert(!isScored('selfcheck') && stepOf('selfcheck') && isScored('choose') && isScored('wave') && isScored('play') && !isScored('learn'), 'only real measures give stars');
});

test('plus courses: a course\'s personal values come from whichever device set them later', () => {
    const older = { vibrato: { lessons: {}, personal: { baseline: 6 }, personalAt: 100 } };
    const newer = { vibrato: { lessons: {}, personal: { baseline: 9 }, personalAt: 200 } };
    assert(mergeCourses(older, newer).vibrato.personal.baseline === 9 && mergeCourses(newer, older).vibrato.personal.baseline === 9, 'the newer wins, either way round');
    assert(mergeCourses({ vibrato: { lessons: {} } }, older).vibrato.personal.baseline === 6, 'kept when only one device has them');
    assert(!('personal' in mergeCourses({ vibrato: { lessons: {} } }, { vibrato: { lessons: {} } }).vibrato), 'none appear from nowhere');
});

test('plus courses: every live course\'s lessons are short (5 minutes or less) and end in something sung or answered', async () => {
    const { lessonMinutes } = await import('/js/results.js');
    const { isScored } = await import('/js/lesson-steps.js');
    const catalogue = (await (await fetch('/course/plus/courses.json')).json()).courses.filter((c) => c.status === 'live' && c.file);
    for (const entry of catalogue) {
        const data = await (await fetch(`/course/plus/${entry.file}`)).json();
        for (const lesson of data.units.flatMap((u) => u.lessons)) {
            assert(lessonMinutes(lesson) <= 5, `${lesson.id}: about ${lessonMinutes(lesson)} minutes`);
            assert(lesson.steps.some((s) => isScored(s.kind) || s.kind === 'selfcheck'), `${lesson.id}: something to sing or answer`);
        }
    }
});

test('plus courses: the catalogue lists all 27 in Home\'s and the site\'s three groups, in order, one featured', async () => {
    const { courses } = await (await fetch('/course/plus/courses.json')).json();
    assert(courses.length === 27, `27 courses: ${courses.length}`);
    assert(new Set(courses.map((c) => c.id)).size === 27 && new Set(courses.map((c) => c.slug)).size === 27, 'ids and slugs unique');
    // Nine a group (Hillel, 2026-10-30), again since Beatboxing left (Hillel, 2026-11-08: "each section will have 9 courses"), with Learn your part for rehearsal (choir-part) in harmony.
    for (const [group, count] of [['skills', 9], ['harmony', 9], ['styles', 9]]) {
        const inGroup = courses.filter((c) => c.group === group).sort((a, b) => a.order - b.order);
        assert(inGroup.length === count && inGroup.every((c, i) => c.order === i + 1), `${group}: ${count}, ordered from 1 (${inGroup.map((c) => c.order)})`);
    }
    assert(courses.filter((c) => c.launch).length === 10, 'ten launch courses');
    assert(courses.filter((c) => c.featured).length === 1, 'one featured course');
    assert(courses.every((c) => c.status === 'soon' || c.file), 'a live course has its file');
});

test('plus courses: every clip a lesson names is a slot in clips.json, and each slot lists where it\'s used', async () => {
    const { clips } = await (await fetch('/course/plus/clips.json')).json();
    const slots = new Map(clips.map((c) => [c.id, c]));
    assert(slots.size === clips.length, 'slot ids unique');
    for (const c of clips) {
        // A pitch for what's sung on a set note; none for one that's only spoken (a spoken one that has sings a note too), or
        // for one sung on a note the singer chooses (range work: where their own voice turns), which has a guide to fall back on.
        const pitched = Number.isFinite(c.pitch?.step) || (Number.isFinite(c.pitch?.low) && Number.isFinite(c.pitch?.high));
        assert(c.sing?.en && c.seconds > 0 && (c.pitch ? pitched : c.say || c.fallback?.guide?.notes?.length), `${c.id}: what to sing, how long, what pitch`);
        assert(c.fallback?.guide || c.fallback?.description || c.fallback?.skip === true, `${c.id}: a fallback until it's recorded (or the round is left out)`);
    }
    const { courses } = await (await fetch('/course/plus/courses.json')).json();
    const named = new Map();
    for (const entry of courses.filter((c) => c.file)) {
        const data = await (await fetch(`/course/plus/${entry.file}`)).json();
        for (const lesson of data.units.flatMap((u) => u.lessons)) {
            for (const id of JSON.stringify(lesson).match(/"clip":"([^"]+)"/g) ?? []) {
                const slot = id.slice(8, -1);
                assert(slots.has(slot), `${lesson.id}: clip ${slot} is in clips.json`);
                named.set(slot, [...(named.get(slot) ?? []), lesson.id]);
            }
        }
    }
    for (const [slot, lessons] of named) assert(lessons.every((l) => slots.get(slot).used.includes(l)), `${slot}: used lists ${lessons}`);
});

test('plus courses: a real singer\'s clip makes its round playable, and a recorded-only model takes its length from seconds', async () => {
    const { playableRounds } = await import('/js/ear-rounds.js');
    const { modelBeats } = await import('/js/components/selfcheck.js');
    const { courseOfSlot } = await import('/js/course-clips.js');
    const waiting = { clips: [{ clip: 'pop.breathy' }, { notes: [{ beat: 0, length: 1, step: 0 }] }], answer: 0 };
    assert(playableRounds([waiting]).length === 0, 'not recorded yet: left out');
    assert(playableRounds([waiting], { 'pop.breathy': { url: 'https://example.com/a.m4a' } }).length === 1, 'recorded: played');
    assert(modelBeats({ notes: [], seconds: 5 }, 60) === 5 && modelBeats({ seconds: 3 }, 120) === 6, 'seconds at the tempo');
    assert(courseOfSlot('pop.breathy') === 'pop' && courseOfSlot('vibrato.natural') === 'vibrato', 'a slot names its course');
});

test('plus courses: a record step\'s own song (courseSong) is a valid song, with the part and singers it names', async () => {
    const { courses } = await (await fetch('/course/plus/courses.json')).json();
    for (const entry of courses.filter((c) => c.file)) {
        const data = await (await fetch(`/course/plus/${entry.file}`)).json();
        const folder = entry.file.replace(/[^/]*$/, '');
        for (const step of data.units.flatMap((u) => u.lessons.flatMap((l) => l.steps)).filter((s) => s.kind === 'record' && s.courseSong)) {
            const song = validateTemplate(await (await fetch(`/course/plus/${folder}${step.courseSong}`)).json());
            assert(step.courseSong.endsWith(`/${song.id}.json`), `${step.courseSong}: its id is ${song.id}`);
            const keys = partsFor(song, step.singers).map((p) => p.key);
            assert(step.part === 'all' || [step.part].flat().every((k) => keys.includes(k)), `${step.courseSong}: ${step.part} is sung by ${step.singers} singers (${keys})`);
        }
    }
});

test('courses: wall2 arm b lets a guest sing the free course\'s first three lessons, and only the free course\'s', async () => {
    const { keptArm, WALL2_GUEST_LESSONS } = await import('/js/experiments.js');
    const free = { id: FREE_COURSE, units: [{ id: 'u1', lessons: [{ id: 'f-1' }, { id: 'f-2' }, { id: 'f-3' }, { id: 'f-4' }] }] };
    const before = sessionStorage.getItem('stackapella.experimentPreview');
    try {
        sessionStorage.removeItem('stackapella.experimentPreview');
        assert(keptArm('wall2') === null && guestLesson(free, 'f-1') && !guestLesson(free, 'f-2'), 'outside wall2: the wall before lesson 2');
        sessionStorage.setItem('stackapella.experimentPreview', 'wall2-b');
        assert(WALL2_GUEST_LESSONS === 3 && guestLesson(free, 'f-3') && !guestLesson(free, 'f-4'), 'arm b: the wall before lesson 4');
        assert(guestLesson(course, 'vib-a') && !guestLesson(course, 'vib-b'), 'a Plus course keeps the wall after its first lesson');
    } finally {
        if (before === null) sessionStorage.removeItem('stackapella.experimentPreview');
        else sessionStorage.setItem('stackapella.experimentPreview', before);
    }
});

test('courses by group: Your voice, Harmony, Styles, each by its order with those to come last, every course once', () => {
    const live = (id, group, order) => ({ id, group, order, status: 'live' });
    const catalogue = [{ ...live('d', 'styles', 1), status: 'soon' }, live('a', 'styles', 2), live('c', undefined, 5), live('b', 'skills', 1), live('e', 'new-kind')];
    const said = groupCourses(catalogue).map((g) => `${g.key}:${g.entries.map((e) => e.id).join('')}`).join(' ');
    assert(said === 'skills:bce styles:ad', said); // no group, or one not known: with Your voice; an empty group is left out
    assert(groupCourses(null).length === 0 && groupCourses([]).length === 0, 'no catalogue yet');
});

/** Home's closed row from a catalogue and what's been sung: `sung` is `{ id: at }`, `done` the finished ones among them. */
const homeRow = (list, sung = {}, done = [], more = {}) => nextCourses(list.map((entry) => ({ entry, open: entry.status === 'live', started: entry.id in sung, finished: done.includes(entry.id), last: sung[entry.id] ?? 0, missing: false, ...more[entry.id] }))).map((c) => c.entry.id).join(' ');
// Three categories of four, not in order in the list, the last of each still to come.
const CATALOGUE = [['s', 'skills'], ['h', 'harmony'], ['t', 'styles']].flatMap(([key, group]) => [3, 1, 4, 2].map((order) => ({ id: key + order, group, order, status: order === 4 ? 'soon' : 'live' })));
const LIVE = CATALOGUE.filter((c) => c.status === 'live').map((c) => c.id);
/** The row with these all finished, in this order. */
const finished = (...ids) => homeRow(CATALOGUE, Object.fromEntries(ids.map((id, i) => [id, i + 1])), ids);
/** The row with only these left. */
const only = (...ids) => finished(...LIVE.filter((id) => !ids.includes(id)));
function same(got, want, what) {
    assert(got === want, `${what}: ${got}, not ${want}`);
}

test('the courses\' paths: every course has a category and a place in it, no two in one category sharing a place', async () => {
    const { courses } = await (await fetch('/course/plus/courses.json')).json();
    const taken = new Map();
    for (const c of courses) {
        assert(COURSE_GROUPS.includes(c.group), `${c.id}: a category (${c.group})`);
        assert(Number.isInteger(c.order) && c.order > 0, `${c.id}: a place in its category (${c.order})`);
        const place = `${c.group} ${c.order}`;
        assert(!taken.has(place), `${c.id} and ${taken.get(place)} are both at ${place}`);
        taken.set(place, c.id);
    }
});

test('Home\'s courses, none started: each path\'s first course', async () => {
    const { courses } = await (await fetch('/course/plus/courses.json')).json();
    same(homeRow(courses), 'humming-and-lip-trills backing-vocals sea-shanties', 'none started');
    same(homeRow(courses, { belting: 1 }).split(' ').slice(1).join(' '), 'backing-vocals sea-shanties', 'one started in another category');
    same(homeRow(CATALOGUE.map((c) => (c.id === 'h1' ? { ...c, status: 'soon' } : c))), 's1 h2 t1', 'the first not open yet: the next');
});

test('a course\'s end: on along its path, never back while there\'s one ahead', () => {
    const end = (ended, sung, done) => nextInGroup(CATALOGUE.map((entry) => ({ entry, open: entry.status === 'live', started: entry.id in sung, finished: done.includes(entry.id), missing: false, last: sung[entry.id] ?? 0 })), 'skills', ended).map((c) => c.entry.id).join(' ');
    same(end('s1', { s1: 1 }, ['s1']), 's2 s3', 'the first');
    same(end('s2', { s2: 1 }, ['s2']), 's3 s1', 'one sung out of turn: on, not back');
    same(end('s2', { s1: 2, s2: 1 }, ['s2']), 's3 s1', 'one before it under way: still on');
    same(end('s1', { s3: 1, s1: 2 }, ['s1']), 's3 s2', 'one after it under way: that one');
    same(end('s3', { s3: 1 }, ['s3']), 's1 s2', 'the last there is (s4 is to come): the ones before it');
    same(end('s3', { s1: 1, s2: 2, s3: 3 }, ['s1', 's2', 's3']), '', 'all finished');
    same(end('s1', { s1: 1, s3: 5 }, ['s1']), 's3 s2', 'replayed: from that course, not the last sung');
});

test('a course\'s standing: under way and finished, from its lessons and what\'s kept', () => {
    const p = recordCourseLesson(emptyProgress(), 's3', 'a', { stars: 2, percent: 80 }, 5);
    const lessons = (...ids) => ({ id: 's3', units: [{ id: 'u', lessons: ids.map((id) => ({ id })) }] });
    const entry = CATALOGUE[0];
    const whole = courseStanding(entry, lessons('a'), p);
    const part = courseStanding(entry, lessons('a', 'b'), p);
    assert(whole.finished && whole.started && part.started && !part.finished && part.last === 5, `finished, under way: ${JSON.stringify([whole, part])}`);
    const gone = courseStanding(entry, null, p, { missing: true });
    assert(gone.started && gone.missing && !gone.summary && !gone.finished, `lessons that did not come: ${JSON.stringify(gone)}`);
    const shut = courseStanding(entry, lessons('a'), p, { open: false });
    assert(!shut.started && !shut.finished && !shut.summary && !shut.missing, `not open: ${JSON.stringify(shut)}`);
});

test('Home\'s courses: one from each category, the one under way there or the next after the last sung there', () => {
    same(homeRow(CATALOGUE), 's1 h1 t1', 'none started');
    same(homeRow(CATALOGUE, { t2: 1, t1: 2, h3: 3, s2: 4 }), 's2 h3 t1', 'under way: the latest sung in each');
    same(finished('h1'), 's1 h2 t1', 'finished: the next in its category');
    same(finished('h2'), 's1 h3 t1', 'after it, not back');
    same(finished('h3'), 's1 h1 t1', 'the last of its category (h4 is still to come): the ones before it');
    same(homeRow(CATALOGUE, { h3: 1, h1: 2, s1: 3 }, ['h1', 's1']), 's2 h3 t1', 'one under way comes before the path');
    same(finished('h1', 's1', 't1'), 's2 h2 t2', 'in all three');
});

test('Home\'s courses: the category sung last leads while its course is under way, else Your voice, Harmony, Styles', () => {
    same(homeRow(CATALOGUE, { t1: 1 }), 't1 s1 h1', 'Styles under way');
    same(homeRow(CATALOGUE, { t1: 1, h1: 2 }), 'h1 s1 t1', 'the later of two');
    same(homeRow(CATALOGUE, { t1: 1, h1: 2 }, ['h1']), 's1 h2 t1', 'sung last is finished, and its next isn\'t started');
    same(homeRow(CATALOGUE, { h2: 1, h1: 2 }, ['h1']), 'h2 s1 t1', 'sung last is finished, and another is under way in its category');
});

test('Home\'s courses: a category with none left gives its place to the next best of the others', () => {
    same(finished('h1', 'h2', 'h3'), 's1 s2 t1', 'Harmony all finished');
    same(finished('h1', 's1', 's2', 's3'), 'h2 h3 t1', 'Your voice all finished');
    same(homeRow(CATALOGUE, { t1: 1, t2: 2, h1: 3, h2: 4, h3: 5 }, ['h1', 'h2', 'h3']), 's1 t2 t1', 'one under way comes before one not started');
    same(finished('s1', 's2', 's3', 'h1', 'h2', 'h3'), 't1 t2 t3', 'two categories all finished');
});

test('Home\'s courses: never a finished one, one to come or one that isn\'t here, however few are left', () => {
    same(only('h2', 't3'), 'h2 t3', 'two left');
    same(only('h2', 'h3'), 'h2 h3', 'two left in one category');
    same(only('t3'), 't3', 'one left');
    same(only(), '', 'none left');
    same(homeRow(CATALOGUE, { h1: 1 }, ['h1'], { h2: { missing: true } }), 's1 h3 t1', 'one whose lessons did not come');
    same(homeRow(CATALOGUE, {}, [], Object.fromEntries(CATALOGUE.map((c) => [c.id, { open: false }]))), '', 'none open to this account');
    same(homeRow([]), '', 'no catalogue yet');
});

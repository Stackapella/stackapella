// Home's "Today" line in the course card (docs/home-returning-plan.md; js/home-today.js onePick picks the case): past a
// singer's first week, Home's one suggestion for the day (the whole-app UX review's item 14, Hillel, 2026-11-29: ret1
// ended, "End it, ship to all"): back after a gap (the workout), stuck on a lesson (try it slower), tomorrow's phrases of
// a song (js/two-phrases.js, kept from an earlier day's take), the next part of a song, the free course finished (a song in your range, then a course), today's song, else today's workout. Its button
// is secondary, so the card's own Continue stays the one primary. Home's workout band shows only when the workout is the
// pick, and the song cards no longer carry the next part's line. In the first week only today's song, from its second
// day once that day's 5 minutes are sung. Today's song: its title and part with Sing it and,
// with stars and badges on, a link to Today's board once it has a few names (docs/one-look-ux.md, section 3). Week one's returning days (days 1 to 6, never the arrival day) get the one pick
// too (docs/retention-batch-2026-11-30.md, item 3): the lesson they stopped in, from where they stopped, else tomorrow's
// phrases, else the last song's next phrase, else today's song, else the day's workout once the day's minutes are sung (js/home-today.js weekOnePick).

import { localized, t, tk } from '../i18n.js';
import { PartLanes, SongCover } from './home.js';
import { PartBadge } from './painted.js';
import { navigate } from '../router.js';
import { account } from '../stores/account.js';
import { findLesson, learning, loadPlusCourses } from '../stores/learning.js';
import { loadProjects, projects } from '../stores/projects.js';
import { canStart, listTemplates, loadTemplate, templatePartName } from '../templates.js';
import { courseSummary, courseVisible } from '../courses.js';
import { DAY_SECONDS, dayOf } from '../course.js';
import { whatsNext } from '../whatsnext.js';
import { daysAway } from '../asks.js';
import { count } from '../usage.js';
import { local } from '../storage.js';
import { daysSinceArrival } from '../funnel.js';
import { lessonStopped, songLeft } from '../left-off.js';
import { lastScoredAt } from '../lesson-steps.js';
import { shownTitle } from '../project-title.js';
import { rewards } from '../stores/appearance.js';
import { lazyComponent } from '../game/modules.js';
import { BOARD_FEW, dailyOpen, dailyPick, takeChallenge } from '../daily-pick.js';

const DailySheet = lazyComponent('daily', 'DailySheet'); // Today's board, loaded once it's opened
import { weekStart } from '../first-week.js';
import { inFirstWeek } from './voice-care.js';
import { isStuck, onePick, resumeAt, watchNext, weekOnePick } from '../home-today.js';
import { homeToday, resumeLesson } from '../home-today-store.js';
import { phraseAddress, phrasesWords } from '../two-phrases.js';
import { openWeekSong, weekSongNow, weekSongWhole } from '../week-song.js';

// Each case's kind, Step 2's eyebrow in Home v2's plan ("Step 2 · Today's song").
const KINDS = { daily: tk('home.plan.kind.daily'), song: tk('home.plan.kind.weekSong'), phrases: tk('home.plan.kind.yourSong'), next: tk('home.plan.kind.yourSong'), workout: tk('home.plan.kind.workout'), gap: tk('home.plan.kind.workout'), done: tk('home.plan.kind.next') };

// Each case's line.
const LINES = {
    gap: tk('home.today.gap'),
    stuck: tk('home.today.stuck'),
    done: tk('home.today.done'),
    workout: tk('home.today.workout'),
};
const TP_SHOWN = 'stackapella.twoPhrasesShown'; // the day tomorrow's phrases were last counted as shown (Home's too)
const NEXT_SHOWN = 'stackapella.nextPartShown'; // the day the next part's line was last counted as shown (Home's too)
const WATCH = 'stackapella.todayWatch'; // { id, day }: the next lesson, and the day it became next
const SAID = 'stackapella.todaySaid'; // { id, day }: the lesson the slower try was offered for

function readJson(key) {
    try {
        return JSON.parse(local.get(key) || 'null');
    } catch (error) {
        console.info('A Today record was unreadable', error?.message ?? error);
        return null;
    }
}

export const TodayLine = {
    // PartLanes is home.js's, which imports this module: read when first drawn (the import's live binding), never an async
    // component, whose one empty frame dropped step 2's row 10 px as Home settled (2026-12-04).
    components: {
        DailySheet,
        PartBadge,
        get SongCover() {
            return SongCover;
        },
        get PartLanes() {
            return PartLanes;
        },
    },
    // `lessonId`: the next lesson (null when none waits); `finished`: every lesson open to them has stars.
    // quiet: a director's Your choir leads Home, so the pick's button is outline even when it leads.
    // plan (Home v2's plan for today): 'step', a step card of its own (Step `number`), or 'carried', the quiet line inside
    // the lesson's step (resume, stuck); `primary`: the plan gives this step the one primary (js/home-today.js planSteps).
    // `mark`: the classes of the step's number beside its eyebrow (layout 1a's panel), from HomeLead's markClass.
    props: { lessonId: { type: String, default: null }, finished: { type: Boolean, default: false }, quiet: Boolean, plan: { type: String, default: '' }, number: { type: Number, default: 2 }, mark: { type: String, default: '' }, primary: Boolean },
    data: () => ({ stopped: lessonStopped(), left: songLeft(), watch: null, said: null, song: null, course: null, picked: false, sheet: false, counted: null, dailySong: null, starting: false }),
    setup: () => ({ dailyPick, localized, KINDS }),
    template: `
        <!-- Past week one the pick leads the card (the Home redesign, 2026-12-02): an eyebrow, its words the title, its button the
             card's one primary, and the course a quieter row under it. In week one it's the quiet line over the lesson. -->
        <div v-if="shown" :class="plan === 'step' ? 'contents' : leads ? 'mb-6 border-b border-line pb-6' : 'mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-4'" :data-today="kase" :data-today-leads="leads ? '' : null">
            <!-- A step's panel (Hillel's lesson and 2x2, 2026-12-03): exactly three parts, head, band and foot, so the panel lines up
                 with the lesson's on the plan's grid (input.css). Elsewhere these wrappers are transparent. -->
            <div :class="plan === 'step' ? '' : 'contents'" :data-plan-head="plan === 'step' ? '' : null">
            <!-- A step's number and its one eyebrow, its kind (the number said in words to a screen reader). -->
            <p v-if="plan === 'step'" class="t-section flex items-center gap-2.5" data-today-eyebrow><span v-if="mark" :class="mark" aria-hidden="true" data-plan-mark>{{ number }}</span><span class="sr-only">{{ t('home.plan.stepNumber', { n: number }) }} </span><span>{{ t(KINDS[kase] ?? KINDS.next) }}</span></p>
            <p v-else-if="leads" class="t-section" data-today-eyebrow>{{ t('home.today.eyebrow') }}</p>
            <div :class="plan === 'step' ? 'mt-3 min-w-0' : 'contents'">
            <p class="min-w-0 text-cream" :class="plan === 'step' ? 'text-xl font-semibold leading-tight md:text-2xl' : leads ? 't-title mt-2' : 'font-semibold'" data-today-line><span v-if="dailyStep" translate="no">{{ dailySong.title }}</span><template v-else>{{ line }}</template></p>
            <!-- Today's song as a step (layout 1b): the song its own title, its part under it, never the eyebrow's words again
                 (the same part for everyone that day, so never "fits your range"). -->
            <p v-if="dailyStep" class="mt-1.5 text-muted" :data-part-voice="mineParts?.[0]" data-today-sub><PartBadge v-if="mineParts" :part="mineParts[0]" />{{ t('home.plan.dailyPart', { part: dailyPart }) }}</p>
            </div>
            </div>
            <!-- The band: a song's part lanes, yours lit (today's song's own shape; any other song a steady pattern). -->
            <div v-if="plan === 'step'" data-plan-band><SongCover v-if="dailyStep" :song="dailySong" :voices="dailySong.parts.map((p) => p.key)" :mine="mineParts" :tall="mineParts?.[0]" /><PartLanes v-else-if="songStep" :parts="kase === 'daily' ? dailySong?.parts.map((p) => p.key) : null" :mine="mineParts" /></div>
            <div :class="plan === 'step' ? '' : 'contents'" :data-plan-foot="plan === 'step' ? '' : null">
            <div class="flex flex-wrap gap-2" :class="leads && plan !== 'step' ? 'mt-5' : ''">
                <button v-if="kase === 'gap'" type="button" :class="button" @click="go('/workout')">{{ t('home.today.gapGo') }}</button>
                <button v-else-if="kase === 'stuck'" type="button" :class="button" @click="go('/learn/' + lessonId + '?slower=1')">{{ t('home.today.stuckGo') }}</button>
                <template v-else-if="kase === 'done'">
                    <button v-if="song" type="button" :class="button" data-today-song @click="go('/?song=' + song.id, 'song')"><span translate="no">{{ t('home.today.doneSong', { title: song.title }) }}</span></button>
                    <button v-if="course" type="button" class="btn-ghost btn-sm" data-today-course @click="go('/learn/c/' + course.id, 'course')"><span translate="no">{{ t('home.today.doneCourse', { title: localized(course.title) }) }}</span></button>
                </template>
                <template v-else-if="kase === 'daily'">
                    <button type="button" :class="button" :disabled="starting || !dailySong" data-today-daily-sing @click="sing">{{ t('home.today.dailySing') }}</button>
                    <button v-if="board" type="button" class="link inline-flex items-center whitespace-nowrap" data-today-board @click="sheet = true">{{ t('home.today.board') }}</button>
                </template>
                <!-- The next part of a song, and today's workout when nothing else is due (the UX review's item 14). -->
                <button v-else-if="kase === 'phrases'" type="button" :class="button" data-two-phrases-open @click="openPhrases">{{ t('home.today.nextGo') }}</button>
                <button v-else-if="kase === 'next'" type="button" :class="button" data-today-next @click="openNext">{{ t('home.today.nextGo') }}</button>
                <button v-else-if="kase === 'workout'" type="button" :class="button" data-today-workout @click="go('/workout')">{{ t('home.today.workoutGo') }}</button>
                <!-- Week one's returns: the lesson stopped in, from its step, and the last song's next phrase. -->
                <button v-else-if="kase === 'resume' && !resumeHere" type="button" :class="button" data-today-resume @click="resume">{{ t('plus.next.carryOn') }}</button>
                <button v-else-if="kase === 'song'" type="button" :class="button" data-today-song-next @click="singNext">{{ t('home.today.nextGo') }}</button>
            </div>
            <DailySheet v-if="sheet && board" :challenge="dailyPick.today" @close="sheet = false" />
            </div>
        </div>`,
    created() {
        this.said = readJson(SAID);
        this.track();
        if (this.left && this.returnDay) loadProjects().catch((error) => console.warn("Yesterday's song not found", error));
    },
    unmounted() {
        homeToday.pending = false;
        homeToday.pick = null; // off Home, or the slim lead: no pick for Home's bands to follow
        homeToday.resume = null;
    },
    watch: {
        lessonId() {
            this.track();
        },
        kase: {
            immediate: true,
            handler(now) {
                homeToday.pick = this.shown ? now : null;
                if (now === 'done' && !this.picked) this.pick();
                if (now === 'daily') this.loadDailySong();
            },
        },
        /** A new day's pick (or the server's, after one kept on the device) while the line is up: its own song's name. */
        dailyId() {
            if (this.kase === 'daily') this.loadDailySong();
        },
        /** The course card reads the lesson stopped in while it's the pick shown. */
        resumeShared: {
            immediate: true,
            handler(now) {
                homeToday.resume = now;
            },
        },
        /** A pick decided but not drawable yet (today's song still loading): the plan holds its skeleton meanwhile. */
        pending: {
            immediate: true,
            handler(now) {
                homeToday.pending = now;
            },
        },
        shown: {
            immediate: true,
            handler(now) {
                homeToday.pick = now ? this.kase : null; // Home's workout band follows the day's pick (arm b)
                if (now && this.kase === 'phrases' && local.get(TP_SHOWN) !== new Date().toDateString()) {
                    local.set(TP_SHOWN, new Date().toDateString());
                    count('tp_shown');
                }
                if (now && this.kase === 'next' && local.get(NEXT_SHOWN) !== new Date().toDateString()) {
                    local.set(NEXT_SHOWN, new Date().toDateString());
                    count('np_shown');
                }
                if (!now || this.counted === this.kase) return;
                this.counted = this.kase;
                count(`home_today_${this.counts}_shown`);
                if (this.kase === 'stuck' && this.said?.id !== this.lessonId) {
                    this.said = { id: this.lessonId, day: dayOf() };
                    local.set(SAID, JSON.stringify(this.said));
                }
            },
        },
    },
    computed: {
        /** A pick decided whose words aren't known yet (today's song still loading). */
        pending: (vm) => !!vm.kase && !vm.shown,
        /** A song's step (today's song, the week's, your next part or phrases): its band shows the song's part lanes. */
        songStep: (vm) => ['daily', 'song', 'phrases', 'next'].includes(vm.kase),
        /** The part that's yours, lit in the lanes: today's song's part, the week's, your next. */
        mineParts() {
            const key = this.kase === 'daily' ? dailyPick.today?.partKey : this.kase === 'song' ? this.weekSong?.part : this.kase === 'next' ? homeToday.nextUp?.key : null;
            return key ? [key] : null;
        },
        /** Today's song as a plan step, its song and part known: the title and a line under it. */
        dailyStep: (vm) => vm.plan === 'step' && vm.kase === 'daily' && !!vm.dailySong && !!vm.dailyPart,
        /** Today's board: with stars and badges on, past the first week, once it has a few names (fewer says nobody is here). */
        board: () => rewards() && !inFirstWeek() && (dailyPick.today?.entries?.length ?? 0) >= BOARD_FEW,
        /** Today's challenge's song, as picked now. */
        dailyId: () => dailyPick.today?.templateId ?? null,
        /** The case for today. In a new singer's first week the first-week card speaks, so only the challenge, and only once it may be offered. */
        kase() {
            const daily = !!dailyPick.today;
            const today = dayOf();
            if (inFirstWeek() && !this.returnDay) return daily && dailyOpen() ? 'daily' : null;
            if (inFirstWeek()) {
                return weekOnePick({
                    stopped: !!this.stoppedIn,
                    phrases: !!homeToday.phrasesUp,
                    song: !!(this.weekSong || this.songNext),
                    daily: daily && dailyOpen(),
                    dayDone: (learning.progress.practice?.[today] ?? 0) >= DAY_SECONDS,
                });
            }
            return onePick({
                away: daysAway(),
                workoutOpen: true, // unlimited workouts on every plan (2026-11-07)
                stuck: !!this.lessonId && isStuck(this.watch, learning.progress.practice, today, this.said),
                phrases: !!homeToday.phrasesUp,
                next: !!homeToday.nextUp,
                finished: this.finished,
                daily,
            });
        },
        /** A return on days 1 to 6 of week one: the course started on an earlier day, and this device arrived on one. */
        returnDay() {
            const started = weekStart(learning.progress);
            return inFirstWeek() && !!started && dayOf(started) !== dayOf() && daysSinceArrival() !== 0;
        },
        /** The free course's lesson stopped in, still without stars, and the step it was left at: { entry, step }, or null. */
        stoppedIn() {
            const id = this.stopped?.id;
            const entry = id ? findLesson(id) : null;
            if (!entry || entry.course || entry.boss || entry.cooldown || learning.progress.lessons?.[id]?.stars) return null;
            return this.stopped.step < entry.lesson.steps.length ? { entry, step: this.stopped.step } : null;
        },
        /**
         * The week's song while its week lasts (js/week-song.js; ai-voice's order: the ask, the lesson stopped in, tomorrow's
         * phrases, then this as the song case, before the last song part sung). Read once as the line is drawn.
         */
        weekSong: () => weekSongNow(),
        /** The last song part sung on an earlier day, while it's still here and had a phrase left: { project, key, next, yesterday }. */
        songNext() {
            const left = this.left;
            if (!left || left.next === null || left.next === undefined || !(left.day < dayOf())) return null;
            const project = projects.list.find((p) => p.id === left.projectId);
            if (!project) return null;
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            return { project, key: left.partKey, next: left.next, yesterday: left.day === dayOf(yesterday.getTime()) };
        },
        /** The step the lesson stopped in opens at: never past its last scored step, so it still earns stars. */
        resumeStep() {
            return this.stoppedIn ? resumeAt(this.stoppedIn.step, lastScoredAt(this.stoppedIn.entry.lesson.steps)) : 0;
        },
        resumeShared() {
            return this.shown && this.kase === 'resume' ? { lessonId: this.stoppedIn.entry.lesson.id, at: this.resumeStep } : null;
        },
        /** The lesson stopped in is the course card's: the card's main button carries on, and the line has no button. */
        resumeHere() {
            return this.stoppedIn?.entry.lesson.id === this.lessonId;
        },
        /** The case's name in the counts: week one's workout apart from the workout past week one. */
        counts() {
            return this.kase === 'workout' && inFirstWeek() ? 'w1_workout' : this.kase;
        },
        /** Past week one, the pick leads Home's card: its button the one primary (week one keeps the lesson's). */
        leads() {
            if (this.plan) return this.plan === 'step' && this.shown;
            return this.shown && !inFirstWeek();
        },
        /** The pick's button: as the plan says when there is one (primary or outline), else the pre-plan rule. */
        button() {
            if (this.plan) return this.primary ? 'btn-primary w-full sm:w-auto' : this.plan === 'step' ? 'btn-secondary' : 'btn-secondary btn-sm';
            if (this.leads && !this.quiet) return 'btn-primary w-full sm:w-auto';
            return this.leads ? 'btn-secondary' : 'btn-secondary btn-sm';
        },
        /** Shown when there's something to say, and what it names is known. */
        shown() {
            if (!this.kase) return false;
            if (this.kase === 'daily' && this.dailySong?.id !== this.dailyId) return false; // it names the song: drawn once today's is known
            if (this.kase === 'done' && !this.song && !this.course) return false;
            return true;
        },
        line() {
            if (this.kase === 'daily') return t('home.today.dailySong', { title: this.dailySong.title, part: this.dailyPart });
            if (this.kase === 'resume') return t('home.today.resume', { lesson: localized(this.stoppedIn.entry.lesson.title) });
            if (this.kase === 'song' && this.weekSong) {
                const { title, partName: part, phrase = 0, total } = this.weekSong;
                if (weekSongWhole(this.weekSong)) return t('home.weekSong.lineWhole', { title, part });
                const n = phrase + 1;
                return Number.isInteger(total) ? t('home.weekSong.line', { title, part, n: Math.min(n, total), total }) : t('home.weekSong.lineStart', { title, part, n });
            }
            if (this.kase === 'song') {
                const s = this.songNext;
                const words = { song: shownTitle(s.project), n: s.next + 1 };
                return s.yesterday ? t('home.today.songNext', words) : t('home.today.songNextLast', words);
            }
            if (this.kase === 'phrases') {
                const up = homeToday.phrasesUp;
                return t('home.today.phrases', { phrases: phrasesWords(up.entry.phrases), song: up.title, minutes: up.entry.minutes });
            }
            if (this.kase === 'next') {
                const n = homeToday.nextUp;
                return n.fits ? t('home.today.nextFits', { part: n.name, song: n.title }) : t('home.today.next', { part: n.name, song: n.title });
            }
            return t(LINES[this.kase]);
        },
        dailyPart() {
            const part = this.dailySong?.parts.find((p) => p.key === dailyPick.today?.partKey);
            return part ? templatePartName(part) : '';
        },
    },
    methods: {
        /** The next lesson's watch: kept while it stays next, started again when it changes. */
        track() {
            if (!this.lessonId) return;
            const kept = readJson(WATCH);
            const now = watchNext(kept, this.lessonId, dayOf());
            if (now !== kept) local.set(WATCH, JSON.stringify(now));
            this.watch = now;
        },
        /** After the free course: a song in your range (What's next's pick), and a course to try. */
        async pick() {
            this.picked = true;
            try {
                await loadPlusCourses();
                const open = learning.catalogue.filter((e) => courseVisible(e, account.me, account.config, account.loaded) && learning.courses[e.id]);
                const summary = (e) => courseSummary(learning.courses[e.id], learning.progress);
                this.course = open.find((e) => summary(e).started && summary(e).done < summary(e).total) ?? open.find((e) => !summary(e).started) ?? null;
                const [songs] = await Promise.all([listTemplates(), loadProjects()]);
                const finished = projects.list.filter((p) => p.template && p.everyPart).map((p) => p.template.id);
                const picks = whatsNext({ songs, range: learning.progress.range, finished, startable: (s) => canStart(s, !!account.me) });
                this.song = (picks.find((p) => p.kind === 'fits') ?? picks[0])?.song ?? null;
            } catch (error) {
                console.warn("Today's next steps not worked out", error);
            }
        },
        /** The line names the day's song and part. */
        async loadDailySong() {
            const id = dailyPick.today?.templateId;
            if (!id || this.dailySong?.id === id) return;
            try {
                this.dailySong = await loadTemplate(id);
            } catch (error) {
                console.warn("Today's song did not load", error);
            }
        },
        /** Sing it: straight to the song on the day's part (the challenge opened). */
        async sing() {
            this.tap();
            count('daily_viewed');
            this.starting = true;
            try {
                await takeChallenge(dailyPick.today, this.dailySong);
            } catch (error) {
                console.warn('The challenge could not start', error);
                this.starting = false;
            }
        },
        /** Tomorrow's phrases: Sing on that part, Coach on the first of them (as Home's card line does in the first week). */
        openPhrases() {
            const up = homeToday.phrasesUp;
            this.tap();
            count('tp_open');
            navigate(phraseAddress(up.projectId, up.entry));
        },
        /** The next part of a song: Sing on that part, from its first phrase, with its intro (as Home's card line did). */
        openNext() {
            const n = homeToday.nextUp;
            this.tap();
            count('np_open');
            navigate(`/p/${encodeURIComponent(n.projectId)}/sing?part=${encodeURIComponent(n.key)}&phrase=0&next=1`);
        },
        /** The lesson stopped in, from its step, when it isn't the course card's lesson. */
        resume() {
            this.tap();
            resumeLesson(this.stoppedIn.entry.lesson.id, this.resumeStep);
        },
        /** The last song's next phrase: Sing on that part, Coach on the phrase (as a rehearsal plan's Start opens it). */
        singNext() {
            this.tap();
            if (this.weekSong) {
                openWeekSong().catch((error) => console.warn('The song for the week did not open', error));
                return;
            }
            const s = this.songNext;
            navigate(`/p/${encodeURIComponent(s.project.id)}/sing?part=${encodeURIComponent(s.key)}&phrase=${s.next}`);
        },
        tap(which = null) {
            count(`home_today_${this.counts}${which ? '_' + which : ''}_tap`);
        },
        go(path, which = null) {
            this.tap(which);
            navigate(path);
        },
    },
};

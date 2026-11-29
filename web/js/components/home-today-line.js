// Home's "Today" line in the course card (docs/home-returning-plan.md; js/home-today.js onePick picks the case): past a
// singer's first week, Home's one suggestion for the day (the whole-app UX review's item 14, Hillel, 2026-11-29: ret1
// ended, "End it, ship to all"): back after a gap (the workout), stuck on a lesson (try it slower), the next part of a
// song, the free course finished (a song in your range, then a course), today's song, else today's workout. Its button
// is secondary, so the card's own Continue stays the one primary. Home's workout band shows only when the workout is the
// pick, and the song cards no longer carry the next part's line. In the first week only today's song, from its second
// day once that day's 5 minutes are sung. Today's song: game mode's sheet with its board, serious mode's calm line
// naming the song and part with Sing it.

import { localized, t, tk } from '../i18n.js';
import { navigate } from '../router.js';
import { account } from '../stores/account.js';
import { learning, loadPlusCourses } from '../stores/learning.js';
import { loadProjects, projects } from '../stores/projects.js';
import { canStart, listTemplates, loadTemplate, templatePartName } from '../templates.js';
import { courseSummary, courseVisible } from '../courses.js';
import { dayOf } from '../course.js';
import { whatsNext } from '../whatsnext.js';
import { daysAway } from '../asks.js';
import { count } from '../usage.js';
import { local } from '../storage.js';
import { game, sk } from '../skin.js';
import { effect } from '../game/effects.js';
import { lazyComponent } from '../game/modules.js';
import { dailyOpen, dailyPick, takeChallenge } from '../daily-pick.js';

const DailySheet = lazyComponent('daily', 'DailySheet'); // game mode's only: loaded with game mode
import { inFirstWeek } from './voice-care.js';
import { isStuck, onePick, watchNext } from '../home-today.js';
import { homeToday } from '../home-today-store.js';

// Each case's line: serious mode's, then game mode's.
const LINES = {
    gap: [tk('home.today.gap'), tk('game.today.gap')],
    stuck: [tk('home.today.stuck'), tk('game.today.stuck')],
    done: [tk('home.today.done'), tk('game.today.done')],
    daily: [tk('home.today.daily'), tk('game.today.daily')],
    workout: [tk('home.today.workout'), tk('game.today.workout')],
};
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
    components: { DailySheet },
    // `lessonId`: the next lesson (null when none waits); `finished`: every lesson open to them has stars.
    props: { lessonId: { type: String, default: null }, finished: { type: Boolean, default: false } },
    data: () => ({ watch: null, said: null, song: null, course: null, picked: false, sheet: false, counted: null, dailySong: null, starting: false }),
    setup: () => ({ dailyPick, game, localized, sk }),
    template: `
        <div v-if="shown" class="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-4" :data-today="kase">
            <p class="min-w-0 font-semibold text-cream">{{ line }}</p>
            <div class="flex flex-wrap gap-2">
                <button v-if="kase === 'gap'" type="button" class="btn-secondary btn-sm" @click="go('/workout')">{{ t('home.today.gapGo') }}</button>
                <button v-else-if="kase === 'stuck'" type="button" class="btn-secondary btn-sm" @click="go('/learn/' + lessonId + '?slower=1')">{{ t('home.today.stuckGo') }}</button>
                <template v-else-if="kase === 'done'">
                    <button v-if="song" type="button" class="btn-secondary btn-sm" data-today-song @click="go('/?song=' + song.id, 'song')"><span translate="no">{{ t('home.today.doneSong', { title: song.title }) }}</span></button>
                    <button v-if="course" type="button" class="btn-ghost btn-sm" data-today-course @click="go('/learn/c/' + course.id, 'course')"><span translate="no">{{ t('home.today.doneCourse', { title: localized(course.title) }) }}</span></button>
                </template>
                <button v-else-if="kase === 'daily' && game()" type="button" class="btn-secondary btn-sm" @click="tap(); sheet = true">{{ t('home.today.dailyGo') }}</button>
                <button v-else-if="kase === 'daily'" type="button" class="btn-secondary btn-sm" :disabled="starting || !dailySong" data-today-daily-sing @click="sing">{{ t('home.today.dailySing') }}</button>
                <!-- The next part of a song, and today's workout when nothing else is due (the UX review's item 14). -->
                <button v-else-if="kase === 'next'" type="button" class="btn-secondary btn-sm" data-today-next @click="openNext">{{ t('home.today.nextGo') }}</button>
                <button v-else-if="kase === 'workout'" type="button" class="btn-secondary btn-sm" data-today-workout @click="go('/workout')">{{ t('home.today.workoutGo') }}</button>
            </div>
            <DailySheet v-if="sheet && game() && dailyPick.today" :challenge="dailyPick.today" @close="sheet = false" />
        </div>`,
    created() {
        this.said = readJson(SAID);
        this.track();
    },
    unmounted() {
        homeToday.pick = null; // off Home, or the slim lead: no pick for Home's bands to follow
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
                if (now === 'daily' && !game()) this.loadDailySong();
            },
        },
        /** A new day's pick (or the server's, after one kept on the device) while the line is up: its own song's name. */
        dailyId() {
            if (this.kase === 'daily' && !game()) this.loadDailySong();
        },
        shown: {
            immediate: true,
            handler(now) {
                homeToday.pick = now ? this.kase : null; // Home's workout band follows the day's pick (arm b)
                if (now && this.kase === 'next' && local.get(NEXT_SHOWN) !== new Date().toDateString()) {
                    local.set(NEXT_SHOWN, new Date().toDateString());
                    count('np_shown');
                }
                if (!now || this.counted === this.kase) return;
                this.counted = this.kase;
                count(`home_today_${this.kase}_shown`);
                if (this.kase === 'stuck' && this.said?.id !== this.lessonId) {
                    this.said = { id: this.lessonId, day: dayOf() };
                    local.set(SAID, JSON.stringify(this.said));
                }
            },
        },
    },
    computed: {
        /** Today's challenge's song, as picked now. */
        dailyId: () => dailyPick.today?.templateId ?? null,
        /** The case for today. In a new singer's first week the first-week card speaks, so only the challenge, and only once it may be offered. */
        kase() {
            const daily = (game() ? effect('daily') : true) && !!dailyPick.today;
            if (inFirstWeek()) return daily && dailyOpen() ? 'daily' : null;
            const today = dayOf();
            return onePick({
                away: daysAway(),
                workoutOpen: true, // unlimited workouts on every plan (2026-11-07)
                stuck: !!this.lessonId && isStuck(this.watch, learning.progress.practice, today, this.said),
                next: !!homeToday.nextUp,
                finished: this.finished,
                daily,
            });
        },
        /** Shown when there's something to say, and what it names is known. */
        shown() {
            if (!this.kase) return false;
            if (this.kase === 'daily' && !game() && this.dailySong?.id !== this.dailyId) return false; // serious names the song: drawn once today's is known
            if (this.kase === 'done' && !this.song && !this.course) return false;
            return true;
        },
        line() {
            if (this.kase === 'daily' && !game()) return t('home.today.dailySong', { title: this.dailySong.title, part: this.dailyPart });
            if (this.kase === 'next') {
                const n = homeToday.nextUp;
                return n.fits ? sk('home.today.nextFits', 'game.today.nextFits', { part: n.name, song: n.title }) : sk('home.today.next', 'game.today.next', { part: n.name, song: n.title });
            }
            return sk(...LINES[this.kase]);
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
        /** Serious mode's line names the day's song and part. */
        async loadDailySong() {
            const id = dailyPick.today?.templateId;
            if (!id || this.dailySong?.id === id) return;
            try {
                this.dailySong = await loadTemplate(id);
            } catch (error) {
                console.warn("Today's song did not load", error);
            }
        },
        /** Serious mode's Sing it: straight to the song on the day's part (the challenge opened). */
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
        /** The next part of a song: Sing on that part, from its first phrase, with its intro (as Home's card line did). */
        openNext() {
            const n = homeToday.nextUp;
            this.tap();
            count('np_open');
            navigate(`/p/${encodeURIComponent(n.projectId)}/sing?part=${encodeURIComponent(n.key)}&phrase=0&next=1`);
        },
        tap(which = null) {
            count(`home_today_${this.kase}${which ? '_' + which : ''}_tap`);
        },
        go(path, which = null) {
            this.tap(which);
            navigate(path);
        },
    },
};

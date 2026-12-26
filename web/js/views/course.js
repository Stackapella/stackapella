// The whole course at /learn (the Learn hub): what's next, the week, then every unit
// and its lessons. The home's course card is the way in (components/home.js); this is the map behind it.

import { localized, t, tk } from '../i18n.js';
import { goBack, navigate } from '../router.js';
import { inFirstWeek } from '../components/voice-care.js';
import { nextLesson, voiceType, weekDays, weekRing } from '../course.js';
import { lessonMinutes } from '../lesson-sums.js';
import { account } from '../stores/account.js';
import { learning, loadLearning, setGoal } from '../stores/learning.js';
import { WhatsNext } from '../components/whatsnext.js';
import { CourseMap } from '../components/course-map.js';
import { WeekCoins } from '../components/painted.js';
import { CourseWall } from '../components/course-wall.js';
import { MoreCourses } from '../components/more-courses.js';
import { Icon } from '../components/icon.js';
import { AppScreen } from '../components/page.js';
import { guestOpen } from '../courses.js';
import { arrivedToday, askShown } from '../funnel.js';
import { SessionWrap } from '../components/session-wrap.js';
import { workoutToday } from '../components/home.js';

const VOICES = { soprano: tk('parts.soprano'), alto: tk('parts.alto'), tenor: tk('parts.tenor'), bass: tk('parts.bass') };

const GOALS = [2, 3, 5];

/**
 * The Learn hub (Hillel's 62.png, then his designs of 2026-12-25): "Learn / Learn to sing harmony" with
 * your voice as a chip. The lesson waiting and its unit's flight are one sheet; Today's workout and This
 * week (the day coins, the goal as 2, 3 or 5 days, Remind me) stand beside it; then the other units, one
 * flight of rings.
 */
export const CourseView = {
    components: { AppScreen, CourseMap, CourseWall, Icon, MoreCourses, SessionWrap, WeekCoins, WhatsNext },
    setup: () => ({ inFirstWeek, learning, localized, GOALS, account, lessonMinutes }),
    computed: {
        /** Today's workout's length, as Home says it. */
        workoutMinutes: () => workoutToday().minutes,
        next() {
            return learning.course ? nextLesson(learning.course.units, learning.progress) : null;
        },
        /** A lesson waits (the course has more for this learner): What's next shows only when none does. */
        waiting() {
            if (!learning.course) return true;
            return !!this.next && !learning.progress.lessons[this.next.lesson.id]?.stars;
        },
        /** Its number in its unit, as the path below counts it. */
        lessonNumber() {
            return this.next.unit.lessons.indexOf(this.next.lesson) + 1;
        },
        /** The steps you sing in: every step but the Learn ones. */
        exercises() {
            return this.next.lesson.steps.filter((s) => s.kind !== 'learn').length;
        },
        /** Signed out, past the course's first lesson: a free account to keep going. */
        needsAccount() {
            return !account.me && !guestOpen(learning.course, this.next.lesson.id);
        },
        line() {
            return this.next?.lesson.steps.find((s) => s.headline)?.headline ?? null;
        },
        days: () => weekDays(learning.progress),
        ring: () => weekRing(learning.progress),
        /** The first session's wrap: on the day this device arrived, two lessons or more with stars. */
        wrap() {
            if (!learning.loaded || !arrivedToday()) return null;
            const sung = Object.values(learning.progress.lessons ?? {}).filter((l) => l?.stars);
            return sung.length >= 2 ? { lessons: sung.length, stars: sung.reduce((sum, l) => sum + l.stars, 0) } : null;
        },
        /** Your voice on the chip: the voice your range suits, once there's a range. */
        voice() {
            const type = voiceType(learning.progress.range);
            return type ? t(VOICES[type]) : null;
        },
    },
    created() {
        loadLearning();
    },
    watch: {
        // The funnel's asks: the weekly goal (and Remind me, signed in), counted the first time shown.
        'learning.loaded': {
            handler(loaded) {
                if (!loaded) return;
                askShown('goal');
                if (account.me) askShown('remind');
            },
            immediate: true,
        },
    },
    template: `
        <AppScreen :title="t('course.hub.title')" :eyebrow="t('course.hub.eyebrow')" back="/" measure="">
            <template #aside><a href="/voice" class="flex h-11 shrink-0 items-center gap-2 rounded-full glass-bubble px-4 text-sm font-semibold text-cream hover:bg-raised" :aria-label="voice ? t('course.hub.voiceIs', { voice }) : t('voice.title')" data-hub-voice @click.prevent="navigate('/voice')"><span class="size-2 rounded-full bg-accent" aria-hidden="true"></span><span v-if="voice && voice.length > 5" class="sm:hidden">{{ voice[0] }}</span><template v-else-if="voice"><span class="min-[375px]:hidden">{{ voice[0] }}</span><span class="max-[374.98px]:hidden sm:hidden">{{ voice }}</span></template><span v-else class="sm:hidden">{{ t('course.hub.voiceShort') }}</span><span class="max-sm:hidden">{{ voice ? t('course.hub.voiceIs', { voice }) : t('voice.title') }}</span></a></template>
            <!-- Today in one view (Hillel's designs, 2026-12-25): the lesson with its unit's flight in one sheet; the workout and the week beside it. -->
            <div v-if="learning.loaded" class="mt-2" data-pa-hub>
                <section v-if="next" class="card min-w-0" :aria-label="t('course.hub.upNext')" data-up-next>
                    <div class="pa-next">
                        <div class="min-w-0">
                            <p class="t-section tabular-nums">{{ t('course.hub.upNextLesson', { number: lessonNumber }) }}</p>
                            <h2 class="t-title break-words text-cream" translate="no">{{ localized(next.lesson.title) }}</h2>
                            <p v-if="line" class="text-muted" translate="no">{{ localized(line) }}</p>
                            <!-- Signed out past the course's first lesson (Hillel, 2026-11-06): a free account to keep going, never a price. -->
                            <CourseWall v-if="needsAccount" compact place="map" :lesson-id="next.lesson.id" class="mt-5" />
                            <div v-else class="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                                <button type="button" class="btn-primary" @click="navigate('/learn/' + next.lesson.id)"><Icon name="play" :size="16" /> {{ t('course.startLesson') }}</button>
                                <span class="tabular-nums text-muted">{{ t('course.aboutMin', { minutes: lessonMinutes(next.lesson) }) }} · {{ t('course.exercises', { count: exercises }) }}</span>
                            </div>
                        </div>
                        <span class="pa-postcard" aria-hidden="true"></span>
                    </div>
                    <CourseMap show="now" />
                </section>
                <div class="pa-side">
                    <section v-if="learning.course" class="card min-w-0" :aria-label="t('workout.title')">
                        <p class="t-section">{{ t('workout.title') }}</p>
                        <!-- Home's words exactly, its length and its verb (the UX check, 2026-11-29: one workout, said one way). -->
                        <h2 class="t-title tabular-nums text-cream" data-map-workout-time>{{ t('home.workout.minutes', { minutes: workoutMinutes }) }}</h2>
                        <p class="text-muted">{{ t('course.hub.workoutLine') }}</p>
                        <a href="/workout" class="btn-secondary btn-sm mt-4" @click.prevent="navigate('/workout')" data-map-workout>{{ t('home.workout.start') }} <Icon name="arrow" :size="16" /></a>
                    </section>
                    <section class="card min-w-0" :aria-label="t('home.week.days')" data-pa-week>
                        <div class="flex flex-wrap items-baseline justify-between gap-x-3"><h2 class="font-bold text-cream">{{ t('home.week.days') }}</h2><span class="text-muted">{{ t('course.hub.daysOf', { done: ring.done, goal: ring.goal }) }}</span></div>
                        <WeekCoins :days="days" class="mt-3.5" />
                        <div class="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                            <span class="text-muted">{{ t('course.hub.goalWeek') }}</span>
                            <div class="seg flex" role="radiogroup" :aria-label="t('course.goal.title')">
                                <button v-for="g in GOALS" :key="g" type="button" role="radio" :aria-checked="learning.progress.goal === g ? 'true' : 'false'" class="seg-option tabular-nums" :aria-label="t('course.goal.days', { count: g })" @click="setGoal(g)">{{ g }}</button>
                            </div>
                        </div>
                        <!-- A real button, so it reads as one (the finish-line audit: as a quiet ghost it looked like a label missing its control). -->
                        <button v-if="account.me" type="button" class="btn-secondary btn-sm pa-soft mt-3 w-full" data-remind-days @click="navigate('/settings/reminders')"><Icon name="bell" :size="17" /> {{ t('reminders.ask') }}</button>
                    </section>
                </div>
            </div>
            <!-- Back to the course on day one after two lessons or more (onboarding step 5): the session's wrap here too. -->
            <SessionWrap v-if="wrap" class="mt-4" :lessons="wrap.lessons" :stars="wrap.stars" />
            <WhatsNext v-if="learning.loaded && !waiting" class="mt-6" />
            <section v-if="learning.loaded && learning.course" class="card mt-6" :aria-label="t('course.otherUnits')" data-pa-units><CourseMap show="rest" /></section>
            <!-- Voice care's cool-down (docs/voice-care-plan.md): a quiet way in, never a card. -->
            <p v-if="!inFirstWeek()" class="mt-6 text-sm text-muted" data-cooldown-link>{{ t('voiceCare.mapLine') }} <a href="/cooldown" class="link" @click.prevent="navigate('/cooldown')">{{ t('voiceCare.coolDown') }}</a></p>
            <MoreCourses class="mt-10" />
        </AppScreen>`,
    methods: { goBack, navigate, setGoal },
};

// The course map (docs/vocal-coaching-plan.md, "The course map"; Hillel's 62.png, then 98.png): the
// units as collapsible cards, the one you're in open. Each has its eyebrow in the unit's colour, its
// title, its bar the card's width with its count beside it, and its path of lessons as bubbles in
// the unit's colour (done ticked, the one now with a play ring in your accent, the rest hollow; a sung one's stars
// under its name while stars and badges are on), and the picked lesson's card (its number, title, line, minutes and exercises,
// and Start lesson, Sing it again or why it's locked), the one you're on at first. A unit still
// closed says what opens it. The library and Sing are never behind it. Past a singer's first week, a unit's
// boss (docs/boss-round-plan.md) is one row under its path: an optional Unit review.

import { localized, t } from '../i18n.js';
import { navigate } from '../router.js';
import { nextLesson, starsIn, starsToOpen, unitOpen } from '../course.js';
import { skippedUnit } from '../already-sing.js';
import { lessonMinutes } from '../results.js';
import { account } from '../stores/account.js';
import { learning, loadLearning } from '../stores/learning.js';
import { CourseWall } from './course-wall.js';
import { PART_COLORS } from '../theme.js';
import { Icon } from './icon.js';
import { guestOpen, lessonAccess, nextInCourse, openView } from '../courses.js';
import { BOSS_PASS, bossBeaten, bossOpen, bossResult, bossShown } from '../boss.js';
import { formatNumber } from '../i18n.js';
import { rewards } from '../stores/appearance.js';
import { Eyebrow } from './lesson-ui.js';

export const CourseMap = {
    components: { CourseWall, Icon, Eyebrow },
    // A Plus course's data (js/courses.js); the free course when none.
    // focusUnit: a song course's part, picked on the song page. upNext: the lesson the page's Up next already starts.
    props: { course: { type: Object, default: null }, focusUnit: { type: String, default: null }, upNext: { type: String, default: null } },
    data: () => ({ expanded: null, picked: {} }),
    setup: () => ({ learning, localized, lessonMinutes, rewards, formatNumber, BOSS_PASS }),
    template: `
        <ol v-if="units.length" class="space-y-4" data-course-map>
            <li v-for="(unit, u) in units" :key="unit.id" class="card overflow-hidden" :data-unit="unit.id">
                <!-- Hillel's 98.png: the unit's eyebrow and title, then its bar the card's width with the count beside it; a chevron opens and closes the unit. -->
                <button type="button" class="block w-full p-5 text-start" :aria-expanded="isOpen(u) ? 'true' : 'false'" data-unit-head @click="toggle(u)">
                    <span class="flex items-start justify-between gap-3">
                        <span class="min-w-0">
                            <Eyebrow tag="span" tone="plain" class="block tabular-nums" :style="{ color: paintInk(colorOf(unit)) }">{{ t('course.unit', { number: u + 1 }) }}</Eyebrow>
                            <span class="block text-xl font-bold tracking-tight" :class="open(u) ? 'text-cream' : 'text-muted'" translate="no">{{ localized(unit.title) }}</span>
                            <!-- "I already sing" placed them past this unit (js/already-sing.js): open, its lessons still there to sing for stars. -->
                            <span v-if="skipped(u)" class="mt-1 block text-sm text-muted" data-unit-skipped>{{ t('ias.skipped') }}</span>
                        </span>
                        <span class="flex shrink-0 items-center gap-2">
                            <span v-if="bossOf(unit)?.beaten" class="chip inline-flex items-center gap-1" data-unit-mastered><Icon name="shield" :size="14" /> {{ t('boss.map.mastered') }}</span>
                            <Icon name="chevron" :size="18" class="text-muted motion-safe:transition" :class="isOpen(u) ? 'rotate-180' : ''" />
                        </span>
                    </span>
                    <span class="mt-3 flex items-center gap-3">
                        <span class="block h-1.5 flex-1 overflow-hidden rounded-full bg-raised"><span class="block h-full rounded-full bg-accent" :style="{ width: barShare(u) * 100 + '%' }"></span></span>
                        <span class="shrink-0 tabular-nums text-xs text-muted">{{ open(u) ? t('course.mapLessons', { done: lessonsDone(unit), total: unit.lessons.length }) : t('course.mapOpensAfter', { number: u }) }}</span>
                    </span>
                </button>
                <div v-if="isOpen(u)" class="border-t border-edge px-5 pb-5 pt-6">
                    <!-- More than five lessons (a song course's seven): on a phone the path scrolls sideways, each lesson a column wide
                         enough for its name, instead of squeezing the bubbles over each other (the finish-line audit, 2026-11-13). -->
                    <ol class="flex items-start" :class="unit.lessons.length > 5 ? 'max-md:-mx-5 max-md:snap-x max-md:overflow-x-auto max-md:px-5 max-md:pb-1 max-md:[scrollbar-width:none]' : ''" :aria-label="t('home.lead.path')" :data-lesson-path="u">
                        <li v-for="(lesson, i) in unit.lessons" :key="lesson.id" class="relative flex min-w-0 flex-1 flex-col items-center gap-2 text-center" :class="unit.lessons.length > 5 ? 'max-md:w-20 max-md:flex-none max-md:snap-center' : ''" :data-path-lesson="lesson.id">
                            <span v-if="i > 0" class="absolute end-1/2 top-7 h-0.5 w-full -translate-y-1/2" :style="{ background: stars(unit.lessons[i - 1]) ? colorOf(unit) : 'var(--color-line)' }" aria-hidden="true"></span>
                            <button type="button" class="relative z-[1] grid size-14 place-items-center transition disabled:cursor-not-allowed" :class="[nodeClass(unit, lesson), pickedId(u) === lesson.id ? pickedClass(lesson) : '']" :style="nodeStyle(unit, lesson)" :disabled="locked(u, unit, lesson)"
                                :aria-label="stars(lesson) ? (rewards() ? t('course.lessonDoneStars', { title: localized(lesson.title), stars: stars(lesson) }) : t('course.lessonDone', { title: localized(lesson.title), stars: stars(lesson) })) : localized(lesson.title)" :aria-current="lesson.id === current ? 'step' : null" :aria-pressed="pickedId(u) === lesson.id ? 'true' : 'false'" :data-node="stars(lesson) ? 'done' : lesson.id === current ? 'now' : locked(u, unit, lesson) ? 'locked' : lesson.challenge ? 'challenge' : 'next'" @click="pick(u, lesson.id)">
                                <Icon :name="stars(lesson) ? 'check' : lesson.id === current ? 'play' : 'note'" :size="20" />
                            </button>
                            <span class="line-clamp-2 px-1 text-xs" :class="pickedId(u) === lesson.id ? 'font-bold text-cream' : 'text-muted'" translate="no">{{ localized(lesson.title) }}</span>
                            <!-- A sung lesson's stars, flat and small; the row keeps its height on the others, so nothing moves. -->
                            <span v-if="rewards()" class="-mt-1 flex h-3 gap-0.5" :style="{ color: paintInk(colorOf(unit)) }" aria-hidden="true" data-lesson-stars><template v-if="stars(lesson)"><Icon v-for="s in 3" :key="s" :name="s <= stars(lesson) ? 'starFilled' : 'star'" :size="12" /></template></span>
                        </li>
                    </ol>
                    <!-- The picked lesson's card (Hillel's 98.png), the one you're on at first, so Start lesson stays one tap from the map. -->
                    <div v-if="pickedLesson(u)" class="mt-6 rounded-2xl border border-line bg-raised/40 p-5 outline-none" tabindex="-1" role="group" :aria-label="localized(pickedLesson(u).title)" data-picked-lesson>
                        <Eyebrow tone="muted" class="tabular-nums">{{ t('course.lessonNumber', { number: lessonIndex(u) + 1 }) }}</Eyebrow>
                        <p class="mt-1 text-xl font-bold tracking-tight text-cream" translate="no">{{ localized(pickedLesson(u).title) }}</p>
                        <p v-if="lineOf(pickedLesson(u))" class="mt-2 text-sm text-muted" translate="no">{{ localized(lineOf(pickedLesson(u))) }}</p>
                        <p class="mt-3 tabular-nums text-xs text-muted">{{ t('course.aboutMin', { minutes: lessonMinutes(pickedLesson(u)) }) }} · {{ t('course.exercises', { count: exercisesIn(pickedLesson(u)) }) }}</p>
                        <p v-if="!open(u)" class="mt-4 text-sm text-muted" data-lesson-locked>{{ t('course.lockedSerious') }}</p>
                        <!-- Signed out past a course's first lesson (Hillel, 2026-11-06): a free account, never a price. -->
                        <CourseWall v-else-if="needsAccount(pickedLesson(u))" compact place="map" :course="course" :lesson-id="pickedLesson(u).id" class="mt-4" />
                        <!-- Up next above already starts this one: no second Start lesson. -->
                        <button v-else-if="pickedLesson(u).id !== upNext" type="button" class="btn-primary mt-4 w-full" @click="navigate('/learn/' + pickedLesson(u).id)">{{ stars(pickedLesson(u)) ? t('course.replay') : t('course.startLesson') }}</button>
                    </div>
                    <!-- The unit's boss (docs/boss-round-plan.md): optional, past week one; locked until the challenge has stars. -->
                    <div v-if="bossOf(unit) && open(u)" class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-line p-4" data-ui="boss-row" data-boss-row :data-open="bossOf(unit).open ? '' : null">
                        <span class="min-w-0 flex-1">
                            <Eyebrow tag="span" tone="muted" class="block">{{ t('boss.map.review') }} · {{ t('boss.map.optional') }}</Eyebrow>
                            <span class="block font-bold text-cream" translate="no">{{ localized(unit.boss.title) }}</span>
                            <span class="block text-sm text-muted" data-boss-status>{{ !bossOf(unit).open ? t('boss.lockedSerious') : bossOf(unit).beaten ? t('boss.review.bestPassed', { percent: formatNumber(bossOf(unit).best) }) : bossOf(unit).best !== null ? t('boss.best', { percent: formatNumber(bossOf(unit).best) }) : t('boss.review.toPass', { percent: formatNumber(BOSS_PASS) }) }}</span>
                        </span>
                        <button v-if="bossOf(unit).open" type="button" class="btn-secondary max-sm:w-full" data-boss-go @click="navigate('/learn/' + unit.boss.id)">{{ bossOf(unit).beaten ? t('boss.playAgain') : t('boss.review.start') }}</button>
                    </div>
                </div>
            </li>
        </ol>`,
    mounted() {
        this.centrePaths();
    },
    updated() {
        this.centrePaths();
    },
    created() {
        loadLearning();
    },
    computed: {
        staff: () => !!account.me?.staff,
        units: (vm) => (vm.course ? vm.course.units : learning.course?.units ?? []),
        /** The progress the map reads: a Plus course's own lessons, or the free course's. */
        progress: (vm) => (vm.course ? openView(learning.progress, vm.course) : learning.progress), // a song course's units all open
        /** The lesson to do next, marked on the map with a play ring. */
        current() {
            if (this.course) return nextInCourse(this.course, learning.progress, this.focusUnit)?.lesson.id ?? null;
            return learning.course ? nextLesson(learning.course.units, learning.progress)?.lesson.id ?? null : null;
        },
        /** The unit you're in: open at first. */
        currentUnit() {
            const units = this.units;
            const index = units.findIndex((unit) => unit.lessons.some((l) => l.id === this.current));
            return index >= 0 ? index : Math.max(0, units.length - 1);
        },
    },
    methods: {
        /** A path that scrolls (more than five lessons, on a phone): the lesson you're on in the middle of it, once. */
        centrePaths() {
            for (const ol of this.$el?.querySelectorAll?.('[data-lesson-path]') ?? []) {
                if (ol.dataset.centred || ol.scrollWidth <= ol.clientWidth) continue;
                const now = ol.querySelector('[aria-current]')?.closest('li');
                if (!now) continue;
                ol.scrollLeft = now.offsetLeft - (ol.clientWidth - now.offsetWidth) / 2;
                ol.dataset.centred = '1';
            }
        },
        navigate,
        starsToOpen,
        /** The unit's boss as the map shows it (`{ open, best, beaten }`), or null: the free course's, past week one. */
        bossOf(unit) {
            if (this.course || !bossShown(unit, learning.progress)) return null;
            return { open: bossOpen(unit, learning.progress), best: bossResult(learning.progress, unit.id)?.best ?? null, beaten: bossBeaten(learning.progress, unit.id) };
        },
        /** The unit's lessons done. */
        lessonsDone(unit) {
            return unit.lessons.filter((lesson) => this.progress.lessons[lesson.id]?.stars).length;
        },
        starsIn(unit) {
            return starsIn(unit, this.progress);
        },
        open(u) {
            // Staff preview every unit of a Plus course (js/courses.js lessonAccess).
            return (!!this.course && this.staff) || unitOpen(this.units, u, this.progress);
        },
        stars(lesson) {
            return this.progress.lessons[lesson.id]?.stars ?? 0;
        },
        /** The free course's unit skipped by "I already sing", with none of its lessons sung since. */
        skipped(u) {
            return !this.course && skippedUnit(this.progress, u) && !this.starsIn(this.units[u]);
        },
        /** A lesson that can't be started now: its unit closed (every lesson is free: Hillel, 2026-11-06). */
        locked(u) {
            return !this.open(u);
        },
        /** Signed out, past the course's first lesson (any course, the free one too): a free account to keep going. */
        needsAccount(lesson) {
            if (!lesson || account.me) return false;
            if (this.course) return lessonAccess(this.course, lesson.id, learning.progress, { signedIn: false, staff: this.staff }).needsAccount;
            return !!learning.course && !guestOpen(learning.course, lesson.id);
        },
        isOpen(u) {
            return this.expanded === null ? u === this.currentUnit : this.expanded === u;
        },
        toggle(u) {
            this.expanded = this.isOpen(u) ? -1 : u;
        },
        /** A lesson picked on the path: its card shows it, and the focus moves there (keyboard and screen readers). */
        pick(u, id) {
            this.picked = { ...this.picked, [u]: id };
            this.$nextTick(() => this.$el.querySelector(`[data-unit="${this.units[u].id}"] [data-picked-lesson]`)?.focus());
        },
        lessonIndex(u) {
            return this.units[u].lessons.findIndex((l) => l.id === this.pickedId(u));
        },
        /** The steps you sing in (every step but the Learn ones), of the lesson as written: the map never draws an experiment's arm (lessonFor), the lesson does when it opens. */
        exercisesIn: (lesson) => lesson.steps.filter((s) => s.kind !== 'learn').length,
        pickedId(u) {
            const unit = this.units[u];
            return this.picked[u] ?? (unit.lessons.some((l) => l.id === this.current) ? this.current : unit.lessons[0]?.id);
        },
        pickedLesson(u) {
            return this.units[u].lessons.find((l) => l.id === this.pickedId(u)) ?? null;
        },
        /** A lesson's one line: its first Learn step's headline. */
        lineOf: (lesson) => lesson.steps.find((s) => s.headline)?.headline ?? null,
        /** The unit's bar: the lessons its count says, or how near it is to opening (the unit before's lessons or stars, whichever is nearer). */
        barShare(u) {
            const unit = this.units[u];
            if (this.open(u)) return this.lessonsDone(unit) / unit.lessons.length;
            const before = this.units[u - 1];
            return Math.min(1, Math.max(this.lessonsDone(before) / before.lessons.length, this.starsIn(before) / starsToOpen(before)));
        },
        colorOf(unit) {
            return this.paint(PART_COLORS[((unit.colour ?? 4) - 1) % PART_COLORS.length]);
        },
        nodeClass(unit, lesson) {
            // Bubbles (docs/bubble-circles-plan.md), done in the unit's colour, the one now filled in the accent
            // with its halo, the rest clear pearls (the challenge with a cream rim; a locked one faded, being disabled).
            if (this.stars(lesson)) return 'bubble bubble-lg';
            if (lesson.id === this.current) return 'bubble bubble-lg bubble-now';
            return lesson.challenge ? 'bubble bubble-lg bubble-clear bubble-challenge' : 'bubble bubble-lg bubble-clear';
        },
        nodeStyle(unit, lesson) {
            if (this.stars(lesson)) return { '--bubble': this.colorOf(unit), '--bubble-ink': this.paintText(this.colorOf(unit)) };
            return null;
        },
        /** The picked lesson: an outline (a ring is a box-shadow, which a bubble draws its own), outside the halo. */
        pickedClass(lesson) {
            return lesson.id === this.current ? 'outline-2 outline-offset-[9px] outline-cream' : 'outline-2 outline-offset-[3px] outline-cream';
        },
    },
};

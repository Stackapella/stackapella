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
import { lessonMinutes } from '../lesson-sums.js';
import { account } from '../stores/account.js';
import { learning, loadLearning } from '../stores/learning.js';
import { CourseWall } from './course-wall.js';
import { PART_COLORS } from '../theme.js';
import { Icon } from './icon.js';
import { FLIGHT, onFlight, unitTrail } from './painted.js';
import { guestOpen, lessonAccess, nextInCourse, openView } from '../courses.js';
import { BOSS_PASS, bossBeaten, bossOpen, bossResult, bossShown } from '../boss.js';
import { formatNumber } from '../i18n.js';
import { rewards } from '../stores/appearance.js';
import { Eyebrow } from './lesson-ui.js';

export const CourseMap = {
    components: { CourseWall, Icon, Eyebrow },
    // A Plus course's data (js/courses.js); the free course when none.
    // focusUnit: a song course's part, picked on the song page.
    // show: 'list', every unit as a card; on /learn 'now', the unit you're in, inside the lesson's own sheet, and
    // 'rest', the others as one flight of rings, a picked one opening under them (Hillel's designs, 2026-12-25).
    props: { course: { type: Object, default: null }, focusUnit: { type: String, default: null }, show: { type: String, default: 'list' } },
    data: () => ({ expanded: null, picked: {} }),
    setup: () => ({ FLIGHT, onFlight, unitTrail, learning, localized, lessonMinutes, rewards, formatNumber, BOSS_PASS }),
    template: `
        <div v-if="units.length" data-course-map>
        <ol v-if="show === 'rest'" class="pa-units" :style="{ '--n': rest.length }">
            <li class="pa-units-line" aria-hidden="true"><svg :viewBox="'0 0 ' + rest.length * 100 + ' 120'" preserveAspectRatio="none"><path :d="unitTrail(rest.length).path" /></svg></li>
            <li v-for="({ unit, u }, i) in rest" :key="unit.id" :style="{ '--top': unitTrail(rest.length).tops[i] + 'px' }" :data-unit="unit.id">
                <button type="button" class="pa-unit" :aria-expanded="isOpen(u) ? 'true' : 'false'" data-unit-head @click="toggle(u)">
                    <span class="pa-unit-ring" :data-state="!open(u) ? 'locked' : lessonsDone(unit) === unit.lessons.length ? 'done' : 'open'" aria-hidden="true"><Icon :name="!open(u) ? 'lock' : lessonsDone(unit) === unit.lessons.length ? 'check' : 'note'" :size="15" /></span>
                    <span class="pa-unit-words">
                        <Eyebrow tag="span" tone="muted" class="block tabular-nums">{{ t('course.unit', { number: u + 1 }) }}</Eyebrow>
                        <span class="pa-unit-name" translate="no">{{ localized(unit.title) }}</span>
                        <!-- Only the next one says what opens it, to the eye; to a screen reader each does. -->
                        <span v-if="skipped(u)" class="pa-unit-note" data-unit-skipped>{{ t('ias.skipped') }}</span>
                        <span v-else-if="bossOf(unit)?.beaten" class="pa-unit-note" data-unit-mastered>{{ t('boss.map.mastered') }}</span>
                        <span v-else :class="open(u) || u === currentUnit + 1 ? 'pa-unit-note' : 'sr-only'">{{ open(u) ? t('course.mapLessons', { done: lessonsDone(unit), total: unit.lessons.length }) : t('course.mapOpensAfter', { number: u }) }}</span>
                    </span>
                </button>
            </li>
        </ol>
        <ol class="space-y-4" :data-map="show">
            <li v-for="{ unit, u } in shown" :key="unit.id" :class="show === 'list' ? 'card overflow-hidden' : ''" :data-unit="unit.id" :data-unit-state="!open(u) ? 'locked' : lessonsDone(unit) === unit.lessons.length ? 'done' : u === currentUnit ? 'now' : 'open'" :data-unit-open="isOpen(u) ? '' : null">
                <!-- Hillel's 98.png: the unit's eyebrow and title, then its bar the card's width with the count beside it; a chevron opens and closes the unit. -->
                <div v-if="show !== 'list'" class="pa-unit-top">
                    <div class="min-w-0">
                        <Eyebrow tone="plain" class="tabular-nums">{{ t('course.unit', { number: u + 1 }) }}</Eyebrow>
                        <h2 class="t-title break-words text-cream" translate="no">{{ localized(unit.title) }}</h2>
                    </div>
                    <span v-if="bossOf(unit)?.beaten" class="chip inline-flex items-center gap-1" data-unit-mastered><Icon name="shield" :size="14" /> {{ t('boss.map.mastered') }}</span>
                    <span class="pa-unit-count">
                        <span class="pa-dashes" aria-hidden="true"><i v-for="lesson in unit.lessons" :key="lesson.id" :data-on="stars(lesson) ? '' : null"></i></span>
                        <span class="tabular-nums text-muted">{{ t('course.mapLessons', { done: lessonsDone(unit), total: unit.lessons.length }) }}</span>
                        <button type="button" class="icon-btn pa-round" :aria-expanded="isOpen(u) ? 'true' : 'false'" :aria-label="t('course.unitLessons', { number: u + 1 })" @click="toggle(u)"><Icon name="chevron" :size="18" class="motion-safe:transition" :class="isOpen(u) ? 'rotate-180' : ''" /></button>
                    </span>
                </div>
                <button v-else type="button" class="block w-full p-5 text-start" :aria-expanded="isOpen(u) ? 'true' : 'false'" data-unit-head @click="toggle(u)">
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
                <div v-if="isOpen(u)" :class="show === 'list' ? 'border-t border-edge px-5 pb-5 pt-6' : ''">
                    <!-- More than five lessons (a song course's seven): on a phone the path scrolls sideways, each lesson a column wide
                         enough for its name, instead of squeezing the bubbles over each other (the finish-line audit, 2026-11-13). -->
                    <div class="pa-course" :data-long="unit.lessons.length > 5 ? '' : null" :data-lesson-path="u"><ol class="pa-flight" :style="{ '--n': unit.lessons.length }" :aria-label="t('home.lead.path')">
                        <li class="pa-flight-line" aria-hidden="true"><svg viewBox="0 0 560 118" preserveAspectRatio="none"><path :d="FLIGHT" /></svg></li>
                        <li v-for="(lesson, i) in unit.lessons" :key="lesson.id" :style="onFlight(i, unit.lessons.length)" :data-path-lesson="lesson.id">
                            <button type="button" class="relative z-[1] grid size-14 place-items-center transition disabled:cursor-not-allowed" :class="[nodeClass(unit, lesson), pickedId(u) === lesson.id ? pickedClass(lesson) : '']" :style="nodeStyle(unit, lesson)" :disabled="locked(u, unit, lesson)"
                                :aria-label="stars(lesson) ? (rewards() ? t('course.lessonDoneStars', { title: localized(lesson.title), stars: stars(lesson) }) : t('course.lessonDone', { title: localized(lesson.title), stars: stars(lesson) })) : localized(lesson.title)" :aria-current="lesson.id === current ? 'step' : null" :aria-pressed="pickedId(u) === lesson.id ? 'true' : 'false'" :data-node="stars(lesson) ? 'done' : lesson.id === current ? 'now' : locked(u, unit, lesson) ? 'locked' : lesson.challenge ? 'challenge' : 'next'" @click="pick(u, lesson.id)">
                                <Icon :name="stars(lesson) ? 'check' : lesson.id === current ? 'play' : 'note'" :size="20" />
                            </button>
                            <span class="text-xs" :class="pickedId(u) === lesson.id ? 'font-bold text-cream' : 'text-muted'" translate="no" data-lesson-name>{{ localized(lesson.title) }}</span>
                            <!-- A sung lesson's stars, flat and small; the row keeps its height on the others, so nothing moves. -->
                            <span v-if="rewards()" class="-mt-1 flex h-3 gap-0.5" :style="{ color: paintInk(colorOf(unit)) }" aria-hidden="true" data-lesson-stars><template v-if="stars(lesson)"><Icon v-for="s in 3" :key="s" :name="s <= stars(lesson) ? 'starFilled' : 'star'" :size="12" /></template></span>
                        </li>
                    </ol></div>
                    <!-- On a phone the names don't fit under their rings: they're a numbered list below, each as tappable as its ring. -->
                    <ol class="pa-names" aria-hidden="true"><li v-for="(lesson, i) in unit.lessons" :key="lesson.id" :data-on="pickedId(u) === lesson.id ? '' : null" @click="locked(u) || pick(u, lesson.id)"><span>{{ i + 1 }}</span><span translate="no">{{ localized(lesson.title) }}</span></li></ol>
                    <!-- The picked lesson's card (Hillel's 98.png), the one you're on at first, so Start lesson stays one tap from the map. -->
                    <div v-if="pickedLesson(u) && (show !== 'now' || pickedId(u) !== current)" class="mt-6 rounded-2xl border border-line bg-raised/40 p-5 outline-none" tabindex="-1" role="group" :aria-label="localized(pickedLesson(u).title)" data-picked-lesson>
                        <Eyebrow tone="muted" class="tabular-nums">{{ t('course.lessonNumber', { number: lessonIndex(u) + 1 }) }}</Eyebrow>
                        <p class="mt-1 text-xl font-bold tracking-tight text-cream" translate="no">{{ localized(pickedLesson(u).title) }}</p>
                        <p v-if="lineOf(pickedLesson(u))" class="mt-2 text-sm text-muted" translate="no">{{ localized(lineOf(pickedLesson(u))) }}</p>
                        <p class="mt-3 tabular-nums text-xs text-muted">{{ t('course.aboutMin', { minutes: lessonMinutes(pickedLesson(u)) }) }} · {{ t('course.exercises', { count: exercisesIn(pickedLesson(u)) }) }}</p>
                        <p v-if="!open(u)" class="mt-4 text-sm text-muted" data-lesson-locked>{{ t('course.lockedSerious') }}</p>
                        <!-- Signed out past a course's first lesson (Hillel, 2026-11-06): a free account, never a price. -->
                        <CourseWall v-else-if="needsAccount(pickedLesson(u))" compact place="map" :course="course" :lesson-id="pickedLesson(u).id" class="mt-4" />
                        <!-- Its own way in, where you read about it, the one Up next names too (Hillel's designs, 2026-12-24): the quieter button. -->
                        <button v-else type="button" class="btn-secondary btn-sm mt-4" @click="navigate('/learn/' + pickedLesson(u).id)"><Icon name="play" :size="13" /> {{ stars(pickedLesson(u)) ? t('course.replay') : t('course.startLesson') }}</button>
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
        </ol>
        </div>`,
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
        /** The units that aren't yours now, each with its place in the course. */
        rest: (vm) => vm.units.map((unit, u) => ({ unit, u })).filter(({ u }) => u !== vm.currentUnit),
        /** The units drawn with their lessons: every one in the list, yours alone in 'now', the one picked in 'rest'. */
        shown() {
            const all = this.units.map((unit, u) => ({ unit, u }));
            if (this.show === 'list') return all;
            return all.filter(({ u }) => (this.show === 'now' ? u === this.currentUnit : u !== this.currentUnit && this.isOpen(u)));
        },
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
            for (const path of this.$el?.querySelectorAll?.('[data-lesson-path]') ?? []) {
                if (path.dataset.centred || path.scrollWidth <= path.clientWidth) continue;
                const now = path.querySelector('[aria-current]')?.closest('li');
                if (!now) continue;
                path.scrollLeft = now.offsetLeft - (path.clientWidth - now.offsetWidth) / 2;
                path.dataset.centred = '1';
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
            // In the lesson's own sheet the ring you're on is that lesson, already named above: it opens it.
            if (this.show === 'now' && id === this.current) return navigate('/learn/' + id);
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

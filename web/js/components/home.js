// The home's pieces (docs/decisions.md, "the home page", direction C: the stack). The course leads
// as the first band; the bands under it each start with a small bar in a part colour, like the
// logo's stacked parts. The course band carries its unit's colour in the path, the ring and a soft
// glow, never as a stripe down an edge (Hillel's rule).

import { defineAsyncComponent, markRaw, reactive } from 'vue';
import { formatDate, formatList, formatNumber, localized, t, timeAgo, tk } from '../i18n.js';
import { local } from '../storage.js';
import { offered } from '../already-sing.js';
import { yourSongOn } from '../your-song-on.js';
import { deviceOf } from '../mic-help.js';
import { navigate } from '../router.js';
import { DAY_SECONDS, VOICE_TYPES, dayOf, levelFor, nextLesson, voiceType, weekDays, weekOf, weekRing, weeksInARow } from '../course.js';
import { loadTests, progressOf, singingTestOn, singingTests } from '../singing-test/store.js';
import { allLessons, learning, loadLearning, loadPlusCatalogue, loadPlusCourse, progressComing, setGoal, startCourse } from '../stores/learning.js';
import { pickWorkout } from '../workout.js';
import { readingToday } from '../reading-lines.js';
import { lessonMinutes } from '../results.js';
import { account, loadAuthConfig } from '../stores/account.js';
import { PART_COLORS } from '../theme.js';
import { paint } from '../colors.js';
import { appearance } from '../stores/appearance.js';
import { Icon } from './icon.js';
import { courseStanding, courseVisible, nextCourses, guestOpen } from '../courses.js';
import { CourseCard, CourseGroups } from './course-card.js';
import { coverShape } from '../song-shape.js';
import { game, sk } from '../skin.js';
import { effect } from '../game/effects.js';
import { stamped } from '../game/modules.js';
import { daysSinceArrival, funnelRecord } from '../funnel.js';
import { ASK as WEEK_SONG_ASK, openWeekSong, weekSongAskDue, weekSongNow } from '../week-song.js';
import { phraseAddress, phrasesWords } from '../two-phrases.js';
import { count } from '../usage.js';
import { midiName } from '../dsp.js';
import { rangeChange } from '../progress-measures.js';
import { dailyPick } from '../daily-pick.js';
import { ownChoir, ownChoirOn } from '../own-choir-state.js';
import { projects } from '../stores/projects.js';
import { TodayLine } from './home-today-line.js';
import { inFirstWeek } from './voice-care.js';
import { homeToday, resumeLesson } from '../home-today-store.js';
import { planSteps } from '../home-today.js';
import { lazyView } from '../lazy.js';
import { askSeen, lazyWall } from '../asks.js';
import { ask, dueNow, homeQuestion } from '../home-question.js';
import { choirReady } from './choir-panel.js';
import { chordAgainDue } from '../chord-again.js';
import { weekStart } from '../first-week.js';
import { ChordAgain } from './lazy-lesson.js';
import { NameAsk } from './name-ask.js';
import { AlsoStarted, startedCourse } from './also-started.js';
import { onePathOn } from '../one-path-on.js';

// The account wall a guest meets past the free lessons: loaded when it shows (it's off most first screens, and off what a
// song page prefetches).
// It's up (js/asks.js lazyWall) from the render that puts it here, so the Safari loss card waits for it rather than using the day.
const CHORD_AGAIN_SKIP = 'stackapella.chordAgainSkip'; // Not today, as views/learn.js keeps it: the day it was put off
const CourseWall = lazyWall(lazyView(() => import('./course-wall.js').then((m) => m.CourseWall)));
// One song for the week (retention item 4): its ask or its line, loaded only when one of them shows.
const WeekSong = defineAsyncComponent(lazyView(() => import('./week-song.js').then((m) => m.WeekSong)));

// Home's one question (js/home-question.js): its form, loaded only when one is due.
const questionLoader = lazyView(() => import('./home-question.js').then((m) => m.HomeQuestion));
// The band's height while a question waits to be drawn, as it's drawn at each width (measured), so nothing under it moves.
const QUESTION_HOLD = {
    serious: 'min-h-[13.375rem]! min-[600px]:min-h-[12.5rem]! min-[900px]:min-h-[6.625rem]!',
    game: 'min-h-[13.375rem]! min-[600px]:min-h-[12.5rem]! min-[900px]:min-h-[8rem]! min-[1024px]:min-h-[6.625rem]!',
};

const WELCOME = { yesterday: tk('home.lead.welcomeYesterday'), last: tk('home.lead.welcomeLast'), yesterdaySerious: tk('home.lead.welcomeYesterdaySerious'), lastSerious: tk('home.lead.welcomeLastSerious') };

export const unitColor = (unit) => PART_COLORS[((unit?.colour ?? 4) - 1) % PART_COLORS.length];

/** The week's ring: one arc toward the goal, with "2/3" in the middle. */
export const GoalRing = {
    props: { size: { type: Number, default: 44 }, color: { type: String, default: 'var(--color-accent)' } },
    setup: () => ({ learning, game }),
    template: `
        <!-- The goal ring is game mode's; serious mode says the week in plain words beside it (docs/skins-plan.md row 7). -->
        <span v-if="game()" class="relative inline-grid shrink-0 place-items-center" :style="{ width: size + 'px', height: size + 'px' }">
            <svg viewBox="0 0 36 36" class="absolute inset-0 size-full" role="img" :aria-label="t('course.weekLabel', { done: ring.done, goal: ring.goal })">
                <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-line)" stroke-width="3.5" />
                <circle v-if="ring.done" cx="18" cy="18" r="15" fill="none" :stroke="color" stroke-width="3.5" stroke-linecap="round" :stroke-dasharray="(Math.min(1, ring.done / ring.goal) * 94.2) + ' 94.2'" transform="rotate(-90 18 18)" />
            </svg>
            <span class="text-xs font-bold tabular-nums text-cream" aria-hidden="true">{{ ring.done }}/{{ ring.goal }}</span>
        </span>`,
    computed: {
        ring: () => weekRing(learning.progress),
    },
};

/** The voice level, its name, the XP and the bar to the next level. */
export const LevelBar = {
    props: { color: { type: String, default: 'var(--color-accent)' } },
    setup: () => ({ learning, game }),
    template: `
        <!-- Levels and XP are game mode's (docs/skins-plan.md): serious mode shows none. -->
        <div v-if="game()" class="min-w-0 flex-1">
            <p data-ui="facts" class="flex justify-between gap-3 text-sm"><span class="min-w-0 pe-2 font-semibold text-cream">{{ t('course.levelName', { level: level.level, name: t(level.name) }) }}</span><span class="shrink-0 text-muted">{{ t('course.xp', { xp: learning.progress.xp.total }) }}</span></p>
            <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink" data-level-bar role="progressbar" :aria-valuenow="level.into" aria-valuemin="0" :aria-valuemax="level.needed" :aria-label="t('course.xpLabel', { xp: level.into, needed: level.needed })">
                <div class="h-full rounded-full" :style="{ width: Math.round((level.into / level.needed) * 100) + '%', background: color }"></div>
            </div>
        </div>`,
    computed: {
        level: () => levelFor(learning.progress.xp.total),
    },
};

const GOALS = [2, 3, 5];

/**
 * The ring, the level and weeks in a row together: the course page (where the goal can be changed:
 * `editable`), and the home's side on a wide screen. A week missed shows only "New week, fresh start".
 */
export const CourseStats = {
    components: { GoalRing, LevelBar },
    props: { editable: { type: Boolean, default: false } },
    setup: () => ({ learning, GOALS, account, navigate, game, sk }),
    template: `
        <div class="space-y-4">
            <div class="flex items-center gap-4">
                <GoalRing :size="56" />
                <div>
                    <p class="font-semibold text-cream">{{ game() ? t('course.week', { done: ring.done, goal: ring.goal }) : t('home.week.daysThisWeek', { count: ring.done }) }}</p>
                    <p v-if="weeks && game()" class="text-sm text-muted" data-weeks>{{ sk('course.weeksInARow', 'game.home.weeks', { count: weeks }) }}</p>
                    <p v-else-if="freshStart" class="text-sm text-muted">{{ t('course.freshStart') }}</p>
                </div>
            </div>
            <LevelBar />
            <fieldset v-if="editable" class="flex flex-wrap items-center gap-2">
                <legend class="mb-2 text-sm text-muted">{{ t('course.goal.title') }}</legend>
                <button v-for="days in GOALS" :key="days" type="button" class="filter-chip" :aria-pressed="learning.progress.goal === days" @click="setGoal(days)">{{ t('course.goal.days', { count: days }) }}</button>
                <a v-if="account.me" href="/settings/reminders" class="btn-go" @click.prevent="navigate('/settings/reminders')">{{ t('reminders.ask') }}</a>
            </fieldset>
        </div>`,
    computed: {
        ring: () => weekRing(learning.progress),
        weeks: () => weeksInARow(learning.progress),
        /** Practised in an earlier week, nothing yet this week, and no run of weeks going: a fresh start, no blame. */
        freshStart(vm) {
            const monday = weekOf(dayOf());
            return vm.ring.done === 0 && Object.keys(learning.progress.practice).some((day) => day < monday);
        },
    },
    methods: { setGoal },
};

/** A unit's lessons in a row: done (filled), the next one (bigger, glowing), the rest, the challenge last. */
export const LessonPath = {
    components: { Icon },
    // small: the plan's foot, gems a size down (40 and 32 px).
    props: { unit: { type: Object, required: true }, current: { type: String, default: null }, small: Boolean },
    setup: () => ({ learning, localized, game }),
    template: `
        <!-- min-w-0: the path never wider than its panel (Hillel's 364 px phone, 2026-12-04: "the steps are too wide for screen"). -->
        <ol class="flex min-w-0 items-center" :aria-label="t('home.lead.path')" data-lesson-path>
            <template v-for="(lesson, i) in unit.lessons" :key="lesson.id">
                <li v-if="i" class="h-0.5 flex-1 rounded-full" :class="small ? 'mx-1 min-w-2' : 'mx-1.5 min-w-3'" :style="{ background: stars(unit.lessons[i - 1]) ? color : 'var(--color-line)' }" aria-hidden="true"></li>
                <li class="shrink-0">
                    <!-- Game mode: glass gems (2.6a), done and the one now; the rest hollow; the challenge a diamond. Serious
                         mode: bubbles (docs/bubble-circles-plan.md), done and the one now filled (the one now with its halo),
                         the rest clear pearls, the challenge with a cream rim. -->
                    <button type="button" class="grid place-items-center transition" :class="[lesson.id === current ? (small ? 'size-10' : 'size-12') : small ? 'size-8' : 'size-9', game() ? gameLook(lesson) : bubbleLook(lesson)]" :style="lesson.id === current && game() ? { boxShadow: '0 0 0 6px color-mix(in srgb, var(--color-accent) 22%, transparent)' } : null"
                        :aria-label="game() ? t('course.lessonLabel', { title: localized(lesson.title), stars: stars(lesson) }) : stars(lesson) ? t('course.lessonDone', { title: localized(lesson.title) }) : localized(lesson.title)" :aria-current="lesson.id === current ? 'step' : null" :data-node="stars(lesson) ? 'done' : lesson.id === current ? 'now' : lesson.challenge ? 'challenge' : 'next'" @click="navigate('/learn/' + lesson.id)">
                        <Icon :name="stars(lesson) ? 'check' : lesson.id === current ? 'play' : lesson.challenge && game() ? 'starFilled' : 'note'" :size="lesson.id === current ? (small ? 18 : 20) : small ? 14 : 15" :class="lesson.challenge && !stars(lesson) && game() ? '-rotate-45' : ''" />
                    </button>
                </li>
            </template>
        </ol>`,
    computed: {
        // The accent, not a part colour: nothing on the course band is a part (Hillel's call).
        color: () => 'var(--color-accent)',
    },
    methods: {
        navigate,
        stars: (lesson) => learning.progress.lessons[lesson.id]?.stars ?? 0,
        /** Game mode's node: a gem when done or now, the challenge a diamond, the rest hollow. */
        gameLook(lesson) {
            const shape = lesson.challenge && !this.stars(lesson) ? 'rotate-45 rounded-lg' : 'rounded-full';
            return [shape, this.stars(lesson) || lesson.id === this.current ? 'gem' : 'border-2 border-line bg-ink text-muted'];
        },
        /** Serious mode's node: a bubble in the accent when done or now (now with its halo), else a clear pearl. */
        bubbleLook(lesson) {
            if (this.stars(lesson)) return 'bubble';
            if (lesson.id === this.current) return 'bubble bubble-now';
            return lesson.challenge ? 'bubble bubble-clear bubble-challenge' : 'bubble bubble-clear';
        },
    },
};

// Four voices, one of them you: a fixed little waveform for each lane of the welcome.
const LANES = [
    { part: 'parts.soprano', color: 0, seed: 3 },
    { part: 'parts.alto', color: 1, seed: 8, you: true },
    { part: 'parts.tenor', color: 2, seed: 5 },
    { part: 'parts.bass', color: 3, seed: 9 },
];
const BARS = 48;
const laneBars = (seed) => Array.from({ length: BARS }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 0.61 * seed) * Math.cos(i * 0.19 + seed)));

/**
 * The course's band, first on the home: before the first lesson, what Stackapella is and Start
 * singing; then the next lesson with its unit's path, Continue, and the week and level (on a phone;
 * a wide screen has them at the side). `compact` keeps it short on a phone when your own work comes
 * next, with the unit's path and place still in it.
 */
/**
 * The side panel's slot with nothing from the AI choir to say, or with AI off (Home v2, the UX expert's call): "From your
 * last lesson", the newest finished lesson's checked fact (FactCard's words) with its source quietly under it. Never an
 * ask; no fact yet, nothing (the panel's blocks spread).
 */
/** The newest finished lesson's checked fact (FactCard's words), or null. */
function lastFact() {
    const byId = new Map(allLessons().map(({ lesson }) => [lesson.id, lesson]));
    const done = Object.entries(learning.progress.lessons ?? {}).filter(([, l]) => l?.stars).sort(([, a], [, b]) => (b.at ?? 0) - (a.at ?? 0));
    for (const [id] of done) {
        const fact = byId.get(id)?.fact;
        if (fact?.text) return fact;
    }
    return null;
}

/** A fact still to come, for a singer with none finished yet: the next lesson's, else the next one with a fact in the course. */
function nextFact() {
    const next = learning.course ? nextLesson(learning.course.units, learning.progress) : null;
    if (!next) return null;
    const lessons = allLessons().map(({ lesson }) => lesson);
    const from = lessons.findIndex((l) => l.id === next.lesson.id);
    return lessons.slice(Math.max(0, from)).find((l) => l.fact?.text && !learning.progress.lessons?.[l.id]?.stars)?.fact ?? null;
}

export const FactSlot = {
    setup: () => ({ localized }),
    template: `
        <div v-if="fact" data-side-slot="fact" :data-fact="fact.id">
            <p class="t-section">{{ t('home.plan.fromLesson') }}</p>
            <p class="mt-2 text-sm text-cream">{{ localized(fact.text) }}</p>
            <p class="mt-1 text-xs text-muted">{{ t('course.fact.source', { source: localized(fact.source) }) }}</p>
        </div>`,
    computed: {
        fact: () => lastFact(),
    },
};

/** From here the plan keeps its rail beside the steps in its one card (Hillel, 2026-12-03: "one card. with stuff on the
 * right"; a laptop window or an iPad on its side), the rail narrowing rather than dropping under. projects.js's WIDE too. */
export const PLAN_WIDE = '(min-width: 900px)';

/** The featured backups in order (Hillel, 2026-12-03: "if AI is disabled have a backup panel instead"). */
const BACKUPS = ['fact', 'week-song', 'phrases', 'warmups', 'next-fact'];

/**
 * The first backup that's real and fits, never what a step already offers (`skip`: a kind already shown, for the stand-in):
 * the last lesson's fact; this week's song or tomorrow's two phrases; the warm-ups, which are always there.
 */
export function backupKind(skip = null) {
    const fits = {
        fact: () => !!lastFact(),
        'week-song': () => homeToday.pick !== 'song' && !!weekSongNow(),
        phrases: () => homeToday.pick !== 'phrases' && !!homeToday.phrasesUp,
        // Never what step 1 already offers: back after days away the workout (which starts with a warm-up) leads the plan.
        warmups: () => homeToday.pick !== 'gap' && homeToday.pick !== 'workout',
        'next-fact': () => !!nextFact(),
    };
    return BACKUPS.find((kind) => kind !== skip && fits[kind]()) ?? 'warmups';
}

/**
 * A backup in the featured panel's one frame: head (eyebrow, title, one line), band (a real mark of its kind), foot (one quiet
 * link; the fact's source). Three parts, so it lines up on the plan's grid.
 */
export const FeaturedBackup = {
    // PartLanes is defined further down this module: read when first drawn.
    components: {
        get PartLanes() {
            return PartLanes;
        },
    },
    props: { skip: { type: String, default: null } },
    setup: () => ({ localized }),
    template: `
        <div data-plan-head :data-side-slot="isFact ? 'fact' : null" :data-fact="isFact ? fact.id : null">
            <p class="t-section" data-plan-eyebrow>{{ t(item.eyebrow) }}</p>
            <p v-if="item.title" class="mt-2 font-semibold leading-snug text-cream" translate="no" data-plan-title>{{ item.title }}</p>
            <p v-else-if="item.name" class="mt-2 font-semibold leading-snug text-cream" data-plan-title>{{ t(item.name) }}</p>
            <p v-if="item.line" class="mt-1 text-sm text-muted">{{ item.line }}</p>
        </div>
        <div data-plan-band :data-featured-band="isFact ? 'fact' : kind">
            <p v-if="isFact" class="text-sm text-cream" data-fact-figure>{{ localized(fact.text) }}</p>
            <PartLanes v-else-if="kind === 'week-song' || kind === 'phrases'" :mine="mine" />
        </div>
        <div data-plan-foot>
            <p v-if="isFact" class="text-xs text-muted">{{ t('course.fact.source', { source: localized(fact.source) }) }}</p>
            <a v-else :href="item.href" class="link inline-flex min-h-11 items-center text-sm font-semibold" :class="kind === 'warmups' ? 'go' : ''" data-featured-go @click.prevent="go">{{ t(item.action) }}</a>
        </div>`,
    computed: {
        kind: (vm) => backupKind(vm.skip),
        isFact: (vm) => vm.kind === 'fact' || vm.kind === 'next-fact',
        fact: (vm) => (vm.kind === 'next-fact' ? nextFact() : lastFact()),
        item() {
            if (this.kind === 'fact') return { eyebrow: 'home.plan.fromLesson' };
            if (this.kind === 'next-fact') return { eyebrow: tk('home.plan.fromNext') };
            if (this.kind === 'week-song') {
                const kept = weekSongNow();
                // Its own words, never a second "Sing it" beside step 2's (the coordinator's call on the spec's open point).
                return { eyebrow: 'home.plan.kind.weekSong', title: kept.title, line: t('home.plan.dailyPart', { part: kept.partName }), action: tk('home.plan.weekSongGo'), href: '/' };
            }
            if (this.kind === 'phrases') {
                const up = homeToday.phrasesUp;
                return { eyebrow: 'home.plan.kind.yourSong', title: up.title, line: t('home.today.phrases', { phrases: phrasesWords(up.entry.phrases), song: up.title, minutes: up.entry.minutes }), action: 'home.today.nextGo', href: phraseAddress(up.projectId, up.entry) };
            }
            return { eyebrow: 'home.explore.group.practice', name: 'home.explore.warmups.name', line: t('home.explore.warmups.line'), action: 'home.explore.warmups.name', href: '/warmup' };
        },
        mine: (vm) => (vm.kind === 'week-song' ? [weekSongNow()?.part].filter(Boolean) : null),
    },
    methods: {
        go() {
            if (this.kind === 'week-song') return void openWeekSong().catch((error) => console.warn('The song for the week did not open', error));
            navigate(this.item.href);
        },
    },
};

/** Which of Your voice's parts the plan shows elsewhere: the test stands in top-left when there's no step 2. */
export const planLayout = reactive({ testStandsIn: false });

/** The singing test's lines, for Your voice's lower half and the stand-in panel: its last result, how it compares, the trend. */
const testData = {
    // The account's tests, once the test is on for them (after the account loads; a test taken on another device shows here
    // too); this device's are kept already.
    watch: {
        // Both the switch and the account: loadTests marks itself done without asking when there's no account yet.
        testsReady: {
            immediate: true,
            handler(ready) {
                if (ready && !singingTests.loaded) loadTests();
            },
        },
    },
    computed: {
        testOn: () => singingTestOn(), // off in a singer's first week too (singing-test/store.js)
        testsReady: (vm) => vm.testOn && !!account.me,
        last: () => singingTests.tests.find((x) => (x.status === 'counted' || x.status === 'warmup') && x.band) ?? null,
        /** The test is on and not taken yet: its way in. */
        takeIt: (vm) => vm.testOn && !vm.last,
        testLine() {
            const last = this.last;
            if (!last) return t('home.voice.testNone');
            const band = t(TEST_BANDS[last.band]);
            return last.band === 'finding' ? band : t('home.voice.testLast', { band, total: last.total });
        },
        /** The last result with its day: "In tune, 72 · Dec 2". */
        testDated() {
            const at = Date.parse(this.last?.takenAt ?? '');
            return Number.isFinite(at) ? t('home.voice.testOn', { line: this.testLine, date: formatDate(at, { month: 'short', day: 'numeric' }) }) : this.testLine;
        },
        /** "improved" or "same" against the last counted test of its version, else null. */
        progress: (vm) => (vm.last ? progressOf(vm.last) : null),
        /** The last three counted totals in the last test's version, oldest first. */
        trend: (vm) => (vm.last ? singingTests.tests.filter((x) => x.status === 'counted' && x.testVersion === vm.last.testVersion && Number.isFinite(x.total)).slice(0, 3).map((x) => x.total).reverse() : []),
        trendMax: (vm) => Math.max(1, ...vm.trend),
    },
    methods: {
        openVoice() {
            count('home_voice_tap');
            navigate('/voice');
        },
        openTest() {
            count('st_start:voice');
            navigate('/voice/test');
        },
    },
};

/** The singing test as the plan's stand-in panel, top-left when there's no step 2: head, band (its trend), foot. */
export const TestPanel = {
    mixins: [testData],
    setup: () => ({ game, formatNumber }),
    template: `
        <a :href="takeIt ? '/voice/test' : '/voice'" class="block" data-plan-head data-voice-test-link @click.prevent="takeIt ? openTest() : openVoice()">
            <span class="block font-semibold text-cream" data-plan-title>{{ t('home.voice.test') }}</span>
            <span class="mt-1 block text-sm text-muted" data-voice-test>{{ takeIt ? t('home.voice.testAbout') : testDated }}</span>
            <span v-if="progress" class="mt-1 block text-sm text-cream" data-voice-test-progress>{{ progress === 'improved' ? t('singingTest.result.improved') : t('singingTest.result.same') }}</span>
        </a>
        <div data-plan-band>
            <span v-if="trend.length >= 2" class="flex items-end gap-3" aria-hidden="true" data-voice-trend>
                <span v-for="(x, i) in trend" :key="i" class="flex flex-col items-center gap-1"><span class="w-3 bg-accent/70" :style="{ '--v': x / trendMax }" data-trend-bar></span><span class="text-xs tabular-nums text-muted">{{ formatNumber(x) }}</span></span>
            </span>
        </div>
        <div data-plan-foot><a href="/voice/test" class="link tap-44 text-sm font-semibold" data-voice-test-take @click.prevent="openTest">{{ takeIt ? t('home.voice.takeShort') : t('home.voice.takeAgain') }}</a></div>`,
};

const PLAN_SEEN = 'stackapella.homePlanSeen'; // this device's Home last showed the plan (its skeleton next load)

export const HomeLead = {
    components: { AlsoStarted, ChordAgain, CourseWall, FeaturedBackup, Icon, LessonPath, GoalRing, NameAsk, TestPanel, TodayLine, WeekSong },
    // slim: what the singer came for leads Home (the whole-app UX review's ★1), so the course is one quiet line: the unit
    // and the lesson, and Continue as an outline button, no path of gems and no big button.
    // quiet: a director's Your choir leads Home (its Open the page's one primary), so every button here steps back to outline.
    // songFirst: Your first song's card leads Home (components/home-song.js), so this is what comes after it: no wall, no primary.
    props: { compact: { type: Boolean, default: false }, slim: Boolean, quiet: Boolean, songFirst: Boolean },
    setup: () => ({ learning, account, homeQuestion, localized, LANES, PART_COLORS, laneBars, BARS, effect, game, sk, navigate, backupKind }),
    // chordHere: a returning guest's chord again shown on this visit (kept once shown: its result ends "due"); chordDone: sung.
    data: () => ({ starting: false, wide: window.matchMedia(PLAN_WIDE).matches, chordHere: false, chordDone: false, waited: false, question: null, questionForm: null, planBefore: local.get(PLAN_SEEN) === '1', also: null, weekSongDone: false }),
    template: `
        <!-- With the plan for today, no card of its own (Hillel, 2026-12-03: "just two panels on their own"): its heading is a
             section's, as Songs' and Explore's, and its two step panels are the cards. -->
        <section :class="planShown || planSkel ? '' : ['relative overflow-hidden rounded-stage border border-edge bg-panel', slim && learning.loaded && !learning.failed ? 'px-5 py-4' : 'p-5 md:p-8']" :style="planShown || planSkel ? null : { backgroundImage: glow }" aria-labelledby="lead-title" data-lead>
            <!-- Home loading (Hillel, 2026-12-04: Home moves too much): where this device last had the plan, its skeleton in
                 the plan's own grid and parts from the first frame ([data-plan-skel], so nothing waiting for the plan matches it),
                 each panel the size the plan fills, so nothing under it moves when it does. -->
            <div v-if="planSkel" data-plan-skel data-loading aria-busy="true">
                <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h2 class="text-lg font-semibold text-cream">{{ t('home.plan.title') }}</h2><span data-skel="meta" aria-hidden="true"></span></div>
                <div data-plan-grid>
                    <div class="min-w-0" data-plan-panel data-plan-step="lesson" data-plan-col data-plan-row="1" style="order: 1"><div data-plan-head><span data-skel="eyebrow" aria-hidden="true"></span><span data-skel="title" aria-hidden="true"></span><span data-skel="line" aria-hidden="true"></span></div><div data-plan-band></div><div data-plan-foot><span data-skel="gems" aria-hidden="true"></span><span data-skel="button" aria-hidden="true"></span></div></div>
                    <div class="min-w-0" data-plan-panel data-plan-step="pick" data-plan-row="1" style="order: 2"><div data-plan-head><span data-skel="eyebrow" aria-hidden="true"></span><span data-skel="title" aria-hidden="true"></span><span data-skel="line" aria-hidden="true"></span></div><div data-plan-band><span data-skel="lanes" aria-hidden="true"></span></div><div data-plan-foot><span data-skel="button" aria-hidden="true"></span></div></div>
                    <div class="min-w-0" data-plan-panel data-plan-quiet data-plan-row="1" data-plan-featured style="order: 3"><div data-plan-head><span data-skel="eyebrow" aria-hidden="true"></span><span data-skel="title" aria-hidden="true"></span><span data-skel="line" aria-hidden="true"></span></div><div data-plan-band></div><div data-plan-foot><span data-skel="pill" aria-hidden="true"></span></div></div>
                    <div class="min-w-0" data-plan-panel data-plan-quiet data-plan-row="2" data-week-rail style="order: 4"><span data-plan-label><span data-skel="eyebrow" aria-hidden="true"></span></span><span data-plan-figure><span data-skel="line" aria-hidden="true"></span></span><span data-plan-band><span data-skel="rings" aria-hidden="true"></span></span><span data-plan-text><span data-skel="line" aria-hidden="true"></span></span><span data-plan-foot></span></div>
                    <div class="min-w-0" data-voice-pair data-plan-row="2" style="order: 5"><span class="block min-w-0" data-plan-quiet data-voice-card><span data-voice-head><span data-skel="eyebrow" aria-hidden="true"></span></span><span data-voice-type><span data-skel="title" aria-hidden="true"></span></span><span data-voice-range><span data-skel="range" aria-hidden="true"></span></span></span><span class="min-w-0" data-plan-quiet data-test-card><span data-test-label><span data-skel="eyebrow" aria-hidden="true"></span></span><span data-test-result><span data-skel="title" aria-hidden="true"></span></span><span data-test-sub><span data-skel="line" aria-hidden="true"></span></span><span data-test-take><span data-skel="pill" aria-hidden="true"></span></span></span></div>
                </div>
            </div>
            <div v-else-if="!learning.loaded" class="space-y-3" aria-hidden="true"><div class="skeleton h-8 w-2/3"></div><div class="skeleton h-12 w-full"></div></div>

            <div v-else-if="learning.failed" class="space-y-3">
                <h1 id="lead-title" class="t-title text-cream">{{ t('course.title') }}</h1>
                <p class="text-muted" role="alert">{{ t('home.lead.failed') }}</p>
                <button type="button" class="btn-secondary" @click="retry">{{ t('common.tryAgain') }}</button>
            </div>

            <div v-else-if="slim" class="flex flex-wrap items-center gap-x-4 gap-y-3" data-lead-slim>
                <div class="min-w-0 flex-1">
                    <h1 id="lead-title" class="font-semibold leading-snug text-cream" translate="no"><template v-if="!started">{{ t('home.lead.title') }}</template><template v-else-if="next">{{ effect('title') ? t('game.home.stage', { number: unitNumber, title: finished ? sk('home.lead.allDoneTitleSerious', 'home.lead.allDoneTitle') : localized(next.lesson.title) }) : t('home.lead.unit', { number: unitNumber, title: finished ? sk('home.lead.allDoneTitleSerious', 'home.lead.allDoneTitle') : localized(next.lesson.title) }) }}</template></h1>
                </div>
                <button v-if="!started" type="button" class="btn-secondary btn-sm" :disabled="starting || !learning.course" @click="begin">{{ t('course.start') }}</button>
                <button v-else-if="next && !finished" type="button" class="btn-secondary btn-sm" @click="navigate('/learn/' + next.lesson.id)" :aria-label="t('home.lead.continueLesson')">{{ t('course.continue') }}</button>
                <button v-else type="button" class="btn-secondary btn-sm" @click="navigate('/learn')">{{ t('home.lead.seeCourse') }}</button>
            </div>

            <div v-else-if="!started" :class="$slots.side ? 'grid gap-x-10 gap-y-6 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)]' : ''">
              <div class="min-w-0">
                <h1 id="lead-title" class="t-title-lg max-w-md text-cream">{{ t('home.lead.title') }}</h1>
                <!-- The arcade screen (game/arcade.js): the stage and your real high score, as Hillel's design has them; hidden until its layer's CSS shows it -->
                <p v-if="effect('arcade')" class="gs-hi hidden"><span class="gs-hi-stage" aria-hidden="true">{{ t('game.arcade.stage', { number: '01' }) }}</span><span class="gs-hi-score" aria-hidden="true">{{ t('game.arcade.hi', { score: String(learning.progress.xp.total).padStart(6, '0') }) }}</span><span class="sr-only">{{ t('game.arcade.hiLabel', { stage: 1, xp: learning.progress.xp.total }) }}</span></p>
                <ul class="mt-5 space-y-2" aria-hidden="true" data-lead-lanes>
                    <li v-for="lane in LANES" :key="lane.part" class="flex items-center gap-3">
                        <span class="w-28 shrink-0 truncate text-xs font-bold" :class="lane.you ? 'text-cream' : 'text-muted'" :data-you="lane.you ? '' : null">{{ lane.you ? t('home.lead.you', { part: t(lane.part) }) : t(lane.part) }}</span>
                        <svg :viewBox="'0 0 ' + BARS * 4 + ' 24'" preserveAspectRatio="none" class="h-6 flex-1 rounded-lg bg-ink" :style="lane.you ? { boxShadow: 'inset 0 0 0 1.5px ' + paint(PART_COLORS[lane.color]) } : null">
                            <rect v-for="(h, i) in laneBars(lane.seed)" :key="i" :x="i * 4 + 1" :y="12 - h * 9" width="2" :height="h * 18" rx="1" :fill="paint(PART_COLORS[lane.color])" :opacity="lane.you ? 1 : 0.7" />
                        </svg>
                    </li>
                </ul>
                <p class="t-lead mt-4">{{ t('home.lead.body') }}</p>
                <button type="button" class="mt-5 w-full sm:w-auto" :class="quiet ? 'btn-secondary' : 'btn-primary btn-lg'" :disabled="starting || !learning.course" @click="begin">{{ t('course.start') }}</button>
                <!-- "I already sing" (js/already-sing.js): a quiet way past unit 1 for singers who can match a note, beside Start, never instead of it. -->
                <p v-if="iasOffered" class="mt-2"><a href="/learn/already" class="link-quiet tap-44 text-sm" data-ias-link @click.prevent="navigate('/learn/already')">{{ t('ias.link') }}</a></p>
                <!-- Never "no account needed" to someone signed in (the whole-app UX review's ★1). -->
                <p class="t-hint mt-3">{{ account.me ? t('home.lead.freeMember') : t('home.lead.free') }}</p>
                <NameAsk home-card="name" />
              </div>
              <!-- A wide screen's side column (Hear yourself as a choir, from Home). -->
              <div v-if="$slots.side" class="hidden border-s border-line ps-10 min-[900px]:block"><slot name="side" /></div>
            </div>

            <!-- Home v2's plan for today, Hillel's layout 1a (shots-review/plan-card-2026-12-03, the two step panels and rail; his
                 call 12-03 after 1b): one card, its header, then from 900 px three columns, each step its own panel (numbered,
                 one eyebrow, the first not done today holding the one primary: js/home-today.js planSteps) and the plain rail
                 (the week, Your voice, then the slot). Under 900 px the panels stack and the rail is Your voice's strip. -->
            <div v-else-if="next && !short" data-plan :data-plan-steps="plan.steps.length">
                <!-- One header row (Hillel, 2026-12-20: "lots of dead space"; option B): the title and its length, then the quick word as
                     a chip at the row's end (the #word slot), whose words open in a full-width row under it while she speaks. -->
                <div class="flex flex-wrap items-center gap-x-4 gap-y-3" data-plan-header>
                    <div class="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h2 class="text-lg font-semibold text-cream" data-plan-title>{{ songFirst ? t('yourSong.after') : t('home.plan.title') }}</h2>
                        <p class="text-sm tabular-nums text-muted" data-plan-meta>{{ planMeta }}</p>
                    </div>
                    <slot name="word" />
                </div>
                <!-- Back on another day of the first week (onboarding step 7): what last time gave. -->
                <p v-if="welcome && !chordFirst && !songFirst" class="mt-3 font-semibold text-cream" data-welcome>{{ welcome }}</p>
                <!-- An account with no name: What should we call you?, once, never blocking (Hillel, 2026-12-02). -->
                <NameAsk v-if="!chordFirst" home-card="name" />
                <!-- Hillel, 2026-12-03: "I like that the first column is full height, leave it just like this. Then have four panels
                     2x2 next to it" (shots-review/plan-card-2026-12-03/lesson-2x2-design.md). One grid of siblings, laid out by
                     input.css: the first step full height ([data-plan-col]), then today's song (or a stand-in) and the featured
                     panel, then This week and Your voice from the week slot. Row 1 panels are head, band and foot; row 2's are
                     label, figure, band, text and foot, so their lines meet across the row. -->
                <div data-plan-grid>
                    <!-- The steps in the plan's order in the page too, so a screen reader, Tab and a text view meet Step 1 first
                         (the review's bug 1: the order was only visual). Resume or stuck's carried line comes first, over them. -->
                    <template v-for="panel in panelOrder" :key="panel">
                    <template v-if="panel === 'lesson'">
                        <!-- Step 1, the lesson (back after days away the workout is step 1 and takes the column): number and eyebrow,
                             title and meta; the band for a returning guest's chord or the wall; the foot, its gems and Continue. -->
                        <div class="min-w-0" data-plan-panel data-plan-step="lesson" :data-plan-col="pickFirst ? null : ''" data-plan-row="1" :data-plan-primary="plan.primary === 'lesson' ? '' : null">
                            <div data-plan-head>
                            <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                                <p class="flex items-center gap-2.5 t-section" translate="no" data-plan-step-label data-lead-eyebrow><span :class="markClass('lesson')" aria-hidden="true" data-plan-mark>{{ lessonDoneToday ? '✓' : stepNumber('lesson') }}</span><span class="sr-only">{{ t('home.plan.stepNumber', { n: stepNumber('lesson') }) }} </span><span class="min-w-0" data-eyebrow-parts><template v-for="(part, i) in eyebrowParts" :key="i"><span class="whitespace-nowrap">{{ part }}<template v-if="i < eyebrowParts.length - 1"> ·</template></span>{{ i < eyebrowParts.length - 1 ? ' ' : '' }}</template></span></p>
                                <!-- The arcade screen: your high score, as the first-day hero has it in its corner (the eyebrow already names the stage) -->
                                <p v-if="effect('arcade')" class="gs-score hidden"><span aria-hidden="true">{{ t('game.arcade.hi', { score: String(learning.progress.xp.total).padStart(6, '0') }) }}</span><span class="sr-only">{{ t('game.arcade.hiLabel', { stage: unitNumber, xp: learning.progress.xp.total }) }}</span></p>
                            </div>
                            <h1 id="lead-title" class="mt-3 text-cream" :class="plan.steps.length === 2 ? 'text-xl font-semibold leading-tight md:text-2xl' : 't-title'" translate="no">{{ finished ? sk('home.lead.allDoneTitleSerious', 'home.lead.allDoneTitle') : localized(next.lesson.title) }}</h1>
                            <p class="mt-1.5 text-muted" data-lesson-line>{{ finished ? t('home.lead.allDone') : t('home.lead.lessonOf', { place: place, total: next.unit.lessons.length, minutes: minutes }) }}</p>
                            </div>
                            <div data-plan-band>
                            <!-- A returning guest sings first (docs/coming-back-plan.md change 2): their chord again, then the wall as now. -->
                            <ChordAgain v-if="chordFirst" home screen="home" class="mt-6 max-w-md" :note="learning.progress.home" @skip="skipChord" @done="chordDone = true" />
                            <CourseWall v-if="walled && !chordWaits" compact place="home" :level="2" :lesson-id="next.lesson.id" class="mt-6 max-w-md" />
                            </div>
                            <div data-plan-foot>
                            <LessonPath :unit="next.unit" :current="finished ? null : next.lesson.id" data-unit-progress />
                            <div v-if="!walled" class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2" data-plan-go>
                                <button v-if="!finished && effect('title') && plan.primary === 'lesson'" type="button" :class="lessonButton" data-press-start :data-resume="resuming ? '' : null" @click="openLesson"><span class="sr-only">{{ resuming ? t('home.today.resumeMain') : t('home.lead.continueLesson') }}: </span><span class="ge-press-arrow" aria-hidden="true">▸</span> {{ t('game.home.pressStart') }}</button>
                                <button v-else-if="!finished" type="button" :class="lessonButton" :data-resume="resuming ? '' : null" @click="openLesson">{{ resuming ? t('home.today.resumeMain') : t('home.lead.continueLesson') }}</button>
                                <button v-else type="button" class="btn-secondary w-full sm:w-auto" @click="navigate('/learn')">{{ t('home.lead.seeCourse') }}</button>
                                <a href="/learn" class="link go inline-flex min-h-11 items-center font-semibold" data-plan-map @click.prevent="navigate('/learn')">{{ t('home.lead.map') }}</a>
                            </div>
                            <!-- One path's Also started (js/one-path.js; Hillel, 2026-12-10: for everyone, plan or not): one quiet line. -->
                            <AlsoStarted v-if="also && !walled" :carry="also" class="mt-3" @open="openAlso" />
                            </div>
                        </div>
                    </template>
                    <template v-else>
                        <!-- Step 2, the Today line's pick, its own panel (its head, its song's lanes, its button). Resume and stuck are the
                             lesson itself: then this is their quiet line over the grid, unnumbered ([data-plan-carried]). One TodayLine,
                             always mounted: it tells the plan its pick. -->
                        <div v-show="pickShown || plan.carried" class="min-w-0" :data-plan-carried="plan.carried && settled ? '' : null" :data-plan-panel="pickShown ? '' : null" :data-plan-step="pickShown ? 'pick' : null" :data-plan-col="pickShown && pickFirst ? '' : null" :data-plan-row="pickShown ? '1' : null" :data-loading="settled ? null : ''" :aria-busy="settled ? null : 'true'" :data-plan-primary="plan.primary === 'pick' ? '' : null">
                            <!-- Until what decides the pick is in (Hillel, 2026-12-04: Home moves too much as Home loads): its skeleton,
                                 the Today line mounted but hidden, so the panel fills once and never changes kind. -->
                            <template v-if="!settled"><div data-plan-head><span data-skel="eyebrow" aria-hidden="true"></span><span data-skel="title" aria-hidden="true"></span><span data-skel="line" aria-hidden="true"></span></div><div data-plan-band><span data-skel="lanes" aria-hidden="true"></span></div><div data-plan-foot><span data-skel="button" aria-hidden="true"></span></div></template>
                            <div v-show="settled" class="contents"><TodayLine v-if="!askingWeekSong" :lesson-id="finished ? null : next.lesson.id" :finished="finished" :quiet="quiet" :plan="plan.carried ? 'carried' : 'step'" :number="stepNumber('pick')" :mark="plan.carried ? '' : markClass('pick')" :primary="plan.primary === 'pick'" /></div>
                        </div>
                    </template>
                    </template>
                    <!-- No step 2 (resume or stuck carried, a director's plan): there are always four panels. The singing test stands
                         in (Your voice then without its lower half), else the next backup of another kind than the featured one. -->
                    <!-- The week song's ask fills step 2's place while it's asked (option B): its songs as rows, Not now quiet. -->
                    <WeekSong v-if="!pickShown && askingWeekSong" panel class="min-w-0" data-plan-panel data-plan-step="ask" data-plan-row="1" style="order: 2" @done="weekSongDone = true" />
                    <div v-else-if="!pickShown" class="min-w-0" data-plan-panel data-plan-quiet data-plan-row="1" data-plan-standin style="order: 2">
                        <TestPanel v-if="testOn" />
                        <FeaturedBackup v-else :skip="$slots.side ? null : backupKind()" />
                    </div>
                    <!-- The featured panel (Hillel: "if AI is disabled have a backup panel instead"): the AI choir's news or offer,
                         else the next backup that's real and fits; it always holds something. -->
                    <div class="min-w-0" data-plan-panel data-plan-quiet data-plan-row="1" data-plan-featured :class="asking && !bandIn ? questionHold : 'outline-none'" :tabindex="homeQuestion.state === 'gone' ? -1 : null" ref="featured" :data-loading="bandIn ? null : ''" :aria-busy="bandIn ? null : 'true'" :data-featured="!bandIn ? null : asking ? 'question' : $slots.side ? 'ai' : backupKind().replace('next-fact', 'fact')" style="order: 3">
                        <template v-if="!bandIn"><div data-plan-head><span data-skel="eyebrow" aria-hidden="true"></span><span data-skel="title" aria-hidden="true"></span><span data-skel="line" aria-hidden="true"></span></div><div data-plan-band></div><div data-plan-foot><span data-skel="pill" aria-hidden="true"></span></div></template>
                        <!-- One question (Hillel's option 1a, 2026-12-06), in place of the offer or the fact for this visit. -->
                        <component v-else-if="asking" :is="questionForm" @gone="questionGone" />
                        <template v-else-if="$slots.side"><div data-plan-head data-side-slot="choir"><slot name="side" /></div><div data-plan-band></div><div data-plan-foot></div></template>
                        <FeaturedBackup v-else />
                    </div>
                    <!-- This week and Your voice (projects.js's week slot): row 2, quiet. -->
                    <slot name="week" />
                </div>
            </div>

            <template v-else-if="next">
                <!-- Short, so your own work stays above the fold on a phone, but still the unit's progress (Hillel: "why don't I see course progress"). -->
                <p v-if="welcome && !chordFirst && !songFirst" class="mb-3 text-sm font-semibold text-cream" data-welcome>{{ welcome }}</p>
                <TodayLine v-if="!weekSongAsking" :lesson-id="finished ? null : next.lesson.id" :finished="finished" :quiet="quiet" />
                <WeekSong v-if="weekSongShows" />
                <NameAsk v-if="!chordFirst" home-card="name" />
                <div class="flex items-start justify-between gap-3">
                    <p class="t-section tabular-nums" translate="no" data-lead-eyebrow>{{ effect('title') ? t('game.home.stage', { number: unitNumber, title: localized(next.unit.title) }) : t('home.lead.unit', { number: unitNumber, title: localized(next.unit.title) }) }}</p>
                    <a href="/learn" class="btn-go" @click.prevent="navigate('/learn')">{{ t('home.lead.map') }}</a>
                </div>
                <LessonPath class="mt-4" :unit="next.unit" :current="finished ? null : next.lesson.id" />
                <div class="mt-4 flex items-center gap-3">
                    <GoalRing :color="color" />
                    <div class="min-w-0 flex-1">
                        <p class="truncate text-xs text-muted">{{ finished ? t('home.lead.allDone') : t('home.lead.lessonOf', { place: place, total: next.unit.lessons.length, minutes: minutes }) }}</p>
                        <h1 id="lead-title" class="truncate text-lg font-semibold text-cream" translate="no" data-lead-title-compact>{{ finished ? sk('home.lead.allDoneTitleSerious', 'home.lead.allDoneTitle') : localized(next.lesson.title) }}</h1>
                    </div>
                </div>
                <ChordAgain v-if="chordFirst" home screen="home" class="mt-4" :note="learning.progress.home" @skip="skipChord" @done="chordDone = true" />
                <CourseWall v-if="walled && !chordWaits" compact place="home" :level="2" :lesson-id="next.lesson.id" class="mt-4" />
                <button v-else-if="!walled" type="button" class="mt-4 w-full sm:w-auto" :class="finished || quiet ? 'btn-secondary' : 'btn-primary'" :data-resume="resuming ? '' : null" @click="finished ? navigate('/learn') : openLesson()">{{ finished ? t('home.lead.seeCourse') : resuming ? t('home.today.resumeMain') : t('course.continue') }}</button>
                <!-- The AI choir in the short card too (a phone, once the course has started), as the plan's featured panel has it. -->
                <div v-if="$slots.side && !asking" class="mt-4 border-t border-line pt-4" data-side-slot="choir"><slot name="side" /></div>
            </template>
        </section>
        <!-- A phone's short Home has no band: the question in a card of its own, under the lesson's. -->
        <div v-if="shortShown && asking" class="rounded-stage bg-panel p-5" :class="bandIn ? '' : questionHold" :data-loading="bandIn ? null : ''" :aria-busy="bandIn ? null : 'true'" data-home-question-card><component v-if="bandIn" :is="questionForm" @gone="questionGone" /></div>`,
    created() {
        // The week song's ask is due: it claims the day's one ask now, before the cards drawn after the lead (install,
        // reminders) can, since its own part loads later with the library (the ask ledger: one ask a day).
        if (this.weekSongAsking) askSeen(WEEK_SONG_ASK);
        loadLearning();
    },
    watch: {
        /** Home has a place for a question (the course is in): whether one is due, by what's on the device. Its form starts loading then. */
        questionPlace: {
            immediate: true,
            handler(has) {
                if (has && !this.question) this.pickQuestion();
            },
        },
        /** Everything that decides the band is in, or the wait for it is over: the question is asked, or not this time. */
        settled() {
            this.settleQuestion();
        },
        waited() {
            this.settleQuestion();
        },
        /** Remembered on the device once the course is in: whether Home shows the plan, so the next load draws its skeleton. */
        planShown: {
            immediate: true, // the course may be in before Home mounts
            handler(now) {
                homeToday.planShown = !!now;
                if (learning.loaded) local.set(PLAN_SEEN, now ? '1' : '');
            },
        },
        testStandsIn: {
            immediate: true,
            handler(now) {
                planLayout.testStandsIn = now;
            },
        },
        chordFirst: {
            immediate: true,
            handler(shown) {
                if (shown) this.chordHere = true;
            },
        },
        // "I already sing": counted once a device, the first time it shows.
        iasOffered: {
            immediate: true,
            handler(shown) {
                if (shown && !local.get('stackapella.iasShown')) {
                    local.set('stackapella.iasShown', '1');
                    count('ias_shown');
                }
            },
        },
        // The first week's "Welcome back" card, counted once a visit when it shows (the progress loads after the home).
        welcome: {
            immediate: true,
            handler(now) {
                if (!now || this.welcomeCounted) return;
                this.welcomeCounted = true;
                count('card_day2');
            },
        },
    },
    mounted() {
        this.waitTimer = setTimeout(() => (this.waited = true), 2500); // a slow call never holds the plan's skeleton longer
        // One path's Also started, for everyone (Hillel, 2026-12-10): a started extra course under the lesson's Continue.
        if (onePathOn()) startedCourse().then((course) => (this.also = course)).catch((error) => console.warn('Also started not read', error));
        this.media = window.matchMedia(PLAN_WIDE);
        this.onMedia = (event) => (this.wide = event.matches);
        this.media.addEventListener('change', this.onMedia);
    },
    unmounted() {
        homeToday.planShown = false;
        clearTimeout(this.waitTimer);
        this.media.removeEventListener('change', this.onMedia);
    },
    computed: {
        /** Past week one the Today line's pick leads the card (the Home redesign), so the lesson's button steps back to outline. */
        todayLeads: () => !!homeToday.pick && !inFirstWeek(),
        /** Home v2's plan: the steps, and which holds the one primary (a director's: none; Your choir's Open is the one). */
        plan() {
            return planSteps({ pick: homeToday.pick, lessonDone: this.lessonDoneToday, finished: this.finished, director: this.quiet });
        },
        pickFirst: (vm) => vm.plan.steps[0] === 'pick',
        /** The two step panels in the page's order: the pick first when it's step 1 or carried over the lesson. */
        panelOrder: (vm) => (vm.pickFirst || vm.plan.carried ? ['pick', 'lesson'] : ['lesson', 'pick']),
        /** The week song's ask holds step 2's place until it's answered on this visit. */
        askingWeekSong: (vm) => vm.weekSongAsking && !vm.weekSongDone,
        /** Before the course loads, where this device's Home last showed the plan: its skeleton instead of two bars. */
        planSkel: (vm) => !learning.loaded && vm.planBefore,
        /**
         * What decides step 2's kind and the featured band's is in (Hillel, 2026-12-04: Home "moves too much" as it loads):
         * the account and its switches, today's pick and its song, the songs (tomorrow's phrases, the next part) and the AI
         * choir. Until then both hold a skeleton; after 2.5 s they fill whatever is known, so nothing waits on a slow call.
         */
        settled() {
            if (this.waited) return true;
            const pick = !!dailyPick.asked && !dailyPick.loading && !homeToday.pending;
            const choir = !ownChoirOn() || ownChoir.loaded;
            return learning.loaded && account.loaded && pick && projects.loaded && choir;
        },
        /** The featured band is known and can be drawn: what decides it is in, and the question's form with it, when there's one. */
        questionHold: () => QUESTION_HOLD[game() ? 'game' : 'serious'],
        bandIn: (vm) => vm.settled && (!vm.question || !!vm.questionForm),
        /**
         * The question has the band: never over an AI choir song that's ready to hear, unless an answer is being typed, and
         * never once it's been put off.
         */
        asking: (vm) => !!vm.question && homeQuestion.state !== 'gone' && (!choirReady().length || homeQuestion.text.trim() !== ''),
        questionPlace: (vm) => vm.planShown || vm.shortShown,
        /** The short Home's card is up (the "next" branch): no plan, so no band. */
        shortShown: (vm) => learning.loaded && !learning.failed && !vm.slim && vm.started && !!vm.next && vm.short,
        /** Step 2's panel: its pick, or its skeleton while the pick isn't known yet. */
        pickShown: (vm) => (vm.settled ? vm.pickPanel : !vm.plan.carried),
        /** No step 2 and the test open: it stands in top-left (Your voice then without its lower half). */
        testStandsIn: (vm) => vm.planShown && !vm.pickPanel && vm.testOn,
        /** Today's pick as its own panel (not resume or stuck's line over the lesson). */
        pickPanel: (vm) => vm.plan.steps.includes('pick') && !vm.plan.carried,
        testOn: () => singingTestOn(),
        /** A checked fact from the last lessons, for the featured panel when the AI choir has nothing to say. */
        hasFact: () => !!lastFact(),
        /** The plan for today is up (the "next && !short" branch): HomeLead is then no card, its step panels the cards. */
        planShown: (vm) => learning.loaded && !learning.failed && !vm.slim && vm.started && !!vm.next && !vm.short,
        /** A lesson finished today (its result kept today): Step 1 says Done today and hands the primary on. */
        lessonDoneToday() {
            const today = new Date().toDateString();
            return Object.values(learning.progress.lessons ?? {}).some((l) => l?.at && new Date(l.at).toDateString() === today);
        },
        /** "Two steps · about 6 min", "One step · about 2 min", or "Done for today". */
        planMeta() {
            const two = this.plan.steps.length === 2;
            if (this.lessonDoneToday && !two) return t('home.plan.allDone');
            // Only what the steps show (the review's bug 3): the lesson's "about N min", the workout's parts; a song step shows none.
            const pickMinutes = two && (homeToday.pick === 'workout' || homeToday.pick === 'gap') ? workoutToday().minutes : 0;
            const minutes = (this.finished || this.lessonDoneToday ? 0 : this.minutes) + pickMinutes;
            return two ? t('home.plan.twoSteps', { minutes }) : t('home.plan.oneStep', { minutes });
        },
        lessonButton: (vm) => (vm.plan.primary === 'lesson' ? 'btn-primary w-full sm:w-auto' : 'btn-secondary btn-sm'),
        /**
         * The lesson step's eyebrow as seen, in parts (Hillel, 2026-12-03: "'Lesson · Unit 2 · Steady notes', it breaks oddly"):
         * "Unit 2", "Steady notes" (game: the stage), "Done today" once sung. No "Lesson": the step's number and its "Lesson 4
         * of 4" line say it. Each part stays whole; a line breaks only after a " · ".
         */
        eyebrowParts() {
            const unit = effect('title') ? t('game.home.stage', { number: this.unitNumber, title: localized(this.next.unit.title) }) : t('home.lead.unit', { number: this.unitNumber, title: localized(this.next.unit.title) });
            const at = unit.indexOf(' · ');
            const parts = at > 0 ? [unit.slice(0, at), unit.slice(at + 3)] : [unit];
            return this.lessonDoneToday ? [...parts, t('home.plan.doneToday')] : parts;
        },
        /** What a screen reader hears: "Lesson · Unit 2 · Steady notes" (its "Step 1" from home.plan.step around it). */
        lessonEyebrow: (vm) => [t('home.plan.kind.lesson'), ...vm.eyebrowParts].join(' · '),
        /** The step the timeline marks as now: the one holding the primary, else (a director's plan) the first not done. */
        markedStep() {
            if (this.plan.primary) return this.plan.primary;
            return this.plan.steps.find((step) => step !== 'lesson' || !this.lessonDoneToday) ?? null;
        },
        /** One song for the week (retention item 4): its ask, loaded only while it's due. The pick is the Today line's song. */
        weekSongShows: () => !weekSongNow() && weekSongAskDue({ days: daysSinceArrival() }),
        /** The week song's ask takes the card's top on the visit it shows: week one's Today pick waits (the UX look, 2026-12-01). */
        weekSongAsking: () => !weekSongNow() && weekSongAskDue({ days: daysSinceArrival() }),
        ring: () => weekRing(learning.progress),
        /** Week one's Today pick is this card's lesson, stopped part-way (the retention batch's item 3): its button carries on there. */
        resuming() {
            return !this.finished && !!this.next && homeToday.resume?.lessonId === this.next.lesson.id;
        },
        /** "I already sing": offered before the course is started, once a device, never in an app's own browser. */
        iasOffered: () => !yourSongOn() && !!learning.course && !learning.progress.startedAt && offered(learning.progress, { inApp: deviceOf(navigator.userAgent, { touchPoints: navigator.maxTouchPoints ?? 0 }).inApp }),
        /**
         * "Welcome back. Yesterday: A3, 8 stars." on a later day of the device's first week: the note,
         * and the stars earned on the last day sung before today.
         */
        welcome() {
            const days = daysSinceArrival();
            const home = learning.progress.home;
            if (days === null || days < 1 || days > 6 || home === null) return null;
            const startOfToday = new Date().setHours(0, 0, 0, 0);
            const earlier = Object.values(learning.progress.lessons ?? {}).filter((l) => l?.stars && l.at && l.at < startOfToday);
            if (!earlier.length) return null;
            const last = new Date(Math.max(...earlier.map((l) => l.at))).setHours(0, 0, 0, 0);
            const thatDay = earlier.filter((l) => new Date(l.at).setHours(0, 0, 0, 0) === last);
            const stars = thatDay.reduce((sum, l) => sum + l.stars, 0);
            const yesterday = startOfToday - last <= 86400000 * 1.5;
            // Day 2, after lesson 1's chord (first week, change 1): yesterday's note named in its chord, and today's step.
            if (days === 1 && yesterday && funnelRecord().firsts?.f_chord) return t('home.lead.welcomeChord', { note: midiName(Math.round(home)) });
            // Serious mode counts lessons, never stars (docs/skins-plan.md).
            const words = game() ? (yesterday ? WELCOME.yesterday : WELCOME.last) : yesterday ? WELCOME.yesterdaySerious : WELCOME.lastSerious;
            return t(words, { note: midiName(Math.round(home)), stars, lessons: thatDay.length });
        },
        /** Compact only on a phone or tablet: a wide screen has room for the whole card beside the week. */
        short() {
            return this.compact && !this.wide;
        },
        started: () => Object.keys(learning.progress.lessons).length > 0 || !!learning.progress.startedAt,
        next: () => (learning.course ? nextLesson(learning.course.units, learning.progress) : null),
        /**
         * A guest whose next lesson is past lesson 1: the course map's account ask here too, in place of Continue, which led
         * a returning guest straight into the wall (the first-week walk, 2026-11-08). Only once the account is known, so a
         * member never sees it flash. Not under their first song's card: Continue, quiet, opens the wall in the song's words.
         */
        walled() {
            return !this.songFirst && !!this.next && !this.finished && account.loaded && !account.me && !guestOpen(learning.course, this.next.lesson.id);
        },
        /**
         * A returning guest's chord again before the wall (docs/coming-back-plan.md change 2): days 2 to 7, a note found, not
         * yet sung today nor put off today (Not today, as at a lesson's end). Never on the arrival day.
         */
        chordFirst() {
            if (!this.walled || typeof learning.progress.home !== 'number') return false;
            return this.chordHere || (!yourSongOn() && chordAgainDue(learning.progress) && local.get(CHORD_AGAIN_SKIP) !== new Date().toDateString());
        },
        /** The wall waits while the chord is offered or sounding: after its result, or Not today, it shows as now. */
        chordWaits() {
            return this.chordFirst && !this.chordDone;
        },
        /** Every lesson open to them has stars: the band points to the course to play for more. */
        finished() {
            return !!this.next && !!learning.progress.lessons[this.next.lesson.id]?.stars;
        },
        unitNumber() {
            return learning.course.units.indexOf(this.next.unit) + 1;
        },
        /** The lesson's place in its unit, and the lessons still to sing in it, the one up next included ("Lesson 4 of 5 · 2 lessons left"). */
        place() {
            return this.next.unit.lessons.indexOf(this.next.lesson) + 1;
        },
        left() {
            return this.next.unit.lessons.filter((l) => !learning.progress.lessons[l.id]?.stars).length;
        },
        /** The unit's lessons with stars. */
        done() {
            return this.next.unit.lessons.filter((l) => learning.progress.lessons[l.id]?.stars).length;
        },
        minutes() {
            return lessonMinutes(this.next.lesson);
        },
        color: () => 'var(--color-accent)',
        /** The course card in the accent (42.png): a gradient from the accent's dark tint. */
        glow() {
            return this.started && this.next && !this.short
                ? `linear-gradient(135deg, color-mix(in srgb, ${this.color} 22%, var(--color-panel)), var(--color-panel) 70%)`
                : `radial-gradient(110% 80% at 100% 0%, color-mix(in srgb, ${this.color} 16%, transparent), transparent 65%)`;
        },
    },
    methods: {
        /** Also started: the course's own page. */
        openAlso() {
            count('pp_also_tap');
            navigate('/learn/c/' + this.also.id);
        },
        /** A step's number on the timeline, in the plan's order (back after days away, the workout is 1). */
        stepNumber(step) {
            return Math.max(1, this.plan.steps.indexOf(step) + 1);
        },
        /** A step's number: filled while it's the one to do now, ringed in the accent once done today, else a quiet ring. */
        markClass(step) {
            const base = 'grid size-[1.625rem] shrink-0 place-items-center rounded-full text-[0.8125rem] font-bold tabular-nums tracking-normal';
            if (step === 'lesson' && this.lessonDoneToday) return base + ' border-[1.5px] border-accent text-accent-strong';
            if (step === this.markedStep) return base + ' bg-accent text-accent-ink';
            return base + ' border-[1.5px] border-muted text-muted';
        },
        /** A step's panel (layout 1a): the one to do now a touch brighter with a faint accent edge, the other quieter. */
        panelClass(step) {
            return step === this.markedStep ? 'border-accent/25 bg-panel' : 'border-edge bg-panel/60';
        },
        navigate,
        /** The question this device would ask, held for the band until the rest is in (settleQuestion). */
        async pickQuestion() {
            if (this.waited && !questionLoader.loaded()) return; // the band has waited long enough: another visit
            this.question = dueNow();
            if (!this.question) return;
            try {
                const [form] = await Promise.all([questionLoader(), loadAuthConfig()]);
                // Too late (the band has been drawn without it): another visit.
                if (this.question) this.questionForm = markRaw(form);
            } catch (error) {
                console.warn("Home's question did not load", error);
                this.question = null;
            }
            this.settleQuestion();
        },
        /** Asked once everything's in: still due (another ask may have had the day), and a guest only while their email is optional. */
        settleQuestion() {
            if (!this.settled || !this.question) return;
            if (!this.questionForm) {
                // Its form and the server's switches (a guest's email) are still coming: not for longer than the band's own wait.
                if (this.waited) this.question = null;
                return;
            }
            const can = homeQuestion.state || (dueNow() === this.question && !choirReady().length && (account.me || account.config?.feedback2));
            if (can) ask(this.question);
            else this.question = null;
        },
        /** Not now: the band's usual content is back, and focus stays there. */
        questionGone() {
            this.question = null;
            this.$nextTick(() => (this.$refs.featured ?? document.querySelector('[data-lead] button, [data-lead] a'))?.focus({ preventScroll: true }));
        },
        retry: () => loadLearning(),
        /** Not today: the wall as now, and the chord again not offered again today (here or at a lesson's end). */
        skipChord() {
            local.set(CHORD_AGAIN_SKIP, new Date().toDateString());
            this.chordHere = false;
            this.chordDone = true;
        },
        /** The card's lesson: from the step it was stopped at when week one's Today pick says so, else from its start. */
        openLesson() {
            if (!this.resuming) return navigate('/learn/' + this.next.lesson.id);
            count('home_today_resume_tap');
            resumeLesson(this.next.lesson.id, homeToday.resume.at);
        },
        /** The first Start: straight into singing, no questions first. */
        async begin() {
            this.starting = true;
            try {
                navigate(`/learn/${await startCourse()}`);
            } finally {
                this.starting = false;
            }
        },
    },
};

const DAY_LETTERS = [tk('course.day.mon'), tk('course.day.tue'), tk('course.day.wed'), tk('course.day.thu'), tk('course.day.fri'), tk('course.day.sat'), tk('course.day.sun')];
const DAY_NAMES = [tk('course.day.monLong'), tk('course.day.tueLong'), tk('course.day.wedLong'), tk('course.day.thuLong'), tk('course.day.friLong'), tk('course.day.satLong'), tk('course.day.sunLong')];

const PART_NAMES = { soprano: tk('parts.soprano'), alto: tk('parts.alto'), tenor: tk('parts.tenor'), bass: tk('parts.bass') };
const RANGES = { soprano: tk('home.voice.soprano'), alto: tk('home.voice.alto'), tenor: tk('home.voice.tenor'), bass: tk('home.voice.bass') };
const TEST_BANDS = { finding: tk('singingTest.band.finding'), closer: tk('singingTest.band.closer'), nearly: tk('singingTest.band.nearly'), inTune: tk('singingTest.band.inTune'), precise: tk('singingTest.band.precise') };

/**
 * Your voice (the Home redesign, 2026-12-02): the note, the range it suits and, once the singing test is on for them
 * (after week one), its last result or "not taken yet". `row`: a phone's strip under the Today card (under 900 px), with
 * the days this week; otherwise the block in the desktop side column under the week. Either opens Your voice.
 */
/** A note span on the range bar's C2 to C6 scale (MIDI 36 to 84), as percentages: `{ x, w }`. */
function scaled(low, high) {
    const at = (midi) => Math.max(0, Math.min(100, ((midi - 36) / 48) * 100));
    return { x: at(low), w: Math.max(1.5, at(high) - at(low)) };
}

export const VoiceStrip = {
    mixins: [testData],
    components: { Icon },
    props: { row: Boolean },
    setup: () => ({ learning, account, game, midiName, formatNumber }),
    template: `
        <!-- A phone's row opens Your voice; with the test not taken yet, Take it is its own link beside (never one inside another). -->
        <div v-if="row" class="card flex items-center gap-4 px-4 py-3 min-[900px]:hidden" data-voice-strip>
            <a href="/voice" class="flex min-h-11 min-w-0 flex-1 items-center gap-3" @click.prevent="open">
                <span class="min-w-0 flex-1">
                    <span class="block font-semibold text-cream">{{ t('home.voice.title') }}</span>
                    <span class="mt-1 block text-sm text-muted [text-wrap:pretty]" translate="no" data-voice-line>{{ rowLine }}</span>
                </span>
                <span v-if="!takeIt" class="go-corner" aria-hidden="true"></span>
            </a>
            <a v-if="takeIt" href="/voice/test" class="link inline-flex min-h-11 shrink-0 items-center text-sm" data-voice-test-link @click.prevent="openTest">{{ t('home.voice.takeIt') }}</a>
        </div>
        <!-- Your voice and the singing test as two cards (Hillel's 1c, 2026-12-04: "1c for app home page"; range-options/voice-card.dc.html),
             one pair in Your voice's slot: the voice card all one link to Your voice (label, Details, the type and its notes, the
             range with the comfortable note marked under it); the test card its own, its pill the one link in it. With the test
             off, or standing in top-left, the voice card alone takes the slot. -->
        <div v-else class="min-w-0" data-voice-pair data-plan-row="2" data-voice-side style="order: 5">
            <a href="/voice" class="block min-w-0" data-plan-quiet data-voice-card data-voice-tile @click.prevent="openVoice">
                <span data-voice-head><span data-voice-label>{{ t('home.voice.title') }}</span><span class="go-corner" data-voice-more>{{ t('home.voice.details') }}</span></span>
                <span data-voice-type>
                    <span data-voice-name>{{ range ? (typePart || noteText) : t('home.voice.notFound') }}</span>
                    <span v-if="range" translate="no" data-voice-span>{{ t('voice.rangeSpan', { low: midiName(range.low), high: midiName(range.high) }) }}</span>
                </span>
                <span :data-voice-range="range ? '' : 'none'" :style="range ? { '--lo': rangeBox.x + '%', '--w': rangeBox.w + '%', '--home': homeX === null ? null : homeX + '%' } : null">
                    <template v-if="range"><span data-voice-fill></span><span v-if="homeX !== null" data-voice-dot></span></template>
                    <span data-voice-home><template v-if="!range">{{ t('range.findTitle') }}</template><template v-else-if="note">{{ comfortableAt[0] }}<span translate="no">{{ note.letter }}<sub data-octave>{{ note.octave }}</sub></span>{{ comfortableAt[1] }}</template></span>
                </span>
            </a>
            <!-- Whether the test is on isn't known until the account's switches are in: its card's slot held meanwhile, so Your voice never
                 narrows after it's drawn. -->
            <div v-if="!account.config" class="min-w-0" data-plan-quiet data-test-card data-loading aria-busy="true"><span data-test-label><span data-skel="eyebrow" aria-hidden="true"></span></span><span data-test-result><span data-skel="title" aria-hidden="true"></span></span><span data-test-sub><span data-skel="line" aria-hidden="true"></span></span><span data-test-take><span data-skel="pill" aria-hidden="true"></span></span></div>
            <div v-else-if="testOn && !standsIn" class="min-w-0" data-plan-quiet data-test-card>
                <span data-test-label>{{ t('home.voice.test') }}</span>
                <span data-test-result data-voice-test>{{ takeIt ? t('home.voice.testNone') : testLine }}</span>
                <span data-test-sub>{{ takeIt ? t('home.voice.about') : testSub }}</span>
                <span v-if="trend.length >= 2" aria-hidden="true" data-voice-trend>
                    <span v-for="(x, i) in trend" :key="i"><span :style="{ '--v': x / trendMax }" data-trend-bar></span><span class="tabular-nums">{{ formatNumber(x) }}</span></span>
                </span>
                <a href="/voice/test" class="btn-secondary" data-test-take data-voice-test-take data-voice-test-link @click.prevent="openTest">{{ takeIt ? t('home.voice.takeIt') : t('home.voice.takeAgain') }}</a>
            </div>
        </div>`,
    computed: {
        /** "A3 · Alto range", or the note alone without a range of a fifth. */
        noteLine() {
            const home = learning.progress.home;
            if (typeof home !== 'number') return '';
            const type = voiceType(learning.progress.range);
            return [t('home.voice.comfortable', { note: midiName(Math.round(home)) }), type ? t(RANGES[type]) : ''].filter(Boolean).join(' · ');
        },
        range: () => learning.progress.range ?? null,
        /** The test stands in top-left (no step 2): Your voice's foot is the range's line then. */
        standsIn: () => planLayout.testStandsIn,
        /** The comfortable note in parts, for its small octave: { letter, octave }, or null before it's found. */
        note() {
            const home = learning.progress.home;
            if (typeof home !== 'number') return null;
            const name = midiName(Math.round(home));
            const at = name.search(/-?\d+$/);
            return at > 0 ? { letter: name.slice(0, at), octave: name.slice(at) } : { letter: name, octave: '' };
        },
        /** The voice type's own name (soprano to bass), for the voice card's big word. */
        typePart() {
            const type = voiceType(learning.progress.range);
            return type ? t(PART_NAMES[type]) : '';
        },
        /** A range under a fifth has no type: the comfortable note then. */
        noteText: (vm) => (vm.note ? vm.note.letter + vm.note.octave : ''),
        /** "Most comfortable at {note}" around the note: [before, after]. */
        comfortableAt: () => t('home.voice.mostComfortable', { note: '\u0000' }).split('\u0000'),
        /** Under the result: its day, then how it compares ("Dec 3 · You've improved since last time."). */
        testSub() {
            const at = Date.parse(this.last?.takenAt ?? '');
            const day = Number.isFinite(at) ? formatDate(at, { month: 'short', day: 'numeric' }) : '';
            const progress = this.progress ? t(this.progress === 'improved' ? 'singingTest.result.improved' : 'singingTest.result.same') : '';
            return [day, progress].filter(Boolean).join(' · ');
        },
        /** The range bar's boxes on a C2 to C6 scale (MIDI 36 to 84, Change range's bounds), as percentages. */
        rangeBox: (vm) => scaled(vm.range.low, vm.range.high),
        homeX: () => (typeof learning.progress.home === 'number' ? scaled(learning.progress.home, learning.progress.home).x : null),
        /** The phone's line under the title, only what there is to say: the note and range, days sung this week, the last test. */
        rowLine() {
            const days = weekDays(learning.progress).filter((d) => d.done).length;
            const parts = [this.noteLine, days ? t('home.voice.days', { count: days }) : '', this.testOn && this.last ? t('home.voice.testRow', { line: this.testLine }) : ''];
            return parts.filter(Boolean).join(' · ') || t('home.voice.notFound');
        },
    },
    methods: {
        open() {
            count('home_voice_tap');
            navigate('/voice');
        },
        openTest() {
            count('st_start:voice');
            navigate('/voice/test');
        },
    },
};

/**
 * The plan's week (layout 1b, Hillel: "a week tracker where empty days read as empty"): "This week" and "No days yet" or
 * "2 days", then the seven days, a practised one filled, today ringed and its letter bold, an empty one dashed. Game mode
 * reskins the same days as its bulbs (input.css, [data-week-day]).
 */
export const WeekCard = {
    components: { Icon },
    setup: () => ({ DAY_LETTERS, DAY_NAMES, game, stamped, navigate }),
    template: `
        <!-- This week in the plan's 2x2 (bottom left; lesson-2x2-design.md): label (opens the course map, where the goal lives),
             figure ("2 days · 14 min"), band (the seven days), text (today's minutes and when a day counts), foot (game only). -->
        <div class="min-w-0" data-plan-panel data-plan-quiet data-plan-row="2" data-week-rail style="order: 4">
            <a href="/learn" class="flex min-h-11 items-center justify-between gap-2 font-semibold text-cream hover:text-accent-strong" data-plan-label @click.prevent="navigate('/learn')">{{ t('home.week.thisWeek') }} <span class="go-corner" aria-hidden="true"></span></a>
            <p class="text-sm text-muted" data-plan-figure data-week-summary>{{ summary }}</p>
            <ol class="grid grid-cols-7 gap-1.5" data-plan-band :aria-label="t('home.week.days')">
                <li v-for="(d, i) in days" :key="d.day" class="flex flex-col items-center gap-1.5" data-week-day :data-day-done="d.done ? '' : null" :data-day-today="d.today ? '' : null" :data-daily-stamp="stamped(d.day) ? '' : null">
                    <span class="relative aspect-square w-full max-w-[1.625rem] overflow-hidden rounded-full" :class="game() ? '' : mark(d)" data-day-mark>
                        <!-- Today's part of a day, before it counts, fills from the start. -->
                        <span v-if="!d.done && d.share" class="absolute inset-y-0 start-0 bg-accent/40" :style="{ width: d.share * 100 + '%' }"></span>
                    </span>
                    <span class="text-xs" :class="d.today ? 'font-bold text-cream' : 'font-medium text-muted'" :aria-label="d.done ? t('home.week.dayDone', { day: t(DAY_NAMES[i]) }) : t('home.week.dayNot', { day: t(DAY_NAMES[i]) })">{{ t(DAY_LETTERS[i]) }}</span>
                    <span v-if="stamped(d.day)" class="sr-only">{{ t('game.daily.stamped') }}</span>
                </li>
            </ol>
            <!-- Today, which explains today's half-filled ring: its minutes, and when a day counts. -->
            <p class="text-sm text-muted" data-plan-text data-week-today>{{ todayLine }}</p>
            <!-- Game mode only (skins-plan row 7: serious shows no streak and no goal fraction): the goal, and weeks in a row. -->
            <div data-plan-foot><p v-if="game()" class="text-sm text-muted" data-week-goal>{{ t('course.week', { done: ring.done, goal: ring.goal }) }}<template v-if="weeks >= 2"> · {{ t('course.weeksInARow', { count: weeks }) }}</template></p></div>
        </div>`,
    computed: {
        days: () => weekDays(learning.progress),
        sungDays: (vm) => vm.days.filter((d) => d.done).length,
        /** Minutes sung this week, from the seconds kept for each day. */
        minutes: (vm) => Math.round(vm.days.reduce((sum, d) => sum + (learning.progress.practice?.[d.day] ?? 0), 0) / 60),
        weeks: () => weeksInARow(learning.progress),
        ring: () => weekRing(learning.progress),
        // The week's minutes once a day counts; before that today's line says them (so never "No days yet · 3 min").
        summary: (vm) => (vm.sungDays && vm.minutes ? t('home.week.summaryMinutes', { count: vm.sungDays, minutes: vm.minutes }) : t('home.week.summary', { count: vm.sungDays })),
        /** "Today: 3 min · a day counts at 5", "Today: 12 min" once it counts, or "A day counts after 5 minutes" before any. */
        todayLine() {
            const seconds = learning.progress.practice?.[dayOf()] ?? 0;
            const goal = DAY_SECONDS / 60;
            if (!seconds) return t('home.week.countsAfter', { goal });
            const minutes = Math.floor(seconds / 60);
            return seconds >= DAY_SECONDS ? t('home.week.todayDone', { minutes }) : t('home.week.todayPart', { minutes, goal });
        },
    },
    methods: {
        /** Serious mode's day: filled once practised (today's ringed too), today a bold ring, any other a dashed one. */
        mark(d) {
            if (d.done) return d.today ? 'bg-accent outline-2 outline-offset-2 outline-cream' : 'bg-accent';
            return d.today ? 'border-2 border-cream' : 'border-[1.5px] border-dashed border-muted';
        },
    },
};

const STEP_WORDS = { warmUp: tk('home.workout.warmUp'), weakSpot: tk('home.workout.focus'), review: tk('home.workout.review'), read: tk('home.workout.read') };
const STEP_MINUTES = { warmUp: 2, weakSpot: 3, review: 2, read: 2 };
// Why each step is in today's workout (the UX review, item 5d).
const WHY = { warmUp: tk('home.workout.whyWarmUp'), insight: tk('home.workout.whyInsight'), weakSpot: tk('home.workout.whyWeakSpot'), review: tk('home.workout.whyReview'), read: tk('home.workout.whyRead') };
const WHAT = { warmUp: tk('home.workout.warmUpWhat'), weakSpot: tk('home.workout.focusWhat'), read: tk('home.workout.readWhat') };
const INSIGHT_WHAT = {
    flatHigh: tk('home.workout.insight.flatHigh'), sharpHigh: tk('home.workout.insight.sharpHigh'), flatOverall: tk('home.workout.insight.flatOverall'), sharpOverall: tk('home.workout.insight.sharpOverall'),
    scoops: tk('home.workout.insight.scoops'), late: tk('home.workout.insight.late'), early: tk('home.workout.insight.early'), wavering: tk('home.workout.insight.wavering'),
};

/** Today's workout's steps and minutes, as Home says them (the course map says the same: the UX check, 2026-11-29). */
export function workoutToday() {
    const lessons = allLessons().map(({ lesson }) => ({ id: lesson.id, exercise: lesson.steps.find((s) => s.kind === 'play' && s.exercise)?.exercise })).filter((l) => l.exercise);
    const steps = pickWorkout(learning.progress, lessons, null, readingToday(learning.progress)).steps;
    return { steps, minutes: steps.reduce((sum, s) => sum + STEP_MINUTES[s.kind], 0) };
}

/** What a workout step is, in words: its exercise, the insight it works on, or the lesson it reviews. */
function stepWhat(step) {
    if (step.kind === 'review') {
        const entry = allLessons().find((e) => e.lesson.id === step.lessonId);
        return entry ? localized(entry.lesson.title) : t('workout.step.review');
    }
    return t(step.kind === 'weakSpot' && INSIGHT_WHAT[step.insight] ? INSIGHT_WHAT[step.insight] : WHAT[step.kind]);
}

/** Today's workout (42.png) as a strip: its steps with what each is, and Start workout. */
export const WorkoutStrip = {
    components: { Icon },
    // compact (Hillel, 2026-10-30: one card, after the first week): the steps as one quiet line, one Start.
    // start: false when Home's Today line already offers the workout (Hillel, 2026-11-29: "One button"), so the band
    // keeps its steps and why and the line's button is the one way in.
    props: { compact: Boolean, start: { type: Boolean, default: true } },
    setup: () => ({ STEP_WORDS, STEP_MINUTES, localized, navigate, sk }),
    template: `
        <section v-if="compact" class="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center" aria-labelledby="band-workout" data-workout-card>
            <div class="min-w-0 flex-1">
                <!-- Under the Today line's workout, it says what's in it rather than naming the workout twice (the UX check). -->
                <h2 id="band-workout" class="text-lg font-semibold text-cream">{{ start ? sk('workout.title', 'game.workout.title') : t('home.workout.inIt') }} <span class="font-semibold text-muted">· {{ t('home.workout.minutes', { minutes: total }) }}</span></h2>
                <p class="mt-1 text-sm text-muted" data-workout-line>{{ line }}</p>
                <!-- How many and why (the consultant's UX review, item 5d): each step's reason, from what the workout was made of. -->
                <p class="mt-1 text-sm text-cream/80" data-workout-why>{{ why }}</p>
            </div>
            <!-- The course card's Continue is Home's one primary; this is the second way in. -->
            <button v-if="start" type="button" class="btn-secondary shrink-0" data-start-workout @click="navigate('/workout')">{{ t('home.workout.start') }}</button>
        </section>
        <section v-else aria-labelledby="band-workout">
            <div class="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id="band-workout" class="text-lg font-semibold text-cream">{{ start ? sk('workout.title', 'game.workout.title') : t('home.workout.inIt') }}</h2>
                <span class="text-sm text-muted">{{ t('home.workout.total', { minutes: total }) }}</span>
            </div>
            <p class="mt-1 text-sm text-muted" data-workout-why>{{ why }}</p>
            <!-- Hillel's design: each step numbered with its own length, each a quarter of the row, and
                 Start workout the fourth ("each section takes up a third of the space and put start
                 workout in the 4th column"), as the courses' rows end on Show more. A phone stacks them. -->
            <ol class="mt-3 grid gap-3" :class="start ? 'md:grid-cols-4' : 'md:grid-cols-3'">
                <li v-for="(step, i) in steps" :key="step.kind" class="min-w-0 rounded-[var(--radius-card)] border border-edge bg-panel px-4 py-3" data-workout-step>
                    <p class="flex items-center gap-2.5">
                        <span class="grid size-6 shrink-0 place-items-center rounded-full border border-line text-xs font-semibold tabular-nums text-cream" aria-hidden="true">{{ i + 1 }}</span>
                        <span class="t-section min-w-0 flex-1 truncate">{{ t(STEP_WORDS[step.kind]) }}</span>
                        <span class="shrink-0 text-xs tabular-nums text-muted">{{ t('home.workout.minutes', { minutes: STEP_MINUTES[step.kind] }) }}</span>
                    </p>
                    <p class="mt-1.5 truncate font-semibold text-cream">{{ what(step) }}</p>
                </li>
                <li v-if="start" class="min-w-0">
                    <button type="button" class="h-full min-h-14 w-full rounded-[var(--radius-card)]" :class="firstDay ? 'btn-secondary' : 'btn-primary'" data-start-workout @click="navigate('/workout')">{{ t('home.workout.start') }}</button>
                </li>
            </ol>
        </section>`,
    computed: {
        steps: () => workoutToday().steps,
        total() {
            return this.steps.reduce((sum, s) => sum + STEP_MINUTES[s.kind], 0);
        },
        /** The day the course started: Continue lesson is the one primary action, so Start is secondary (the lead's F20). */
        firstDay() {
            const started = weekStart(learning.progress);
            return !started || dayOf(started) === dayOf();
        },
        /**
         * Why it's these (the UX review, item 5d): "3 steps, picked for you: a warm-up for your range, what your last takes
         * showed, and a lesson due for a refresher." From the steps themselves, never a guess.
         */
        why() {
            const reasons = this.steps.map((step) => t(step.kind === 'weakSpot' ? (step.insight ? WHY.insight : WHY.weakSpot) : WHY[step.kind] ?? WHY.weakSpot));
            return t('home.workout.why', { count: this.steps.length, reasons: formatList([...new Set(reasons)]) });
        },
        /** The steps in one line: "Warm-up: Up and down, then hold · Focus: A steady long note · Review: Hold a note". */
        line() {
            return this.steps.map((step) => t('home.workout.stepLine', { step: t(STEP_WORDS[step.kind]), what: this.what(step) })).join(' · ');
        },
    },
    methods: {
        what: stepWhat,
    },
};

// The closed row's columns on a wide screen, by how many courses are left to take: a row is always full.
const ACROSS = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3' };

/**
 * The Plus courses on Home: one row, the next three to take (js/courses.js nextCourses), and See all. A live
 * course this account can see opens its page (every lesson free); in See all, the rest say Coming soon.
 * Drawn from the catalogue (course/plus/courses.json: group, order, status).
 */
export const HomeCourses = {
    components: { CourseCard, CourseGroups },
    setup: () => ({ sk, ACROSS }),
    // Hillel (2026-10-30, "it feels like we're throwing a lot at the user"): one row of three, the
    // course under way first, and See all.
    template: `
        <section v-if="held" aria-labelledby="band-courses" data-home-courses>
            <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                    <h2 id="band-courses" class="text-lg font-semibold text-cream">{{ sk('courses.homeTitle', 'courses.homeTitleGame') }}</h2>
                    <!-- Its room is kept while the lessons it counts come. -->
                    <p v-if="open && size.count" class="mt-1 text-sm text-muted" :class="size.known ? '' : 'invisible'" data-courses-line>{{ t('courses.listLine', size) }}</p>
                </div>
                <!-- One See all, with the count, on a section showing part of a longer list (Hillel, 2026-12-02). It opens every
                     course here, in place (Hillel, 2026-12-03: "clicking see all courses should expand to show all on the main
                     app page"), and reads See less once open: an expander that shows more can always show less. -->
                <button v-if="openCount > row.length" type="button" class="btn-go shrink-0" aria-controls="home-courses-list" :aria-expanded="open ? 'true' : 'false'" data-all-courses @click="open ? close() : (open = true)">{{ open ? t('home.songs.showFewer') : t('home.seeAllCount', { count: formatNumber(openCount) }) }}</button>
            </div>
            <!-- Open, the courses by group (Hillel, 2026-12-06: "group the courses by category, now it looks random"). -->
            <CourseGroups v-if="open" list="home-courses-list" :cards="cards" class="mt-5" />
            <ul v-else v-show="row.length" id="home-courses-list" class="-mx-4 mt-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:overflow-visible md:px-0" :class="ACROSS[row.length]">
                <li v-for="c in row" :key="c.entry.id" class="shrink-0 snap-start md:w-auto" :class="row.length === 1 ? 'w-full' : 'w-64'" :data-course-card="c.entry.id">
                    <CourseCard :entry="c.entry" :summary="c.summary" />
                </li>
            </ul>
        </section>`,
    // `tried`: the courses whose lessons were asked for (a missing file then shows as still to come).
    // `open`: See all opened every course here. `held`: the row's course ids, picked once everything they depend on is in, then
    // kept while Home is on screen, so progress arriving late never swaps the cards someone is looking at (the next visit to
    // Home picks again). `waited`: the account has had long enough to answer.
    data: () => ({ tried: {}, open: false, held: null, waited: false }),
    created() {
        this.waitTimer = setTimeout(() => (this.waited = true), 2500);
        loadLearning();
        // The catalogue, then only the courses under way and the three the band shows: not every course's lessons (25 files, about 420 KB, on a
        // first visit's slow line while a song or a lesson is loading: the speed pass, 2026-11-12).
        loadPlusCatalogue();
    },
    computed: {
        /** Plus (or staff, trying them before launch) starts any lesson; everyone else, the first free. */
        cards() {
            return (learning.catalogue ?? []).map((entry) => {
                const open = courseVisible(entry, account.me, account.config, account.loaded) && entry.status === 'live' && !!entry.file;
                return courseStanding(entry, learning.courses?.[entry.id], learning.progress, { open, missing: !!this.tried[entry.id] });
            });
        },
        /** How many courses there are to take (See all's count, as the chips count them); all of them while none is open yet. */
        openCount() {
            return this.size.count || this.cards.length;
        },
        /** The open list's line: how many courses, and the fewest and most lessons in one (`known` once every one's are in). */
        size() {
            const open = this.cards.filter((c) => c.open && !c.missing);
            const lessons = open.filter((c) => c.summary).map((c) => c.summary.total);
            return { count: open.length, low: lessons.length ? Math.min(...lessons) : 10, high: lessons.length ? Math.max(...lessons) : 20, known: lessons.length === open.length };
        },
        /** Who this is and what they've sung is known: the account, its switches, and its progress (each waited for, but never for long). */
        known() {
            if (!learning.loaded || (!account.me && !(account.loaded && (account.config || this.waited)))) return false;
            return this.waited || !progressComing();
        },
        /** The next courses to take, or null until that's known: whether one under way is finished takes its own lessons. */
        picked() {
            if (!this.cards.length || !this.known || this.cards.some((c) => c.started && !c.summary && !c.missing)) return null;
            return nextCourses(this.cards);
        },
        /** The row drawn: the courses held. */
        row() {
            return (this.held ?? []).map((id) => this.cards.find((c) => c.entry.id === id)).filter((c) => c?.open);
        },
        /** Whose row it is, and which courses they can open: a change picks it again. */
        whose() {
            return [account.me?.id, ...this.cards.filter((c) => c.open).map((c) => c.entry.id)].join(' ');
        },
        /** The courses whose lessons are needed: those under way, the row's, and with See all open every one. */
        needed() {
            return this.cards.filter((c) => c.open && (c.started || this.open || this.picked?.includes(c)));
        },
    },
    beforeUnmount() {
        clearTimeout(this.waitTimer);
    },
    methods: {
        /** Keeps the row picked, once each of its courses has its lessons. */
        hold() {
            if (!this.held && this.picked?.every((c) => c.summary)) this.held = this.picked.map((c) => c.entry.id);
        },
        /** See less: the first row again, focus kept on the toggle and the section's top back in view if it scrolled away. */
        close() {
            this.open = false;
            this.$nextTick(() => {
                const toggle = this.$el.querySelector?.('[data-all-courses]');
                if (toggle && document.activeElement !== toggle) toggle.focus({ preventScroll: true });
                if (this.$el.getBoundingClientRect?.().top < 0) this.$el.scrollIntoView({ block: 'start' });
            });
        },
    },
    watch: {
        whose() {
            this.held = null;
            this.hold();
        },
        picked: { immediate: true, handler: 'hold' },
        /** Their lessons, for each card's length and progress. */
        needed: {
            immediate: true,
            handler(cards) {
                for (const c of cards) {
                    if (c.summary || this.tried[c.entry.id]) continue;
                    loadPlusCourse(c.entry.id).finally(() => (this.tried = { ...this.tried, [c.entry.id]: true }));
                }
            },
        },
    },
};

/** One band of the stack: a small bar in a part colour, the title, and something on the right. */
export const HomeBand = {
    props: { title: { type: String, required: true }, color: { type: String, required: true }, id: { type: String, required: true }, count: { type: String, default: null }, sub: Boolean, srTitle: Boolean, tone: { type: String, default: null } },
    template: `
        <section :aria-labelledby="title ? id : null" data-ui="band" :data-tone="tone" :data-sub="sub ? '' : null">
            <!-- srTitle: Songs' one row when you have none of your own; it keeps its name for a screen reader (and its anchor), unseen. -->
            <div v-if="title || !sub" :class="srTitle ? 'sr-only' : 'flex flex-wrap items-center gap-3'">
                <!-- The count wraps under a long title (a language up to 40% longer: language_fit), never off the edge. -->
                <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                    <!-- sub: a row inside Home v2's Songs section, its name a small-caps label under the section's own heading. -->
                    <h3 v-if="sub" :id="id" class="t-section">{{ title }}</h3>
                    <h2 v-else :id="id" class="text-lg font-semibold text-cream">{{ title }}</h2>
                    <span v-if="count" class="t-hint tabular-nums">{{ count }}</span>
                </div>
                <slot name="aside" />
            </div>
            <div :class="(title && !srTitle) || !sub ? 'mt-3' : ''"><slot /></div>
        </section>`,
};

/** The voices in their colours, as Home's covers and their legend show them. */
export const VOICE_KEYS = ['soprano', 'alto', 'tenor', 'bass'];

/** A row's dashes, the same every time for a seed: an indent, then dashes of varied lengths. */
function coverRow(seed, row) {
    let x = (seed * 7919 + row * 104729 + 1) % 2147483647;
    const next = () => (x = (x * 48271) % 2147483647) / 2147483647;
    const dashes = Array.from({ length: 6 + Math.floor(next() * 4) }, () => 2 + Math.round(next() * 6));
    return { indent: Math.round(next() * 10), end: Math.round(next() * 6), dashes };
}

/**
 * A song's cover (Hillel's Home design; "make the bars match the actual structure of the song
 * parts"): a row per part, however many it has, each in its voice's colour (soprano, alto, tenor,
 * bass, as the legend under the library says; a part that isn't one of those takes its place's
 * colour). With the song (`song`: its template, from the catalogue or carried), each row is a
 * miniature of that part: a dash per phrase where it sings, a gap for each rest, a late entry set in,
 * each dash nudged by its phrase's pitch (js/song-shape.js). Without it (`voices` or `parts` only),
 * plain dashes, varied by `seed`. `mine` (part keys) marks the parts that are your takes: game mode lights those rows
 * and leaves the others hollow, like bulbs filling.
 */
/**
 * A song's part lanes in the plan (Hillel's target, 2026-12-03): one row per part in its colour, four even bars across, your
 * part lit (`mine`, its key) and the rest quieter (input.css, [data-mine]). `parts`: the song's part keys, else the four voices.
 */
export const PartLanes = {
    props: { parts: { type: Array, default: null }, mine: { type: Array, default: null } },
    template: `
        <span class="flex flex-col gap-2.5" aria-hidden="true" data-part-lanes>
            <span v-for="row in rows" :key="row.key" class="grid grid-cols-4 gap-3" data-lane-row :data-part="row.key" :data-mine="mine ? (mine.includes(row.key) ? 'yes' : 'no') : null">
                <span v-for="n in 4" :key="n" class="h-1.5 rounded-full" :style="{ background: row.color }"></span>
            </span>
        </span>`,
    computed: {
        rows() {
            const keys = (this.parts?.length ? this.parts : VOICE_KEYS).slice(0, 4);
            return keys.map((key, i) => {
                const place = VOICE_KEYS.indexOf(key);
                return { key, color: paint(PART_COLORS[(place >= 0 ? place : i) % PART_COLORS.length]) };
            });
        },
    },
};

export const SongCover = {
    props: { parts: { type: Number, default: 0 }, voices: { type: Array, default: null }, seed: { type: Number, default: 0 }, song: { type: Object, default: null }, mine: { type: Array, default: null } },
    template: `
        <span class="flex h-28 flex-col justify-end rounded-2xl border border-edge bg-panel px-5 pb-6" :class="rows.length > 4 ? 'gap-1.5' : 'gap-2.5'" aria-hidden="true" :data-cover="shaped ? 'song' : 'plain'">
            <template v-if="shaped">
                <span v-for="row in rows" :key="row.i" class="relative block h-1.5" data-cover-row :data-part="row.key" :data-mine="mine ? (mine.includes(row.key) ? 'yes' : 'no') : null">
                    <span v-for="(d, k) in row.shape" :key="k" class="absolute top-0 h-full rounded-full" data-cover-dash
                        :style="{ insetInlineStart: d[0] / 10 + '%', width: 'max(3px, calc(' + (d[1] - d[0]) / 10 + '% - 3px))', background: row.color, translate: '0 ' + -d[2] * 0.5 + 'px' }"></span>
                </span>
            </template>
            <template v-else>
                <span v-for="row in rows" :key="row.i" class="flex h-1.5 gap-1" :style="{ paddingInlineStart: row.indent + '%', paddingInlineEnd: row.end + '%' }">
                    <span v-for="(grow, k) in row.dashes" :key="k" class="h-full rounded-full" :style="{ flexGrow: grow, background: row.color }"></span>
                </span>
            </template>
        </span>`,
    computed: {
        /** The song's parts as they sing (null: plain dashes). */
        shapes() {
            return coverShape(this.song);
        },
        shaped() {
            return !!this.shapes?.some((p) => p.shape.length);
        },
        rows() {
            const colour = (key, i) => {
                const place = VOICE_KEYS.indexOf(key);
                return paint(PART_COLORS[(place >= 0 ? place : i) % PART_COLORS.length]);
            };
            if (this.shaped) return this.shapes.slice(0, MOST_ROWS).map((p, i) => ({ i, key: p.key, color: colour(p.key, i), shape: p.shape }));
            const keys = this.voices ?? Array.from({ length: this.parts }, (_, i) => VOICE_KEYS[i] ?? null);
            return keys.slice(0, 4).map((key, i) => ({ i, color: colour(key, i), ...coverRow(this.seed, i) }));
        },
    },
};

/** A cover's rows at most: six still fit its height. */
const MOST_ROWS = 6;

/** A project's parts as thin stacked waveforms. */
export const Thumbnail = {
    props: { parts: Array },
    template: `<canvas ref="canvas" class="touch-pan-y block h-14 w-full"></canvas>`,
    setup: () => ({ appearance }),
    watch: {
        // A new theme: drawn again in its colours.
        'appearance.version'() {
            this.draw();
        },
    },
    mounted() {
        this.draw();
    },
    methods: {
        draw() {
            const canvas = this.$refs.canvas;
            const ratio = window.devicePixelRatio || 1;
            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
            canvas.width = width * ratio;
            canvas.height = height * ratio;
            const g = canvas.getContext('2d');
            g.scale(ratio, ratio);
            const parts = this.parts.slice(0, 6);
            const lane = height / Math.max(parts.length, 1);
            parts.forEach((part, row) => {
                const peaks = part.peaks ?? [];
                g.fillStyle = paint(part.color);
                const middle = lane * row + lane / 2;
                for (let x = 0; x < width; x += 3) {
                    const peak = peaks[Math.floor((x / width) * peaks.length)] ?? 0;
                    const bar = Math.max(0.75, Math.sqrt(peak) * lane * 0.45);
                    g.fillRect(x, middle - bar, 2, bar * 2);
                }
            });
        },
    },
};

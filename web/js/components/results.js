// A lesson's results, after Hillel's four mockups (ux-spec 5.8; the maths in js/results.js):
// - StarDiscs: the stars as glass gems (the middle one bigger on the end screen), popping in when new.
// - NoteKeyboard (components/note-keyboard.js): the keyboard round your comfortable note.
// - NoteResult: "Your comfortable note is" G3, big, with Play, what it means and the keyboard.
// - TakeResult: an exercise's result: the word, the line, the stars, Listen back, the target band
//   with your pitch as dots (in the accent inside, grey outside), and the numbers.
// - LessonEnd: the end screen: the word, the stars, the chips, the unit's path, the level, the "how
//   did you hear" chips (once), and the Up next card with the next lesson's own picture.

import { game } from '../skin.js';
import { effect } from '../game/effects.js';
import { heardTime } from '../../engine/clock.js';
import { engine } from '../audio.js';
import { hearNotes } from '../creator-audio.js';
import { midiName } from '../dsp.js';
import { partKeysFor } from '../listening.js';
import { localized, t, tk } from '../i18n.js';
import { HEARD, spanWords, withGuide } from '../results.js';
import { prefs } from '../stores/prefs.js';
import { formatTime } from '../theme.js';
import { Switch } from './controls.js';
import { Icon } from './icon.js';
import { navigate } from '../router.js';
import { LearnVisual } from './learn-visual.js';
import { NoteKeyboard } from './note-keyboard.js';
import { lazyComponent, tallyOn } from '../game/modules.js';

// Game mode's only: loaded with game mode.
const CountUp = lazyComponent('tally', 'CountUp');
const BadgeLine = lazyComponent('badgeNews', 'BadgeLine');

// The serious heading: the percent on pitch, unless a course's own measure names it (its `label`, "{percent}% ringing").
const ON_PITCH = tk('results.onPitch');
// The percent tile's caption: "on pitch", unless a course's own measure names its mix (`label.stat`: "on pitch and joined").
const ON_PITCH_STAT = tk('results.stat.onPitch');

// Stars are game mode's (docs/skins-plan.md): in serious mode they draw nothing, and the screens
// that show them show the measure instead ("82% on pitch").
export const StarDiscs = {
    components: { Icon },
    setup: () => ({ game }),
    props: {
        stars: { type: Number, required: true },
        big: Boolean, // the end screen's: the middle one bigger
        small: Boolean, // a reward row's (the first result's): small, so the way on stays in view
        fresh: Boolean, // earned just now: they pop in, one after another, and glint
    },
    template: `
        <div v-if="game()" class="flex items-center gap-3" role="img" :aria-label="t('course.starsLabel', { count: stars })">
            <span v-for="i in 3" :key="i" class="gem grid place-items-center rounded-full" :class="[size(i), i <= stars ? '' : 'gem-dim', fresh && i <= stars ? 'gem-pop gem-glint' : '']" :style="fresh ? { animationDelay: (i - 1) * 0.3 + 's' } : null">
                <Icon :name="i <= stars ? 'starFilled' : 'star'" :size="big ? (i === 2 ? 40 : 28) : small ? 14 : 20" />
            </span>
        </div>`,
    methods: {
        size(i) {
            if (this.small) return 'size-8';
            if (!this.big) return 'size-11';
            return i === 2 ? 'size-24' : 'size-16 self-end';
        },
    },
};

export const NoteResult = {
    components: { BadgeLine, Icon, NoteKeyboard, StarDiscs },
    props: { home: { type: Number, required: true }, range: { type: Object, required: true }, line: { type: Object, required: true }, stars: Number, xp: Number, fresh: Boolean, wide: Boolean },
    template: `
        <!-- Lesson 1's end in Hillel's design (2026-12-14): the note large with Hear it, how it was measured, the keyboard, the easy
             range with its check, the parts that suit, then hearing it in a chord. The measured and the estimated said apart, in
             plain words (the consultant's UX review, item 3): a range is a guess round the note until a range check. -->
        <!-- Design 2 (2026-12-15): on a wide screen, the note, keys and range on the left; the chord and what's next (#side) on the right. -->
        <div class="grid w-full gap-6 text-start" :class="wide ? 'md:grid-cols-2 md:items-start md:gap-12' : ''" data-note-result>
        <div class="flex min-w-0 flex-col gap-5">
            <!-- One small reward row (the first-15-minutes review, item 20): the stars, the XP and any new badges, so the note and the way on stay in view. -->
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2" data-reward-row>
                <StarDiscs :stars="stars" :fresh="fresh" small />
                <span v-if="xp && game()" class="text-sm font-bold text-muted">{{ t('results.xp', { xp }) }}</span>
                <BadgeLine v-if="game()" />
            </div>
            <div>
                <p class="text-xs font-semibold uppercase tracking-[0.12em] text-accent-strong">{{ t('results.note.eyebrow') }}</p>
                <div class="mt-1 flex items-center gap-4">
                    <p class="t-hero text-accent-strong" translate="no" data-note>{{ midiName(Math.round(home)) }}</p>
                    <button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-full border border-edge bg-panel px-5 font-semibold text-cream" data-disc="play" @click="play"><Icon name="play" :size="14" class="text-accent-strong" />{{ t('results.note.hear') }}</button>
                </div>
                <p class="mt-2 text-[17px] leading-normal text-muted">{{ t('results.note.measured') }}</p>
            </div>
            <NoteKeyboard :home="home" :range="range" class="w-full" />
            <!-- The range, estimated or measured, said apart, with the way to measure it; the parts that may suit under a rule. -->
            <div class="rounded-2xl border border-line bg-panel p-4" data-note-found>
                <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                    <div class="min-w-0" data-found="range" :data-measured="range.guess ? 'no' : 'yes'">
                        <p class="text-sm text-muted">{{ range.guess ? t('results.found.likely') : t('results.found.range') + ' · ' + t('results.found.rangeMeasured') }}</p>
                        <p class="text-lg font-bold text-cream" translate="no">{{ t('results.found.lowHigh', { low: midiName(range.low), high: midiName(range.high) }) }}</p>
                        <p class="text-sm text-muted" data-found="span">{{ range.guess ? t('results.found.firstEstimate') : spanText }}</p>
                    </div>
                    <button type="button" class="btn-secondary shrink-0" data-check-range @click="navigate('/voice?measure=1')">{{ range.guess ? t('results.found.check') : t('results.found.checkAgain') }}</button>
                </div>
                <p class="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm text-muted" data-note-parts><span>{{ range.guess ? t('capture.partsMay') : t('results.note.parts') }}</span><span v-for="name in partNames" :key="name" class="rounded-full bg-accent/15 px-3 py-1 text-[13px] font-semibold text-accent-strong">{{ name }}</span></p>
            </div>
        </div>
        <div class="flex min-w-0 flex-col gap-5">
            <!-- What comes straight after the note (lesson 1: hear it in a chord), then what's next. -->
            <slot name="after-line" />
            <slot name="side" />
        </div>
        </div>`,
    setup: () => ({ midiName, game, navigate }),
    computed: {
        /** The span in piano keys and against an octave (plain words; the consultant's review: no "semitones"). */
        spanText() {
            return spanWords(this.range.high - this.range.low);
        },
        /** The parts that suit: the voice their measured range fits, else the parts round their note (listening.js partKeysFor). */
        partNames() {
            return this.line.voiceKey ? [t(this.line.voiceKey)] : partKeysFor(Math.round(this.home)).map((key) => t(key));
        },
    },
    methods: {
        async play() {
            await hearNotes([{ beat: 0, length: 2, pitch: Math.round(this.home) }], { tempo: 60 });
        },
    },
};

// Listen back to your take, or Hear it together with the partner lines mixed in (the Counterpoint course),
// or With the guide: the guide singing your notes under your take (a lesson's own words, remembered).
const LISTEN = { alone: tk('results.listenBack'), together: tk('results.hearTogether') };
const CHART = { width: 640, height: 150, pad: 10 };

export const TakeResult = {
    components: { Switch, Icon, StarDiscs },
    // result: { stars, percent, word, line: { key, values }, dots, target, cents, hold, take: { samples, sampleRate } }
    // heard: a step that only listens for a voice (`score: "heard"`): "We heard you" and the take to listen to, no measure.
    // togetherFirst: the free course's first unit (onboarding step 4), where Listen back is Hear it together until switched off.
    // brief: the notes say how many were matched already (a lesson step in turns): the measure, and the take to listen to.
    props: { result: { type: Object, required: true }, xp: { type: Number, default: null }, togetherFirst: Boolean, brief: Boolean },
    data: () => ({ playing: false, elapsed: 0 }),
    setup: () => ({ CHART, midiName, formatTime, prefs, game, ON_PITCH, ON_PITCH_STAT }),
    template: `
        <section class="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start md:gap-6" data-take-result :aria-label="t(result.word)" :data-heard="result.heard ? '' : null">
            <!-- The stars always in view at the top: above the word on a phone (a long word never runs under them), beside it wider -->
            <div class="flex flex-col-reverse gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 md:col-span-2">
                <div class="min-w-0">
                    <!-- Serious mode: the measure, not the praise (docs/skins-plan.md). -->
                    <h2 tabindex="-1" class="t-title-lg text-cream outline-none" data-result-heading>{{ game() || result.percent == null ? t(result.word) : t(result.label?.key ?? ON_PITCH, { percent: Math.round(result.percent) }) }}</h2>
                    <p v-if="result.line && !brief" class="mt-1 text-cream">{{ t(result.line.key, result.line.values) }}</p>
                </div>
                <StarDiscs v-if="!result.heard" :stars="result.stars" :fresh="result.stars >= 2" class="shrink-0 self-start" />
            </div>
            <div class="rounded-3xl border border-edge bg-panel p-4 md:p-5" :class="result.heard ? 'md:col-span-2' : ''">
                <div class="flex items-center gap-3">
                    <button v-if="result.take" type="button" class="grid size-11 shrink-0 place-items-center bubble bubble-primary" data-disc="play" :aria-label="playing ? t('studio.stop') : t(listenKey)" @click="listen"><Icon :name="playing ? 'stop' : 'play'" :size="18" /></button>
                    <div class="min-w-0 flex-1">
                        <p class="font-semibold text-cream">{{ t(listenKey) }}</p>
                        <p v-if="result.take" class="text-sm tabular-nums text-muted">{{ formatTime(elapsed) }} / {{ formatTime(duration) }}</p>
                    </div>
                    <span class="text-sm text-muted" translate="no">{{ targetLabel }}</span>
                </div>
                <Switch v-if="canGuide" class="mt-2" :on="guideOn" :label="t('results.withGuide')" :hint="t('results.withGuideHint')" data-with-guide @change="setGuide" />
                <div v-if="!result.heard" class="relative mt-3 overflow-hidden rounded-2xl bg-ink/50">
                    <!-- Up the chart is pitch: Sharp and Flat for one note, Higher and Lower for a tune (onboarding review 2, 13:
                         on-pitch notes of a tune looked sharp or flat). -->
                    <span class="absolute start-2 top-1.5 text-[11px] text-muted" aria-hidden="true">{{ oneNote ? t('results.chartSharp') : t('listening.higher') }}</span>
                    <span class="absolute bottom-1.5 start-2 text-[11px] text-muted" aria-hidden="true">{{ oneNote ? t('results.chartFlat') : t('listening.lower') }}</span>
                    <svg :viewBox="'0 0 ' + CHART.width + ' ' + CHART.height" class="block h-auto w-full" role="img" :aria-label="t('results.chartLabel', { percent: result.percent })">
                        <g v-for="(band, i) in bands" :key="'b' + i">
                            <!-- The on-pitch band: filled firmly enough to show in the light themes too (onboarding review 2, 13). -->
                            <rect :x="band.x" :y="band.y" :width="band.w" :height="band.h" class="fill-accent/25" />
                            <line :x1="band.x" :x2="band.x + band.w" :y1="band.y" :y2="band.y" class="stroke-accent" stroke-width="1" stroke-dasharray="4 3" />
                            <line :x1="band.x" :x2="band.x + band.w" :y1="band.y + band.h" :y2="band.y + band.h" class="stroke-accent" stroke-width="1" stroke-dasharray="4 3" />
                        </g>
                        <rect v-for="(dot, i) in points" :key="i" :x="dot.x - 3.5" :y="dot.y - 3" width="7" height="6" rx="3" :class="dot.in ? 'fill-accent' : 'fill-muted/60'" />
                    </svg>
                </div>
                <p v-if="!result.heard" data-ui="facts" class="mt-2 flex justify-between gap-3 text-xs text-muted" aria-hidden="true"><span>{{ t('results.chartStart') }}</span><span>{{ t('results.chartLegend') }}</span><span>{{ t('results.chartEnd') }}</span></p>
            </div>
            <div v-if="!result.heard" class="space-y-4">
                <!-- One panel (design rules), each figure on one line -->
                <dl v-if="!brief || (xp && game())" class="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-2xl border border-edge bg-panel rtl:divide-x-reverse" data-ui="result-stats">
                    <div class="min-w-0 p-3" data-stat-percent><dt class="sr-only">{{ t(result.label?.stat ?? ON_PITCH_STAT) }}</dt><dd><span class="block text-xl font-bold tabular-nums text-cream sm:whitespace-nowrap sm:text-2xl">{{ t('results.stat.percent', { percent: result.percent }) }}</span><span class="block break-words t-hint">{{ t(result.label?.stat ?? ON_PITCH_STAT) }}</span></dd></div>
                    <div v-if="result.hold && result.target.length === 1" class="min-w-0 p-3"><dt class="sr-only">{{ t('results.stat.hold') }}</dt><dd><span class="block text-xl font-bold tabular-nums text-cream sm:whitespace-nowrap sm:text-2xl">{{ t('results.stat.seconds', { seconds: result.hold }) }}</span><span class="block break-words t-hint">{{ t('results.stat.hold') }}</span></dd></div>
                    <div v-else-if="result.lit !== undefined && result.target.length > 1" class="min-w-0 p-3"><dt class="sr-only">{{ t('results.stat.lit') }}</dt><dd><span class="block text-xl font-bold tabular-nums text-cream sm:whitespace-nowrap sm:text-2xl">{{ t('results.stat.litOf', { lit: result.lit, count: result.target.length }) }}</span><span class="block break-words t-hint">{{ t('results.stat.lit') }}</span></dd></div>
                    <div v-if="xp && game()" class="min-w-0 p-3"><dt class="sr-only">{{ t('results.stat.xpEarned') }}</dt><dd><span class="block text-xl font-bold tabular-nums text-cream sm:whitespace-nowrap sm:text-2xl">{{ t('results.stat.plus', { xp }) }}</span><span class="block break-words t-hint">{{ t('results.stat.xpEarned') }}</span></dd></div>
                </dl>
                <p v-if="nextGoal" class="text-sm text-muted">{{ t('results.nextGoal', { seconds: nextGoal }) }}</p>
            </div>
        </section>`,
    computed: {
        span() {
            // The turn only, a little room either side (the guide before it isn't drawn).
            const end = Math.max(...this.result.target.map((n) => n.end), ...this.result.dots.map((d) => d.t)) + 0.2;
            const start = Math.min(this.result.target[0].start, ...this.result.dots.map((d) => d.t)) - 0.2;
            return { start, end: Math.max(end, start + 1) };
        },
        pitches() {
            const notes = this.result.target.map((n) => n.pitch);
            // The notes with two semitones' room either side, at least a fifth tall (a scoop from further sits at the edge).
            const lo = Math.min(...notes) - 2;
            return { lo, hi: Math.max(Math.max(...notes) + 2, lo + 7) };
        },
        duration() {
            return this.result.take ? this.result.take.samples.length / this.result.take.sampleRate - this.from : 0;
        },
        /** Where in the take they begin to sing, if it's heard from there (seconds). */
        from: (vm) => vm.result.from ?? 0,
        /** With the guide is offered on a take of the lesson's own notes (not one already mixed with partner lines). */
        canGuide: (vm) => !!vm.result.take && !vm.result.together && (vm.result.target?.length ?? 0) > 0,
        /** Your take alone, or with the partner lines mixed in (the Counterpoint course's Hear it together). */
        listenKey: (vm) => (vm.result.together || vm.guideOn ? LISTEN.together : LISTEN.alone),
        /** With the guide: as switched (kept on the device), else on at first in the free course's first unit. */
        guideOn: (vm) => vm.canGuide && (prefs.hearWithGuide ?? vm.togetherFirst),
        /** A held note's next goal: two seconds longer than this hold ("Next goal: hold it for 6 seconds."). */
        nextGoal() {
            return this.result.hold && this.result.target.length === 1 ? Math.floor(this.result.hold) + 2 : null;
        },
        targetLabel() {
            const names = [...new Set(this.result.target.map((n) => midiName(n.pitch)))];
            return names.length === 1 ? t('results.target', { note: names[0] }) : '';
        },
        oneNote() {
            return new Set(this.result.target.map((n) => n.pitch)).size === 1;
        },
        bands() {
            const half = (this.result.cents ?? 50) / 100;
            return this.result.target.map((n) => {
                const top = this.y(n.pitch + half);
                return { x: this.x(n.start), w: this.x(n.end) - this.x(n.start), y: top, h: this.y(n.pitch - half) - top };
            });
        },
        points() {
            return this.result.dots.map((d) => ({ x: this.x(d.t), y: this.y(d.midi), in: d.in }));
        },
    },
    watch: {
        result() {
            this.mixed = null; // a new take: With the guide mixes it afresh
        },
    },
    unmounted() {
        this.source?.stop();
        cancelAnimationFrame(this.frame);
    },
    methods: {
        x(seconds) {
            const { start, end } = this.span;
            return CHART.pad + ((seconds - start) / (end - start)) * (CHART.width - CHART.pad * 2);
        },
        y(midi) {
            const { lo, hi } = this.pitches;
            const clamped = Math.max(lo, Math.min(hi, midi));
            return CHART.pad + (1 - (clamped - lo) / (hi - lo)) * (CHART.height - CHART.pad * 2);
        },
        /** With the guide on or off; a take playing stops, so the next Listen back plays the new choice. */
        setGuide(on) {
            prefs.hearWithGuide = on;
            this.source?.stop();
        },
        /** Your take, as it was recorded, or with the guide under it (on the audio clock, like every sound). */
        listen() {
            if (this.playing) {
                this.source?.stop();
                return;
            }
            if (this.guideOn && !this.mixed) this.mixed = withGuide(this.result.take, this.result.target);
            const { samples, sampleRate } = this.guideOn ? this.mixed : this.result.take;
            const source = engine.ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            source.connect(engine.playBus);
            source.onended = () => {
                this.playing = false;
                this.source = null;
                cancelAnimationFrame(this.frame);
                this.elapsed = 0;
            };
            const at = engine.ctx.currentTime + 0.03;
            source.start(at, this.from);
            this.source = source;
            this.playing = true;
            // The time shown follows the audio clock (it schedules nothing).
            const tick = () => {
                this.elapsed = Math.min(this.duration, Math.max(0, heardTime(engine.ctx) - at));
                if (this.playing) this.frame = requestAnimationFrame(tick);
            };
            tick();
        },
    },
};

const PATH_WORDS = { done: tk('results.path.done'), now: tk('results.path.now'), next: tk('results.path.next'), later: tk('results.path.later') };

export const LessonEnd = {
    components: { BadgeLine, Icon, LearnVisual, StarDiscs, CountUp },
    // done: finishLesson's outcome and more ({ stars, xp, level, levelledUp, word, line, fresh, streak, place, total, sharpened });
    // path: results.js unitPath; next: { lesson, minutes, visual, line } or null; course: a finished course's next one to take ({ entry, started }), or null; askHeard: the chips, once.
    props: { done: { type: Object, required: true }, path: { type: Array, required: true }, next: { type: Object, default: null }, course: { type: Object, default: null }, askHeard: Boolean },
    emits: ['next', 'course', 'replay', 'heard', 'skipHeard'],
    setup: () => ({ localized, HEARD, PATH_WORDS, game, ON_PITCH, effect }),
    template: `
        <!-- One centred panel (Hillel, 2026-10-31: "this screen isn't laid out well"): the result and what's next in the same frame, a line between. -->
        <section class="mx-auto grid w-full max-w-4xl gap-8 rounded-stage border border-edge bg-panel p-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-center md:gap-10 md:p-8" data-lesson-end data-ui="stage">
            <div class="flex min-w-0 flex-col gap-6">
                <div class="flex flex-col items-center gap-4 text-center md:items-start md:text-start">
                    <StarDiscs ref="stars" :stars="done.stars" big :fresh="done.fresh" />
                    <!-- Serious mode (docs/skins-plan.md): the measure, not the stars, the praise or the XP. -->
                    <h1 ref="heading" tabindex="-1" class="t-title-lg text-cream outline-none">{{ game() ? t(done.word) : done.percent != null ? t(done.label?.key ?? ON_PITCH, { percent: Math.round(done.percent) }) : t('results.lessonDone') }}</h1>
                    <p v-if="game()" class="text-cream">{{ t(done.line) }}</p>
                    <ul class="flex flex-wrap justify-center gap-2 md:justify-start">
                        <!-- Game mode's stage clear (docs/game-elements-plan.md): the XP counts up to the real number -->
                        <li v-if="game() && tally" class="chip font-semibold text-cream" data-end-xp><CountUp :to="done.xp || 0" v-slot="{ n }">{{ done.xp ? t('results.xp', { xp: n }) : t('course.done.capped') }}</CountUp></li>
                        <li v-else-if="game()" class="chip font-semibold text-cream" data-end-xp>{{ done.xp ? t('results.xp', { xp: done.xp }) : t('course.done.capped') }}</li>
                        <!-- Game feel slice 2: on the day's first lesson end the streak chip is Streak!, popping in once, in the row with the others -->
                        <li v-if="done.streak >= 2 && game() && done.streakNew && effect('popups')" class="chip ge-streak-chip font-bold" data-end-streak data-game-popup="streak">{{ t('game.popup.streak', { count: done.streak }) }}</li>
                        <li v-else-if="done.streak >= 2 && game()" class="chip font-semibold text-part-ink-1" data-end-streak>{{ t('results.streak', { count: done.streak }) }}</li>
                        <li class="chip text-muted" data-end-place>{{ tally && Number.isFinite(done.unit) ? t('game.tally.clear', { unit: done.unit, lesson: done.place }) : t('results.lessonOf', { place: done.place, total: done.total }) }}</li>
                    </ul>
                    <BadgeLine v-if="game()" />
                    <p v-if="done.levelledUp && game()" class="rounded-full bg-raised px-4 py-2 font-semibold text-cream" data-level-up>{{ t('course.done.level', { level: done.level.level, name: t(done.level.name) }) }}</p>
                    <!-- A way back (docs/coming-back-plan.md, Now 1): lesson 1's line for tomorrow and its calendar link, under the result. -->
                    <div v-if="$slots.tomorrow" class="w-full" data-end-tomorrow><slot name="tomorrow" /></div>
                </div>
                <ol class="flex items-start" :aria-label="t('results.pathLabel')">
                    <li v-for="(stop, i) in path" :key="stop.id" class="relative flex flex-1 flex-col items-center gap-2 text-center" :data-state="stop.state">
                        <!-- The line from the lesson before: under every node (each node sits above all lines). -->
                        <span v-if="i > 0" class="absolute end-1/2 top-[1.375rem] h-0.5 w-full -translate-y-1/2" :class="stop.state === 'done' || stop.state === 'now' ? 'bg-accent' : 'bg-line'" aria-hidden="true"></span>
                        <span class="relative z-[1] grid h-11 place-items-center">
                            <span class="grid place-items-center rounded-full" :class="node(stop.state)" :data-node="{ now: 'now', done: 'done', next: 'next' }[stop.state] ?? 'locked'">
                                <Icon v-if="stop.state === 'done' || stop.state === 'now'" name="check" :size="stop.state === 'now' ? 22 : 16" />
                            </span>
                        </span>
                        <!-- A phone names only this lesson and the next (five names ran together); the others are read out, not shown. -->
                        <span class="text-xs leading-tight" :class="[stop.state === 'later' ? 'text-muted/70' : stop.state === 'now' ? 'font-bold text-cream' : 'text-muted', stop.state === 'now' || stop.state === 'next' ? '' : 'max-sm:sr-only']" translate="no">{{ localized(stop.title) }}</span>
                        <span class="sr-only">{{ t(PATH_WORDS[stop.state]) }}</span>
                    </li>
                </ol>
                <div v-if="game()" data-end-level>
                    <div class="flex justify-between text-sm"><span class="text-muted">{{ t('results.level', { level: done.level.level, name: t(done.level.name) }) }}</span><span class="font-semibold text-cream">{{ t('results.levelXp', { into: done.level.into, needed: done.level.needed }) }}</span></div>
                    <div class="mt-2 h-3 overflow-hidden rounded-full bg-raised" data-level-bar role="progressbar" :aria-valuenow="done.level.into" aria-valuemin="0" :aria-valuemax="done.level.needed" :aria-label="t('results.levelLabel')">
                        <div class="h-full rounded-full bg-accent" :style="{ width: Math.max(4, (done.level.into / done.level.needed) * 100) + '%' }"></div>
                    </div>
                </div>
                <div v-if="askHeard" class="space-y-3 border-t border-line pt-5 text-center md:text-start">
                    <p class="text-sm text-muted">{{ t('results.heard') }}</p>
                    <div class="flex flex-wrap justify-center gap-2 md:justify-start">
                        <button v-for="(label, value) in HEARD" :key="value" type="button" class="chip tap-44 hover:text-cream" @click="$emit('heard', value)">{{ t(label) }}</button>
                        <button type="button" class="chip tap-44 text-muted hover:text-cream" @click="$emit('skipHeard')">{{ t('course.heard.skip') }}</button>
                    </div>
                </div>
            </div>
            <aside class="border-t border-line pt-6 md:border-s md:border-t-0 md:ps-10 md:pt-0" :aria-label="t('results.upNext')" data-end-next>
                <template v-if="next">
                    <!-- The picture waits for a wider screen: on a phone it pushed Next lesson below the fold. -->
                    <div v-if="next.visual" class="pb-3 max-sm:hidden"><LearnVisual :type="next.visual" held class="mx-auto max-w-[16rem]" /></div>
                    <div class="space-y-3">
                        <p class="t-section">{{ next.number ? t('results.upNextLesson', { number: next.number, minutes: next.minutes }) : t('results.upNextMinutes', { minutes: next.minutes }) }}</p>
                        <h2 class="text-xl font-semibold text-cream" translate="no">{{ localized(next.lesson.title) }}</h2>
                        <p v-if="next.line" class="text-muted" translate="no">{{ localized(next.line) }}</p>
                        <button type="button" class="btn-primary btn-lg w-full" @click="$emit('next')">{{ t('course.next') }}</button>
                        <!-- A unit's challenge done (unit-song.js): its song, quiet, under the next unit's first lesson. -->
                        <div v-if="$slots.song" data-unit-song-slot><slot name="song" /></div>
                        <button type="button" class="btn-ghost w-full" @click="$emit('replay')">{{ done.stars < 3 && game() ? t('results.playAgainStars') : t('course.replay') }}</button>
                    </div>
                </template>
                <div v-else class="space-y-3">
                    <!-- A whole course sung: the next one to take in its category (js/courses.js nextInGroup), on along its path. -->
                    <template v-if="course">
                        <p class="t-section">{{ t('results.upNext') }}</p>
                        <h2 class="text-xl font-semibold text-cream" translate="no">{{ localized(course.entry.title) }}</h2>
                        <p class="text-muted" translate="no">{{ localized(course.entry.line) }}</p>
                        <button type="button" class="btn-primary btn-lg w-full" :data-end-course="course.entry.id" @click="$emit('course')">{{ course.started ? t('courses.continue') : t('courses.start') }}</button>
                    </template>
                    <p v-else class="text-cream">{{ done.sharpened ? t('sharpen.done') : t('results.unitDone') }}</p>
                    <button type="button" class="w-full" :class="course ? 'btn-ghost' : 'btn-primary btn-lg'" data-end-back @click="$emit('next')">{{ t('course.backToCourse') }}</button>
                    <!-- The unit's song (unit-song.js): a quiet second way, never instead of Back to the course. -->
                    <div v-if="$slots.song" data-unit-song-slot><slot name="song" /></div>
                    <button type="button" class="btn-ghost w-full" @click="$emit('replay')">{{ done.stars < 3 && game() ? t('results.playAgainStars') : t('course.replay') }}</button>
                    <!-- A unit or course finished: the lesson's view puts its one quiet Share here (docs/design-rules.md, Sharing in lessons). -->
                    <div v-if="$slots.share" class="flex justify-center pt-1" data-unit-share><slot name="share" /></div>
                </div>
            </aside>
        </section>`,
    computed: {
        /** Game mode's stage clear (Celebrations on): the same pieces, counted and dropped in. */
        tally: () => tallyOn(),
    },
    methods: {
        /** A stop on the lesson path: game mode's gems; serious mode's bubbles (docs/bubble-circles-plan.md), as Home's and the map's. */
        node(state) {
            if (game()) {
                if (state === 'now') return 'gem size-11';
                if (state === 'done') return 'gem size-8';
                if (state === 'next') return 'size-8 border-2 border-cream bg-ink';
                return 'size-8 border-2 border-line bg-ink';
            }
            if (state === 'now') return 'bubble bubble-now size-11';
            if (state === 'done') return 'bubble bubble-sm size-8';
            if (state === 'next') return 'bubble bubble-sm bubble-clear bubble-challenge size-8';
            return 'bubble bubble-sm bubble-clear size-8';
        },
        focus() {
            this.$refs.heading?.focus({ preventScroll: true });
        },
        starsEl() {
            const el = this.$refs.stars?.$el;
            return el?.nodeType === 1 ? el : null; // hidden in serious mode: no element to anchor on
        },
    },
};

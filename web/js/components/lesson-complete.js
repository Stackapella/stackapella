// The lesson complete screen (Hillel's design, 2026-12-07; docs/design-rules.md, "A lesson's end"): what's done on the
// left (a ticked chip naming it, the headline, a sentence, the unit's lessons as a ticked list with Sing again on this
// one's row), and what's next on the right, tinted with the accent (its name, its line, its picture, the one primary, then
// Back to the course and Share). With stars and badges on (js/stores/appearance.js; docs/one-look-ux.md, section 4) the stars sit
// at the chip's row, the praise word opens the sentence, the XP is on this lesson's own row, and a new badge has one line. On a phone Up next comes straight after the headline, so the primary needs no scroll.
//
// It says which thing is complete (js/results.js endCase): the lesson, its unit or the whole course. LessonEnd
// (components/results.js) is the screen before it, still the beginner course's first unit's (js/results.js newEnd).

import { rewards } from '../stores/appearance.js';
import { RewardLine } from './new-here.js';
import { localized, t, tk } from '../i18n.js';
import { HEARD } from '../results.js';
import { learning } from '../stores/learning.js';
import { Icon } from './icon.js';
import { Eyebrow } from './lesson-ui.js';
import { LearnVisual } from './learn-visual.js';
import { StarDiscs } from './results.js';


const PATH_WORDS = { done: tk('results.path.done'), now: tk('results.path.now'), next: tk('results.path.next'), later: tk('results.path.later') };
const ON_PITCH = tk('results.onPitch');
const FINISHED = tk('results.finished');
const PART_SUM = tk('results.partSum');
const SONG_SUM = tk('results.songSum');
const COURSE_SUM = tk('results.courseSum');
const LEFT = tk('results.left');
const UNIT_ALL = tk('results.unitAll');
const UNIT_SUM = tk('results.unitSum');
// The Learn steps' pictures (learn-visual.js) that read as a picture held still in Up next; the rest are left out.
const ART = ['breath', 'phrase', 'drone', 'vibrato', 'dynamics'];
const picture = (lessons) => lessons.flatMap((l) => l.steps ?? []).find((s) => ART.includes(s.visual))?.visual ?? null;
const LONG = 6; // more lessons than this in a unit (a song course's part has up to 27): this one and those round it
const SHOWN = 5;
const GAP = '\u0000'; // where a name goes in a sentence, so the name alone is set brighter

export const LessonComplete = {
    components: { RewardLine, Eyebrow, Icon, LearnVisual, StarDiscs },
    // done, path, next, course and askHeard as LessonEnd's; end: what's complete (js/results.js endCase).
    props: { done: { type: Object, required: true }, end: { type: Object, required: true }, path: { type: Array, required: true }, next: { type: Object, default: null }, course: { type: Object, default: null }, askHeard: Boolean },
    emits: ['next', 'course', 'back', 'replay', 'heard', 'skipHeard'],
    setup: () => ({ localized, HEARD, PATH_WORDS, rewards }),
    template: `
        <section data-lesson-end data-lesson-complete :data-end-case="end.kind">
            <div data-lc-head>
                <div data-song-top>
                    <p id="lc-chip" data-lc-chip><span data-lc-tick aria-hidden="true"><Icon name="check" :size="12" /></span><span data-end-place>{{ chip }}</span></p>
                    <StarDiscs v-if="rewards() && done.stars > 0" ref="stars" :stars="done.stars" end :fresh="done.fresh" data-lc-stars />
                </div>
                <!-- In the red over the headline, as a unit's end has its own words there: which lesson this was. -->
                <p v-if="end.kind === 'lesson' && sungNow" data-lc-lead translate="no">{{ localized(sungNow.title) }}</p>
                <h1 ref="heading" tabindex="-1" class="text-cream outline-none" aria-describedby="lc-chip lc-line"><template v-if="headline[1]"><span data-lc-lead>{{ headline[0] }}</span><span class="block" translate="no">{{ headline[1] }}{{ headline[2] }}</span></template><template v-else>{{ headline[0] }}</template></h1>
                <p id="lc-line" data-lc-line>{{ praise }}{{ sentence[0] }}<strong v-if="sentence[1]" translate="no">{{ sentence[1] }}</strong>{{ sentence[2] }}</p>
                <RewardLine />
                <div v-if="$slots.tomorrow" class="w-full" data-end-tomorrow><slot name="tomorrow" /></div>
            </div>
            <aside :aria-label="ahead.title ? t('results.upNext') : t('course.backToCourse')" data-end-next>
                <div data-lc-ahead>
                    <Eyebrow v-if="ahead.eyebrow" tone="muted" data-lc-eyebrow>{{ ahead.eyebrow }}</Eyebrow>
                    <h2 v-if="ahead.title" class="text-cream" translate="no">{{ ahead.title }}</h2>
                    <p v-if="ahead.line" data-lc-about :translate="ahead.title ? 'no' : null">{{ ahead.line }}</p>
                </div>
                <!-- What's next has a picture of the country in the morning, and nothing on it: the plane and its rings are the game's (Hillel, 2026-12-25). -->
                <div v-if="ahead.title && !$slots.song" data-lc-art aria-hidden="true"></div>
                <div data-lc-go>
                    <button type="button" class="btn-primary btn-lg w-full" :data-end-course="!next && course ? course.entry.id : null" :data-end-back="!next && !course ? '' : null" @click="$emit(!next && course ? 'course' : 'next')">{{ ahead.button }} <Icon v-if="next || course" name="arrow" :size="18" class="rtl:-scale-x-100" /></button>
                    <div v-if="next || course || $slots.share" data-lc-ways>
                        <button v-if="next || course" type="button" class="btn-secondary" data-end-back @click="$emit(next ? 'back' : 'next')">{{ t('course.backToCourse') }}</button>
                        <slot name="share" />
                    </div>
                    <!-- The unit's song, the song offer or the week's song: one quiet offer under the way on, never instead of it. -->
                    <div v-if="$slots.song" data-unit-song-slot><slot name="song" /></div>
                </div>
            </aside>
            <div data-lc-list>
                <!-- A whole course finished: these are its last unit's. -->
                <Eyebrow v-if="end.kind === 'course' && end.units > 1" tone="muted" translate="no" data-lc-unit>{{ localized(end.unitTitle) }}</Eyebrow>
                <ol :aria-label="t('results.pathLabel')">
                    <li v-for="stop in rows" :key="stop.id" :data-state="stop.state">
                        <span data-lc-dot aria-hidden="true"><Icon v-if="stop.state === 'done' || stop.state === 'now'" name="check" :size="14" /></span>
                        <span class="min-w-0 flex-1">
                            <span data-lc-name translate="no">{{ localized(stop.title) }}</span><span class="sr-only">, {{ t(PATH_WORDS[stop.state]) }}</span>
                            <span v-if="stop.state === 'now' && rowMeasure" class="block" data-lc-measure>{{ rowMeasure }}</span>
                        </span>
                        <button v-if="stop.state === 'now'" type="button" class="tap-44" data-end-replay @click="$emit('replay')"><Icon name="again" :size="14" /> {{ t('results.singAgain') }}</button>
                    </li>
                </ol>
                <p v-if="rows.length < path.length" class="text-sm text-muted" data-lc-count>{{ t('results.sungOf', { done: sungCount, total: path.length }) }}</p>
                <div v-if="askHeard" class="space-y-3">
                    <p class="text-sm text-muted">{{ t('results.heard') }}</p>
                    <div class="flex flex-wrap gap-2">
                        <button v-for="(label, value) in HEARD" :key="value" type="button" class="chip tap-44 hover:text-cream" @click="$emit('heard', value)">{{ t(label) }}</button>
                        <button type="button" class="chip tap-44 text-muted hover:text-cream" @click="$emit('skipHeard')">{{ t('course.heard.skip') }}</button>
                    </div>
                </div>
            </div>
        </section>`,
    computed: {
        /** What's complete, the biggest thing that is: the course, the unit (a song course's part), or this lesson of it. */
        chip() {
            const { kind, song } = this.end;
            if (kind === 'course') return t('results.courseComplete');
            if (kind === 'unit' && song) return t('results.partComplete');
            if (kind === 'unit') return t('results.unitComplete');
            return t('results.lessonOf', { place: this.done.place, total: this.done.total });
        },
        /** This lesson's measure ("82% on pitch", or its course's own name for it); null when nothing was scored. */
        measure() {
            return this.done.percent == null ? null : t(this.done.label?.key ?? ON_PITCH, { percent: Math.round(this.done.percent) });
        },
        /** [words, a name on its own line, what follows it]: the measure mid-unit, and what they finished at a unit's or a course's end (the measure is on the row then). */
        headline() {
            const { kind } = this.end;
            if (kind === 'course') return this.around(FINISHED, 'name', this.end.courseTitle);
            if (kind === 'unit') return this.around(FINISHED, 'name', this.end.unitTitle);
            return [this.measure ?? t('results.nicelyDone')];
        },
        /** This lesson's row: its measure at a unit's or a course's end (mid-unit it's the headline), then the XP and a new level. */
        rowMeasure() {
            const { xp, levelledUp, level } = this.done;
            const earned = rewards() ? [xp ? t('results.xp', { xp }) : null, levelledUp ? t('results.level', { level: level.level }) : null] : [];
            return [this.end.kind === 'lesson' ? null : this.measure, ...earned].filter(Boolean).join(' · ');
        },
        /** "Great! ": the sentence's first word, mid-unit only (at a unit's or a course's end "You finished" is the praise). */
        praise: (vm) => (rewards() && vm.end.kind === 'lesson' && vm.done.stars > 0 ? `${t(vm.done.word)} ` : ''),
        /** [before, the name set brighter, after]: what's done and what's left, counted, never a claim about the voice. */
        sentence() {
            const { kind, song, left } = this.end;
            const whole = kind === 'course' ? t(song ? SONG_SUM : COURSE_SUM, { lessons: this.end.lessons, units: this.end.units }) : '';
            if (whole) return [whole, '', ''];
            if (kind === 'unit' && song) return this.around(PART_SUM, 'song', this.end.courseTitle, { units: this.end.units });
            if (kind === 'unit') return this.around(UNIT_SUM, 'course', this.end.courseTitle, { number: this.end.unitNumber, units: this.end.units });
            if (!left) return this.around(UNIT_ALL, 'unit', this.end.unitTitle);
            return this.around(LEFT, 'unit', this.end.unitTitle, { count: left });
        },
        /** The lessons shown: all of them, or in a long unit this one with two either side. */
        rows() {
            if (this.path.length <= LONG) return this.path;
            const from = Math.max(0, Math.min(this.path.findIndex((stop) => stop.state === 'now') - 2, this.path.length - SHOWN));
            return this.path.slice(from, from + SHOWN);
        },
        /** This lesson's own stop on the unit's path. */
        sungNow: (vm) => vm.path.find((stop) => stop.state === 'now') ?? null,
        sungCount: (vm) => vm.path.filter((stop) => stop.state === 'done' || stop.state === 'now').length,
        /** The right panel: the next lesson, the next unit, the next course, or nothing more to open here. */
        ahead() {
            const { next, course, end } = this;
            if (next && end.nextUnit) {
                return {
                    eyebrow: end.song ? t('results.upNext') : t('results.upNextUnit', { number: end.nextUnit.number }),
                    title: localized(end.nextUnit.title),
                    line: t('results.firstLesson', { title: localized(next.lesson.title), minutes: next.minutes }),
                    visual: picture([next.lesson]),
                    button: end.song ? t('course.next') : t('results.startUnit'),
                };
            }
            if (next) return { eyebrow: next.number ? t('results.upNextLesson', { number: next.number, minutes: next.minutes }) : t('results.upNextMinutes', { minutes: next.minutes }), title: localized(next.lesson.title), line: next.line ? localized(next.line) : '', visual: picture([next.lesson]), button: t('course.next') };
            if (course) return { eyebrow: t('results.upNext'), title: localized(course.entry.title), line: localized(course.entry.line), visual: picture(learning.courses[course.entry.id]?.units.flatMap((u) => u.lessons) ?? []), button: course.started ? t('results.continueCourse') : t('results.startCourse') };
            return { line: this.done.sharpened ? t('sharpen.done') : end.kind === 'course' ? t('results.courseOver') : t('results.unitDone'), button: t('course.backToCourse') };
        },
    },
    methods: {
        around(key, name, title, values = {}) {
            const [before, after = ''] = t(key, { ...values, [name]: GAP }).split(GAP);
            return [before, localized(title), after];
        },
        focus() {
            this.$refs.heading?.focus({ preventScroll: true });
        },
        starsEl() {
            const el = this.$refs.stars?.$el;
            return el?.nodeType === 1 ? el : null; // none with stars off: no element to anchor on
        },
    },
};

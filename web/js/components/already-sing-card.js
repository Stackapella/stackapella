// "I already sing" (docs/feature-ideas.md item 3; js/already-sing.js): the one-minute check, on Home's own first sheet, in the
// place of the four voices and Start, never on a screen of its own (2026-12-26). The address /learn/already is Home with it
// open, so Back closes it. Their note (VoiceCapture's note mode, as lesson 1 finds it: the lessons' comfortable note, and day
// one's note for the first week's chord again), then 3 Match a note items and 1 Sing it back pattern from the singing test's
// turns. No score is shown, ever: a pass says "You can already match notes. Starting you at unit 3." (or offers the part a
// part page brought them for), anything else says "Let's start at the start" and opens lesson 1. Every step is announced
// (the live region) and keyboard-only works throughout.
import { VoiceCapture } from './voice-capture.js';
import { Icon } from './icon.js';
import { VoiceLanes } from './painted.js';
import { learning, loadLearning, placeCourse, setHome, startCourse } from '../stores/learning.js';
import { goBack, navigate } from '../router.js';
import { count } from '../usage.js';
import { t } from '../i18n.js';
import { engine } from '../audio.js';
import { mockWanted } from '../api-mode.js';
import { anchorFor } from '../singing-test/items.js';
import { createRun } from '../singing-test/run.js';
import { cancelTurn, turn } from '../singing-test/play.js';
import { anchorHistory } from '../singing-test/store.js';
import { keepDayOne } from '../day-one-note.js';
import { arrivalPart, checkItems, passed, START_UNIT, taken } from '../already-sing.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // the screen's pace between items, never audio

export const AlreadySingCard = {
    components: { Icon, VoiceCapture, VoiceLanes },
    setup: () => ({ START_UNIT, goBack }),
    data: () => ({ step: 'start', phase: null, at: 0, items: [], said: '', leaving: false, part: arrivalPart(), result: null }),
    template: `
        <section class="relative" aria-labelledby="lead-title" data-lead data-ias ref="card">
            <h1 id="lead-title" class="t-title-lg max-w-md text-cream" data-ias-title><span>{{ t('ias.title') }}</span></h1>
            <p class="sr-only" role="status" aria-live="polite" data-ias-said>{{ said }}</p>
            <!-- What it is: the welcome's own sheet, its picture, words and two buttons where they were, so nothing moves under the finger. -->
            <div v-if="step === 'start'" class="contents" data-lead-sheet data-ias-start>
                <VoiceLanes class="mt-5 space-y-2" />
                <p class="t-lead mt-4">{{ t('ias.lead') }}</p>
                <button type="button" class="btn-primary btn-lg mt-5 w-full sm:w-auto" data-ias-begin @click="begin">{{ t('ias.begin') }}</button>
                <p class="mt-2"><button type="button" class="link-quiet tap-44 text-sm" data-ias-back @click="goBack('/')">{{ t('common.back') }}</button></p>
                <p class="t-hint mt-3">{{ t('ias.quiet') }}</p>
            </div>
            <div v-else data-lead-sheet data-ias-sheet>
                <!-- Their note, as lesson 1 finds it. -->
                <div v-if="step === 'note'" data-ias-step data-ias-note>
                    <h2 tabindex="-1" ref="heading">{{ t('ias.note') }}</h2>
                    <VoiceCapture mode="note" asked plain color="var(--color-accent)" class="w-full" @found="noteFound" />
                </div>
                <!-- The items: listen, then your turn; a neutral tick after each, never a score. -->
                <div v-else-if="step === 'items'" data-ias-step data-ias-items :data-phase="phase">
                    <p class="t-counter" data-ias-item>{{ t('ias.item', { n: at + 1, total: items.length }) }}</p>
                    <span data-ias-disc aria-hidden="true"><Icon :name="phase === 'sing' ? 'mic' : phase === 'heard' ? 'check' : 'note'" :size="44" /></span>
                    <h2 tabindex="-1" ref="heading">{{ caption }}</h2>
                </div>
                <!-- Passed: unit 3, or the part a part page brought them for. -->
                <div v-else-if="step === 'pass'" data-ias-step data-ias-pass>
                    <span data-ias-disc data-done aria-hidden="true"><Icon name="check" :size="44" /></span>
                    <h2 tabindex="-1" ref="heading">{{ t('ias.pass') }}</h2>
                    <button v-if="part" type="button" class="btn-primary btn-lg" data-ias-part @click="openPart">{{ t('ias.part') }}</button>
                    <button type="button" :class="part ? 'btn-secondary' : 'btn-primary btn-lg'" data-ias-unit @click="openUnit">{{ t('ias.startUnit', { number: START_UNIT }) }}</button>
                </div>
                <!-- Anything else: lesson 1, with no result shown. -->
                <div v-else data-ias-step data-ias-fail>
                    <h2 tabindex="-1" ref="heading">{{ t('ias.fail') }}</h2>
                    <button type="button" class="btn-primary btn-lg" data-ias-lesson-one @click="openLessonOne">{{ t('ias.lessonOne') }}</button>
                </div>
                <p><button type="button" class="link-quiet tap-44 text-sm" data-ias-leave @click="goBack('/')">{{ t('common.back') }}</button></p>
            </div>
        </section>`,
    computed: {
        current: (vm) => vm.items[vm.at] ?? null,
        caption() {
            if (this.phase === 'sing') return t('ias.sing');
            if (this.phase === 'again') return t('ias.again');
            if (this.phase === 'heard') return t('ias.heard');
            return this.current?.event === 'back' ? t('ias.listenBack') : t('ias.listen');
        },
    },
    created() {
        loadLearning();
    },
    mounted() {
        // With a choir or a part to learn over it, the sheet's buttons were under a phone's fold: it's brought up whole.
        const { top, bottom } = this.$refs.card.getBoundingClientRect();
        if (bottom > window.innerHeight) window.scrollBy(0, Math.min(bottom - window.innerHeight + 12, top - 12));
    },
    beforeUnmount() {
        this.leaving = true;
        cancelTurn();
    },
    methods: {
        say(words) {
            this.said = '';
            this.$nextTick(() => (this.said = words));
        },
        /** The step's own words take the focus: what was pressed is gone, and Tab goes on from here. */
        toHeading() {
            this.$nextTick(() => this.$refs.heading?.focus({ preventScroll: true }));
        },
        begin() {
            taken(); // offered once a device: begun is taken
            count('ias_start');
            this.step = 'note';
            this.toHeading();
        },
        /** Their note: the lessons' comfortable note and day one's (the first week's chord again), and the check's anchor. */
        async noteFound(note, clip) {
            if (clip) keepDayOne(clip, note).catch((error) => console.warn("Day one's note was not kept", error));
            await startCourse(); // the first week counts from here, as from lesson 1's Start
            await setHome(note);
            const { anchor } = anchorFor(anchorHistory(), Math.round(note * 10) / 10);
            // The flows sing through a stand-in (a synthetic voice), with the mock API only, as the singing test's do.
            const stand = mockWanted() && typeof globalThis.stSingingTurn === 'function' ? globalThis.stSingingTurn : null;
            const run = createRun(anchor, { turn: stand ?? turn });
            this.items = checkItems(run.items);
            await this.sing(run);
        },
        async sing(run) {
            this.step = 'items';
            this.toHeading();
            const kept = [];
            for (this.at = 0; this.at < this.items.length; this.at++) {
                if (this.leaving) return;
                const step = this.items[this.at];
                this.phase = 'listen';
                this.say(this.caption);
                const res = await run.sing(step, {
                    onAnswer: (at) => wait(Math.max(0, (at - engine.ctx.currentTime) * 1000)).then(() => {
                        if (this.current === step && !this.leaving) {
                            this.phase = 'sing';
                            this.say(this.caption);
                        }
                    }),
                    onRetry: () => {
                        this.phase = 'again';
                        this.say(this.caption);
                    },
                });
                if (this.leaving) return;
                kept.push({ step, measures: res.measures });
                this.phase = 'heard';
                this.say(this.caption);
                await wait(600);
            }
            const ok = passed(kept.filter((k) => k.step.event === 'match').map((k) => k.measures), kept.find((k) => k.step.event === 'back')?.measures);
            if (ok) await placeCourse(START_UNIT);
            count(ok ? 'ias_pass' : 'ias_fail');
            this.step = ok ? 'pass' : 'fail';
            this.say(ok ? t('ias.pass') : t('ias.fail'));
            this.toHeading();
        },
        openUnit() {
            const first = learning.course?.units[START_UNIT - 1]?.lessons[0]?.id;
            navigate(first ? `/learn/${first}` : '/learn');
        },
        openPart() {
            count('ias_part');
            navigate(`/learn/s/${encodeURIComponent(this.part.song)}?part=${encodeURIComponent(this.part.part)}`);
        },
        openLessonOne() {
            navigate(`/learn/${learning.course?.units[0]?.lessons[0]?.id ?? '1-comfortable'}`);
        },
    },
};

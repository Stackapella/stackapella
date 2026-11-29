// "I already sing" (docs/feature-ideas.md item 3; js/already-sing.js): the one-minute check. Their note (VoiceCapture's
// note mode, as lesson 1 finds it: the lessons' comfortable note, and day one's note for the first week's chord again),
// then 3 Match a note items and 1 Sing it back pattern from the singing test's turns. No score is shown, ever: a pass says
// "You can already match notes. Starting you at unit 3." (or offers the part a part page brought them for), anything
// else says "Let's start at the start" and opens lesson 1. Every step is announced (the live region) and keyboard-only
// works throughout.
import { AppScreen } from '../components/page.js';
import { VoiceCapture } from '../components/voice-capture.js';
import { Icon } from '../components/icon.js';
import { learning, loadLearning, placeCourse, setHome, startCourse } from '../stores/learning.js';
import { navigate } from '../router.js';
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

export const AlreadySingView = {
    components: { AppScreen, VoiceCapture, Icon },
    setup: () => ({ START_UNIT }),
    data: () => ({ step: 'start', phase: null, at: 0, items: [], said: '', leaving: false, part: arrivalPart(), result: null }),
    template: `
        <AppScreen :title="t('ias.title')" back="/" :back-label="t('home.back')">
            <p class="sr-only" role="status" aria-live="polite" data-ias-said>{{ said }}</p>
            <!-- What it is: about a minute, nothing scored, then Start. -->
            <section v-if="step === 'start'" class="flex max-w-prose flex-col gap-5" data-ias-start>
                <p class="t-lead">{{ t('ias.lead') }}</p>
                <p class="t-hint">{{ t('ias.quiet') }}</p>
                <button type="button" class="btn-primary h-[52px] self-start px-7 text-[17px] max-sm:w-full" data-ias-begin @click="begin">{{ t('ias.begin') }}</button>
            </section>
            <!-- Their note, as lesson 1 finds it. -->
            <section v-else-if="step === 'note'" class="flex max-w-prose flex-col gap-5" data-ias-note>
                <p class="t-lead">{{ t('ias.note') }}</p>
                <VoiceCapture mode="note" color="var(--color-accent)" @found="noteFound" />
            </section>
            <!-- The items: listen, then your turn; a neutral tick after each, never a score. -->
            <section v-else-if="step === 'items'" class="flex min-h-[50dvh] max-w-prose flex-col items-center gap-6 pt-6 text-center" data-ias-items :data-phase="phase">
                <p class="t-counter" data-ias-item>{{ t('ias.item', { n: at + 1, total: items.length }) }}</p>
                <span class="grid size-24 place-items-center rounded-full" :class="phase === 'sing' ? 'bg-accent text-accent-ink' : 'bg-raised text-cream'" aria-hidden="true">
                    <Icon :name="phase === 'sing' ? 'mic' : phase === 'heard' ? 'check' : 'note'" :size="36" />
                </span>
                <p class="t-lead">{{ caption }}</p>
            </section>
            <!-- Passed: unit 3, or the part a part page brought them for. -->
            <section v-else-if="step === 'pass'" class="flex max-w-prose flex-col gap-5" data-ias-pass>
                <h2 class="t-title text-cream" tabindex="-1" ref="heading">{{ t('ias.pass') }}</h2>
                <button v-if="part" type="button" class="btn-primary h-[52px] self-start px-7 text-[17px] max-sm:w-full" data-ias-part @click="openPart">{{ t('ias.part') }}</button>
                <button type="button" :class="[part ? 'btn-secondary' : 'btn-primary', 'h-[52px] self-start px-7 text-[17px] max-sm:w-full']" data-ias-unit @click="openUnit">{{ t('ias.startUnit', { number: START_UNIT }) }}</button>
            </section>
            <!-- Anything else: lesson 1, with no result shown. -->
            <section v-else-if="step === 'fail'" class="flex max-w-prose flex-col gap-5" data-ias-fail>
                <h2 class="t-title text-cream" tabindex="-1" ref="heading">{{ t('ias.fail') }}</h2>
                <button type="button" class="btn-primary h-[52px] self-start px-7 text-[17px] max-sm:w-full" data-ias-lesson-one @click="openLessonOne">{{ t('ias.lessonOne') }}</button>
            </section>
        </AppScreen>`,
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
    beforeUnmount() {
        this.leaving = true;
        cancelTurn();
    },
    methods: {
        say(words) {
            this.said = '';
            this.$nextTick(() => (this.said = words));
        },
        begin() {
            taken(); // offered once a device: begun is taken
            count('ias_start');
            this.step = 'note';
            this.say(t('ias.note'));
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
            this.$nextTick(() => this.$refs.heading?.focus());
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

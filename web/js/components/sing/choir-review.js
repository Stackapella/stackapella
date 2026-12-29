// The AI choir's take, sung (Hillel's "Choir Onboarding", 2026-12-08, screen 5a): listen, then decide. Their take as one big
// wave to listen to and move about in, a quick check that says only what's measured (js/choir-take-check.js takeChecks), what it
// becomes next, and Make my choir. Nothing happens until they tap: the take waits on this device (js/choir-take-state.js).

import { formatTime } from '../../theme.js';
import { formatNumber, t, tk } from '../../i18n.js';
import { MIN_SECONDS } from '../../own-choir.js';
import { renameScreen } from '../../screen-name.js';
import { TurnstileBox } from '../../turnstile.js';
import { ChoirHead } from '../choir-head.js';
import { Icon } from '../icon.js';

const BARS = 48;
// What to sing it again for, each with its fix; what the renderer would refuse, so Send it anyway is the other way on.
const PROBLEMS = { quiet: tk('ownChoir.check.quiet'), clipped: tk('ownChoir.check.clipped'), short: tk('ownChoir.check.short'), tune: tk('ownChoir.check.tune'), noisy: tk('ownChoir.check.noisy'), noisyQuiet: tk('ownChoir.check.noisyQuiet') };

/** A take's peaks as `count` bars' heights, 0 to 1, the loudest 1. Pure. */
export function waveBars(peaks, count = BARS) {
    const top = Math.max(1e-6, ...Array.from(peaks ?? []));
    return Array.from({ length: count }, (_, i) => {
        const from = Math.floor((i / count) * (peaks?.length ?? 0));
        const to = Math.max(from + 1, Math.floor(((i + 1) / count) * (peaks?.length ?? 0)));
        let peak = 0;
        for (let k = from; k < to && k < (peaks?.length ?? 0); k += 1) peak = Math.max(peak, peaks[k]);
        return (peak / top) ** 0.8;
    });
}

export const ChoirReview = {
    components: { ChoirHead, Icon, TurnstileBox },
    props: {
        take: { type: Object, required: true }, // views/sing.js choirTake
        song: { type: String, required: true }, // the tune they sang
        playing: Boolean,
        hearingTune: Boolean, // the tune plays, not their take
        position: { type: Number, default: 0 },
    },
    emits: ['back', 'hear', 'tune', 'seek', 'again', 'make', 'force'],
    data: () => ({ token: null, checkRound: 0, dragging: null }),
    setup: () => ({ PROBLEMS, formatTime }),
    watch: {
        // A refused check (a token works once): a fresh one.
        'take.error'() {
            this.token = null;
            this.checkRound += 1;
        },
    },
    computed: {
        bars: (vm) => waveBars(vm.take.peaks),
        at: (vm) => Math.min(vm.take.seconds, Math.max(0, vm.dragging ?? vm.position)),
        played: (vm) => (vm.take.seconds > 0 ? vm.at / vm.take.seconds : 0),
        tooShort: (vm) => vm.take.seconds < MIN_SECONDS,
        problem: (vm) => (vm.tooShort ? 'tooShort' : vm.take.checks?.problem ?? null),
        problemWords: (vm) => (vm.tooShort ? t('ownChoir.record.short') : vm.problem ? t(PROBLEMS[vm.problem] ?? PROBLEMS.quiet, { song: vm.song }) : ''),
        /** The quick check's ticks: each one measured, none shown that isn't so. */
        ticks() {
            const c = this.take.checks;
            if (!c || this.problem) return [];
            const ticks = [];
            if (c.clear) ticks.push({ key: 'clear', label: t('ownChoir.review.tick.clear') });
            if (c.whole) ticks.push({ key: 'whole', label: t('ownChoir.review.tick.whole') });
            if (c.quiet) ticks.push({ key: 'quiet', label: t('ownChoir.review.tick.quiet') });
            return ticks;
        },
        eyebrow: (vm) => (vm.take.lines > 1 ? t('ownChoir.review.eyebrow', { song: vm.song, n: vm.take.lines }) : vm.song),
        next: (vm) => (vm.take.song ? t('ownChoir.review.nextOf', { song: vm.take.song, n: vm.take.parts.length }) : t('ownChoir.review.next', { n: vm.take.parts.length })),
        blocked: (vm) => vm.take.busy || !vm.take.checks || (!!vm.take.siteKey && !vm.token),
    },
    methods: {
        drag(event) {
            this.dragging = Number(event.target.value);
        },
        drop(event) {
            this.dragging = null;
            this.$emit('seek', Number(event.target.value));
        },
        height(h) {
            return `${Math.round(16 + 78 * h)}%`;
        },
    },
    mounted() {
        renameScreen();
        this.$refs.heading?.focus({ preventScroll: true });
    },
    template: `
        <section class="flex min-h-0 flex-1 flex-col overflow-y-auto" aria-labelledby="choir-review-h" data-take-review data-choir-review data-choir-screen>
            <div class="app-wrap w-full shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] min-[900px]:pt-6"><ChoirHead class="mx-auto w-full max-w-[480px] min-[900px]:max-w-[1160px]" :step="2" @back="$emit('back')" /></div>
            <div class="app-wrap flex w-full flex-1 flex-col">
                <div class="mx-auto flex w-full max-w-[480px] flex-1 flex-col min-[900px]:grid min-[900px]:max-w-[1160px] min-[900px]:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] min-[900px]:content-start min-[900px]:items-start min-[900px]:gap-x-16 min-[900px]:gap-y-7 min-[900px]:py-10">
                    <header class="pt-7 [@media(max-height:44rem)]:pt-4 min-[900px]:col-span-2 min-[900px]:pt-0">
                        <p class="choir-kick text-[13px] font-semibold uppercase tracking-[0.06em] text-subtle">{{ eyebrow }}</p>
                        <h1 id="choir-review-h" ref="heading" tabindex="-1" class="mt-2 text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-cream outline-none [text-wrap:balance] min-[900px]:text-[48px]">{{ t('ownChoir.review.title') }}</h1>
                        <p class="mt-2 text-base leading-normal text-muted [text-wrap:pretty] min-[900px]:text-lg">{{ t('ownChoir.review.lead') }}</p>
                    </header>
                    <!-- Their take: listen, move about in it, and the quick check. -->
                    <div class="mt-6 flex flex-col gap-4 rounded-3xl bg-panel px-[18px] py-5 min-[900px]:mt-0 min-[900px]:px-8 min-[900px]:py-7" data-ui="choir-panel" data-choir-take>
                        <div class="relative h-[72px] rounded-lg has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-[var(--ring)] min-[900px]:h-[168px]" data-choir-wave>
                            <div class="flex h-full items-center gap-0.5 min-[900px]:gap-1" aria-hidden="true"><span v-for="(h, i) in bars" :key="i" class="flex-1 rounded-sm" :class="(i + 0.5) / bars.length < played ? 'bg-cream' : 'bg-faint'" :style="{ height: height(h) }"></span></div>
                            <input type="range" dir="ltr" min="0" :max="take.seconds" step="0.1" :value="at" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" :aria-label="t('ownChoir.review.seek')" :aria-valuetext="formatTime(at)" data-choir-seek @input="drag" @change="drop" />
                        </div>
                        <div class="flex items-center gap-3.5">
                            <button type="button" class="grid size-13 shrink-0 place-items-center rounded-full bg-cream text-ink transition hover:brightness-110" data-disc="play" data-choir-listen-take :aria-label="playing ? t('ownChoir.review.pause') : t('ownChoir.review.listenTake')" @click="$emit('hear')"><Icon :name="playing ? 'pause' : 'play'" :size="20" /></button>
                            <div class="min-w-0 flex-1"><p class="text-base font-bold text-cream">{{ t('ownChoir.review.yourTake') }}</p><p class="text-sm text-subtle tabular-nums">{{ formatTime(at) }} / {{ formatTime(take.seconds) }}</p></div>
                        </div>
                        <ul v-if="ticks.length" class="flex flex-wrap gap-2 border-t border-line pt-3.5" :aria-label="t('ownChoir.review.ticks')" data-choir-ticks><li v-for="tick in ticks" :key="tick.key" class="flex h-7 items-center gap-1.5 rounded-full bg-good/15 px-3 text-[13px] font-bold text-good" :data-choir-tick="tick.key"><Icon name="check" :size="14" />{{ tick.label }}</li></ul>
                        <p v-if="problem" class="alert-inline" role="alert" :data-choir-check="problem"><span>{{ problemWords }}</span></p>
                        <button v-if="problem === 'tune'" type="button" class="btn-secondary min-h-11 gap-2 self-start px-4 text-[15px]" data-choir-hear-tune @click="$emit('tune')"><Icon :name="hearingTune ? 'stop' : 'play'" :size="14" />{{ hearingTune ? t('ownChoir.take.stop') : t('ownChoir.take.hearTune') }}</button>
                    </div>
                    <div class="flex flex-1 flex-col min-[900px]:flex-none">
                        <!-- What it becomes. -->
                        <div v-if="take.parts.length" class="mt-4 rounded-[20px] border border-line px-[18px] py-4 min-[900px]:mt-0" data-ui="choir-box" data-choir-next-parts>
                            <p class="flex items-baseline justify-between gap-3"><span class="text-[15px] font-bold text-cream">{{ next }}</span><span class="shrink-0 text-[13px] text-subtle">{{ take.tomorrow ? t('ownChoir.review.tomorrow') : t('ownChoir.review.soon') }}</span></p>
                            <ul class="mt-3 grid gap-2" :style="{ gridTemplateColumns: 'repeat(' + Math.min(4, take.parts.length) + ', minmax(0, 1fr))' }"><li v-for="p in take.parts" :key="p.key" class="flex min-w-0 flex-col gap-1.5 text-[13px] text-muted"><span class="h-1.5 rounded-full" :style="{ background: p.color }" aria-hidden="true"></span><span class="truncate" translate="no">{{ p.name }}</span></li></ul>
                        </div>
                        <div class="flex-1 min-[900px]:hidden"></div>
                        <div class="flex flex-col items-center gap-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 min-[900px]:mt-4 min-[900px]:pb-0 [@media(min-height:36rem)_and_(max-height:46rem)]:sticky [@media(min-height:36rem)_and_(max-height:46rem)]:bottom-0 [@media(min-height:36rem)_and_(max-height:46rem)]:bg-ink [@media(min-height:36rem)_and_(max-height:46rem)]:pt-3" data-choir-foot>
                            <p v-if="take.error" class="alert-inline w-full" style="--alert-c: var(--color-bad)" role="alert"><span>{{ take.error }}</span></p>
                            <TurnstileBox v-if="take.siteKey && !tooShort" :key="checkRound" :site-key="take.siteKey" @token="token = $event" @failed="token = null" data-choir-robot />
                            <template v-if="problem">
                                <button type="button" class="btn-primary min-h-14 w-full text-lg font-bold" data-choir-again @click="$emit('again')">{{ t('ownChoir.record.again') }}</button>
                                <button v-if="!tooShort" type="button" class="inline-flex min-h-11 items-center px-3 text-base font-semibold text-cream disabled:opacity-45" :disabled="blocked" data-choir-force @click="$emit('force', token)">{{ take.busy ? t('ownChoir.record.sending') : t('ownChoir.check.send') }}</button>
                            </template>
                            <template v-else>
                                <p v-if="take.foot.length" class="text-center text-[13px] text-subtle [text-wrap:balance]" data-choir-cost>{{ take.foot.join(' · ') }}</p>
                                <button type="button" class="btn-primary min-h-14 w-full text-lg font-bold" :disabled="blocked" :aria-busy="take.busy ? 'true' : null" data-choir-make @click="$emit('make', token)"><span v-if="take.busy" class="spinner" aria-hidden="true"></span>{{ take.busy ? t('ownChoir.record.sending') : take.join ? t('ownChoir.together.join.next') : t('ownChoir.record.use') }}</button>
                                <button type="button" class="inline-flex min-h-11 items-center gap-2 px-3 text-base font-semibold text-cream disabled:opacity-45" :disabled="take.busy" data-choir-sing-again @click="$emit('again')"><Icon name="again" :size="18" />{{ t('ownChoir.record.again') }}</button>
                            </template>
                        </div>
                    </div>
                </div>
            </div>
        </section>`,
};

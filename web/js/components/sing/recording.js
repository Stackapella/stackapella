// The recording stage (Hillel's 113.png, with the whole song's 98.png): recording strips everything
// else away. A thin red line across the top; the red Recording pill, the song with your part and
// the take, and the mic's level; your lane big (the screen puts it in the slot), then the words
// huge, the syllable now in your colour and underlined, the next line smaller; and a bottom bar
// with the red progress line, the time, Start over, one big Stop (Stop and keep), and how much
// has been on pitch so far. Space or Esc stops (the screen's keys).

import { formatTime } from '../../theme.js';
import { formatNumber } from '../../i18n.js';
import { Icon } from '../icon.js';
import { CountIn } from '../count-in.js';
import { joinSyllables } from '../practice.js';
import { KaraokeLine } from './stage.js';
import { renameScreen } from '../../screen-name.js';

export const RecordingStage = {
    components: { Icon, KaraokeLine, CountIn },
    props: {
        title: { type: String, required: true },
        named: { type: Boolean, default: true }, // the song has a title (else a placeholder, in italics)
        partName: { type: String, required: true },
        color: { type: String, required: true },
        take: { type: Number, default: 1 },
        countIn: { type: Number, default: null },
        // The choir clip's count-in shown large in the middle, each number fading over its beat (seconds per beat).
        bigCount: { type: Number, default: null },
        position: { type: Number, default: 0 },
        length: { type: Number, default: 0 },
        busy: Boolean,
        onPitch: { type: Number, default: null }, // percent of the notes sung so far that were lit
        line: { type: Object, default: null }, // the current line of words, or null (no words)
        next: { type: Object, default: null },
        hearing: { type: String, default: '' }, // who you hear while recording (Sing's hearLine)
        tip: { type: String, default: '' }, // a choir take's one fix after one that failed, shown through the count-in
        lineChords: { type: Array, default: null }, // Play along's for this line, placed, on a played take (stage.js placeChords)
    },
    emits: ['stop', 'again'],
    setup: () => ({ formatTime, formatNumber, joinSyllables }),
    template: `
        <div class="flex min-h-0 flex-1 flex-col" data-recording-stage>
            <!-- The screen's heading for a screen reader (the song's title shows below it): focus comes here as the take
                 starts, so the keyboard isn't left on the page, and Stop is the next Tab (the first-week a11y pass). -->
            <h1 ref="heading" tabindex="-1" class="sr-only">{{ t('sing.recordingStage.heading', { title }) }}</h1>
            <div class="h-1 shrink-0 bg-record" aria-hidden="true"></div>
            <header class="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-5 min-[900px]:px-8">
                <span class="flex items-center gap-1.5 justify-self-start rounded-full bg-record px-3.5 py-1.5 text-sm font-bold tabular-nums text-record-label" role="status">
                    <span class="size-2 animate-pulse rounded-full bg-record-label" aria-hidden="true"></span>
                    <CountIn v-if="countIn !== null" :beat="countIn" /><template v-else>{{ t('sing.recordingStage.recording') }}</template>
                </span>
                <div class="min-w-0 text-center">
                    <p class="truncate text-[17px] font-semibold" :class="named ? 'text-cream' : 'italic text-muted'" :translate="named ? 'no' : null">{{ title }}</p>
                    <p data-ui="facts" class="flex items-center justify-center gap-1.5 text-[13px] text-subtle">
                        <span class="size-2 shrink-0 rounded-full" :style="{ background: color }" aria-hidden="true"></span>
                        <span class="truncate"><template v-if="partName"><span translate="no" data-sing-part-name>{{ partName }}</span> · {{ t('sing.recordingStage.take', { number: take }) }}</template></span>
                    </p>
                </div>
                <span class="justify-self-end"><slot name="hearing" /></span>
            </header>
            <p v-if="hearing" class="px-4 text-center text-sm text-subtle md:px-8" data-hear-line>{{ hearing }}</p>
            <!-- The last take's one fix (the coordinator's failure spec): over the count-in, gone once the singing starts. -->
            <p v-if="tip && countIn !== null" class="alert-inline mx-auto mt-2 max-w-xl px-4 text-[15px] md:px-8" role="status" data-take-tip>{{ tip }}</p>

            <div class="flex min-h-0 flex-1 flex-col justify-center gap-5 px-4 pb-4 text-cream md:gap-8 md:px-8">
                <!-- The count-in's big number sits on the lane, clipped to it (the coordinator's review: never over the words). -->
                <!-- Play along's chord strip, on a played take (views/sing.js fills it). -->
                <slot name="play" />
                <div class="relative h-[38vh] min-h-48 shrink-0 overflow-hidden rounded-[22px] border border-edge bg-panel md:h-[40vh]"><slot />
                    <div v-if="bigCount && countIn" class="pointer-events-none absolute inset-0 z-10 grid place-items-center" aria-hidden="true" data-count-big>
                        <span :key="countIn" class="count-big text-[min(9rem,30vh)] font-bold leading-none text-cream tabular-nums" :style="{ animationDuration: bigCount + 's' }">{{ formatNumber(countIn) }}</span>
                    </div>
                </div>
                <div v-if="line" class="space-y-3">
                    <KaraokeLine :line="line" :position="position" :chords="lineChords" :color="color" class="text-4xl font-bold leading-[1.1] tracking-tight md:text-7xl" />
                    <p v-if="next" translate="no" class="text-xl font-bold text-cream/45 md:text-3xl">{{ joinSyllables(next.syllables) }}</p>
                </div>
            </div>

            <footer class="shrink-0 border-t border-edge px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-8">
                <div class="h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true" data-take-progress><span class="block h-full rounded-full bg-record" :style="{ width: share * 100 + '%' }"></span></div>
                <!-- A phone: the time and the pitch share on a row, the buttons under them -->
                <div class="grid grid-cols-2 items-center gap-x-3 gap-y-2 pt-3 md:grid-cols-[1fr_auto_1fr]">
                    <span class="flex items-baseline gap-1.5 whitespace-nowrap text-cream" data-take-time><span class="t-clock max-md:text-base">{{ formatTime(position) }}</span><span class="t-clock-of max-md:text-xs">/ {{ formatTime(length) }}</span></span>
                    <div class="order-3 col-span-2 flex items-center justify-center gap-3 md:order-none md:col-span-1 md:gap-4">
                        <button type="button" class="btn-pill" :disabled="busy" @click="$emit('again')">{{ t('sing.recordingStage.startOver') }}</button>
                        <button type="button" class="grid size-16 place-items-center transition disabled:opacity-40 md:size-20 bubble bubble-lg bubble-record bubble-now" data-recording-disc :disabled="busy" :aria-label="t('sing.recordingStage.stopKeep')" data-stop @click="$emit('stop')"><Icon name="stop" :size="28" /></button>
                        <span class="hidden text-sm text-subtle md:inline">{{ t('sing.recordingStage.stopKeep') }}</span>
                    </div>
                    <span class="justify-self-end text-end text-[13px] text-subtle" aria-live="off">{{ onPitch === null ? '' : t('sing.recordingStage.onPitch', { percent: onPitch }) }}</span>
                </div>
            </footer>
        </div>`,
    computed: {
        share: (vm) => (vm.length > 0 ? Math.min(1, Math.max(0, vm.position / vm.length)) : 0),
    },
    mounted() {
        renameScreen();
        // Only where focus was lost (the setup sheet's button that started the take is gone): a tap's focus stays put.
        const lost = !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected;
        if (lost) this.$refs.heading?.focus({ preventScroll: true });
    },
};

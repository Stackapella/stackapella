// The AI choir's take (Hillel's "Choir Onboarding", 2026-12-08, screens 2a, 3a and 4a): one screen that does one thing, in
// place of Sing's practice screen. Before it (ChoirReady, 2a): every line they'll sing, the tune to hear, one red button, and
// whether the tune plays in their headphones. While it records (ChoirRecording): the count (3a), then the melody going by with
// their voice on it and the words lit as they're sung (4a). The take's review is choir-review.js. Everything these do is
// Sing's own (views/sing.js), on the audio clock: they only show it.

import { formatTime } from '../../theme.js';
import { token } from '../../colors.js';
import { formatNumber, t } from '../../i18n.js';
import { appearance } from '../../stores/appearance.js';
import { renameScreen } from '../../screen-name.js';
import { sk } from '../../skin.js';
import { ChoirHead } from '../choir-head.js';
import { Switch } from '../controls.js';
import { Icon } from '../icon.js';
import { joinSyllables } from '../practice.js';
import { MicLevel } from './frame.js';
import { Lane } from './lane.js';

export const ChoirReady = {
    components: { ChoirHead, Icon, Switch },
    props: {
        song: { type: String, required: true },
        lines: { type: Array, default: () => [] }, // the words they'll sing, a line each
        lineNow: { type: Number, default: -1 }, // the line the tune is on, while it plays
        seconds: { type: Number, default: 30 },
        position: { type: Number, default: 0 },
        count: { type: Number, default: 4 }, // the beats counted in
        tune: Boolean, // the tune plays in their headphones while they sing
        owner: { type: String, default: '' }, // a friend's choir they're joining
        problem: { type: String, default: '' }, // what went wrong with the last try, in words
        hearing: Boolean, // the tune is playing now
        busy: Boolean,
        loading: Boolean, // the sound is getting ready: Start recording still takes the press, and waits for it
    },
    emits: ['back', 'record', 'hear', 'tune'],
    setup: () => ({ formatNumber, formatTime, sk }),
    computed: {
        share: (vm) => (vm.hearing && vm.seconds > 0 ? Math.min(1, Math.max(0, vm.position / vm.seconds)) : 0),
    },
    watch: {
        // The line being played stays in view in a song longer than the screen.
        lineNow(now) {
            if (now >= 0) this.$refs.line?.[now]?.scrollIntoView({ block: 'nearest' });
        },
    },
    mounted() {
        renameScreen();
        this.$refs.heading?.focus({ preventScroll: true });
    },
    template: `
        <div class="flex min-h-0 flex-1 flex-col" data-choir-ready data-choir-screen>
            <div class="app-wrap w-full shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] min-[900px]:pt-6"><ChoirHead class="mx-auto w-full max-w-[480px] min-[900px]:max-w-[1160px]" :step="2" @back="$emit('back')" /></div>
            <div class="app-wrap flex min-h-0 w-full flex-1 flex-col">
                <div class="mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col min-[900px]:grid min-[900px]:max-w-[1160px] min-[900px]:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] min-[900px]:content-start min-[900px]:items-center min-[900px]:gap-x-16 min-[900px]:pt-10">
                    <!-- The song and all of its words. -->
                    <div class="min-h-0 flex-1 overflow-y-auto pb-3 pt-6 [@media(max-height:44rem)]:pt-3 min-[900px]:max-h-[82vh] min-[900px]:pt-0" data-choir-scroll>
                        <div class="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
                            <div class="min-w-0">
                                <p class="choir-kick text-[13px] font-semibold uppercase tracking-[0.06em] text-subtle">{{ owner ? t('ownChoir.take.eyebrowFor', { name: owner }) : sk('ownChoir.take.eyebrow', 'ownChoir.take.eyebrowGame') }}</p>
                                <h1 ref="heading" tabindex="-1" class="mt-1 text-[26px] font-extrabold leading-[1.1] tracking-[-0.02em] text-cream outline-none min-[900px]:text-[48px]" translate="no">{{ song }}</h1>
                            </div>
                            <button type="button" class="btn-secondary min-h-11 shrink-0 gap-2 px-4 text-[15px]" :disabled="busy" :aria-busy="loading ? 'true' : null" data-choir-hear @click="$emit('hear')"><span v-if="loading && !hearing" class="spinner size-3.5" aria-hidden="true"></span><Icon v-else :name="hearing ? 'stop' : 'play'" :size="14" />{{ hearing ? t('ownChoir.take.stop') : sk('ownChoir.take.hearTune', 'ownChoir.take.tune') }}</button>
                        </div>
                        <p v-if="problem" class="alert-inline mt-5" role="alert" data-choir-take-problem><span>{{ problem }}</span></p>
                        <div class="mt-5 flex flex-col gap-3.5 rounded-3xl bg-panel px-[22px] py-6 [@media(max-height:44rem)]:gap-2 [@media(max-height:44rem)]:py-4 min-[900px]:mt-7 min-[900px]:min-h-[min(440px,52vh)] min-[900px]:justify-center min-[900px]:gap-6 min-[900px]:px-10 min-[900px]:py-9" data-choir-words data-ui="choir-words">
                            <p v-for="(line, i) in lines" :key="i" ref="line" class="text-2xl font-bold leading-tight tracking-[-0.01em] transition-colors duration-200 [@media(max-height:44rem)]:text-xl min-[900px]:text-[clamp(1.5rem,2.4vw,2.25rem)]" :class="lineNow < 0 || lineNow === i ? 'text-cream' : 'text-subtle'" translate="no" :data-choir-word-line="lineNow === i ? 'now' : ''">{{ line }}</p>
                            <p v-if="!lines.length" class="text-lg text-muted">{{ t('ownChoir.take.noWords') }}</p>
                            <div>
                                <div class="mt-1.5 h-1 overflow-hidden rounded-sm bg-raised" aria-hidden="true" data-choir-words-bar><span class="block h-full rounded-sm bg-record" :style="{ width: share * 100 + '%' }"></span></div>
                                <p class="mt-2.5 flex justify-between text-[13px] text-subtle tabular-nums" data-choir-words-time><span>{{ formatTime(hearing ? Math.max(0, position) : 0) }}</span><span>{{ formatTime(seconds) }}</span></p>
                            </div>
                        </div>
                    </div>
                    <!-- Always on screen, whatever its height: the one thing to press, and what they'll hear. -->
                    <div class="flex shrink-0 flex-col items-center pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 min-[900px]:py-0" data-choir-foot>
                        <button type="button" class="flex flex-col items-center gap-2.5 rounded-3xl px-6 pb-1 pt-1 disabled:opacity-60" :disabled="busy" :aria-busy="busy ? 'true' : null" aria-describedby="choir-count-hint" data-choir-record @click="$emit('record')">
                            <span class="grid size-24 place-items-center bubble bubble-lg bubble-record [@media(max-height:44rem)]:size-20 min-[900px]:size-32" style="box-shadow: 0 0 0 6px color-mix(in oklab, var(--color-record) 24%, transparent), 0 8px 32px color-mix(in oklab, var(--color-record) 30%, transparent)" aria-hidden="true"><span v-if="busy" class="spinner size-7"></span><Icon v-else name="mic" :size="40" /></span>
                            <span class="mt-1 text-lg font-bold text-cream">{{ t('ownChoir.take.record') }}</span>
                        </button>
                        <p id="choir-count-hint" class="max-w-[280px] text-center text-sm text-subtle [text-wrap:balance]">{{ t('ownChoir.take.countHint', { n: formatNumber(count) }) }}</p>
                        <div class="mt-5 w-full rounded-2xl bg-panel px-3.5 py-3 [@media(max-height:44rem)]:mt-3" data-ui="choir-tune-switch"><Switch row :on="tune" :label="sk('ownChoir.take.tuneSwitch', 'ownChoir.take.tuneSwitchGame')" :hint="tune ? t('ownChoir.take.tuneOn') : t('ownChoir.take.tuneOff')" :disabled="busy" data-choir-tune-switch @change="$emit('tune', $event)" /></div>
                    </div>
                </div>
            </div>
        </div>`,
};

const HOLD = 0.4; // seconds a reading stays up after the voice stops or the note changes, so it doesn't flicker
const NEAR = 35; // cents: on pitch (the lane's own band)
const LITTLE = 150; // cents: past this it isn't "a little" high or low (another key is fine), so nothing is said

/** What their pitch is now, in words: 'on', 'high', 'low' or null. `hint`: Sing's own ('higher', 'lower'); `cents`: the voice against the note. */
export function pitchWord(hint, cents) {
    if (cents == null || Math.abs(cents) > LITTLE) return null;
    if (hint) return hint === 'higher' ? 'low' : 'high';
    return Math.abs(cents) <= NEAR ? 'on' : null;
}

export const ChoirRecording = {
    components: { Icon, Lane, MicLevel },
    props: {
        song: { type: String, required: true },
        countIn: { type: Number, default: null }, // the beat being counted, 1 up; 0 before the first; null once they sing
        countBeats: { type: Number, default: 4 },
        position: { type: Number, default: 0 },
        length: { type: Number, default: 0 },
        busy: Boolean,
        line: { type: Object, default: null },
        next: { type: Object, default: null },
        lineOf: { type: String, default: '' }, // which line of how many
        tip: { type: String, default: '' }, // the last take's one fix, through the count-in
        lane: { type: Object, required: true }, // what the melody's lane draws (views/sing.js choirLane)
        hint: { type: String, default: null }, // Sing's own: 'higher' or 'lower'
        cents: { type: Number, default: null }, // the voice against the note now
    },
    emits: ['stop', 'again', 'cancel'],
    setup: () => ({ formatNumber, formatTime, joinSyllables }),
    data: () => ({ pitch: null, pitchAt: 0 }),
    computed: {
        counting: (vm) => vm.countIn !== null,
        share: (vm) => (vm.length > 0 ? Math.min(1, Math.max(0, vm.position / vm.length)) : 0),
        /** The count as it's shown: down to 1, the beat before they sing. */
        countShown: (vm) => (vm.countIn ? Math.max(1, vm.countBeats - vm.countIn + 1) : 0),
        // The lane draws on a canvas, which can't read a CSS variable: the theme's own accent, again when the theme changes.
        accent: () => (appearance.version, token('accent')),
        read: (vm) => (vm.counting ? null : pitchWord(vm.hint, vm.cents)),
        /** The syllable being sung: every one before it is sung. */
        active() {
            let at = -1;
            if (!this.counting) this.line?.syllables.forEach((s, i) => !s.borrowed && this.position >= s.seconds - 0.02 && (at = i));
            return at;
        },
    },
    watch: {
        position(now) {
            if (this.read) [this.pitch, this.pitchAt] = [this.read, now];
            else if (this.pitch && Math.abs(now - this.pitchAt) > HOLD) this.pitch = null;
        },
    },
    methods: {
        syllable(i) {
            if (i === this.active) return 'border-accent text-accent-strong';
            return i < this.active ? 'border-transparent text-cream' : 'border-transparent text-subtle';
        },
    },
    mounted() {
        renameScreen();
        this.$refs.heading?.focus({ preventScroll: true });
    },
    template: `
        <div class="flex min-h-0 flex-1 flex-col" data-recording-stage data-choir-recording :data-choir-phase="counting ? 'count' : 'sing'">
            <h1 ref="heading" tabindex="-1" class="sr-only">{{ t('sing.recordingStage.heading', { title: song }) }}</h1>
            <header class="app-wrap w-full shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] min-[900px]:pt-6">
                <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <button type="button" class="grid size-11 place-items-center rounded-full bg-raised text-cream transition hover:bg-line disabled:opacity-40" :disabled="busy" data-header-btn data-choir-cancel :aria-label="t('ownChoir.take.cancel')" @click="$emit('cancel')"><Icon name="close" :size="18" /></button>
                    <p class="flex h-8 items-center gap-2 rounded-full px-3.5 text-[15px] font-bold tabular-nums" :class="counting ? 'bg-raised text-cream' : 'bg-record text-record-label'" data-choir-pill>
                        <span class="size-2 rounded-full bg-current" aria-hidden="true"></span><span role="status" :class="counting ? '' : 'sr-only'">{{ counting ? t('ownChoir.take.ready') : t('sing.recordingStage.recording') }}</span><span v-if="!counting" aria-hidden="true">{{ t('ownChoir.take.rec', { time: formatTime(position) }) }}</span>
                    </p>
                    <span class="flex items-center gap-2 justify-self-end"><span class="text-xs text-subtle" aria-hidden="true">{{ t('ownChoir.take.mic') }}</span><MicLevel color="var(--color-good)" rest="var(--color-raised)" data-choir-mic /></span>
                </div>
            </header>
            <!-- One place for the count, then for the melody: the words under it stay where they are as the singing starts. -->
            <div class="mt-7 flex h-[276px] shrink-0 flex-col [@media(max-height:44rem)]:mt-3 [@media(max-height:44rem)]:h-[210px] [@media(max-height:38rem)]:mt-1 [@media(max-height:38rem)]:h-[164px] min-[900px]:h-[40vh] min-[900px]:min-h-[210px]">
                <div v-if="counting" class="app-wrap flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center [@media(max-height:44rem)]:gap-2">
                    <p v-if="tip" class="alert-inline max-w-xl text-start text-[15px]" role="status" data-take-tip>{{ tip }}</p>
                    <p v-else class="text-[15px] text-muted [text-wrap:balance] min-[900px]:text-lg" data-hear-line>{{ t('ownChoir.take.getReady') }}</p>
                    <span class="grid h-[120px] place-items-center [@media(max-height:44rem)]:h-[88px] min-[900px]:h-[160px]" aria-hidden="true" data-count-big><span v-if="countShown" :key="countShown" class="text-[120px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-cream [@media(max-height:44rem)]:text-[88px] min-[900px]:text-[160px]">{{ formatNumber(countShown) }}</span></span>
                    <span class="flex gap-2.5" aria-hidden="true" data-choir-beats><span v-for="i in countBeats" :key="i" class="size-3 rounded-full" :class="i <= (countIn || 0) ? 'bg-cream' : 'bg-raised'"></span></span>
                </div>
                <template v-else>
                    <div class="min-h-0 flex-1 overflow-hidden min-[900px]:mx-auto min-[900px]:w-full min-[900px]:max-w-[1160px] min-[900px]:[mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]" data-choir-lane><Lane v-bind="lane" flat now-only now-line="var(--color-cream)" :keyboard="false" :words="line ? [] : lane.words" :position="position" :color="accent" trail="var(--color-cream)" state="turn" /></div>
                    <p class="flex h-7 shrink-0 justify-center" aria-hidden="true"><span v-if="pitch" class="flex items-center rounded-full px-3 text-[13px] font-bold" :class="pitch === 'on' ? 'bg-good/15 text-good' : 'bg-warn/15 text-warn'" :data-choir-pitch="pitch">{{ pitch === 'on' ? t('ownChoir.take.onPitch') : pitch === 'high' ? t('ownChoir.take.high') : t('ownChoir.take.low') }}</span></p>
                </template>
            </div>
            <div class="app-wrap flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-4 text-center [@media(max-height:44rem)]:gap-2">
                <template v-if="line">
                    <p class="choir-kick text-[13px] font-semibold uppercase tracking-[0.06em] text-subtle tabular-nums [@media(max-height:38rem)]:hidden" :class="counting ? 'invisible' : ''" data-choir-line-of>{{ lineOf }}</p>
                    <p class="max-w-[340px] text-4xl font-extrabold leading-[1.2] tracking-[-0.02em] [@media(max-height:44rem)]:text-3xl [@media(max-height:38rem)]:text-2xl min-[900px]:max-w-[1100px] min-[900px]:text-[clamp(2.5rem,4vw,3.5rem)]" translate="no" data-choir-line><template v-for="(s, i) in line.syllables" :key="i"><span class="border-b-[3px] transition-colors duration-100" :class="counting ? 'border-transparent text-muted' : s.borrowed ? 'border-transparent opacity-40' : syllable(i)">{{ s.text }}</span>{{ s.text.endsWith('-') ? '' : ' ' }}</template></p>
                    <p class="min-h-7 text-xl font-bold text-cream/55 [text-wrap:balance] [@media(max-height:44rem)]:text-base min-[900px]:text-[28px]" translate="no" data-choir-next>{{ next ? joinSyllables(next.syllables) : '' }}</p>
                </template>
            </div>
            <footer class="app-wrap w-full shrink-0 pb-[max(1.25rem,env(safe-area-inset-bottom))] min-[900px]:pb-8">
                <div class="mx-auto flex max-w-[720px] flex-col gap-[18px] [@media(max-height:44rem)]:gap-2">
                    <div>
                        <div class="h-1 overflow-hidden rounded-sm bg-raised" aria-hidden="true" data-choir-take-progress><span class="block h-full bg-record" :style="{ width: share * 100 + '%' }"></span></div>
                        <p class="mt-2 flex justify-between text-[13px] text-subtle tabular-nums" data-choir-take-time><span>{{ formatTime(counting ? 0 : position) }}</span><span>{{ counting ? t('ownChoir.take.stopsAt', { time: formatTime(length) }) : t('ownChoir.take.left', { n: formatNumber(Math.max(0, Math.ceil(length - position))) }) }}</span></p>
                    </div>
                    <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <button v-if="!counting" type="button" class="inline-flex min-h-11 items-center gap-2 justify-self-start whitespace-nowrap px-1 text-start text-base font-semibold leading-tight max-[359px]:text-sm text-cream disabled:opacity-40" :disabled="busy" data-choir-start-over @click="$emit('again')"><Icon name="again" :size="18" class="shrink-0" />{{ t('sing.recordingStage.startOver') }}</button>
                        <button type="button" class="col-start-2 flex flex-col items-center gap-2 disabled:opacity-40" :disabled="busy" data-stop @click="$emit('stop')"><span class="m-[5px] grid size-[66px] place-items-center bubble bubble-lg bubble-record" style="box-shadow: 0 0 0 5px color-mix(in oklab, var(--color-record) 24%, transparent), 0 8px 28px color-mix(in oklab, var(--color-record) 30%, transparent)" data-recording-disc aria-hidden="true"><Icon name="stop" :size="46" /></span><span class="text-sm text-muted">{{ t('ownChoir.take.stop') }}</span></button>
                    </div>
                </div>
            </footer>
        </div>`,
};

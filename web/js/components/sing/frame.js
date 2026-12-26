// Sing's frame (docs/decisions.md, "the Sing redesign", after Hillel's 2a and 2b): the header with
// the part chip, the modes as chips with Words or Notes beside them, the band for your turn, the
// mic level, the first-note card, and one calm transport row (Loop, Play,
// Record; one big Stop while recording). Settings and Your part are sheets (sheets.js).

import { engine } from '../../audio.js';
import { MODES } from '../../practice.js';
import { formatTime } from '../../theme.js';
import { Icon } from '../icon.js';
import { PartBadge } from '../painted.js';
import { ChoirBanner } from '../choir-banner.js';
import { formatNumber, tk } from '../../i18n.js';
import { CountIn } from '../count-in.js';

// Sing's views, one tap from the header (and its V key).
export const VIEWS = [
    { value: 'words', label: tk('sing.view.words') },
    { value: 'notes', label: tk('sing.view.notes') },
    { value: 'staff', label: tk('sing.view.staff') },
];

/** The mic's level as five bars, live (your turn and recording). */
export const MicLevel = {
    props: { color: { type: String, default: 'currentColor' }, rest: { type: String, default: '' } }, // rest: an unlit bar's own colour, else the colour faint
    data: () => ({ level: 0 }),
    template: `
        <span class="inline-flex h-6 items-end gap-0.5" role="meter" aria-valuemin="0" aria-valuemax="5" :aria-valuenow="lit" :aria-label="t('mic.level')">
            <span v-for="i in 5" :key="i" class="w-1.5 rounded-full" :style="{ height: (6 + i * 3.5) + 'px', background: i <= lit || !rest ? color : rest, opacity: i <= lit || rest ? 1 : 0.25 }"></span>
        </span>`,
    computed: {
        // A sung voice is around 0.05 to 0.5 peak: spread over five bars on a log scale.
        lit: (vm) => Math.max(0, Math.min(5, Math.round((Math.log10(Math.max(vm.level, 1e-4)) + 3) * 2))),
    },
    mounted() {
        const tick = () => {
            this.level = engine.inputLevel();
            this.frame = requestAnimationFrame(tick);
        };
        tick();
    },
    unmounted() {
        cancelAnimationFrame(this.frame);
    },
};

/**
 * The song and where you are, and your part with what's happening ("Alto · Listening"); the part
 * chip opens Your part, with the mic level beside it on a wide screen. While recording, the header is the red "Recording 0:07" and the mic level.
 */
export const SingHeader = {
    components: { Icon, CountIn, ChoirBanner },
    props: {
        title: { type: String, required: true },
        bannerQuiet: Boolean, // recording, counting in or playing: the choir banner keeps out of the way
        named: { type: Boolean, default: true }, // the song has a title (else a placeholder, in italics)
        info: { type: String, default: '' },
        partName: { type: String, required: true },
        // The choir's 30 seconds (any octave, the tune): no voice type shown or offered (Hillel, 2026-11-22).
        anyPart: Boolean,
        color: { type: String, required: true },
        chip: { type: String, default: '' },
        recording: Boolean,
        recordedSeconds: { type: Number, default: 0 },
        countIn: { type: Number, default: null },
        about: { type: String, default: '' }, // your part's range (and who sings its guide), on the details line
        badge: { type: String, default: '' }, // on Settings: what's changed from the defaults
        marked: Boolean, // a dot on Settings while What you hear has anything changed
        // Words, Notes or Staff, chosen right here (Hillel, 2026-11-22: moved out of Session settings); '' hides it.
        view: { type: String, default: '' },
        noSettings: Boolean, // the AI choir's take: nothing here to set
    },
    emits: ['back', 'part', 'settings', 'view'],
    setup: () => ({ formatTime, VIEWS }),
    template: `
        <header class="relative z-20 flex flex-wrap items-center gap-x-3 gap-y-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] min-[900px]:px-6">
            <template v-if="recording">
                <span class="flex items-center gap-1.5 rounded-full bg-record px-3 py-1 text-sm font-bold tabular-nums text-record-label" role="status">
                    <span class="size-2 animate-pulse rounded-full bg-record-label" aria-hidden="true"></span>
                    <CountIn v-if="countIn !== null" :beat="countIn" /><template v-else>{{ t('sing.phase.recording', { time: formatTime(recordedSeconds) }) }}</template>
                </span>
            </template>
            <template v-else>
                <button type="button" class="icon-btn-quiet" :aria-label="t('common.back')" @click="$emit('back')"><Icon name="back" :size="22" /></button>
                <div class="min-w-0 flex-1">
                    <p class="line-clamp-2 text-[17px] font-semibold leading-snug" :class="named ? 'text-cream' : 'italic text-muted'" :translate="named ? 'no' : null">{{ title }}</p>
                    <p class="line-clamp-2 text-[13px] text-subtle">{{ info }}<template v-if="about && !anyPart"> · <span class="text-cream" translate="no" data-sing-part-name>{{ partName }}</span> {{ about }}</template></p>
                </div>
                <button v-if="!noSettings" type="button" class="icon-btn relative sm:order-last" :aria-label="t('sing.settings.open')" data-settings-open @click="$emit('settings')">
                    <span v-if="marked && !badge" class="absolute end-0 top-0 size-3 rounded-full bg-accent ring-2 ring-ink" data-hearing-changed aria-hidden="true"></span>
                    <Icon name="sliders" :size="20" />
                    <span v-if="badge" class="absolute -end-2 -top-2 rounded-full bg-raised px-1.5 text-[10px] font-bold text-cream">{{ badge }}</span>
                </button>
                <!-- Words / Notes / Staff: beside Your part and Settings; on a phone, its own slim row under them. -->
                <div v-if="view" class="seg seg-header grid shrink-0 grid-cols-3 max-sm:order-last max-sm:w-full sm:inline-grid" role="group" :aria-label="t('sing.settings.show')" data-ui="view-switch">
                    <button v-for="v in VIEWS" :key="v.value" type="button" class="seg-option" :aria-pressed="view === v.value ? 'true' : 'false'" :data-sing-view="v.value" @click="$emit('view', v.value)">{{ t(v.label) }}</button>
                </div>
                <div v-if="!anyPart" class="flex shrink-0 items-center max-sm:hidden" data-sing-part-picker>
                    <button type="button" class="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-edge bg-raised py-1.5 pe-2.5 ps-3 text-sm font-semibold text-cream hover:bg-line" :aria-label="t('sing.yourPart.open', { part: partName })" @click="$emit('part')">
                        <span class="size-2.5 rounded-full" :style="{ background: color }" aria-hidden="true"></span>
                        <span translate="no">{{ partName }}</span>
                        <span v-if="chip" class="hidden font-normal text-muted sm:inline" data-ui="phase-word">· {{ chip }}</span>
                        <Icon name="chevron" :size="16" class="text-muted" />
                    </button>
                </div>
            </template>
            <!-- The choir's slip of paper lies over the top of the page, under the bar, and moves nothing (never while they sing). -->
            <ChoirBanner over :quiet="bannerQuiet" />
        </header>`,
};

/**
 * The three modes as chips (the whole song; the coach sets the mode part by part), Settings with
 * a badge while slowed or with chords, your part's range and voice, and Words or Notes, one tap.
 */
export const ModeBar = {
    props: {
        mode: { type: String, default: 'listen' },
    },
    emits: ['mode'],
    setup: () => ({ MODES }),
    template: `
        <!-- Under the header, so a passing toast sits below it (topBarBottom); a row that scrolls sideways on a narrow phone
             (fitSegments leaves it a row: stacked, its three options took three rows of a short phone's Sing). -->
        <div class="flex overflow-x-auto px-4 pb-2 [justify-content:safe_center] [scrollbar-width:none] min-[900px]:px-6" data-toast-under data-mode-bar>
            <div class="seg seg-header w-max max-w-none shrink-0" role="group" :aria-label="t('sing.mode')" data-scroll-row>
                <button v-for="(label, value) in MODES" :key="value" type="button" class="seg-option shrink-0" :aria-pressed="mode === value ? 'true' : 'false'" @click="$emit('mode', value)">{{ t(label) }}</button>
            </div>
        </div>`,
};

/** Your turn: a band in your part's colour at the top, with Settings; the screen stays as it was. */
export const TurnBand = {
    components: { Icon, PartBadge },
    // title: the song's, for the way back to it; partName: which part you're singing, named in its own chip.
    props: { color: { type: String, required: true }, others: { type: String, default: '' }, marked: Boolean, title: { type: String, default: '' }, partName: { type: String, default: '' }, voice: { type: String, default: null } },
    emits: ['settings', 'back'],
    template: `
        <div class="pa-turn" :style="{ '--v': color, '--v-ink': paintInk(color), '--v-on': paintText(color) }">
            <button type="button" class="pa-turn-back" :aria-label="t('sing.turn.back', { title })" data-turn-back @click="$emit('back')"><Icon name="back" :size="20" /><span class="max-md:hidden" translate="no">{{ title }}</span></button>
            <div class="pa-turn-words" role="status">
                <p class="pa-turn-title">{{ t('sing.turn.title') }}</p>
                <p class="text-[15px] font-semibold max-sm:text-[13px]">{{ others ? t('sing.turn.band') : t('sing.turn.bandAlone') }}</p>
            </div>
            <span v-if="partName" class="pa-turn-part" translate="no" data-turn-part><PartBadge :part="voice ?? partName" /><span class="max-sm:sr-only">{{ partName }}</span></span>
            <button type="button" class="pa-turn-round relative" :aria-label="t('sing.settings.open')" data-settings-open @click="$emit('settings')">
                <span v-if="marked" class="absolute end-0 top-0 size-3 rounded-full bg-accent ring-2 ring-ink" data-hearing-changed aria-hidden="true"></span>
                <Icon name="sliders" :size="20" />
            </button>
        </div>`,
};

/**
 * One calm row: Loop, Play, Record (labelled). Recording: one big Stop. A coach's turn: Loop,
 * Pause, Again. On a wide screen, the time sits to the left.
 */
export const Transport = {
    components: { Icon },
    props: {
        position: { type: Number, default: 0 },
        length: { type: Number, default: 0 },
        playing: Boolean,
        recording: Boolean,
        busy: Boolean,
        starting: Boolean, // the session getting audio and the guides ready (session.js ready()): the tapped disc spins
        loop: Boolean,
        partName: { type: String, default: '' },
        turn: Boolean, // part by part, your turn: Again beside Pause
        bpm: { type: Number, default: 0 }, // the tempo it plays at now (98.png's Tempo), 0 for none
        slower: Boolean, // the tempo can go down a step
        faster: Boolean,
    },
    emits: ['play', 'record', 'loop', 'again', 'tempo'],
    setup: () => ({ formatTime, formatNumber }),
    // The disc just tapped (Play or Record), spinning while the session gets ready (instant feedback, Hillel 2026-11-12).
    data: () => ({ pressed: null }),
    watch: {
        starting(now) {
            if (!now) this.pressed = null;
        },
    },
    template: `
        <div class="sing-controls px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 md:flex md:items-center md:gap-6 md:border-t md:border-line md:bg-panel min-[900px]:px-6 md:py-3">
            <!-- Hillel's 2026-11-23 transport: the clock at the start, Loop line, Play and Record in the middle, Tempo at the end. -->
            <span class="hidden min-w-36 items-baseline gap-1.5 md:inline-flex"><span class="t-clock text-cream">{{ formatTime(position) }}</span><span class="t-clock-of">/ {{ formatTime(length) }}</span></span>
            <div v-if="recording" class="flex flex-1 flex-col items-center gap-1">
                <button type="button" class="grid size-20 place-items-center transition disabled:opacity-40 bubble bubble-lg bubble-record bubble-now" :disabled="busy" :aria-label="t('studio.stopRecording')" data-recording-disc @click="$emit('record')"><Icon name="stop" :size="30" /></button>
                <span class="text-sm font-semibold text-cream">{{ t('sing.transport.stop') }}</span>
            </div>
            <div v-else-if="!turn" class="hidden flex-1 items-center justify-center gap-4 md:flex">
                <button type="button" class="btn-pill" :aria-pressed="loop ? 'true' : 'false'" @click="$emit('loop')"><Icon name="loop" :size="16" /> {{ t('sing.transport.loopLine') }}</button>
                <button type="button" class="grid size-16 place-items-center transition disabled:opacity-40 bubble bubble-lg bubble-primary" data-disc="play" :disabled="busy" :aria-label="playing ? t('studio.pause') : t('studio.play')" data-play :aria-busy="spinning('play') ? 'true' : null" @click="press('play')"><span v-if="spinning('play')" class="spinner size-7" aria-hidden="true"></span><Icon v-else :name="playing ? 'pause' : 'play'" :size="28" /></button>
                <button type="button" class="btn-pill" style="--pill-c: var(--color-record)" :disabled="busy" :aria-label="t('sing.recordPart', { name: partName })" :aria-busy="spinning('record') ? 'true' : null" @click="press('record')"><span v-if="spinning('record')" class="spinner" aria-hidden="true"></span><span v-else class="size-2.5 rounded-full bg-record" aria-hidden="true"></span> {{ t('sing.transport.record') }}</button>
            </div>
            <!-- The tempo as its word and a plain number between - and +, never BPM (the coordinator call 9). -->
            <div v-if="!recording && !turn && bpm" class="hidden shrink-0 items-center gap-2.5 md:flex">
                <span class="text-sm text-subtle">{{ t('sing.transport.tempo') }}</span>
                <button type="button" class="icon-btn shadow-[inset_0_0_0_1px_var(--color-line)]" :disabled="!slower" :aria-label="t('sing.transport.slower')" @click="$emit('tempo', -1)"><Icon name="minus" :size="18" /></button>
                <span class="min-w-12 text-center text-[15px] font-semibold tabular-nums text-cream">{{ formatNumber(bpm) }}</span>
                <button type="button" class="icon-btn shadow-[inset_0_0_0_1px_var(--color-line)]" :disabled="!faster" :aria-label="t('sing.transport.faster')" @click="$emit('tempo', 1)"><Icon name="plus" :size="18" /></button>
            </div>
            <div v-if="!recording" class="flex flex-1 items-start justify-between md:justify-center md:gap-14" :class="turn ? '' : 'md:hidden'">
                <div class="flex w-20 flex-col items-center gap-1">
                    <button type="button" class="grid size-14 place-items-center rounded-full border transition" :class="loop ? 'border-cream bg-raised text-cream' : 'border-line text-cream hover:bg-raised'" :aria-pressed="loop" :aria-label="t('practice.loop')" @click="$emit('loop')"><Icon name="loop" :size="22" /></button>
                    <span class="text-xs font-semibold text-subtle">{{ t('practice.loop') }}</span>
                </div>
                <button type="button" class="grid size-[4.5rem] place-items-center transition disabled:opacity-40 bubble bubble-lg bubble-primary" data-disc="play" :disabled="busy" :aria-label="playing ? t('studio.pause') : t('studio.play')" data-play :aria-busy="spinning('play') ? 'true' : null" @click="press('play')"><span v-if="spinning('play')" class="spinner size-7" aria-hidden="true"></span><Icon v-else :name="playing ? 'pause' : 'play'" :size="30" /></button>
                <div class="flex w-20 flex-col items-center gap-1">
                    <button v-if="turn" type="button" class="grid size-14 place-items-center rounded-full glass-bubble text-cream" :aria-label="t('sing.turn.again')" @click="$emit('again')"><Icon name="repeat" :size="22" /></button>
                    <button v-else type="button" class="grid size-14 place-items-center transition disabled:opacity-40 bubble bubble-lg bubble-record" data-record-disc :disabled="busy" :aria-label="t('sing.recordPart', { name: partName })" :aria-busy="spinning('record') ? 'true' : null" @click="press('record')"><span v-if="spinning('record')" class="spinner size-5" aria-hidden="true"></span><Icon v-else name="record" :size="22" /></button>
                    <span class="text-xs font-semibold text-subtle">{{ turn ? t('sing.turn.again') : t('sing.transport.record') }}</span>
                </div>
            </div>
        </div>`,
    methods: {
        press(which) {
            this.pressed = which;
            this.$emit(which);
        },
        spinning(which) {
            return this.starting && this.pressed === which && !this.playing && !this.recording;
        },
    },
};

/** Under the parts on a wide screen (98.png): the song's lines as segments, filled as they're sung; a tap goes there. */
export const LineBar = {
    // compact: the studio's phone lane (docs/studio-words-plan.md), segments only, no padding; each
    // segment still names its line to a screen reader.
    props: { lines: { type: Array, required: true }, position: { type: Number, default: 0 }, compact: Boolean, color: { type: String, default: 'var(--color-cream)' } }, // [{ label, startSeconds, endSeconds }]; color: the fill (your part's)
    emits: ['seek'],
    template: `
        <ol class="grid" :class="compact ? 'gap-1.5' : 'pa-lines gap-2 px-6 pb-3 pt-3.5'" :style="{ gridTemplateColumns: 'repeat(' + lines.length + ', minmax(0, 1fr))' }" :aria-label="t('sing.lines')" data-line-bar>
            <li v-for="(line, i) in lines" :key="i">
                <button type="button" class="block w-full text-start" :class="compact ? 'tap-44 min-h-6 py-2' : ''" :aria-current="i === now ? 'true' : null" :aria-label="compact ? line.label : null" :translate="compact ? 'no' : null" @click="$emit('seek', line.startSeconds)">
                    <span class="block h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true"><span class="block h-full rounded-full" :style="{ width: fill(line) + '%', background: color }"></span></span>
                    <span v-if="!compact" class="mt-2 block truncate text-sm" :class="i === now ? 'font-semibold text-cream' : 'text-subtle'" translate="no">{{ line.label }}</span>
                </button>
            </li>
        </ol>`,
    computed: {
        now() {
            return this.lines.findIndex((l) => this.position >= l.startSeconds - 1e-6 && this.position < l.endSeconds);
        },
    },
    methods: {
        fill(line) {
            const span = Math.max(1e-6, line.endSeconds - line.startSeconds);
            return Math.round(Math.max(0, Math.min(1, (this.position - line.startSeconds) / span)) * 100);
        },
    },
};


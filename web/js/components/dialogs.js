import { ReportVoice } from './report-voice.js';
import { api } from '../api.js';
import { Notice } from './form.js';
import { ContactLink } from './contact-link.js';
import { audio, checkClaps, chooseMic, chooseRoute, checkTiming, currentMicId, engine, looksWireless, measuredFor, micChoices, openMic, ROUTES } from '../audio.js';
import { CLAP_CLICKS, CLAP_GAP_SECONDS } from '../timing-check.js';
import { styleOf } from '../band-style.js';
import { Switch } from './controls.js';
import { formatBytes } from './cloud.js';
import { midiName, rankParts } from '../dsp.js';
import { VoiceCapture } from './voice-capture.js';
import { LevelMeter } from './level-meter.js';
import { micDb } from '../mic-check.js';
import { formatList, formatNumber, t, tk } from '../i18n.js';
import { lengthBeats, partsFor, singerOptions, templatePartName } from '../templates.js';
import { formatTime, keyChoiceLabel, keyLabel, KEYS, PART_COLORS, TIME_SIGNATURES, transposeKey } from '../theme.js';
import { Icon } from './icon.js';
import { micError, WirelessNote } from './mic.js';
import { Modal } from './ui.js';

const RANGE_HOLD_SECONDS = 1; // a note held this long counts toward the range
import { learning, loadSongCourses, setRange } from '../stores/learning.js';
import { account } from '../stores/account.js';
import { songCourseVisible } from '../courses.js';
import { navigate } from '../router.js';
import { inFirstWeek } from './voice-care.js';
import { prefs } from '../stores/prefs.js';
import { exportNeedsPlus, isPlus, trackAccess, tracksSold } from '../stores/plan.js';
import { songTitle } from '../song-titles.js';
import { aiPartsOf, catalogue, recordingFor } from '../stores/catalogue.js';
import { SLOW_MS } from './screen-loading.js';
import { pastFirstWeek, voiceAskOpen, voicelessParts } from '../be-the-voice.js';
import { AiVoiceLabel, voiceCredit } from '../ai-voices.js';
import { ownChoirOn } from '../own-choir-state.js';
import { AiHide } from './ai-hide.js';
import { versionsOf } from '../song-versions.js';

// A song's pace in words for a new singer (no BPM: the design rules' first-week words).
const TEMPO = { slow: tk('templates.tempo.slow'), steady: tk('templates.tempo.steady'), lively: tk('templates.tempo.lively') };
// What each part's guide is (the UX review, item 4).
const GUIDE_WORDS = { real: tk('templates.guides.real'), ai: tk('templates.guides.ai'), hummed: tk('templates.guides.hummed') };
const DIFFICULTY = { beginner: tk('templates.difficulty.beginner'), intermediate: tk('templates.difficulty.intermediate'), advanced: tk('templates.difficulty.advanced') };
const ROOM_CHOICES = [
    { value: 'dry', label: tk('polish.room.dry') },
    { value: 'small', label: tk('polish.room.small') },
    { value: 'hall', label: tk('polish.room.hall') },
    { value: 'chapel', label: tk('polish.room.chapel') },
];


export { micError }; // record-setup.js and others reach it here

// The studio dialogs' fields, labels and buttons: the shared ones (css/input.css, the forms system).
const field = 'input mt-1';
const label = 'label';
const primary = 'primary btn-primary';
const secondary = 'btn-secondary';

/** A kind note when the chosen mic looks wireless: its delay can change while you sing. */

/** A project's settings (and the template project's key and singers). Only the title is required. */
// Song settings' backing style (js/band.js), for a song with chords.
const BAND_CHOICES = [{ value: 'gentle', label: tk('band.style.gentle') }, { value: 'pop', label: tk('band.style.pop') }, { value: 'swing', label: tk('band.style.swing') }];
const BAND_HINTS = { gentle: tk('band.hint.gentle'), pop: tk('band.hint.pop'), swing: tk('band.hint.swing') };

export const ProjectDialog = {
    components: { Icon, Modal, Switch },
    // canTemplate: the project has something sung to make a template from.
    props: { project: { type: Object, default: null }, canTemplate: Boolean },
    emits: ['save', 'close', 'range', 'template'],
    data() {
        const p = this.project ?? {};
        return {
            transpose: p.transpose ?? 0,
            singers: p.singers ?? p.template?.parts.length ?? 0,
            title: p.title ?? '',
            bpm: p.bpm ?? 90,
            key: p.key ?? '',
            timeSignature: p.timeSignature ?? '4/4',
            countInBars: p.countInBars ?? 1,
            metronome: p.metronome ?? true,
            taps: [],
            was: null,
            backingStyle: styleOf(p.practice?.chordsSound),
            BAND_CHOICES,
            BAND_HINTS,
            KEYS,
            keyChoiceLabel,
            TIME_SIGNATURES,
            field,
            label,
            primary,
            secondary,
        };
    },
    template: `
        <Modal :title="t('project.settingsTitle')" @close="$emit('close')">
            <!-- 105.png: the title, then a row each with its control on the right; Save as template, Cancel and Save (once something's changed). -->
            <form class="divide-y divide-line" data-project-settings @submit.prevent="save">
                <label class="block pb-4" :class="label">{{ t('project.title') }}
                    <input v-model="title" :class="field" maxlength="80" :placeholder="t('project.namePlaceholder')" />
                </label>
                <template v-if="project?.template && !project.beta">
                    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
                        <div class="min-w-0"><p class="font-semibold text-cream">{{ t('project.key') }}</p><button type="button" class="text-sm font-semibold text-accent-strong hover:underline" @click="$emit('range')">{{ t('project.findKey') }}</button></div>
                        <div class="stepper">
                            <button type="button" :disabled="transpose === -7" :aria-label="t('project.downSemitone')" @click="transpose -= 1"><Icon name="minus" :size="18" /></button>
                            <span class="min-w-16 px-1 text-center font-[650] text-cream" role="status" translate="no">{{ shownKey }}</span>
                            <button type="button" :disabled="transpose === 7" :aria-label="t('project.upSemitone')" @click="transpose += 1"><Icon name="plus" :size="18" /></button>
                        </div>
                    </div>
                    <div v-if="project.template.chords?.length" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4" data-backing-style>
                        <div class="min-w-0"><p class="font-semibold text-cream">{{ t('project.backing') }}</p><p class="text-sm text-muted">{{ t(BAND_HINTS[backingStyle]) }}</p></div>
                        <div class="seg flex" role="radiogroup" :aria-label="t('project.backing')">
                            <button v-for="s in BAND_CHOICES" :key="s.value" type="button" role="radio" :aria-checked="backingStyle === s.value ? 'true' : 'false'" class="seg-option" @click="backingStyle = s.value">{{ t(s.label) }}</button>
                        </div>
                    </div>
                    <div v-if="singerChoices.length > 1" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
                        <div class="min-w-0"><p class="font-semibold text-cream">{{ t('project.parts') }}</p><p class="text-sm text-muted" translate="no">{{ partNames }}</p></div>
                        <div class="seg flex" role="radiogroup" :aria-label="t('project.parts')">
                            <button v-for="n in singerChoices" :key="n" type="button" role="radio" :aria-checked="singers === n ? 'true' : 'false'" class="seg-option grid size-10 place-items-center px-0" @click="singers = n">{{ n }}</button>
                        </div>
                    </div>
                </template>
                <template v-if="!project?.template">
                    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
                        <div class="min-w-0"><p class="font-semibold text-cream">{{ t('project.tempo') }}</p><p class="text-sm text-muted">{{ t('project.hint.tempo') }}</p></div>
                        <div class="flex items-center gap-2">
                            <input v-model.number="bpm" :class="field" class="w-24" type="number" min="30" max="300" inputmode="numeric" :aria-label="t('project.tempo')" :placeholder="t('project.none')" />
                            <button type="button" class="btn-secondary btn-sm" @click="tap">{{ t('project.tap') }}</button>
                        </div>
                    </div>
                    <label class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
                        <span class="min-w-0"><span class="block font-semibold text-cream">{{ t('project.key') }}</span><span class="block text-sm text-muted">{{ t('project.hint.key') }}</span></span>
                        <select v-model="key" :class="field" class="w-auto">
                            <option value="">{{ t('project.none') }}</option>
                            <option v-for="k in KEYS" :key="k" :value="k">{{ keyChoiceLabel(k) }}</option>
                        </select>
                    </label>
                    <label class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
                        <span class="min-w-0"><span class="block font-semibold text-cream">{{ t('project.timeSignature') }}</span><span class="block text-sm text-muted">{{ t('project.hint.timeSignature') }}</span></span>
                        <select v-model="timeSignature" :class="field" class="w-auto">
                            <option v-for="sig in TIME_SIGNATURES" :key="sig">{{ sig }}</option>
                        </select>
                    </label>
                </template>
                <Switch :on="countInBars > 0" :label="t('studio.setup.countIn')" :hint="t('project.hint.countIn')" class="py-3" @change="countInBars = $event ? 1 : 0" />
                <Switch :on="metronome" :label="t('project.metronomeShort')" :hint="t('project.hint.click')" class="py-3" @change="metronome = $event" />
                <p v-if="!project?.template" class="py-3 text-xs text-muted">{{ t('project.remembered') }}</p>
                <div class="-mx-6 flex flex-wrap items-center justify-end gap-3 px-6 pt-5">
                    <button v-if="canTemplate" type="button" class="me-auto min-h-11 text-sm text-muted underline hover:text-cream" @click="$emit('template')">{{ t('project.saveAsTemplate') }}</button>
                    <button type="button" :class="secondary" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" :class="primary" :disabled="!changed">{{ t('common.save') }}</button>
                </div>
            </form>
        </Modal>`,
    created() {
        this.was = JSON.stringify(this.fields());
    },
    computed: {
        singerChoices() {
            return this.project?.template ? singerOptions(this.project.template) : [];
        },
        /** "Soprano, Alto, Tenor, Bass": the parts sung with this many singers. */
        partNames() {
            return formatList(partsFor(this.project.template, this.singers).map((p) => templatePartName(p)));
        },
        changed() {
            return JSON.stringify(this.fields()) !== this.was;
        },
        shownKey() {
            const key = transposeKey(this.project?.template?.key, this.transpose);
            return this.transpose ? t('project.shiftedKey', { key: keyLabel(key), shift: formatNumber(this.transpose, { signDisplay: 'always' }) }) : keyLabel(key);
        },
    },
    methods: {
        tap() {
            const now = performance.now();
            this.taps = [...this.taps.filter((t) => now - t < 3000), now].slice(-5);
            if (this.taps.length >= 2) {
                const gaps = this.taps.slice(1).map((t, i) => t - this.taps[i]);
                this.bpm = Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
            }
        },
        save() {
            this.$emit('save', this.fields());
        },
        /** What Save sends: a template song keeps its own tempo, key and time; its key moves by transpose. */
        fields() {
            return {
                title: this.title.trim(),
                bpm: Number.isFinite(this.bpm) && this.bpm >= 30 && this.bpm <= 300 ? this.bpm : null,
                key: this.key || null,
                timeSignature: this.timeSignature,
                countInBars: this.countInBars,
                metronome: this.metronome,
                ...(this.project?.template ? { transpose: this.transpose, singers: this.singers, bpm: this.project.bpm, key: this.project.key, timeSignature: this.project.timeSignature } : {}),
                ...(this.project?.template?.chords?.length ? { backingStyle: this.backingStyle } : {}),
            };
        },
    },
};

/** Shown before the first recording of each session. */
export const HeadphonesDialog = {
    components: { Modal, Icon },
    // speakerOption: the course can go on without headphones (it quiets what plays under the voice).
    // action: the primary's words (Start recording, unless the screen says otherwise).
    // simple: a lesson's ask (onboarding review 2, 8): two buttons and why, the kinds and timing left to Settings.
    // needed: a lesson that needs headphones (`headphones: "needed"`: what plays under you rests through a speaker), asked
    // firmly but never a wall: the speaker stays a choice.
    props: { speakerOption: Boolean, action: { type: String, default: '' }, simple: Boolean, needed: Boolean },
    emits: ['ok', 'close', 'speaker'],
    data: () => ({ never: false, picked: audio.route === 'bluetooth' ? 'bluetooth' : 'wired', primary, secondary }),
    setup: () => ({ measuredFor, KINDS: { wired: { name: tk('headphones.wired'), line: tk('headphones.wiredLine') }, bluetooth: { name: tk('headphones.bluetooth'), line: tk('headphones.bluetoothLine') } } }),
    // 102.png: the two kinds as radio cards, Ready or Needs timing check; Don't ask again, Not now, Start recording.
    template: `
        <Modal v-if="simple" :title="needed ? t('headphones.needed.title') : t('headphones.title')" @close="$emit('close')">
            <div class="space-y-5" data-headphones data-headphones-simple :data-headphones-needed="needed ? '' : null">
                <p class="text-cream">{{ needed ? t('headphones.needed.body') : t('headphones.lessonBody') }}</p>
                <div class="grid grid-cols-2 gap-3">
                    <button type="button" :class="secondary" @click="$emit('speaker')">{{ needed ? t('headphones.needed.speaker') : t('headphones.none') }}</button>
                    <button type="button" :class="primary" data-autofocus @click="$emit('ok', false)">{{ action || t('headphones.on') }}</button>
                </div>
            </div>
        </Modal>
        <Modal v-else :title="t('headphones.title')" :subtitle="t('headphones.body')" wide @close="$emit('close')">
            <div class="space-y-5" data-headphones>
                <div class="space-y-2" role="radiogroup" :aria-label="t('headphones.kind')">
                    <button v-for="(kind, name) in KINDS" :key="name" type="button" role="radio" :aria-checked="picked === name ? 'true' : 'false'" class="radio-card w-full items-center gap-4 p-4" @click="pick(name)">
                        <span class="radio-mark" aria-hidden="true"></span>
                        <span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ t(kind.name) }}</span><span class="block text-sm text-muted">{{ t(kind.line) }}</span></span>
                        <span class="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold" :class="ready(name) ? 'bg-good/15 text-good' : 'bg-warn/15 text-warn'">{{ ready(name) ? t('headphones.ready') : t('headphones.needsCheck') }}</span>
                    </button>
                </div>
                <div class="-mx-6 flex flex-wrap items-center justify-end gap-3 border-t border-line px-6 pt-5">
                    <label class="check-row me-auto basis-full text-muted sm:basis-auto"><input v-model="never" type="checkbox" class="checkbox" /> {{ t('headphones.dontAsk') }}</label>
                    <button v-if="speakerOption" type="button" :class="secondary" @click="$emit('speaker')">{{ t('headphones.none') }}</button>
                    <button v-else type="button" :class="secondary" @click="$emit('close')">{{ t('headphones.notNow') }}</button>
                    <button type="button" :class="primary" @click="$emit('ok', never)">{{ action || t('headphones.start') }}</button>
                </div>
            </div>
        </Modal>`,
    methods: {
        /** Wired is ready as it is; Bluetooth once its timing is measured with this mic. */
        ready(name) {
            return name === 'wired' || this.measuredFor(name);
        },
        pick(name) {
            this.picked = name;
            chooseRoute(name);
        },
    },
};

/** The timing check: measures the delay between what's played and what the mic hears. */
export const TimingDialog = {
    components: { Modal, Icon, LevelMeter, WirelessNote },
    // required: a measured delay is needed (a beta guide), so there's no "use an estimate".
    props: { beforeRecording: Boolean, required: Boolean },
    emits: ['done', 'skip', 'close'],
    data: () => ({ step: 'choose', progress: 0, result: null, db: null, details: false, error: null, clickTest: false, failedWhy: null, audio, ROUTES, primary, secondary, field, label, formatNumber }),
    setup: () => ({ micChoices, currentMicId, looksWireless }),
    computed: {
        /** Bluetooth's check is clap along (earbuds stop playing out of the ear); the click test stays a choice (the AirPods tip). */
        clapping: (vm) => vm.audio.route === 'bluetooth' && !vm.clickTest,
    },
    template: `
        <Modal :title="t('timing.title')" :subtitle="step !== 'choose' ? '' : clapping ? t('timing.clap.intro') : t('timing.intro')" wide :dismissable="step !== 'measuring'" @close="$emit('close')">
            <!-- 101.png: the mic with its level, what you record with as three choices and what to do for it, then Skip and Start the check. -->
            <div v-if="step === 'choose'" class="space-y-5" data-timing>
                <div class="space-y-2">
                    <label for="timing-mic" :class="label">{{ t('timing.mic') }}</label>
                    <div class="relative">
                        <Icon name="mic" :size="18" class="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted" />
                        <select id="timing-mic" :class="field" class="ps-11" :value="currentMicId()" @change="switchMic($event.target.value)">
                            <option v-for="m in micChoices()" :key="m.deviceId" :value="m.deviceId" translate="no">{{ m.systemDefault ? t('mic.systemDefaultNamed', { name: m.label }) : m.label }}</option>
                        </select>
                    </div>
                    <LevelMeter :db="db" segments />
                </div>
                <WirelessNote v-if="looksWireless(audio.mic?.label)" />
                <div class="space-y-2">
                    <p id="timing-route" :class="label">{{ t('timing.routeQuestion') }}</p>
                    <!-- A row of three, stacked by fitSegments (controls.js) when the words don't fit (a phone, the arcade font). -->
                    <div class="seg w-full rounded-2xl" role="radiogroup" aria-labelledby="timing-route">
                        <button v-for="(route, name) in ROUTES" :key="name" type="button" role="radio" :aria-checked="audio.route === name ? 'true' : 'false'" class="seg-option flex-1 px-2 py-2 leading-tight" @click="pickRoute(name)">{{ t(route.label) }}</button>
                    </div>
                    <p class="rounded-2xl bg-raised/60 px-4 py-3 text-cream" aria-live="polite" data-timing-hint>{{ clapping ? t('timing.clap.hint') : t(ROUTES[audio.route]?.hint ?? ROUTES.wired.hint) }}</p>
                    <!-- Bluetooth (docs/wireless-timing-plan.md): clap along, or the click test with ear detection off. -->
                    <p v-if="audio.route === 'bluetooth'" class="text-sm text-muted" data-clap-tip>
                        {{ t('timing.clap.tip') }}
                        <button type="button" class="link ms-1" data-clap-switch @click="clickTest = !clickTest">{{ clickTest ? t('timing.clap.useClaps') : t('timing.clap.useClicks') }}</button>
                    </p>
                </div>
                <p v-if="error" class="rounded-xl bg-record/15 p-3 text-sm text-cream">{{ error }}</p>
                <div class="-mx-6 flex flex-wrap items-center justify-end gap-3 border-t border-line px-6 pt-5">
                    <button v-if="beforeRecording && !required" type="button" class="me-auto min-h-11 text-sm text-muted underline hover:text-cream" @click="$emit('skip')">{{ clapping ? t('timing.clap.skip') : t('timing.skip') }}</button>
                    <p v-if="required" class="me-auto text-sm text-muted">{{ t('timing.requiredForGuides') }}</p>
                    <button type="button" :class="primary" data-timing-start @click="clapping ? clapAlong() : measure()">{{ clapping ? t('timing.clap.start') : t('timing.start') }}</button>
                </div>
            </div>
            <div v-else-if="step === 'measuring'" class="flex flex-col items-center gap-5 py-6 text-center">
                <div class="flex h-16 items-center gap-1.5">
                    <span v-for="i in 9" :key="i" class="w-2 animate-pulse rounded-full bg-part-4" :style="{ height: (20 + ((i * 37) % 44)) + 'px', animationDelay: (i * 90) + 'ms' }"></span>
                </div>
                <p class="text-cream" data-timing-listening>{{ clapping ? t('timing.clap.listening') : t('timing.listening') }}</p>
                <div class="h-2 w-full max-w-xs overflow-hidden rounded-full bg-ink"><div class="h-full rounded-full bg-part-4 transition-[width]" :style="{ width: progress * 100 + '%' }"></div></div>
            </div>
            <div v-else-if="step === 'result'" class="space-y-4 text-center">
                <div class="mx-auto grid size-16 place-items-center rounded-full bg-part-3/20 text-part-3"><Icon name="check" :size="32" /></div>
                <p class="text-lg text-cream">{{ t('timing.result', { ms: Math.round(result.ms) }) }}</p>
                <button type="button" class="text-sm text-muted underline" @click="details = !details">{{ details ? t('timing.hideDetails') : t('timing.showDetails') }}</button>
                <dl v-if="details" class="mx-auto grid max-w-xs grid-cols-2 gap-1 text-start text-sm text-muted">
                    <dt>{{ t('timing.measured') }}</dt><dd class="text-cream">{{ t('common.ms', { ms: formatNumber(result.ms, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }) }}</dd>
                    <dt>{{ result.claps ? t('timing.clap.spread') : t('timing.spread') }}</dt><dd class="text-cream">{{ t('common.ms', { ms: formatNumber(result.spreadMs, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }) }}</dd>
                    <dt>{{ result.claps ? t('timing.clap.estimate') : t('timing.estimate') }}</dt><dd class="text-cream">{{ t('common.ms', { ms: formatNumber(result.estimateMs, { maximumFractionDigits: 1 }) }) }}</dd>
                    <dt>{{ t('studio.menu.mic') }}</dt><dd class="truncate text-cream" translate="no">{{ audio.mic?.label }}</dd>
                </dl>
                <div class="flex justify-center gap-3 pt-2">
                    <button type="button" :class="secondary" @click="step = 'choose'">{{ t('timing.again') }}</button>
                    <button type="button" :class="primary" @click="$emit('done')">{{ beforeRecording ? t('timing.startRecording') : t('common.done') }}</button>
                </div>
            </div>
            <div v-else class="space-y-4 text-center">
                <p class="text-cream" data-timing-failed>{{ failedWhy === 'uneven' ? t('timing.clap.uneven') : failedWhy === 'few' ? t('timing.clap.few') : t('timing.failed') }}</p>
                <p v-if="!failedWhy" class="text-sm text-muted">{{ t('timing.failedHint') }}</p>
                <div class="flex justify-center gap-3">
                    <button v-if="beforeRecording && !required" type="button" :class="secondary" @click="$emit('skip')">{{ t('timing.useEstimate') }}</button>
                    <button type="button" :class="primary" @click="step = 'choose'">{{ t('common.tryAgain') }}</button>
                </div>
            </div>
        </Modal>`,
    async mounted() {
        try {
            await openMic();
        } catch (error) {
            this.error = micError(error);
        }
        const meter = () => {
            this.db = micDb();
            this.frame = requestAnimationFrame(meter);
        };
        meter();
    },
    unmounted() {
        cancelAnimationFrame(this.frame);
    },
    methods: {
        async switchMic(deviceId) {
            try {
                await chooseMic(deviceId);
                this.error = null;
            } catch (error) {
                this.error = micError(error);
            }
        },
        pickRoute(name) {
            chooseRoute(name);
        },
        /** Clap along: the clicks play in the earbuds and the mic hears the claps; the bar follows the clicks (a picture, never a timer for sound). */
        async clapAlong() {
            this.step = 'measuring';
            this.progress = 0;
            this.failedWhy = null;
            const started = performance.now();
            const seconds = (CLAP_CLICKS + 1) * CLAP_GAP_SECONDS;
            const tick = () => {
                this.progress = Math.min(1, (performance.now() - started) / 1000 / seconds);
                if (this.step === 'measuring') this.clapFrame = requestAnimationFrame(tick);
            };
            this.clapFrame = requestAnimationFrame(tick);
            try {
                this.result = await checkClaps();
                this.failedWhy = this.result.ok ? null : this.result.reason;
                this.step = this.result.ok ? 'result' : 'failed';
            } catch (error) {
                this.error = error?.name === 'AbortError' ? t('timing.interrupted') : micError(error);
                this.step = 'choose';
            } finally {
                cancelAnimationFrame(this.clapFrame);
            }
        },
        async measure() {
            this.step = 'measuring';
            this.progress = 0;
            this.failedWhy = null;
            try {
                this.result = await checkTiming({ onProgress: (p) => (this.progress = p) });
                this.step = this.result.ok ? 'result' : 'failed';
            } catch (error) {
                // AbortError: a call or the screen locking stopped the audio mid-check.
                this.error = error?.name === 'AbortError' ? t('timing.interrupted') : micError(error);
                this.step = 'choose';
            }
        },
    },
};

/** Choose the microphone, see it hears you, and whether its timing has been checked. */
export const MicDialog = {
    components: { Modal, Icon, LevelMeter, WirelessNote },
    emits: ['timing', 'close'],
    setup: () => ({ audio, micChoices, currentMicId, looksWireless, ROUTES, primary, secondary, label }),
    data: () => ({ level: 0, db: null, silentFor: 0, error: null, switching: null }),
    template: `
        <Modal :title="t('studio.menu.mic')" @close="$emit('close')">
            <div class="space-y-5">
                <p v-if="error" class="rounded-xl bg-record/15 p-3 text-sm text-cream">{{ error }}</p>
                <p v-else-if="!audio.mic" class="text-muted">{{ t('mic.asking') }}</p>
                <fieldset v-else class="space-y-2">
                    <legend :class="label">{{ t('mic.recordWith') }}</legend>
                    <label v-for="m in micChoices()" :key="m.deviceId" class="radio-card items-center p-3">
                        <input type="radio" name="mic" class="radio" :checked="currentMicId() === m.deviceId" :disabled="!!switching" @change="pick(m.deviceId)" />
                        <span class="min-w-0 flex-1">
                            <span class="block truncate font-semibold text-cream" translate="no">{{ m.label }}</span>
                            <span v-if="m.systemDefault || switching === m.deviceId || looksWireless(m.label)" class="text-xs text-muted">{{ switching === m.deviceId ? t('mic.switching') : [m.systemDefault ? t('mic.systemDefault') : null, looksWireless(m.label) ? t('mic.wireless') : null].filter(Boolean).join(' · ') }}</span>
                        </span>
                    </label>
                </fieldset>
                <WirelessNote v-if="audio.mic && looksWireless(audio.mic.label)" />
                <div v-if="audio.mic" class="flex items-center gap-3 text-muted">
                    <Icon name="mic" :size="18" class="shrink-0" />
                    <LevelMeter :db="db" />
                </div>
                <p v-if="audio.mic && level === 0 && silentFor > 40" class="text-sm text-muted">{{ t('mic.pureSilence') }}</p>
                <div v-if="audio.mic" class="flex items-center justify-between gap-3 rounded-2xl bg-ink/60 p-3 text-sm">
                    <span class="text-muted">
                        {{ t('mic.timingFor', { route: t(ROUTES[audio.route].label) }) }}
                        <span class="text-cream">{{ timing }}</span>
                    </span>
                    <button type="button" class="shrink-0 font-semibold text-part-4 hover:underline" @click="$emit('timing')">{{ audio.latencyFrames === null || audio.latencyEstimated ? t('mic.checkTiming') : t('mic.checkAgain') }}</button>
                </div>
                <div class="flex justify-end">
                    <button type="button" :class="primary" @click="$emit('close')">{{ t('common.done') }}</button>
                </div>
            </div>
        </Modal>`,
    computed: {
        timing() {
            if (audio.latencyFrames === null) return t('mic.notChecked');
            const ms = Math.round((audio.latencyFrames * 1000) / engine.sampleRate);
            if (!audio.latencyEstimated) return t('mic.measured', { ms });
            return audio.latencyTypical ? t('mic.typical', { ms }) : t('mic.estimated', { ms });
        },
    },
    async mounted() {
        try {
            await openMic();
        } catch (error) {
            this.error = micError(error);
        }
        const meter = () => {
            this.level = engine.inputLevel();
            this.db = micDb();
            this.silentFor = this.level === 0 ? this.silentFor + 1 : 0;
            this.frame = requestAnimationFrame(meter);
        };
        meter();
    },
    unmounted() {
        cancelAnimationFrame(this.frame);
    },
    methods: {
        async pick(deviceId) {
            this.switching = deviceId;
            try {
                await chooseMic(deviceId);
                this.error = null;
            } catch (error) {
                this.error = micError(error);
            } finally {
                this.switching = null;
            }
        },
    },
};

/** Plain words for mic failures. */

/**
 * Export (Hillel's 83.png): what to export first (the whole song, a practice track, or each part
 * in a ZIP), then how it sounds (Polished with its room, the piano chords), then the file (its name
 * with the extension, WAV or MP3). A muted part is said, with Include it. Plus choices can be picked:
 * a line says so and the button becomes Get Plus. The foot says what you'll get. A song with written
 * parts can also go out as sheet music (docs/sheet-music-plan.md): the score or one part, as MusicXML
 * or MIDI, never Plus.
 */
const SHEET_FORMATS = { musicxml: 'MusicXML', midi: 'MIDI' }; // format names, never translated

export const ExportDialog = {
    components: { Modal, Switch, Notice },
    setup: () => ({ formatList, formatTime }),
    // parts: [{ id, name, muted }]; seconds: the song's length, for the size. scoreParts: the song's
    // written parts ([{ key, name }]), for sheet music; none, and it isn't offered.
    // choirLocked: a choir made from your voice is in the mix and this song isn't the singer's to download (Plus).
    // creditsLine: the credits as one line, "Real voices: ..." or, with an AI voice among them, "Voices: ..." (the studio's).
    // library: a library song (not your own), whose practice track is MP3 with a free account. start: the choice it opens on
    // (`{ what: 'track', kind: 'louder' | 'without', partId }`: the song sheet's and the site's Take it with you).
    // templateId: the library song's id, for its learning tracks (behind tracks_plus: its own, a free one, or the track sheet's).
    props: { library: Boolean, templateId: { type: String, default: null }, start: { type: Object, default: null }, partWords: { type: String, default: '' }, title: { type: String, default: '' }, defaultName: String, busy: Boolean, credits: { type: Array, default: () => [] }, creditsLine: { type: String, default: null }, hasChords: Boolean, parts: { type: Array, default: () => [] }, scoreParts: { type: Array, default: () => [] }, seconds: { type: Number, default: 0 }, sampleRate: { type: Number, default: 48000 }, choirLocked: Boolean },
    emits: ['export', 'close', 'upgrade', 'unmute', 'account', 'track'],
    data() {
        const start = this.start;
        return { trackError: null, claimingNow: false, name: this.defaultName, format: start ? 'mp3' : 'wav', chords: false, polish: prefs.polish, room: prefs.room, what: start?.what ?? 'song', partId: start?.partId ?? this.parts[0]?.id ?? null, kind: start?.kind ?? 'without', clicks: true, sheetFormat: 'musicxml', sheetPart: '', field, label, primary, secondary, ROOM_CHOICES, SHEET_FORMATS };
    },
    template: `
        <Modal :title="title ? t('export.titleOf', { title }) : t('export.title')" :title-is-content="!!title" @close="$emit('close')">
            <form class="space-y-5" data-export @submit.prevent="send">
                <fieldset class="space-y-2">
                    <legend class="mb-2 text-sm font-semibold text-muted">{{ t('export.what') }}</legend>
                    <label v-for="choice in whats" :key="choice.value" class="radio-card items-center p-3.5">
                        <input v-model="what" type="radio" name="what" :value="choice.value" class="radio" />
                        <span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ choice.name }}</span><span class="block text-sm text-muted">{{ choice.hint }}</span></span>
                        <span v-if="choice.plus && !plus" class="chip-accent shrink-0">{{ t('home.plus') }}</span>
                    </label>
                    <div v-if="what === 'track'" class="space-y-3 rounded-2xl border border-line p-3.5">
                        <label :class="label">{{ t('export.trackPart') }}
                            <select v-model="partId" :class="field"><option v-for="p in parts" :key="p.id" :value="p.id">{{ p.name }}</option></select>
                        </label>
                        <label class="check-row"><input v-model="kind" type="radio" value="without" class="radio" /><span>{{ t('export.without') }}<span class="block text-xs text-muted">{{ t('export.withoutHint') }}</span></span></label>
                        <label class="check-row"><input v-model="kind" type="radio" value="louder" class="radio" /><span>{{ t('export.louder') }}<span class="block text-xs text-muted">{{ t('export.louderHint') }}</span></span></label>
                        <label class="check-row"><input v-model="kind" type="radio" value="split" class="radio" /><span>{{ t('export.split') }}<span class="block text-xs text-muted">{{ t('export.splitHint') }}</span></span></label>
                        <label class="check-row"><input v-model="kind" type="radio" value="alone" class="radio" /><span>{{ t('export.alone') }}<span class="block text-xs text-muted">{{ t('export.aloneHint') }}</span></span></label>
                        <label class="check-row"><input v-model="clicks" type="checkbox" class="checkbox" />{{ t('export.clicks') }}</label>
                    </div>
                    <div v-if="what === 'sheet' && scoreParts.length > 1" class="rounded-2xl border border-line p-3.5">
                        <label :class="label">{{ t('export.sheetParts') }}
                            <select v-model="sheetPart" :class="field" data-sheet-part><option value="">{{ t('export.sheetAll') }}</option><option v-for="p in scoreParts" :key="p.key" :value="p.key">{{ p.name }}</option></select>
                        </label>
                    </div>
                </fieldset>
                <!-- A part muted in the studio isn't in the mix: said, with a one-tap fix -->
                <p v-for="p in mutedParts" :key="p.id" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-cream" role="status">
                    <span>{{ t('export.mutedPart', { name: p.name }) }}</span>
                    <button type="button" class="btn-secondary btn-sm" @click="$emit('unmute', p.id)">{{ t('export.includeIt') }}</button>
                </p>
                <fieldset v-if="what !== 'sheet'" class="space-y-2">
                    <legend class="mb-2 text-sm font-semibold text-muted">{{ t('export.sound') }}</legend>
                    <div class="divide-y divide-line rounded-2xl border border-line">
                        <div class="space-y-3 p-4">
                            <Switch :on="polish" :label="t('polish.name')" :hint="t('export.polishedHint')" @change="polish = $event" />
                            <div v-if="polish" class="flex items-center gap-3">
                                <span class="text-sm text-muted">{{ t('polish.room.label') }}</span>
                                <div class="seg flex flex-1 rounded-3xl" role="radiogroup" :aria-label="t('polish.room.label')">
                                    <button v-for="choice in ROOM_CHOICES" :key="choice.value" type="button" role="radio" :aria-checked="room === choice.value ? 'true' : 'false'" class="seg-option flex-1 whitespace-nowrap" @click="room = choice.value">{{ t(choice.label) }}</button>
                                </div>
                            </div>
                        </div>
                        <Switch v-if="hasChords" :on="chords" :label="t('export.chords')" :hint="t('export.chordsHint')" class="px-4 py-3" @change="chords = $event" />
                    </div>
                </fieldset>
                <fieldset class="space-y-2">
                    <legend class="mb-2 text-sm font-semibold text-muted">{{ t('export.file') }}</legend>
                    <div class="flex flex-wrap gap-2">
                        <label v-if="!printing" class="relative block w-full min-w-0">
                            <span class="sr-only">{{ t('export.fileName') }}</span>
                            <input v-model="name" maxlength="80" :class="['input', what === 'sheet' && sheetFormat === 'musicxml' ? 'pe-20' : 'pe-16']" />
                            <span class="input-icon end-[18px] text-sm" translate="no">.{{ extension }}</span>
                        </label>
                        <div v-if="what === 'sheet'" class="seg ms-auto flex" role="radiogroup" :aria-label="t('export.format')">
                            <button v-for="f in ['musicxml', 'midi']" :key="f" type="button" role="radio" :aria-checked="sheetFormat === f ? 'true' : 'false'" class="seg-option" @click="sheetFormat = f" translate="no">{{ SHEET_FORMATS[f] }}</button>
                            <button type="button" role="radio" :aria-checked="sheetFormat === 'print' ? 'true' : 'false'" class="seg-option" @click="sheetFormat = 'print'">{{ t('export.print') }}</button>
                        </div>
                        <div v-else-if="what !== 'stems'" class="seg ms-auto flex" role="radiogroup" :aria-label="t('export.format')">
                            <button v-for="f in ['wav', 'mp3']" :key="f" type="button" role="radio" :aria-checked="format === f ? 'true' : 'false'" class="seg-option flex items-center gap-1.5" @click="format = f" translate="no">{{ f.toUpperCase() }}<span v-if="f === 'mp3' && !plus && !freeTrack" class="chip-accent">{{ t('home.plus') }}</span></button>
                        </div>
                    </div>
                    <p class="text-xs text-muted">{{ what === 'sheet' ? (printing ? t('export.printHint') : sheetFormat === 'midi' ? t('export.midiHint') : t('export.musicxmlHint')) : what === 'stems' ? t('export.stemsHint') : format === 'mp3' ? t('export.mp3Hint') : t('export.wavHint') }}</p>
                </fieldset>
                <!-- A library song's practice track as MP3 is free with an account: a guest is asked for one, in the song's words. -->
                <p v-if="needsAccount" ref="take" class="text-sm text-cream" role="status" data-export-account>{{ t('export.takeAccount', { part: partWords || selectedPartName, song: title }) }}</p>
                <p v-if="locked" class="text-sm text-cream" role="status" data-export-plus>{{ choirLocked ? t('plus.moment.choirDownload') : what === 'stems' ? t('plus.moment.stems') : freeTrack ? t('tracks.locked') : t('plus.moment.mp3') }}</p>
                <!-- Behind tracks_plus, the first song's practice tracks are free with an account: this download takes them. -->
                <p v-if="claiming" class="text-sm text-cream" role="status" data-export-free-song>{{ t('tracks.freeFirst') }}</p>
                <Notice v-if="trackError" tone="bad">{{ trackError }}</Notice>
                <p v-if="credits.length && what !== 'sheet'" class="text-sm text-cream">{{ creditsLine ?? t('export.credits', { names: formatList(credits) }) }}</p>
                <div class="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                    <span class="me-auto text-xs tabular-nums text-muted" translate="no">{{ summary }}</span>
                    <button type="button" :class="secondary" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" :class="primary" :disabled="busy || claimingNow">{{ busy || claimingNow ? t('export.mixing') : needsAccount ? t('wrap.makeAccount') : locked && freeTrack ? t('tracks.take') : locked ? t('plus.subscribe') : printing ? t('export.printButton') : t('export.exportAs', { format: formatName }) }}</button>
                </div>
            </form>
        </Modal>`,
    // Opened by Take it with you: the foot in view (the format, the account ask and the button), not the list of choices.
    mounted() {
        this.footToView();
    },
    watch: {
        // The credits line arrives after the sheet opens and pushes the foot down: in view again (Take it with you).
        credits() {
            this.footToView();
        },
    },
    computed: {
        plus: () => isPlus(),
        whats() {
            return [
                { value: 'song', name: t('export.song'), hint: t('export.songHint', { count: this.parts.length }) },
                ...(this.parts.length > 1 ? [{ value: 'track', name: t('export.track'), hint: t('export.trackHint') }] : []),
                ...(this.parts.length > 1 ? [{ value: 'stems', name: t('export.stems'), hint: t('export.stemsChoice'), plus: true }] : []),
                ...(this.scoreParts.length ? [{ value: 'sheet', name: t('export.sheet'), hint: t('export.sheetHint') }] : []),
            ];
        },
        mutedParts() {
            return this.what === 'song' ? this.parts.filter((p) => p.muted) : [];
        },
        /** The file it makes: a ZIP of WAVs for each part, sheet music's .musicxml or .mid, else the format picked. */
        extension() {
            if (this.what === 'sheet') return this.sheetFormat === 'midi' ? 'mid' : 'musicxml';
            return this.what === 'stems' ? 'zip' : this.format;
        },
        formatName() {
            if (this.printing) return t('export.print');
            return this.what === 'sheet' ? SHEET_FORMATS[this.sheetFormat] : this.extension.toUpperCase();
        },
        /** Sheet music's Print: the parts on a page to print (or save as a PDF), no file to name. */
        printing() {
            return this.what === 'sheet' && this.sheetFormat === 'print';
        },
        /** A library song's practice track, your part louder or without it: MP3 with a free account (brief C). */
        freeTrack() {
            return this.library && !this.choirLocked && this.what === 'track' && ['louder', 'without'].includes(this.kind);
        },
        /** That track as MP3 for a guest: the account ask, in the song's words, instead of the file. */
        /** This song's tracks become the free song with this download (tracks_plus on, none taken yet): said first. */
        claiming() {
            return this.freeTrack && tracksSold() && !!account.me && trackAccess(this.templateId) === 'claim';
        },
        needsAccount() {
            if (this.freeTrack && tracksSold() && !account.me) return true; // MP3 or WAV, with tracks_plus on
            return this.freeTrack && this.format === 'mp3' && !account.me && !this.plus;
        },
        selectedPartName() {
            return (this.parts.find((p) => p.id === this.partId)?.name ?? '').toLowerCase();
        },
        /** MP3 and each part are Plus (docs/features.md): picked, a line says so and the button is Get Plus. */
        locked() {
            if (this.what === 'sheet') return false;
            // A choir made from your voice, in the mix, downloads with Plus (the server's canDownload; sheet music stays free).
            if (this.choirLocked) return true;
            return exportNeedsPlus(this.what === 'stems' ? 'stems' : this.format, { practiceTrack: this.freeTrack, templateId: this.templateId });
        },
        /** "WAV · about 6.5 MB · 0:37": stereo 16-bit at the mix's rate, MP3 at about 128 kbps, each recorded part a mono WAV at its own. */
        summary() {
            if (this.what === 'sheet') return t('export.sheetSummary', { format: this.formatName, count: this.sheetPart ? 1 : this.scoreParts.length });
            const seconds = this.seconds || 0;
            const stems = this.parts.reduce((sum, p) => sum + (p.sampleRate ?? 0) * 2, 0);
            const bytes = this.what === 'stems' ? seconds * stems : this.format === 'mp3' ? seconds * 16000 : seconds * this.sampleRate * 4;
            return t('export.summary', { format: this.extension.toUpperCase(), size: formatBytes(bytes), time: formatTime(seconds) });
        },
    },
    methods: {
        /** Opened by Take it with you: the foot in view (the format, the account ask and the button). The sheet is teleported: found by its hook. */
        footToView() {
            if (this.start) this.$nextTick(() => document.querySelector('[data-export] [type=submit]')?.scrollIntoView({ block: 'end' }));
        },
        /**
         * Takes this song as the free one (tracks.claim) and then makes the file: never the file without the claim (offline,
         * or refused), so two devices can't each take a different free song. Another song already free: the track sheet.
         */
        async claim() {
            this.trackError = null;
            this.claimingNow = true;
            try {
                const { data } = await api.tracks.claim(this.templateId);
                if (account.config) account.config.tracks = data;
            } catch (error) {
                if (error?.code === 'free_song_used') {
                    if (account.config && error.body?.tracks) account.config.tracks = error.body.tracks;
                    this.$emit('track', { templateId: this.templateId });
                } else this.trackError = error?.code === 'offline' ? t('tracks.offline') : t('common.didntWork');
                return;
            } finally {
                this.claimingNow = false;
            }
            this.send();
        },
        send() {
            // Remembered for next time (and Hear it polished plays the same room).
            Object.assign(prefs, { polish: this.polish, room: this.room });
            if (this.needsAccount) {
                this.$emit('account', { kind: this.kind, partId: this.partId });
                return;
            }
            if (this.locked && this.freeTrack) {
                this.$emit('track', { templateId: this.templateId });
                return;
            }
            if (this.locked) {
                this.$emit('upgrade', this.choirLocked ? 'choir_download' : this.what === 'stems' ? 'stems' : this.format);
                return;
            }
            if (this.claiming) {
                this.claim();
                return;
            }
            if (this.what === 'sheet') {
                this.$emit('export', { name: this.name.trim() || t('export.defaultName'), format: this.sheetFormat, sheet: { partKey: this.sheetPart || null } });
                return;
            }
            const track = this.what === 'track' && this.partId ? { partId: this.partId, kind: this.kind, click: this.clicks } : null;
            this.$emit('export', { name: this.name.trim() || t('export.defaultName'), format: this.what === 'stems' ? 'stems' : this.format, chords: this.chords, room: this.polish ? this.room : null, track });
        },
    },
};

/** A part's settings: name, level, pan, timing nudge, re-record and delete. */
export const PartDialog = {
    components: { AiVoiceLabel, Modal, Icon, ReportVoice, Switch },
    // voice: the session's guideVoices entry for a template slot ({ kind, credit, why }), or null.
    // breaths: this part's take can have its breaths softened (it has a take, and the song's own notes to tell them by).
    // theirs: in a friend's project, the name of who sang this part (it's theirs to change), else null.
    // aiCta: Be the voice may sit beside an AI voice here (js/ai-voices.js aiCtaOpen); it emits `be-voice`.
    props: { aiCta: Boolean, part: { type: Object, required: true }, breaths: Boolean, shownName: { type: String, required: true }, color: { type: String, default: '' }, slot: Boolean, recorded: Boolean, harmonise: Boolean, voice: { type: Object, default: null }, recording: Boolean, theirs: { type: String, default: null } },
    emits: ['update', 'rerecord', 'delete', 'close', 'clear', 'practise', 'voice', 'trim', 'harmonise', 'be-voice'],
    setup: () => ({ voiceCredit }),
    data() {
        return { name: this.shownName, field, label, primary, secondary, reportingVoice: null };
    },
    template: `
        <!-- 107.png: Practise this part; the guide voice as radio cards; Mix (Volume, Pan, Timing with their values); Your take: Delete take, Trim, Re-record. -->
        <Modal :title="shownName" title-is-content :dot="color" @close="close">
            <div class="-mx-6 divide-y divide-line" data-part-panel>
                <div v-if="slot" class="px-6 py-5 first:pt-0"><button type="button" :class="[primary, 'w-full']" @click="$emit('practise')">{{ t('part.practise') }}</button></div>
                <fieldset v-if="voice && voice.versions?.length" class="space-y-2 px-6 py-5 first:pt-0" :disabled="recording">
                    <legend class="mb-2 text-sm font-semibold text-muted">{{ t('part.guideVoice') }}</legend>
                    <p v-if="blocked" class="text-sm text-muted">{{ voice.why === 'key' ? t('part.realVoiceOtherKey') : voice.why === 'version' ? t('part.realVoiceOtherVersion') : t('part.realVoiceOtherSpeed') }}</p>
                    <label v-for="v in voice.versions" :key="v.id" class="radio-card">
                        <input type="radio" name="guideVoice" class="radio mt-px" :checked="chosen(v)" :disabled="blocked" @change="$emit('voice', [v.id])" />
                        <span class="min-w-0">
                            <!-- An AI voice says so in the singer's place (js/ai-voices.js), with Be the voice under it where it's open. -->
                            <span v-if="v.source === 'ai'" class="block font-semibold text-cream"><AiVoiceLabel :based-on="v.aiBasedOn ?? null" :choir="!!v.choir" /></span>
                            <span v-else class="block font-semibold text-cream">{{ voiceCredit(v) }}</span>
                            <span v-if="v.source === 'ai'" class="text-sm text-muted"><button v-if="aiCta" type="button" class="link tap-44" :aria-label="t('aiVoice.goPart', { part: shownName })" data-ai-voice-go @click.prevent.stop="$emit('be-voice')">{{ t('voices.be.go') }}</button><template v-if="voice.why === 'failed' && voice.chosen.includes(v.id)"><template v-if="aiCta"> · </template>{{ t('part.realVoiceFailed') }}</template></span>
                            <span v-else class="text-sm text-muted">{{ v.default ? t('part.defaultVoice') : t('part.otherVoice') }}<template v-if="voice.why === 'failed' && voice.chosen.includes(v.id)"> · {{ t('part.realVoiceFailed') }}</template></span>
                        </span>
                        <!-- Report this voice (Lend your voice's moderation): a button in the card, so it never picks the voice. -->
                        <button type="button" class="link-quiet ms-auto self-center text-sm" :aria-label="t('voices.report.button', { who: voiceCredit(v) })" data-report-voice @click.prevent.stop="reportingVoice = v">{{ t('voices.report.short') }}</button>
                    </label>
                    <label class="radio-card">
                        <input type="radio" name="guideVoice" class="radio mt-px" :checked="voice.chosen.includes('synth') || blocked" @change="$emit('voice', 'synth')" />
                        <span class="min-w-0"><span class="block font-semibold text-cream">{{ t('part.practiceVoice') }}</span><span class="text-sm text-muted">{{ t('part.practiceVoiceHint') }}</span></span>
                    </label>
                </fieldset>
                <div class="space-y-4 px-6 py-5 first:pt-0">
                    <p v-if="theirs !== null" class="rounded-2xl bg-raised p-3 text-sm text-cream">{{ t('together.theirPart', { name: theirs }) }}</p>
                    <label v-else-if="!slot" :class="label">{{ t('part.name') }}
                        <input v-model="name" :class="field" maxlength="40" @change="$emit('update', { name: name.trim() || part.name })" />
                    </label>
                    <p class="text-sm font-semibold text-muted">{{ t('part.mix') }}</p>
                    <label class="block">
                        <span class="flex items-baseline justify-between font-semibold text-cream">{{ t('part.volume') }}<span class="tabular-nums text-sm font-normal text-muted">{{ volumeLabel }}</span></span>
                        <input v-fill type="range" min="0" max="1.5" step="0.01" :value="part.volume" class="range mt-2 w-full" @input="$emit('update', { volume: +$event.target.value })" />
                    </label>
                    <label class="block">
                        <span class="flex items-baseline justify-between font-semibold text-cream">{{ t('part.pan') }}<span class="tabular-nums text-sm font-normal text-muted">{{ panLabel }}</span></span>
                        <input type="range" dir="ltr" min="-1" max="1" step="0.05" :value="part.pan" class="range mt-2 w-full [--p:0%]" @input="$emit('update', { pan: +$event.target.value })" @dblclick="$emit('update', { pan: 0 })" />
                    </label>
                    <label class="block">
                        <span class="flex items-baseline justify-between font-semibold text-cream">{{ t('part.timing') }}<span class="tabular-nums text-sm font-normal text-muted">{{ nudgeLabel }}</span></span>
                        <input type="range" dir="ltr" min="-60" max="60" step="1" :value="nudgeMs" class="range mt-2 w-full [--p:0%]" @input="nudge(+$event.target.value)" />
                        <span class="mt-1 block text-sm text-muted">{{ t('part.timingHint') }}</span>
                    </label>
                    <Switch v-if="breaths" data-ui="soften-breaths" :on="!!part.softBreaths" :label="t('part.softBreaths')" :hint="t('part.softBreathsHint')" @change="$emit('update', { softBreaths: !part.softBreaths })" />
                </div>
                <div class="flex flex-wrap items-center gap-3 px-6 pt-5">
                    <span class="me-auto text-sm font-semibold text-muted" :class="slot && recorded ? 'basis-full sm:basis-auto' : ''">{{ slot && recorded ? t('part.yourTake') : '' }}</span>
                    <template v-if="theirs !== null"><!-- someone else's: not theirs to clear or delete --></template>
                    <button v-else-if="slot && recorded" type="button" class="min-h-11 rounded-full px-3 text-sm font-semibold text-record hover:bg-record/10" @click="$emit('clear')">{{ t('part.clearTake') }}</button>
                    <button v-else-if="!slot" type="button" class="min-h-11 rounded-full px-3 text-sm font-semibold text-record hover:bg-record/10" @click="$emit('delete')">{{ t('part.delete') }}</button>
                    <button v-if="recorded && theirs === null" type="button" class="btn-secondary btn-sm" :disabled="recording" @click="$emit('trim')">{{ t('trim.button') }}</button>
                    <!-- Harmonise my song: an own song's take, its tune, with the other parts suggested under it. -->
                    <button v-if="harmonise && recorded && theirs === null" type="button" class="btn-secondary btn-sm" :disabled="recording" @click="$emit('harmonise')">{{ t('harmonise.button') }}</button>
                    <button v-if="theirs === null || slot" type="button" class="btn-secondary btn-sm" @click="$emit('rerecord')"><span class="inline-flex items-center gap-2"><span class="size-2 rounded-full bg-record" aria-hidden="true"></span> {{ theirs !== null ? t('together.singItToo') : !recorded ? t('practice.record') : t('part.rerecord') }}</span></button>
                </div>
            </div>
        </Modal>
        <ReportVoice v-if="reportingVoice" :guide-id="reportingVoice.id" :who="voiceCredit(reportingVoice)" @close="reportingVoice = null" />`,
    computed: {
        /** The real voices can't play in this key, speed or version: the practice voice does. */
        blocked() {
            return ['key', 'version', 'speed'].includes(this.voice?.why);
        },
        volumeLabel() {
            return t('part.percent', { percent: Math.round((this.part.volume ?? 1) * 100) });
        },
        panLabel() {
            const p = Math.round(this.part.pan * 100);
            return p === 0 ? t('part.panCentre') : p < 0 ? t('part.panLeft', { percent: -p }) : t('part.panRight', { percent: p });
        },
        nudgeMs() {
            return Math.round((this.part.nudgeSeconds ?? 0) * 1000);
        },
        nudgeLabel() {
            const ms = this.nudgeMs;
            // An AI voice is never "recorded" (design rules, "AI: plain about it"): a part it sings with no take is "As written".
            const ai = !this.recorded && this.voice?.kind === 'real' && this.voice.ai;
            return ms === 0 ? (ai ? t('part.asWritten') : t('part.asRecorded')) : ms < 0 ? t('part.earlier', { ms: -ms }) : t('part.later', { ms });
        },
    },
    methods: {
        /** A version that's chosen (or the default, when none is) and playing. */
        chosen(version) {
            return !this.blocked && !this.voice.chosen.includes('synth') && this.voice.chosen.includes(version.id);
        },
        nudge(ms) {
            this.$emit('update', { nudgeSeconds: ms / 1000 });
        },
        close() {
            if (this.name.trim() && this.name.trim() !== this.shownName) {
                this.$emit('update', { name: this.name.trim() });
            }
            this.$emit('close');
        },
    },
};

/**
 * Range check: sing your lowest, then your highest comfortable note. Suggests the part that suits
 * your voice, and the key that fits it.
 */
export const RangeDialog = {
    components: { Modal, Icon, VoiceCapture },
    props: { template: { type: Object, required: true }, transpose: { type: Number, default: 0 }, parts: { type: Array, default: null } },
    emits: ['use', 'close'],
    setup: () => ({ midiName, primary, secondary, transposeKey, templatePartName, RANGE_HOLD_SECONDS }),
    // The one capture everywhere (components/voice-capture.js): hands-free, and each step's note the lowest (or
    // highest) one held for a second.
    data: () => ({ step: 'low', low: null, high: null, best: null, error: null }),
    template: `
        <!-- 108.png: the two steps as a bar, then the capture (the note in its ring, the zooming scale, the mic), and Next. -->
        <Modal :title="t('range.findTitle')" wide @close="$emit('close')">
            <div class="space-y-5" data-range :data-step="step">
                <template v-if="step !== 'result'">
                    <div class="grid grid-cols-2 gap-2" data-range-steps>
                        <div>
                            <span class="block h-1 rounded-full bg-accent" aria-hidden="true"></span>
                            <p data-ui="facts" class="mt-2 flex items-baseline justify-between gap-2 text-sm">
                                <button v-if="step === 'high'" type="button" class="font-semibold text-cream hover:underline" @click="restart('low')">{{ t('range.lowestNote') }}</button>
                                <span v-else class="font-semibold text-cream" aria-current="step">{{ t('range.lowestNote') }}</span>
                                <span class="tabular-nums text-cream" translate="no">{{ low !== null ? midiName(low) : '' }}</span>
                            </p>
                        </div>
                        <div>
                            <span class="block h-1 rounded-full" :class="step === 'high' ? 'bg-accent' : 'bg-raised'" aria-hidden="true"></span>
                            <p class="mt-2 text-sm font-semibold" :class="step === 'high' ? 'text-cream' : 'text-muted'" :aria-current="step === 'high' ? 'step' : null">{{ t('range.highestNote') }}</p>
                        </div>
                    </div>
                    <VoiceCapture :key="step" :mode="step === 'low' ? 'lowest' : 'highest'" :hold-seconds="RANGE_HOLD_SECONDS" :best="best" color="var(--color-accent)" @held="held" @again="best = null" />
                    <p v-if="error" class="text-sm text-muted" role="status">{{ error }}</p>
                    <div class="-mx-6 flex flex-wrap items-center justify-end gap-3 border-t border-line px-6 pt-5">
                        <button type="button" :class="primary" :disabled="best === null" data-range-next @click="take">{{ t('range.next') }}</button>
                    </div>
                </template>
                <template v-else>
                    <p class="text-cream">{{ t('range.yourRange', { low: midiName(low), high: midiName(high) }) }}</p>
                    <ul class="space-y-2 text-start">
                        <li v-for="(r, i) in ranked" :key="r.part.key" class="flex items-center justify-between gap-3 rounded-tile p-3" :class="i === 0 ? 'bg-(--sel-wash) ring-2 ring-(--selected)' : 'bg-(--fill)'">
                            <span>
                                <span class="block font-semibold text-cream">{{ templatePartName(r.part) }}<span v-if="i === 0" class="ms-2 text-xs text-part-4">{{ t('range.bestForYou') }}</span></span>
                                <span class="text-sm text-muted">{{ r.fits ? (r.transpose ? t('range.fitsIn', { key: keyName(r.transpose) }) : t('range.fitsAsWritten')) : t('range.stretch') }}</span>
                            </span>
                            <button type="button" class="shrink-0 rounded-full glass-bubble px-3 py-1.5 text-sm font-semibold text-cream hover:bg-raised" @click="$emit('use', { transpose: r.transpose, partId: r.part.key })">{{ t('range.useThis') }}</button>
                        </li>
                    </ul>
                    <button type="button" :class="secondary" @click="low = high = null; restart('low')">{{ t('mic.checkAgain') }}</button>
                </template>
            </div>
        </Modal>`,
    computed: {
        ranked() {
            // The parts to sing: an instrument part isn't one.
            return rankParts({ low: this.low, high: this.high }, (this.parts ?? this.template.parts).filter((p) => p.kind !== 'instrument'));
        },
    },
    methods: {
        keyName(shift) {
            const total = shift;
            return t('project.shiftedKey', { key: keyLabel(transposeKey(this.template.key, total)), shift: formatNumber(total, { signDisplay: 'always' }) });
        },
        /** A note held for a second: this step's note is the lowest (or highest) of them. */
        held(note) {
            this.best = this.best === null ? note : this.step === 'low' ? Math.min(this.best, note) : Math.max(this.best, note);
            this.error = null;
        },
        restart(step) {
            this.step = step;
            this.best = null;
            this.error = null;
            if (step === 'low') this.low = null;
        },
        take() {
            if (this.best === null) {
                this.error = t('range.noSteadyNote');
                return;
            }
            if (this.step === 'low') {
                this.low = this.best;
                this.step = 'high';
                this.best = null;
            } else {
                this.high = Math.max(this.best, this.low + 1);
                this.step = 'result';
                setRange(this.low, this.high);
            }
        },
    },
};

/**
 * A song's Info (Hillel: simpler): what it is, its level, key and tempo, its parts and ranges (the
 * melody tagged), who wrote and sings it, and Start; How many singers, Check my range and Make a copy
 * behind More options, and Play (the harmony from its guides) beside Start. A Plus song without Plus:
 * its clip and the way to Plus. A song with a course (docs/song-courses-plan.md) has Learn it step by
 * step under them, quiet, for anyone who may start it, never in a new singer's first week.
 */
export const TemplateDialog = {
    components: { AiVoiceLabel, Modal, Icon, AiHide, ContactLink },
    // locked: a guest on a song that needs a free account (the catalogue's summary: no notes): its clip, and the way to an account.
    // taste: a guest on a library song whose first phrase they may sing (templates.firstPhrase): Start sings that, the ask after.
    // load: the song's notes still coming ('loading'), or why they didn't ('failed', 'offline'); starting: Start was tapped.
    props: { template: { type: Object, required: true }, previewing: Boolean, preparing: Boolean, credits: { type: Array, default: () => [] }, locked: Boolean, taste: Boolean, singers: { type: Number, default: 4 }, fresh: Boolean, load: { type: String, default: null }, notHere: { type: String, default: null }, starting: Boolean },
    emits: ['start', 'preview', 'close', 'signup', 'copy', 'singers', 'retry', 'voice', 'version', 'choir', 'take'],
    setup: () => ({ midiName, formatTime, formatNumber, primary, secondary, singerOptions, templatePartName, keyLabel, DIFFICULTY, formatList, TEMPO, songTitle, versionsOf, GUIDE_WORDS }),
    template: `
        <!-- Hillel's song sheet (2026-11-20, shots-review/designs/song-sheet-2026-11-20): the title and its line in the header
             with a full 44 px close (and a grab handle on a phone); the facts as chips; one group between hairlines for
             what you choose or should know (the version, how many sing it, who sings it); then Sing it, Hear it and Edit;
             the credits last, folded into one row, a draft said only as its badge until it opens. -->
        <Modal :title="songTitle(template)" :lead="description" title-is-content wide sheet @close="$emit('close')">
            <div class="space-y-5">
                <p v-if="locked" class="font-medium text-cream" data-song-locked>{{ template.previewUrl ? t('templates.needsAccount') : t('templates.needsAccountNoClip') }}</p>
                <p data-ui="facts" class="flex flex-wrap gap-2" data-song-facts>
                    <span v-for="fact in facts" :key="fact" class="chip min-h-8 px-3 text-sm font-medium text-cream">{{ fact }}</span>
                </p>
                <div v-if="groupShown" class="divide-y divide-line border-y border-line" data-song-group>
                    <!-- Its versions (song-versions.js; Hillel's US and UK switch, 2026-11-18): where the UK sings it another way,
                         a small switch, the one open chosen; it opened on the one kept on this device, else the one sung where you are. -->
                    <div v-if="versionsOf(template).length" class="flex flex-wrap items-center justify-between gap-3 py-3.5" data-song-versions>
                        <span :id="'versions-' + $.uid" class="set-row-title">{{ t('templates.versions.question') }}</span>
                        <div class="seg seg-inset" role="radiogroup" :aria-labelledby="'versions-' + $.uid">
                            <button v-for="v in versionsOf(template)" :key="v.id" type="button" role="radio" class="seg-option min-w-11" :aria-checked="v.id === template.id ? 'true' : 'false'" :data-version="v.name" translate="no" @click="v.id !== template.id && $emit('version', v.id)">{{ v.name === 'uk' ? t('templates.versions.uk') : v.name === 'us' ? t('templates.versions.us') : v.name.toUpperCase() }}</button>
                        </div>
                    </div>
                    <!-- Hillel: "add back the 2/3/4 part toggle": how many sing it, from the song's own voicings; Start sings that many.
                         A first visit (fresh: no song sung yet; the first-session review, Hillel: yes): it waits until a first song is sung. -->
                    <div v-if="singersShown" class="flex flex-wrap items-center justify-between gap-3 py-3.5" data-song-singers>
                        <span :id="'singers-' + $.uid" class="set-row-title">{{ t('templates.singers.question') }}</span>
                        <div class="seg seg-inset" role="radiogroup" :aria-labelledby="'singers-' + $.uid">
                            <button v-for="n in singerOptions(template)" :key="n" type="button" role="radio" class="seg-option min-w-11" :aria-checked="singers === n ? 'true' : 'false'" @click="$emit('singers', n)">{{ formatNumber(n) }}</button>
                        </div>
                    </div>
                    <!-- What you'll hear for each part, before any playback (the consultant's UX review, item 4): a real voice, an
                         AI voice or the hummed guide; one chip when every part has the same, else a chip a part. -->
                    <div v-if="guides.length" class="py-3.5" data-song-guides>
                        <p :id="'guides-' + $.uid" class="set-row-title">{{ t('templates.guides.title') }}</p>
                        <ul class="mt-2 flex flex-wrap gap-2" :aria-labelledby="'guides-' + $.uid">
                            <li v-for="g in guides" :key="g.key" class="chip min-h-8 px-3 text-sm" :data-guide="g.kind" :data-guide-part="g.key"><span class="size-2 shrink-0 rounded-full" :class="g.kind === 'ai' ? 'bg-accent' : g.kind === 'real' ? 'bg-good' : 'bg-muted'" aria-hidden="true"></span><span class="text-cream">{{ g.name ? t('templates.guides.part', { part: g.name, kind: t(GUIDE_WORDS[g.kind]) }) : t(GUIDE_WORDS[g.kind]) }}</span></li>
                        </ul>
                    </div>
                    <p v-if="credits.length" class="py-3.5 text-[15px] text-cream" data-song-real-voices>{{ t('templates.sungBy', { names: formatList(credits) }) }}</p>
                    <!-- AI voices (js/ai-voices.js): one quiet row, a small dot, Be the voice inline once the call is open. -->
                    <p v-if="aiParts.length" class="py-3.5 text-sm text-muted" data-song-ai-voices><AiVoiceLabel :parts="aiParts" :cta="voiceOpen && !withheld" dot @voice="$emit('voice')" /></p>
                    <!-- Hear yourself as a choir (js/own-choir.js, behind own_choir): one row, its words and the way in. -->
                    <div v-if="choirShown" class="py-3.5" data-song-choir>
                        <div class="flex flex-wrap items-center justify-between gap-x-5">
                            <button type="button" class="link tap-44 font-semibold" data-song-choir-go @click="$emit('choir')">{{ t('ownChoir.entry.button') }}</button>
                            <AiHide where="song_choir" />
                        </div>
                        <p class="t-hint">{{ t('ownChoir.entry.line', { song: songTitle(template) }) }}</p>
                    </div>
                    <!-- Be the voice (be-the-voice.js): the parts no one has sung yet, past the first week, one quiet row. -->
                    <p v-if="voiceless.length" class="py-3.5 text-sm text-muted" data-song-no-voice>{{ t('voices.be.sheet', { parts: formatList(voiceless) }) }} <button type="button" class="link tap-44 font-semibold" data-be-the-voice-go @click="$emit('voice')">{{ t('voices.be.go') }}</button></p>
                </div>
                <div v-if="locked" class="flex flex-wrap items-center gap-3">
                    <button v-if="template.previewUrl" type="button" :class="secondary" @click="$emit('preview')"><span class="inline-flex items-center gap-2"><Icon :name="previewing ? 'stop' : 'play'" :size="16" />{{ previewing ? t('studio.stop') : t('templates.previewClip') }}</span></button>
                    <button type="button" :class="[primary, 'ms-auto']" data-song-signup @click="$emit('signup')">{{ t('wrap.makeAccount') }}</button>
                </div>
                <div v-else class="space-y-3">
                    <!-- One primary (Hillel, 2026-11-02, the first-15-minutes review, superseding "3 buttons the same width"):
                         Start full width first, then Play and Edit (Edit makes a copy), quieter, side by side. -->
                    <!-- Instant feedback (Hillel, 2026-11-12): Start is busy at once while the notes come or the song opens; a line after
                         a few seconds, and Retry if they don't come. -->
                    <button v-if="!withheld" type="button" :class="[primary, 'btn-xl w-full justify-center']" :disabled="!!load || starting" :aria-busy="load === 'loading' || starting ? 'true' : null" data-song-start @click="$emit('start')"><span v-if="load === 'loading' || starting" class="spinner" aria-hidden="true"></span>{{ taste ? t('templates.taste.start') : t('templates.start') }}</button>
                    <!-- A guest on a library song sings its first line now, and is asked after it (Hillel, 2026-11-15). -->
                    <p v-if="taste" class="t-hint text-center" data-song-taste>{{ t('templates.taste.note') }}</p>
                    <p v-if="load === 'loading' && slow" class="t-hint text-center" role="status" data-song-slow>{{ t('common.stillLoading') }}</p>
                    <!-- Not available where the singer is (geo rights): said calmly, with nothing to retry or buy. -->
                    <p v-else-if="load === 'withheld'" class="t-hint text-center" role="status" data-song-not-here>{{ notHere }}</p>
                    <p v-else-if="load === 'failed' || load === 'offline'" class="alert-inline flex-wrap justify-center" role="alert" data-song-load-failed>{{ load === 'offline' ? t('common.offline') : t('templates.loadFailed') }} <button type="button" class="link tap-44" @click="$emit('retry')">{{ t('common.tryAgain') }}</button> <ContactLink v-if="load === 'failed'" code="song_load_failed" :template-id="template.id ?? null" /></p>
                    <!-- Hear it and Edit: two equal secondaries under the one primary (Hillel's design). -->
                    <div v-if="!withheld" class="grid gap-2.5" :class="!fresh && !taste ? 'grid-cols-2' : 'grid-cols-1'">
                        <button type="button" :class="[secondary, 'w-full justify-center']" :aria-pressed="previewing ? 'true' : 'false'" data-song-play @click="$emit('preview')"><span class="inline-flex items-center gap-2"><Icon :name="previewing ? 'stop' : 'play'" :size="16" />{{ preparing ? t('templates.preparing') : previewing ? t('studio.stop') : t('templates.play') }}</span></button>
                        <button v-if="!fresh && !taste" type="button" :class="[secondary, 'w-full justify-center']" :aria-label="t('templates.editLabel', { title: songTitle(template) })" data-song-edit @click="$emit('copy')">{{ t('template.edit') }}</button>
                    </div>
                    <button v-if="hasCourse && !withheld" type="button" class="btn-ghost btn-sm" data-song-course @click="learnIt"><Icon name="arrow" :size="16" /> {{ t('songCourse.open') }}</button>
                    <!-- Take it with you (brief C): your part louder, as an MP3 to practise anywhere; a library song only. -->
                    <button v-if="library && !taste && !withheld" type="button" class="btn-ghost btn-sm" data-song-take @click="$emit('take')"><Icon name="download" :size="16" /> {{ t('templates.take') }}</button>
                </div>
                <!-- The credits, last and folded: one row, a draft said only as its badge until it opens. -->
                <div v-if="template.credits">
                    <button type="button" class="t-section flex min-h-11 w-full items-center gap-2 hover:text-cream" :aria-expanded="creditsOpen ? 'true' : 'false'" :aria-controls="'credits-' + $.uid" data-song-credits-toggle @click="creditsOpen = !creditsOpen">
                        <span>{{ t('templates.creditsRow') }}</span>
                        <span v-if="!template.reviewed" class="chip-tag normal-case tracking-normal text-warn" data-song-draft>{{ t('projects.draft') }}</span>
                        <Icon name="chevron" :size="16" class="ms-auto transition-transform" :class="creditsOpen ? 'rotate-180' : ''" />
                    </button>
                    <p v-if="creditsOpen" :id="'credits-' + $.uid" class="t-hint mt-1" data-song-credits>{{ [t('templates.credits', { words: template.credits.words, tune: template.credits.tune, arrangement: template.credits.arrangement }), template.reviewed ? '' : t('templates.draftNote')].filter(Boolean).join(' ') }}</p>
                </div>
            </div>
        </Modal>`,
    data: () => ({ slow: false, creditsOpen: false }),
    watch: {
        /** After 4 s of loading, "Still loading" (a timer for the words only, never for audio). */
        load: {
            immediate: true,
            handler(now) {
                clearTimeout(this.slowTimer);
                this.slow = false;
                if (now === 'loading') this.slowTimer = setTimeout(() => (this.slow = true), SLOW_MS);
            },
        },
    },
    beforeUnmount() {
        clearTimeout(this.slowTimer);
    },
    computed: {
        /**
         * The song's description in the app's language where we have it: the catalogue sends it in the request's
         * language, as the song page says it (backend, 2026-11-15), while the full song's file keeps its English.
         */
        description() {
            return catalogue.list.find((entry) => entry.id === this.template.id)?.description || this.template.description;
        },
        /** The song's parts with no real voice yet, by name (Be the voice), once the singer is past the first week. */
        voiceless() {
            if (!this.voiceOpen || this.withheld) return [];
            const ai = aiPartsOf(this.template.id);
            const keys = voicelessParts(this.template.id).filter((key) => !ai.includes(key)); // an AI part has its own line
            return this.template.parts.filter((p) => keys.includes(p.key)).map((p) => templatePartName(p));
        },
        /** Be the voice is offered here: past the first week, and the call open. */
        voiceOpen: () => pastFirstWeek() && voiceAskOpen(),
        /** The details as chips: the level, the key, the tempo in words, and the length (when the notes are here). */
        facts() {
            const tempo = TEMPO[this.template.tempo <= 84 ? 'slow' : this.template.tempo <= 112 ? 'steady' : 'lively'];
            const facts = [t(DIFFICULTY[this.template.difficulty] ?? DIFFICULTY.beginner), t('templates.keyChip', { key: keyLabel(this.template.key) }), t(tempo)];
            if (!this.template.summary) facts.push(formatTime(this.seconds));
            return facts;
        },
        /**
         * Not available where the singer is (geo rights; the UX review, 2026-11-29, item 7): its notes never come, so only the
         * calm line is left. Sing it, Hear it, Edit, Take it with you, Learn it step by step, how many sing it, the AI choir
         * and Be the voice all need them, and each failed with "The song didn't load".
         */
        withheld() {
            return this.load === 'withheld';
        },
        /** How many sing it: not on a first visit, nor for a song a guest can't start yet, nor one withheld here. */
        singersShown() {
            return !this.locked && !this.fresh && !this.withheld && singerOptions(this.template).length > 1;
        },
        /**
         * Each part's guide, said before playback (the UX review, item 4): `ai` (an AI voice), `real` (a person's recording)
         * or `hummed` (the practice voice). A library song only; one entry, nameless, when every part has the same.
         */
        guides() {
            if (!catalogue.list.find((entry) => entry.id === this.template.id)) return [];
            const ai = aiPartsOf(this.template.id);
            const parts = this.template.parts.filter((p) => p.kind !== 'instrument').map((p) => ({ key: p.key, name: templatePartName(p), kind: ai.includes(p.key) ? 'ai' : recordingFor(this.template.id, p.key) ? 'real' : 'hummed' }));
            const kinds = new Set(parts.map((p) => p.kind));
            return kinds.size === 1 ? [{ key: 'all', name: '', kind: parts[0]?.kind ?? 'hummed' }] : parts;
        },
        /** The hairline group shows only when it has a row. */
        groupShown() {
            return !!(this.guides.length || versionsOf(this.template).length || this.singersShown || this.credits.length || this.aiParts.length || this.voiceless.length || this.choirShown);
        },
        /** A library song (the catalogue's, not one of their own): its practice track can be taken away (brief C). */
        library() {
            return !this.locked && !!catalogue.list.find((entry) => entry.id === this.template.id);
        },
        /** Hear yourself as a choir: on for this account, a library song they can start (not a guest's taste or a locked one). */
        choirShown() {
            return ownChoirOn() && !!account.me && !this.locked && !this.taste && !this.withheld && !!catalogue.list.find((entry) => entry.id === this.template.id);
        },
        /** The song's parts an AI voice sings, by name (none while the ai_voices switch is off). */
        aiParts() {
            const keys = aiPartsOf(this.template.id);
            return this.template.parts.filter((p) => keys.includes(p.key)).map((p) => templatePartName(p));
        },
        seconds() {
            return this.template.summary ? 0 : (lengthBeats(this.template) * 60) / this.template.tempo;
        },
        /** The song has a course this account sees, and the first week is over (Hillel: keep it easy to use). */
        hasCourse() {
            return !this.locked && !inFirstWeek() && songCourseVisible(learning.songs?.find((c) => c.template === this.template.id), account.me);
        },
    },
    created() {
        // Only when the button could show: never in the first week, nor for a song that's locked.
        if (!this.locked && !inFirstWeek()) loadSongCourses();
    },
    methods: {
        /** Learn it step by step: the sheet closes (its preview stops) and the song's course opens. */
        learnIt() {
            this.$emit('close');
            navigate(`/learn/s/${this.template.id}`);
        },
    },
};

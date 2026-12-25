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
import { defineAsyncComponent } from 'vue';
import { lazyView } from '../lazy.js';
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
import { GIFT_INTENT, giftKind } from '../gift-kind.js';
import { PLAY_INTENT, playAlongOffered, playerChords, playing, setPlay, suggestCapo } from '../play-along.js';
import { chordName } from '../notes.js';

// I play's choices on the song sheet's Play along (the same four as Settings).
const PLAY_CHOICES = [{ id: 'guitar', label: tk('settings.play.guitar') }, { id: 'ukulele', label: tk('settings.play.ukulele') }, { id: 'baritone', label: tk('settings.play.baritone') }, { id: null, label: tk('settings.play.none') }];
import { session as tabStorage } from '../storage.js';
import { songCourseVisible } from '../courses.js';
import { flySongOn, songFlies } from '../fly-song.js';
import { navigate } from '../router.js';
import { inFirstWeek } from './voice-care.js';
import { prefs } from '../stores/prefs.js';
import { exportNeedsPlus, isPlus, mixAccess, trackAccess, tracksSold } from '../stores/plan.js';
import { count } from '../usage.js';
import { songTitle } from '../song-titles.js';
import { aiPartsOf, catalogue, recordingFor } from '../stores/catalogue.js';
import { SLOW_MS } from './screen-loading.js';
import { pastFirstWeek, voiceAskOpen, voicelessParts } from '../be-the-voice.js';
import { AiVoiceLabel, voiceCredit } from '../ai-voices.js';
import { madeChoirFor, ownChoirOn, savedVoice } from '../own-choir-state.js';
import { versionsOf } from '../song-versions.js';

// The range check's hands-free capture, loaded when the range dialog opens (it's off Home's first screen and the pages
// that prefetch it).
const VoiceCapture = defineAsyncComponent(lazyView(() => import('./voice-capture.js').then((m) => m.VoiceCapture)));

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


/** A song version's name on its switch: where it's sung ("US / UK") or its language ("English / Deutsch"). */
const VERSION_WORDS = { us: tk('templates.versions.us'), uk: tk('templates.versions.uk'), en: tk('templates.versions.en'), de: tk('templates.versions.de') };

/**
 * A version's words on its switch: its own name where it has one, else its name in capitals, so a version this list
 * doesn't know yet never breaks the song's dialog (Sentry JAVASCRIPT-V and X: the dialog's template had no VERSION_WORDS).
 */
export const versionLabel = (name) => (VERSION_WORDS[name] ? t(VERSION_WORDS[name]) : String(name ?? '').toUpperCase());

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
/** Playing while you sing? (Play along, docs/play-along-plan.md item 7): asked once per song, before a player's first take. */
export const PlayedDialog = {
    components: { Modal },
    emits: ['answer', 'close'],
    setup: () => ({ primary, secondary }),
    template: `
        <Modal :title="t('sing.play.whileTitle')" @close="$emit('close')">
            <div class="space-y-5" data-played-ask>
                <p class="text-cream">{{ t('sing.play.whileBodySerious') }}</p>
                <div class="grid grid-cols-2 gap-3">
                    <button type="button" :class="secondary" data-played-no @click="$emit('answer', false)">{{ t('sing.play.whileNo') }}</button>
                    <button type="button" :class="primary" data-autofocus data-played-yes @click="$emit('answer', true)">{{ t('sing.play.whileYes') }}</button>
                </div>
            </div>
        </Modal>`,
};

export const HeadphonesDialog = {
    components: { Modal, Icon },
    // speakerOption: the course can go on without headphones (it quiets what plays under the voice).
    // action: the primary's words (Start recording, unless the screen says otherwise).
    // simple: a lesson's ask (onboarding review 2, 8): two buttons and why, the kinds and timing left to Settings.
    // needed: a lesson that needs headphones (`headphones: "needed"`: what plays under you rests through a speaker), asked
    // firmly but never a wall: the speaker stays a choice.
    // player: the instrument of a take played and sung (Play along), or '': where the guides and the phone go.
    props: { speakerOption: Boolean, action: { type: String, default: '' }, simple: Boolean, needed: Boolean, player: { type: String, default: '' } },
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
                <ul v-if="player" class="list-disc space-y-1 ps-5 text-sm text-muted" data-headphones-player>
                    <li>{{ player === 'ukulele' ? t('sing.play.headphonesUkulele') : player === 'baritone' ? t('sing.play.headphonesBaritone') : t('sing.play.headphonesGuitar') }}</li>
                    <li>{{ t('sing.play.phone') }}</li>
                </ul>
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
    components: { Icon, Modal, Switch, Notice },
    setup: () => ({ formatList, formatTime }),
    // parts: [{ id, name, muted }]; seconds: the song's length, for the size. scoreParts: the song's
    // written parts ([{ key, name }]), for sheet music; none, and it isn't offered.
    // choirLocked: a choir made from your voice is in the mix and this song isn't the singer's to download (Plus).
    // creditsLine: the credits as one line, "Real voices: ..." or, with an AI voice among them, "Voices: ..." (the studio's).
    // library: a library song (not your own), whose practice track is MP3 with a free account. start: the choice it opens on
    // (`{ what: 'track', kind: 'louder' | 'without', partId }`: the song sheet's and the site's Take it with you).
    // templateId: the library song's id, for its learning tracks (behind tracks_plus: its own, a free one, or the track sheet's).
    props: { library: Boolean, templateId: { type: String, default: null }, projectId: { type: String, default: null }, start: { type: Object, default: null }, partWords: { type: String, default: '' }, title: { type: String, default: '' }, defaultName: String, busy: Boolean, credits: { type: Array, default: () => [] }, creditsLine: { type: String, default: null }, hasChords: Boolean, parts: { type: Array, default: () => [] }, scoreParts: { type: Array, default: () => [] }, seconds: { type: Number, default: 0 }, sampleRate: { type: Number, default: 48000 }, choirLocked: Boolean,
        // The pack being made: { done, total }, or null (next-features item 1).
        progress: { type: Object, default: null } },
    emits: ['export', 'close', 'upgrade', 'unmute', 'account', 'track'],
    data() {
        const start = this.start;
        return { claimError: null, claimingNow: false, name: this.defaultName, format: start ? 'mp3' : 'wav', chords: false, polish: prefs.polish, room: prefs.room, what: start?.what ?? 'song', partId: start?.partId ?? this.parts[0]?.id ?? null, kind: start?.kind ?? 'without', clicks: true, sheetFormat: 'musicxml', sheetPart: '', field, label, primary, secondary, ROOM_CHOICES, SHEET_FORMATS };
    },
    template: `
        <Modal wider :title="title ? t('export.titleOf', { title }) : t('export.title')" :end="title" :title-is-content="!!title" @close="$emit('close')">
            <form class="space-y-5 lg:grid lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:gap-x-8 lg:space-y-0" data-export @submit.prevent="send">
                <fieldset class="space-y-2">
                    <legend class="t-section mb-2">{{ t('export.what') }}</legend>
                    <template v-for="choice in whats" :key="choice.value">
                        <label class="radio-card items-center p-3.5">
                            <input v-model="what" type="radio" name="what" :value="choice.value" class="radio" />
                            <span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ choice.name }}</span><span class="block text-sm text-muted">{{ choice.hint }}</span></span>
                            <span v-if="choice.plus && !plus" class="chip-accent inline-flex shrink-0 items-center gap-1" data-plus-tag><Icon name="starFilled" :size="13" />{{ t('home.plus') }}</span>
                        </label>
                        <!-- Play it locked (the UX review's ★4): under the learning track, the same song played with the phone
                             locked, no file (behind practice_set; its first song free, then Plus). -->
                        <p v-if="choice.value === 'track' && playLocked" class="ps-3.5 text-sm" data-export-away><button type="button" class="link tap-44" @click="openAway">{{ t('export.playLocked') }}</button></p>
                    </template>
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
                <div class="space-y-5">
                <!-- A part muted in the studio isn't in the mix: said, with a one-tap fix -->
                <p v-for="p in mutedParts" :key="p.id" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-cream" role="status">
                    <span>{{ t('export.mutedPart', { name: p.name }) }}</span>
                    <button type="button" class="btn-secondary btn-sm" @click="$emit('unmute', p.id)">{{ t('export.includeIt') }}</button>
                </p>
                <fieldset v-if="what !== 'sheet'" class="space-y-2">
                    <legend class="t-section mb-2">{{ t('export.sound') }}</legend>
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
                    <legend class="t-section mb-2">{{ t('export.file') }}</legend>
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
                            <button v-for="f in ['wav', 'mp3']" :key="f" type="button" role="radio" :aria-checked="format === f ? 'true' : 'false'" class="seg-option flex items-center gap-1.5" @click="format = f" translate="no">{{ f.toUpperCase() }}</button>
                        </div>
                    </div>
                    <p class="text-xs text-muted">{{ what === 'sheet' ? (printing ? t('export.printHint') : sheetFormat === 'midi' ? t('export.midiHint') : t('export.musicxmlHint')) : what === 'stems' ? t('export.stemsHint') : format === 'mp3' ? t('export.mp3Hint') : t('export.wavHint') }}</p>
                </fieldset>
                <!-- A library song's practice track as MP3 is free with an account: a guest is asked for one, in the song's words. -->
                <p v-if="needsAccount" ref="take" class="text-sm text-cream" role="status" data-export-account>{{ t('export.takeAccount', { part: partWords || selectedPartName, song: title }) }}</p>
                <p v-if="locked" class="text-sm text-cream" role="status" data-export-plus>{{ choirLocked ? t('plus.moment.choirDownload') : what === 'stems' ? t('plus.moment.stems') : freeTrack ? t('tracks.locked') : t('plus.moment.mixDownload') }}</p>
                <!-- Behind tracks_plus, the first song's practice tracks are free with an account: this download takes them. -->
                <p v-if="claiming" class="text-sm text-cream" role="status" data-export-free-song>{{ t('tracks.freeFirst') }}</p>
                <!-- Take it with you's rule, said before the tap (UX review ★4): this song's learning tracks are already yours. -->
                <p v-else-if="trackOwned" class="text-sm text-muted" data-export-tracks-owned>{{ freeSongHere ? t('tracks.yourFree', { song: title }) : t('tracks.owned') }}</p>
                <!-- A song's mix: 3 songs free (docs/plus-sales-plan.md 7.4), this download takes the next one; the same song again stays free. -->
                <!-- The walls a free singer can see coming (docs/next-batch-2026-11-30.md item 3): what's left, in What's free's words; the
                     last one says so, with What's free. Said before the tap, never a sheet. -->
                <p v-if="mixClaiming" class="text-sm text-cream" role="status" data-export-free-mix>{{ mixLast ? t('export.mixLast') : mixLeft === (mixes?.limit ?? 3) ? t('export.mixAll', { limit: mixLeft }) : t('export.mixLeft', { count: mixLeft, limit: mixes?.limit ?? 3 }) }} <a v-if="mixLast" href="/settings#plan" class="link-quiet tap-44" data-whats-free @click.prevent="whatsFree">{{ t('plus.whatsFree') }}</a></p>
                <Notice v-if="claimError" tone="bad">{{ claimError }}</Notice>
                <p v-if="credits.length && what !== 'sheet'" class="text-sm text-cream">{{ creditsLine ?? t('export.credits', { names: formatList(credits) }) }}</p>
                <div class="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                    <span class="me-auto text-xs tabular-nums text-muted" translate="no">{{ summary }}</span>
                    <button type="button" :class="secondary" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" :class="primary" :disabled="busy || claimingNow">{{ progress ? t('export.packMaking', { done: progress.done, total: progress.total }) : busy || claimingNow ? t('export.mixing') : needsAccount ? t('wrap.makeAccount') : locked && freeTrack ? t('tracks.take') : locked ? t('plus.subscribe') : printing ? t('export.printButton') : t('export.exportAs', { format: formatName }) }}</button>
                </div>
                </div>
            </form>
        </Modal>`,
    // Opened by Take it with you: the foot in view (the format, the account ask and the button), not the list of choices.
    mounted() {
        this.footToView();
    },
    watch: {
        // The pack's Plus line seen (another song's learning tracks, without Plus): counted once a dialog.
        packLocked: {
            immediate: true,
            handler(on) {
                if (!on || this.packCounted) return;
                this.packCounted = true;
                count('pack_plus_shown');
            },
        },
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
                // Every part's learning tracks in one tap (docs/next-features-2026-11-29.md item 1): a library song's.
                ...(this.library && !this.choirLocked && this.packParts > 1 ? [{ value: 'pack', name: t('export.pack'), hint: t('export.packHint', { count: this.packParts * 2 }) }] : []),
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
            return this.what === 'stems' || this.what === 'pack' ? 'zip' : this.format;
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
        /** Play it locked: a library song, with Practise away on (practice_set), never a choir made from your voice. */
        playLocked() {
            return this.library && !!this.templateId && !this.choirLocked && !!account.config?.practiceSet;
        },
        freeTrack() {
            return this.library && !this.choirLocked && ((this.what === 'track' && ['louder', 'without'].includes(this.kind)) || this.what === 'pack');
        },
        /** The song's own parts, each one louder and one left out in the pack. */
        packParts() {
            return this.parts.filter((p) => p.song).length;
        },
        packLocked() {
            return this.what === 'pack' && this.locked;
        },
        /** Learning tracks this account already has for this song (Plus, a seated choir or its free song): said before the tap. */
        trackOwned() {
            return this.freeTrack && tracksSold() && !!account.me && !this.plus && trackAccess(this.templateId) === 'owned';
        },
        /** This song's tracks become the free song with this download (tracks_plus on, none taken yet): said first. */
        claiming() {
            return this.freeTrack && tracksSold() && !!account.me && trackAccess(this.templateId) === 'claim';
        },
        /**
         * A song's mix as a file, MP3 or WAV (the song, or a track that isn't a library song's learning track): the first 3
         * songs free, then Plus (mixAccess; docs/plus-sales-plan.md 7.4). Sheet music, stems (Plus) and a choir made from
         * your voice (Plus) have their own rules.
         */
        mixCounted() {
            return !['sheet', 'stems'].includes(this.what) && !this.freeTrack && !this.choirLocked && !!this.projectId;
        },
        mixes: () => account.config?.mixes ?? null,
        mixState() {
            return this.mixCounted ? mixAccess(this.projectId, this.mixes) : 'owned';
        },
        /** This download takes one of the free songs: said first, with how many. */
        mixClaiming() {
            return this.mixState === 'claim';
        },
        /** Free mixes left before this one is taken; the last is said as the last. */
        mixLeft() {
            return Math.max(0, (this.mixes?.limit ?? 3) - (this.mixes?.used ?? 0));
        },
        mixLast() {
            return this.mixLeft === 1;
        },
        /** This song is the free song for learning tracks (tracks.claim took it): said by name, as What's free does. */
        freeSongHere() {
            return !!this.templateId && account.config?.tracks?.freeSong === this.templateId;
        },
        /** A guest's learning track: the account ask, in the song's words, instead of the file. */
        needsAccount() {
            if (this.freeTrack && tracksSold() && !account.me) return true; // MP3 or WAV, with tracks_plus on
            return this.freeTrack && this.format === 'mp3' && !account.me && !this.plus;
        },
        selectedPartName() {
            return (this.parts.find((p) => p.id === this.partId)?.name ?? '').toLowerCase();
        },
        /** Each part, a mix past the free 3 and another song's tracks are Plus: picked, a line says so and the button is Get Plus. */
        locked() {
            if (this.what === 'sheet') return false;
            // A choir made from your voice, in the mix, downloads with Plus (the server's canDownload; sheet music stays free).
            if (this.choirLocked) return true;
            if (this.mixState === 'locked') return true;
            return exportNeedsPlus(this.what === 'stems' ? 'stems' : this.format, { practiceTrack: this.freeTrack, templateId: this.templateId });
        },
        /** "WAV · about 6.5 MB · 0:37": stereo 16-bit at the mix's rate, MP3 at about 128 kbps, each recorded part a mono WAV at its own. */
        summary() {
            if (this.what === 'sheet') return t('export.sheetSummary', { format: this.formatName, count: this.sheetPart ? 1 : this.scoreParts.length });
            const seconds = this.seconds || 0;
            const stems = this.parts.reduce((sum, p) => sum + (p.sampleRate ?? 0) * 2, 0);
            const one = this.format === 'mp3' ? seconds * 16000 : seconds * this.sampleRate * 4;
            const bytes = this.what === 'stems' ? seconds * stems : this.what === 'pack' ? one * this.packParts * 2 : one;
            return t('export.summary', { format: this.extension.toUpperCase(), size: formatBytes(bytes), time: formatTime(seconds) });
        },
    },
    methods: {
        /** What's free, from the last free mix's line: the dialog closes and Settings' plan opens. */
        whatsFree() {
            this.$emit('close');
            navigate('/settings#plan');
        },
        /** Opened by Take it with you: the foot in view (the format, the account ask and the button). The sheet is teleported: found by its hook. */
        footToView() {
            if (this.start) this.$nextTick(() => document.querySelector('[data-export] [type=submit]')?.scrollIntoView({ block: 'end' }));
        },
        /**
         * Takes this song as the free one (tracks.claim) and then makes the file: never the file without the claim (offline,
         * or refused), so two devices can't each take a different free song. Another song already free: the track sheet.
         */
        async claim() {
            this.claimError = null;
            this.claimingNow = true;
            try {
                const { data } = await api.tracks.claim(this.templateId);
                if (account.config) account.config.tracks = data;
            } catch (error) {
                if (error?.code === 'free_song_used') {
                    if (account.config && error.body?.tracks) account.config.tracks = error.body.tracks;
                    this.$emit('track', { templateId: this.templateId, pack: this.what === 'pack', request: this.request() });
                } else this.claimError = error?.code === 'offline' ? t('tracks.offline') : t('common.didntWork');
                return;
            } finally {
                this.claimingNow = false;
            }
            this.send();
        },
        /**
         * Takes one of the 3 free songs for this one's mix (mixes.claim, idempotent per song) and then makes the file: never
         * the file without the claim, so the count holds on every device. Refused (the free ones used elsewhere): the Plus
         * sheet. Offline: said, since the claim needs a connection.
         */
        async claimMix() {
            this.claimError = null;
            this.claimingNow = true;
            try {
                const { data } = await api.mixes.claim(this.projectId);
                if (account.config) account.config.mixes = data;
            } catch (error) {
                if (error?.code === 'plus_required') {
                    const mixes = error.body?.mixes ?? (this.mixes ? { ...this.mixes, used: this.mixes.limit } : null);
                    if (account.config && mixes) account.config.mixes = mixes;
                    this.$emit('upgrade', 'mix_download', this.request());
                } else this.claimError = error?.code === 'offline' ? t('export.mixOffline') : t('common.didntWork');
                return;
            } finally {
                this.claimingNow = false;
            }
            this.make();
        },
        /** Practise away with this song: added to the list, the player open (its part asked there, once). */
        openAway() {
            this.$emit('close');
            navigate('/away?song=' + encodeURIComponent(this.templateId));
        },
        send() {
            // Remembered for next time (and Hear it polished plays the same room).
            Object.assign(prefs, { polish: this.polish, room: this.room });
            if (this.needsAccount) {
                this.$emit('account', { kind: this.kind, partId: this.partId });
                return;
            }
            if (this.locked && this.freeTrack) {
                this.$emit('track', { templateId: this.templateId, pack: this.what === 'pack', request: this.request() });
                return;
            }
            if (this.locked) {
                this.$emit('upgrade', this.choirLocked ? 'choir_download' : this.what === 'stems' ? 'stems' : 'mix_download', this.request());
                return;
            }
            if (this.claiming) {
                this.claim();
                return;
            }
            if (this.mixClaiming) {
                this.claimMix();
                return;
            }
            this.make();
        },
        /** The file, its gates passed. `mix`: one of the counted downloads (mix_download:<format>). */
        make() {
            this.$emit('export', this.request());
        },
        /**
         * What this export asks for, as make() sends it: also what a Plus wall hands on (docs/next-batch-2026-11-30.md item 2),
         * so the same file is made once Plus is on, with no second tap.
         */
        request() {
            if (this.what === 'sheet') return { name: this.name.trim() || t('export.defaultName'), format: this.sheetFormat, sheet: { partKey: this.sheetPart || null } };
            const track = this.what === 'track' && this.partId ? { partId: this.partId, kind: this.kind, click: this.clicks } : null;
            return { name: this.name.trim() || t('export.defaultName'), format: this.what === 'stems' ? 'stems' : this.format, chords: this.chords, room: this.polish ? this.room : null, track, pack: this.what === 'pack', mix: this.mixCounted };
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
 * A library song's sheet (Hillel's design and the UX review he picked, 2026-11-29): what it is, how many parts and who
 * sings them, what you'll hear (a saved AI voice adds My voice), More ways (Learn it step by step, Download a practice
 * track, Edit a copy, each with its line), the credits, and Hear it and Sing it pinned at the foot. A guest's song that
 * needs an account: its clip and the way to one. A song withheld where the singer is: why, and nothing else.
 */
export const TemplateDialog = {
    components: { AiVoiceLabel, Modal, Icon, ContactLink },
    // locked: a guest on a song that needs a free account (the catalogue's summary: no notes): its clip, and the way to an account.
    // taste: a guest on a library song whose first phrase they may sing (templates.firstPhrase): Start sings that, the ask after.
    // load: the song's notes still coming ('loading'), or why they didn't ('failed', 'offline'); starting: Start was tapped.
    // mine: My voice chosen in What you'll hear (the parent plays and starts the song in their AI voice when it's made).
    props: { mine: Boolean, template: { type: Object, required: true }, previewing: Boolean, preparing: Boolean, credits: { type: Array, default: () => [] }, locked: Boolean, taste: Boolean, singers: { type: Number, default: 4 }, fresh: Boolean, load: { type: String, default: null }, notHere: { type: String, default: null }, starting: Boolean },
    emits: ['start', 'preview', 'close', 'signup', 'copy', 'singers', 'retry', 'voice', 'version', 'take', 'mine', 'make'],
    setup: () => ({ midiName, formatTime, formatNumber, primary, secondary, singerOptions, templatePartName, keyLabel, DIFFICULTY, formatList, TEMPO, songTitle, versionsOf, versionLabel, GUIDE_WORDS, PLAY_CHOICES }),
    template: `
        <!-- The song sheet (Hillel's design, 2026-11-29, and the UX review he picked, shots-review/song-sheet-mockup/ux-review.md;
             Hillel: "I feel this panel is getting confusing"): the title with one quiet line of facts; the description, a
             stretch song's note as its own callout; the version, how many parts with who sings them, and one What you'll
             hear block; More ways, each row with the line that says what it does; the credits as one small line; and a
             pinned foot with Hear it and Sing it. Tooltips on desktop (Hillel: "Add tooltip to help explain what the options
             mean"): Hear it, Sing it and the voice choice on hover and keyboard focus; on touch the rows' own lines do it. -->
        <Modal :title="songTitle(template)" :meta="facts" title-is-content wider sheet @close="$emit('close')">
            <div class="song-sheet">
                <div class="song-sheet-cols">
                    <div>
                        <p v-if="locked" class="mb-3 font-medium text-cream" data-song-locked>{{ template.previewUrl ? t('templates.needsAccount') : t('templates.needsAccountNoClip') }}</p>
                        <p v-if="about.text" class="t-lead" translate="no" data-sheet-lead>{{ about.text }}</p>
                        <!-- A stretch song: the description's own last sentence, as its own small callout. -->
                        <p v-if="about.stretch" class="song-stretch" data-song-stretch><span class="song-stretch-k">{{ t('templates.stretch.label') }}</span><span translate="no">{{ about.stretch }}</span></p>
                    </div>
                    <div v-if="groupShown" class="song-sheet-group" data-song-group>
                        <!-- Its versions (song-versions.js; Hillel's US and UK switch, 2026-11-18). -->
                        <div v-if="versionsOf(template).length" class="song-sheet-row" data-song-versions>
                            <span :id="'versions-' + $.uid" class="set-row-title">{{ t('templates.versions.question') }}</span>
                            <div class="seg seg-inset" role="radiogroup" :aria-labelledby="'versions-' + $.uid">
                                <button v-for="v in versionsOf(template)" :key="v.id" type="button" role="radio" class="seg-option min-w-11" :aria-checked="v.id === template.id ? 'true' : 'false'" :data-version="v.name" translate="no" @click="v.id !== template.id && $emit('version', v.id)">{{ versionLabel(v.name) }}</button>
                            </div>
                        </div>
                        <!-- How many parts (Hillel's "2/3/4 part toggle"), and who sings them, as plain words, never tiles that
                             look like a part picker. Not on a first visit. -->
                        <div v-if="singersShown" class="song-sheet-block" data-song-singers>
                            <div class="song-sheet-row">
                                <span :id="'singers-' + $.uid" class="set-row-title">{{ t('templates.singers.question') }}</span>
                                <div class="seg seg-inset" role="radiogroup" :aria-labelledby="'singers-' + $.uid">
                                    <button v-for="n in singerOptions(template)" :key="n" type="button" role="radio" class="seg-option min-w-11" :aria-checked="singers === n ? 'true' : 'false'" @click="$emit('singers', n)">{{ formatNumber(n) }}</button>
                                </div>
                            </div>
                            <p class="song-sheet-note" data-song-parts>{{ sungParts }}</p>
                        </div>
                        <!-- What you'll hear: one block. A saved AI voice adds Practice voice | My voice (Hillel: only when we
                             already have their voice model); else each kind of guide in words, AI named once, and one Be
                             the voice line. -->
                        <div v-if="guides.length || voiceChoice" class="song-sheet-block" data-song-guides>
                            <div class="song-sheet-row">
                                <p :id="'guides-' + $.uid" class="set-row-title">{{ t('templates.guides.title') }}</p>
                                <span v-if="voiceChoice" class="tip-host" data-song-voice-choice>
                                    <span class="seg seg-inset" role="radiogroup" :aria-labelledby="'guides-' + $.uid">
                                        <button v-for="mode in ['practice', 'mine']" :key="mode" type="button" role="radio" class="seg-option px-3.5" :aria-checked="(mode === 'mine') === mine ? 'true' : 'false'" :aria-describedby="'tip-' + mode + '-' + $.uid" :data-voice-mode="mode" @click="(mode === 'mine') !== mine && $emit('mine', mode === 'mine')">{{ mode === 'mine' ? t('templates.voice.mine') : t('templates.voice.guides') }}</button>
                                    </span>
                                    <span v-for="mode in ['practice', 'mine']" :key="mode" :id="'tip-' + mode + '-' + $.uid" role="tooltip" class="tip tip-end" :data-tip-for="mode">{{ mode === 'mine' ? t('templates.voice.mineTip') : t('templates.voice.practice') }}</span>
                                </span>
                            </div>
                            <p v-if="voiceChoice && mine" class="song-sheet-note" data-song-mine>{{ made ? t('templates.voice.made') : t('templates.voice.notMade') }}</p>
                            <ul v-else class="song-sheet-voices">
                                <li v-for="g in guideLines" :key="g.kind + g.keys" class="song-sheet-note" :data-guide="g.kind" :data-guide-part="g.keys" :data-song-ai-voices="g.kind === 'ai' ? '' : null">
                                    <AiVoiceLabel v-if="g.kind === 'ai'" :parts="g.names" dot />
                                    <template v-else>{{ g.text }}</template>
                                </li>
                            </ul>
                            <!-- Be the voice (be-the-voice.js): one line for every part no person has recorded yet, an AI part
                                 too, past the first week and while the call is open. -->
                            <p v-if="voiceless.length && !(voiceChoice && mine)" class="song-sheet-note" data-song-no-voice>{{ t('voices.be.sheetAll', { parts: formatList(voiceless) }) }} <button type="button" class="link tap-44 font-semibold" data-be-the-voice-go @click="$emit('voice')">{{ t('voices.be.go') }}</button></p>
                        </div>
                    </div>
                </div>
                <!-- More ways: the tucked actions, each row with what it does always said under it (the review: tooltips
                     don't reach a phone). Only the rows that apply; the label goes with them. -->
                <section v-if="moreWays.length" class="song-more" :aria-labelledby="'more-' + $.uid" data-song-more>
                    <h3 :id="'more-' + $.uid" class="t-section">{{ t('templates.more.title') }}</h3>
                    <ul>
                        <li v-for="way in moreWays" :key="way.key">
                            <button type="button" class="song-more-row" :aria-describedby="'way-' + way.key + '-' + $.uid" :aria-label="way.label" v-bind="way.attrs" @click="way.go">
                                <Icon :name="way.icon" :size="18" class="song-more-icon" />
                                <span class="min-w-0"><span class="song-more-name">{{ way.name }}</span><span :id="'way-' + way.key + '-' + $.uid" class="song-more-line">{{ way.line }}</span></span>
                            </button>
                            <!-- Play along, for someone not yet playing: the four choices of I play, then the song in the whole-song way. -->
                            <div v-if="way.key === 'play' && playAsk" class="flex flex-wrap gap-2 ps-9 pt-1" role="group" :aria-label="t('settings.play.title')" data-song-play-ask>
                                <button v-for="choice in PLAY_CHOICES" :key="choice.id" type="button" class="btn-secondary btn-sm" :data-song-play-choice="choice.id" @click="pickPlay(choice.id)">{{ t(choice.label) }}</button>
                            </div>
                            <!-- A row's second way, under its line (a button can't hold a link): Take it with you's Play it locked. -->
                            <button v-if="way.extra" type="button" class="link tap-44 song-more-extra" v-bind="way.extra.attrs" @click="way.extra.go">{{ way.extra.text }}</button>
                        </li>
                    </ul>
                </section>
                <!-- The credits as one small line, a draft said as its badge. -->
                <p v-if="template.credits" class="song-credits" data-song-credits><span v-if="!template.reviewed" class="chip-tag me-1.5 normal-case tracking-normal text-warn" data-song-draft>{{ t('projects.draft') }}</span>{{ [t('templates.credits', { words: template.credits.words, tune: template.credits.tune, arrangement: template.credits.arrangement }), template.reviewed ? '' : t('templates.draftNote')].filter(Boolean).join(' ') }}</p>
                <!-- The pinned foot. A song a guest can't open yet: its clip and the way to an account. -->
                <div v-if="locked" class="song-foot">
                    <div class="song-foot-go">
                        <button v-if="template.previewUrl" type="button" :class="[secondary, 'btn-xl song-foot-hear justify-center']" @click="$emit('preview')"><span class="inline-flex items-center gap-2"><Icon :name="previewing ? 'stop' : 'play'" :size="16" />{{ previewing ? t('studio.stop') : t('templates.previewClip') }}</span></button>
                        <button type="button" :class="[primary, 'btn-xl song-foot-sing justify-center']" data-song-signup @click="$emit('signup')">{{ t('wrap.makeAccount') }}</button>
                    </div>
                </div>
                <div v-else class="song-foot">
                    <!-- A guest on a library song sings its first line now, and is asked after it (Hillel, 2026-11-15). -->
                    <p v-if="taste" class="t-hint mb-2.5 text-center" data-song-taste>{{ t('templates.taste.note') }}</p>
                    <p v-if="load === 'loading' && slow" class="t-hint mb-2.5 text-center" role="status" data-song-slow>{{ t('common.stillLoading') }}</p>
                    <!-- Not available where the singer is (geo rights): the calm line alone (the review's item 7). -->
                    <p v-else-if="withheld" class="t-hint text-center" role="status" data-song-not-here>{{ notHere }}</p>
                    <p v-else-if="load === 'failed' || load === 'offline'" class="alert-inline mb-2.5 flex-wrap justify-center" role="alert" data-song-load-failed>{{ load === 'offline' ? t('common.offline') : t('templates.loadFailed') }} <button type="button" class="link tap-44" @click="$emit('retry')">{{ t('common.tryAgain') }}</button> <ContactLink v-if="load === 'failed'" code="song_load_failed" :template-id="template.id ?? null" /></p>
                    <!-- Hear it a third, Sing it two thirds, one row (Hillel's design); busy at once while the notes come (2026-11-12).
                         My voice not made yet: the primary is Make it in my voice, to the choir page (the review). -->
                    <div v-if="!withheld" class="song-foot-go">
                        <span class="tip-host song-foot-hear"><button type="button" :class="[secondary, 'btn-xl w-full justify-center']" :aria-pressed="previewing ? 'true' : 'false'" :aria-describedby="'tip-hear-' + $.uid" data-song-play @click="$emit('preview')"><span class="inline-flex items-center gap-2"><Icon :name="previewing ? 'stop' : 'play'" :size="16" />{{ preparing ? t('templates.preparing') : previewing ? t('studio.stop') : t('templates.play') }}</span></button><span :id="'tip-hear-' + $.uid" role="tooltip" class="tip">{{ voiceChoice && mine && made ? t('templates.tips.hearMine') : t('templates.tips.hear') }}</span></span>
                        <span v-if="makeShown" class="tip-host song-foot-sing"><button type="button" :class="[primary, 'btn-xl w-full justify-center']" :aria-describedby="'tip-make-' + $.uid" data-song-make @click="$emit('make')">{{ t('templates.voice.make') }}</button><span :id="'tip-make-' + $.uid" role="tooltip" class="tip tip-end">{{ t('templates.voice.notMade') }}</span></span>
                        <span v-else class="tip-host song-foot-sing"><button type="button" :class="[primary, 'btn-xl w-full justify-center']" :disabled="!!load || starting" :aria-busy="load === 'loading' || starting ? 'true' : null" :aria-describedby="'tip-sing-' + $.uid" data-song-start @click="$emit('start')"><span v-if="load === 'loading' || starting" class="spinner" aria-hidden="true"></span>{{ taste ? t('templates.taste.start') : t('templates.start') }}</button><span :id="'tip-sing-' + $.uid" role="tooltip" class="tip tip-end">{{ taste ? t('templates.tips.singTaste') : voiceChoice && mine && made ? t('templates.tips.singMine') : t('templates.tips.sing') }}</span></span>
                    </div>
                </div>
            </div>
        </Modal>`,
    data: () => ({ slow: false, playAsk: false }), // playAsk: Play along's choices open under its row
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
        /**
         * The description and a stretch song's note apart (Hillel's design): the description's own last sentence ("A stretch
         * song: ...", in the app's language, templates.stretch.marker) becomes its callout, its first letter raised.
         */
        about() {
            const text = this.description ?? '';
            for (const marker of [t('templates.stretch.marker'), 'A stretch song:']) {
                const at = marker ? text.indexOf(marker) : -1;
                if (at < 0) continue;
                const rest = text.slice(at + marker.length).trim();
                return { text: text.slice(0, at).trim(), stretch: rest.charAt(0).toLocaleUpperCase() + rest.slice(1) };
            }
            return { text, stretch: '' };
        },
        /**
         * Be the voice's parts: every part no person has recorded yet, an AI part too (one line; the review), past the first
         * week and while the call is open.
         */
        voiceless() {
            if (!this.voiceOpen || this.withheld) return [];
            const keys = voicelessParts(this.template.id);
            return this.template.parts.filter((p) => keys.includes(p.key)).map((p) => templatePartName(p));
        },
        /** Be the voice is offered here: past the first week, and the call open. */
        voiceOpen: () => pastFirstWeek() && voiceAskOpen(),
        /** The details as one quiet line: the level, the key, the tempo in words, and the length (when the notes are here). */
        facts() {
            const tempo = TEMPO[this.template.tempo <= 84 ? 'slow' : this.template.tempo <= 112 ? 'steady' : 'lively'];
            const facts = [t(DIFFICULTY[this.template.difficulty] ?? DIFFICULTY.beginner), t('templates.keyChip', { key: keyLabel(this.template.key) }), t(tempo)];
            if (!this.template.summary) facts.push(formatTime(this.seconds));
            // Playing along: the song's Easy chords and the capo for them ("G C D · capo 0"), in the song's own key.
            const instrument = playing();
            if (instrument && this.template.chords?.length) {
                const chords = playerChords(this.template);
                const names = [...new Set(chords.map((c) => chordName(c, 0, this.template.key)))];
                facts.push(t('templates.playFacts', { chords: names.join(' '), capo: suggestCapo(chords, { instrument }).capo }));
            }
            return facts;
        },
        /**
         * Not available where the singer is (geo rights; the UX review, 2026-11-29, item 7): its notes never come, so only the
         * calm line is left.
         */
        withheld() {
            return this.load === 'withheld';
        },
        /** How many parts: not on a first visit, nor for a song a guest can't start yet, nor one withheld here. */
        singersShown() {
            return !this.locked && !this.fresh && !this.withheld && singerOptions(this.template).length > 1;
        },
        /** Who sings for the number chosen, as plain words ("Soprano, Alto and Bass"). */
        sungParts() {
            return formatList(partsFor(this.template, this.singers).filter((p) => p.kind !== 'instrument').map((p) => templatePartName(p)));
        },
        /**
         * Each part's guide (the UX review, item 4): `ai` (an AI voice), `real` (a person's recording) or `hummed` (the
         * practice voice). A library song only.
         */
        guides() {
            if (this.withheld || !catalogue.list.find((entry) => entry.id === this.template.id)) return [];
            const ai = aiPartsOf(this.template.id);
            return this.template.parts.filter((p) => p.kind !== 'instrument').map((p) => {
                const found = ai.includes(p.key) ? null : recordingFor(this.template.id, p.key);
                return { key: p.key, name: templatePartName(p), kind: ai.includes(p.key) ? 'ai' : found ? 'real' : 'hummed', credit: found?.credit ?? null };
            });
        },
        /**
         * What you'll hear as lines: every part the same, one line ("Practice voice, a steady synth, easy to match"); else a
         * line a kind, real singers by name ("Soprano: Ana Ruiz"), the AI parts in AI's own label (named once), and the
         * practice voice's parts together ("Tenor and Bass: practice voice").
         */
        guideLines() {
            const all = this.guides;
            if (!all.length) return [];
            const kinds = new Set(all.map((g) => g.kind));
            const keys = (list) => list.map((g) => g.key).join(' ');
            if (kinds.size === 1 && !all.some((g) => g.credit)) {
                const kind = all[0].kind;
                return [{ kind, keys: 'all', names: all.map((g) => g.name), text: kind === 'hummed' ? t('templates.voice.practiceAll') : t('templates.guides.real') }];
            }
            const lines = [];
            for (const g of all.filter((g) => g.kind === 'real')) lines.push({ kind: 'real', keys: g.key, names: [g.name], text: t('templates.guides.part', { part: g.name, kind: g.credit ?? t('templates.guides.real') }) });
            const ai = all.filter((g) => g.kind === 'ai');
            if (ai.length) lines.push({ kind: 'ai', keys: keys(ai), names: ai.map((g) => g.name), text: '' });
            const hummed = all.filter((g) => g.kind === 'hummed');
            if (hummed.length) lines.push({ kind: 'hummed', keys: keys(hummed), names: hummed.map((g) => g.name), text: t('templates.guides.part', { part: formatList(hummed.map((g) => g.name)), kind: t('templates.voice.practiceShort') }) });
            return lines;
        },
        /**
         * Practice voice | My voice (Hillel, 2026-11-29: "If we already have their AI voice model we can show the option so
         * they can hear it as themselves, otherwise it should be hidden"): a saved voice (Home loads it, loadOwnChoir), the
         * AI choir on, signed in, a library song they can start.
         */
        voiceChoice() {
            return ownChoirOn() && !!account.me && !!savedVoice() && !this.locked && !this.taste && !this.withheld && !!catalogue.list.find((entry) => entry.id === this.template.id);
        },
        /** This song already made in their voice, for its current version: Hear it and Sing it use it. */
        made() {
            return !!madeChoirFor(this.template);
        },
        /** My voice chosen and the song not made yet: the primary makes it, on the choir page (one primary; the review). */
        makeShown() {
            return this.voiceChoice && this.mine && !this.made;
        },
        /** The right column shows only when it has a row. */
        groupShown() {
            return !!(this.guides.length || versionsOf(this.template).length || this.singersShown || this.voiceChoice);
        },
        /** The song's gift kind, when Send it to someone offers it here. */
        gift() {
            return giftKind(this.template.id);
        },
        /** A library song (the catalogue's, not one of their own): its practice track can be taken away (brief C). */
        library() {
            return !this.locked && !!catalogue.list.find((entry) => entry.id === this.template.id);
        },
        /**
         * More ways, each with its line always said (the review: the lines do a tooltip's job on a phone): Learn it step by
         * step (a song course, past the first week), Take it with you (a library song, not a guest's taste; while learning
         * tracks are sold, its line adds the first song free, then Plus, for anyone without Plus) and Edit
         * a copy (not on a first visit or a taste). None for a song withheld here or a guest's locked song.
         */
        moreWays() {
            if (this.locked || this.withheld) return [];
            const ways = [];
            if (this.hasCourse) ways.push({ key: 'learn', icon: 'arrow', name: t('songCourse.open'), line: t('songCourse.line'), label: null, attrs: { 'data-song-course': '' }, go: this.learnIt });
            if (this.library && !this.taste) ways.push({ key: 'take', icon: 'download', name: t('templates.more.take'), line: [t('templates.more.takeLine'), tracksSold() && !isPlus() ? t('templates.more.takePlus') : ''].filter(Boolean).join(' '), label: null, attrs: { 'data-song-take': '' }, go: () => this.$emit('take'), extra: account.config?.practiceSet ? { text: t('templates.more.takeLocked'), attrs: { 'data-song-away': '' }, go: this.playLocked } : null });
            // Send it to someone (behind gifts): a birthday song, a carol or a Hanukkah song, sung for someone; it starts the
            // song, and Share opens on the card once it's sung.
            if (this.gift && !this.taste) ways.push({ key: 'gift', icon: 'sparkle', name: t('gift.offer'), line: t('gift.offerLine'), label: null, attrs: { 'data-song-gift-go': '' }, go: this.sendGift });
            // Play along (docs/play-along-plan.md, item 1): a song with chords, while the switch is on.
            if (playAlongOffered() && this.template.chords?.length) ways.push({ key: 'play', icon: 'guitar', name: t('templates.more.play'), line: t('templates.more.playLine'), label: null, attrs: { 'data-song-play': '', 'aria-expanded': playing() ? null : String(this.playAsk) }, go: this.playAlong });
            // Fly the Song with it (js/fly-song.js, the fly_song switch): not on a first visit, nor for a guest's first line.
            if (flySongOn() && this.library && !this.fresh && !this.taste && songFlies(this.template)) ways.push({ key: 'fly', icon: 'plane', name: t('templates.more.fly'), line: t('templates.more.flyLine'), label: null, attrs: { 'data-song-fly': '' }, go: this.flyIt });
            if (!this.fresh && !this.taste) ways.push({ key: 'edit', icon: 'note', name: t('templates.more.edit'), line: t('templates.more.editLine'), label: t('templates.editLabel', { title: songTitle(this.template) }), attrs: { 'data-song-edit': '' }, go: () => this.$emit('copy') });
            return ways;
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
        /** Play along: playing already, the song starts in the whole-song way; else I play's four choices first. */
        playAlong() {
            if (!playing()) {
                this.playAsk = !this.playAsk;
                return;
            }
            tabStorage.set(PLAY_INTENT, this.template.id);
            this.$emit('start');
        },
        pickPlay(instrument) {
            setPlay(instrument);
            this.playAsk = false;
            if (instrument) this.playAlong();
        },
        /** Sing it for someone: the song starts, and its Share opens on the card (this tab only: a song id, never a name). */
        sendGift() {
            tabStorage.set(GIFT_INTENT, this.template.id);
            this.$emit('start');
        },
        /** Play it locked (the UX review's ★4, inside Take it with you): the sheet closes and the song is added to the list. */
        playLocked() {
            this.$emit('close');
            navigate('/away?song=' + encodeURIComponent(this.template.id));
        },
        /** Fly this song: the sheet closes and the game opens on the version shown. */
        flyIt() {
            count('sheet_fly_tap');
            this.$emit('close');
            navigate('/fly-the-song?song=' + encodeURIComponent(this.template.id));
        },
        /** Learn it step by step: the sheet closes (its preview stops) and the song's course opens. */
        learnIt() {
            this.$emit('close');
            navigate(`/learn/s/${this.template.id}`);
        },
    },
};

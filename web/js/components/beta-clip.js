// Recording a course's clips on My parts (views/beta.js; the singers' UX report, 2026-12-08), one at a time on a screen of its
// own: what to say or sing, large, then one line of how; the first note for a sung one; and one bar at the foot, always in
// view: Record, then Done, then Send and next or Try again. Each take is kept on the device as it's recorded and played back by
// itself; nothing is sent but by Send, and no button takes the second of a double tap on the one that was there before.
//
// - ClipScreen: one clip. - ClipNote: their comfortable note, once, before the first sung clip (or changed).
// - ClipStart: My parts' top: how many are sent, and the one way on. - ClipRows: every clip on a line.

import { audio, engine, openMic } from '../audio.js';
import { draftTake, drafts, dropDraft, keepDraft } from '../beta-drafts.js';
import { describeDevice, enqueue, outbox } from '../beta-outbox.js';
import { checkClip, COUNT_IN, readyClipMic, recordClip } from '../beta-clip.js';
import { hearNotes, hearTake } from '../creator-audio.js';
import { midiName } from '../dsp.js';
import { t, tk } from '../i18n.js';
import { showMicCheck } from '../mic-check.js';
import { showMicHelp } from '../mic-help.js';
import { keepAwake } from '../public/wake-lock.js';
import { learning, setHome } from '../stores/learning.js';
import { confirmAction } from './confirm.js';
import { Notice } from './form.js';
import { Icon } from './icon.js';
import { toast } from './ui.js';
import { VoiceCapture } from './voice-capture.js';

const MISSES = { interrupted: tk('beta.clips.cutOff'), silent: tk('beta.check.silent'), quiet: tk('beta.check.quiet'), clipping: tk('beta.check.clipping'), short: tk('beta.clips.short') };
const FIXES = { interrupted: tk('beta.clips.cutOffFix'), silent: tk('beta.fix.silent'), quiet: tk('beta.fix.quiet'), clipping: tk('beta.fix.clipping'), short: tk('beta.clips.shortFix') };
const SAY_FIXES = { ...FIXES, quiet: tk('beta.clips.sayQuiet'), clipping: tk('beta.clips.sayLoud') };
const SETTLE_MS = 700; // after the bar changes, how long a tap is the second of a double tap, not a yes to what's there now
const SEND_MS = 1500; // and for Send, which can't be taken back
// A row's state, in the singer's words.
const STATES = {
    unsent: { label: tk('beta.clips.state.unsent'), tone: 'text-warn' },
    sending: { label: tk('beta.clips.sending'), tone: 'text-muted' },
    to_record: { label: tk('beta.status.to_record'), tone: 'text-muted' },
    held: { label: tk('beta.status.held'), tone: 'text-muted' },
    submitted: { label: tk('beta.status.submitted'), tone: 'text-good' },
    in_review: { label: tk('beta.status.submitted'), tone: 'text-good' },
    retake: { label: tk('beta.status.retake'), tone: 'text-warn' },
    guide: { label: tk('beta.clips.state.used'), tone: 'text-good' },
    accepted: { label: tk('beta.clips.state.used'), tone: 'text-good' },
    rejected: { label: tk('beta.status.rejected'), tone: 'text-muted' },
    not_chosen: { label: tk('beta.status.rejected'), tone: 'text-muted' },
};

/** The note a sung clip starts on: their comfortable note, moved as the clip says (a step, or the lowest of its stretch). Null: spoken, or not known. */
export function firstNote(clip, home) {
    if (clip.say || typeof home !== 'number') return null;
    const { step, low } = clip.pitch ?? {};
    return Math.round(home) + (typeof step === 'number' ? step : typeof low === 'number' ? low : 0);
}

const unsent = (id) => drafts.list.some((d) => d.assignmentId === id);
/** On its way: sent by them, and not there yet. */
export const onItsWay = (id) => outbox.takes.some((take) => take.assignmentId === id && take.state !== 'refused');

/** How many have been sent, as a bar. */
const SentBar = {
    props: { sent: Number, count: Number },
    template: `<div class="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div class="h-full rounded-full bg-accent" :style="{ width: (count ? sent / count : 0) * 100 + '%' }"></div></div>`,
};

export const ClipScreen = {
    name: 'ClipScreen',
    components: { Icon, Notice, SentBar },
    props: {
        item: { type: Object, required: true }, // the part on My parts, kind "clip"
        sent: { type: Number, required: true },
        count: { type: Number, required: true },
        going: { type: String, default: '' }, // what's on its way, in words
        canRecord: { type: Boolean, default: true },
        canGoBack: Boolean,
        more: Boolean, // another is left to record
    },
    // queued: sent by them; holding: (the part's id, whether it's being recorded); note: change my note.
    emits: ['queued', 'holding', 'next', 'skip', 'back', 'list', 'note'],
    setup: () => ({ MISSES, FIXES, SAY_FIXES, midiName }),
    data: () => ({
        stage: 'idle', // idle | opening | counting | singing (a take recorded and not sent is `draft`)
        at: 0, // seconds into the clip (negative while counting in)
        missed: null, // the last try heard nothing ('silent', or 'interrupted' before it did): said, and not kept
        chosen: null, // which of its takes, when it isn't the newest
        hearing: null, // what's playing: 'take' or 'sent'
        busy: false,
    }),
    computed: {
        clip: (vm) => vm.item.clip,
        /** Something to say: the words are on screen, and only the sound's level is checked. */
        spoken: (vm) => !!vm.clip.say,
        note: (vm) => firstNote(vm.clip, learning.progress?.home),
        /** Theirs to do again until it's accepted: the newest is the one that counts. */
        recordable: (vm) => vm.item.recordable && vm.canRecord && !['guide', 'accepted'].includes(vm.item.status),
        /** Its takes recorded and not sent, oldest first. */
        takes: (vm) => drafts.list.filter((d) => d.assignmentId === vm.item.id),
        /** The one that Send would send: the newest, or the one they chose. */
        draft: (vm) => vm.takes.find((d) => d.id === vm.chosen) ?? vm.takes.at(-1) ?? null,
        check: (vm) => (vm.draft && !vm.missed ? vm.draft.check : null),
        misses: (vm) => (vm.check ? Object.keys(MISSES).filter((key) => vm.check[key]) : []),
        recording: (vm) => vm.stage !== 'idle',
        /** We have one, or it's on its way. */
        have: (vm) => vm.waiting || ['submitted', 'in_review', 'held', 'guide', 'accepted'].includes(vm.item.status),
        sentUrl: (vm) => (vm.waiting ? null : vm.item.latestSubmission?.url ?? null),
        askedAgain: (vm) => vm.item.status === 'retake' && !vm.waiting,
        countdown: (vm) => Math.min(COUNT_IN, Math.max(1, Math.ceil(-vm.at))),
        /** Its first note is sounding, before the count-in. */
        sounding: (vm) => vm.stage === 'counting' && vm.note !== null && vm.at < -COUNT_IN,
        waiting: (vm) => onItsWay(vm.item.id),
        seconds: (vm) => Math.max(0, Math.floor(vm.at)),
        progress: (vm) => Math.max(0, Math.min(1, vm.at / vm.clip.seconds)),
    },
    watch: {
        recording(on) {
            this.$emit('holding', this.item.id, on);
        },
        /** The bar has changed: the focus, if its button went, moves on with it (never to Send); and why a take was flagged is in view. */
        stage(now) {
            this.changed();
            this.$nextTick(() => {
                if (this.gone) return;
                if (now === 'idle') this.$refs.why?.$el.scrollIntoView({ block: 'nearest' });
                if (document.activeElement && document.activeElement !== document.body) return;
                const to = { opening: '[data-clip-cancel]', counting: '[data-clip-cancel]', singing: '[data-clip-done]', idle: '[data-clip-hear]' }[now];
                (this.$el.querySelector(to) ?? this.$el.querySelector('[data-clip-record]:not(:disabled)'))?.focus({ preventScroll: true });
            });
        },
    },
    mounted() {
        this.changed();
        this.awake = keepAwake();
        this.onKey = (event) => {
            // Space records and stops, when nothing has the focus; it never sends.
            if (event.code !== 'Space' || event.repeat || ![document.body, this.$refs.title].includes(event.target) || document.querySelector('[role=dialog]')) return;
            event.preventDefault();
            if (this.stage === 'singing') this.stop();
            else if (this.recordable && !this.recording && !this.draft) this.record();
        };
        window.addEventListener('keydown', this.onKey);
        this.$refs.title?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    },
    beforeUnmount() {
        this.$emit('holding', this.item.id, false);
        window.removeEventListener('keydown', this.onKey);
    },
    unmounted() {
        this.gone = true;
        this.awake.release();
        this.hush();
        this.recorder?.stop(); // what was recorded is kept (record, below)
    },
    methods: {
        changed() {
            this.changedAt = performance.now();
        },
        /** A tap this soon after the bar changed was meant for what was there before. */
        tooSoon(ms = SETTLE_MS) {
            return performance.now() - this.changedAt < ms;
        },
        next() {
            if (!this.tooSoon()) this.$emit('next');
        },
        cancel() {
            if (!this.tooSoon()) this.stop();
        },
        async record() {
            if (this.busy || this.tooSoon()) return;
            this.busy = true;
            this.hush();
            this.missed = null;
            this.stopped = false;
            this.stage = 'opening';
            let kept = null;
            try {
                if (!(await readyClipMic()) || this.gone) return;
                this.at = -COUNT_IN;
                const recorder = await recordClip({
                    seconds: this.clip.seconds,
                    check: this.clip.check,
                    note: this.note,
                    onFrame: ({ seconds }) => {
                        this.at = seconds;
                        if (seconds >= 0 && this.stage === 'counting') this.stage = 'singing';
                    },
                });
                if (!recorder) return;
                this.recorder = recorder;
                this.stage = 'counting';
                if (this.gone) recorder.stop(); // left while it was starting
                const take = await recorder.done;
                const check = take ? checkClip(take, this.clip.seconds, this.clip.check) : null;
                // Kept before anything else, wherever they've gone meanwhile. With nothing of it, the one before is still theirs.
                if (!take && !this.stopped) {
                    this.missed = 'interrupted'; // a call in the count-in, say
                } else if (check?.silent) {
                    this.missed = check.interrupted ? 'interrupted' : 'silent';
                } else if (take) {
                    kept = await keepDraft({ assignmentId: this.item.id, take, check, latencyFrames: audio.latencyFrames ?? 0, device: describeDevice(), mic: audio.mic?.label ?? '' });
                    this.chosen = null;
                    if (kept.unsaved) toast(t('beta.clips.notKept'), { tone: 'error', seconds: 12 });
                }
            } catch (error) {
                console.error('The clip could not record', error);
                if (!this.gone) showMicHelp(error, () => this.record());
            } finally {
                this.recorder = null;
                this.stage = 'idle';
                this.busy = false;
            }
            if (kept && !this.gone) this.hear();
        },
        stop() {
            this.stopped = true;
            this.recorder?.stop();
        },
        hush() {
            this.sound?.pause();
            this.sound = null;
            if (this.hearing && !engine.playing?.recording) engine.stop();
            cancelAnimationFrame(this.frame);
            this.hearing = null;
        },
        /** The take, from its start; again, and it stops. */
        async hear() {
            const again = this.hearing === 'take';
            this.hush();
            const take = again || !this.draft ? null : await draftTake(this.draft.id);
            if (!take || this.gone || this.recording) return;
            await hearTake(take);
            this.hearing = 'take';
            const until = engine.ctx.currentTime + take.samples.length / take.sampleRate;
            const look = () => {
                if (this.hearing !== 'take') return;
                if (engine.ctx.currentTime >= until) this.hearing = null;
                else this.frame = requestAnimationFrame(look);
            };
            look();
        },
        /** What they sent, as we have it: listening only, so a plain audio element. */
        hearSent() {
            const again = this.hearing === 'sent';
            this.hush();
            if (again) return;
            this.sound = new Audio(this.sentUrl);
            this.sound.onended = () => this.hush();
            this.hearing = 'sent';
            this.sound.play().catch((error) => {
                console.warn('What they sent did not play', error);
                this.hush();
                toast(t('common.didntWork'), { tone: 'error' });
            });
        },
        async hearNote() {
            this.hush();
            await hearNotes([{ beat: 0, length: 2, pitch: this.note }], { tempo: 60 });
        },
        choose(id) {
            this.hush();
            this.missed = null;
            this.chosen = id;
            this.$nextTick(() => this.hear());
        },
        async checkMic() {
            try {
                if (await openMic()) await showMicCheck();
            } catch (error) {
                showMicHelp(error, () => this.checkMic());
            }
        },
        async forget() {
            const id = this.draft?.id;
            if (id && (await confirmAction({ title: t('beta.clips.deleteTitle'), body: t('beta.clips.deleteBody'), action: t('beta.clips.delete') }))) {
                this.hush();
                await dropDraft(id);
                this.changed();
            }
        },
        async send() {
            const draft = this.draft;
            if (!draft || this.busy || this.recording || this.tooSoon(SEND_MS)) return;
            this.busy = true;
            this.hush();
            let kept = false;
            try {
                const take = await draftTake(draft.id);
                if (!take) throw new Error('The take is no longer on the device');
                // Sent anyway: what the check said, for whoever listens. One cut off is a short one.
                const misses = ['quiet', 'clipping', 'short'].filter((key) => draft.check[key] || (key === 'short' && draft.check.interrupted));
                // A clip has no song: no template, version or key (the server checks that).
                await enqueue({ assignmentId: this.item.id, templateId: null, partKey: null, samples: take.samples, sampleRate: take.sampleRate, latencyFrames: draft.latencyFrames, device: draft.device, mic: draft.mic, scores: misses.length ? { verdict: 'anyway', misses } : { verdict: 'ready' }, note: null });
                await dropDraft(draft.id); // it's the outbox's now; any others stay until it has arrived
                this.chosen = null;
                kept = true;
            } catch (error) {
                console.error('The clip could not be kept to send', error);
                toast(t('beta.clips.keepFailed'), { tone: 'error', seconds: 10 });
            } finally {
                this.busy = false;
                if (kept) this.$emit('queued');
            }
        },
    },
    template: `
        <section class="space-y-5 pb-28" aria-labelledby="clip-kind" data-clip-screen :data-clip="item.id" :data-stage="stage">
            <div class="space-y-2">
                <div class="flex min-h-11 items-center gap-2">
                    <button v-if="canGoBack" type="button" class="btn-ghost btn-sm -ms-3" :aria-label="t('common.back')" :disabled="recording" data-clip-back @click="$emit('back')"><Icon name="back" :size="18" class="rtl:-scale-x-100" /></button>
                    <p class="min-w-0 flex-1 text-sm text-muted" role="status"><span class="font-semibold tabular-nums text-cream" data-clip-progress>{{ t('beta.clips.progress', { sent, count }) }}</span><template v-if="going"> · <span data-clip-going>{{ going }}</span></template></p>
                    <button v-if="!have && more" type="button" class="btn-ghost btn-sm" :disabled="recording" data-clip-skip @click="$emit('skip')">{{ t('beta.clips.sitting.skip') }}</button>
                    <button type="button" class="btn-ghost btn-sm" :disabled="recording" data-clip-list @click="$emit('list')">{{ t('beta.clips.list') }}</button>
                </div>
                <SentBar :sent="sent" :count="count" />
            </div>
            <!-- A retake: what we said about the last one, and that one to hear. -->
            <div v-if="askedAgain" class="rounded-2xl bg-raised p-3.5 text-sm" data-clip-asked><p class="font-semibold text-cream">{{ t('beta.clips.again') }}</p><p v-if="item.latestSubmission?.adminNote" class="text-cream" translate="no">{{ item.latestSubmission.adminNote }}</p><button v-if="sentUrl && !recording" type="button" class="link tap-44" data-clip-hear-sent @click="hearSent">{{ hearing === 'sent' ? t('beta.clips.stopPlaying') : t('beta.clips.hearSent') }}</button></div>
            <div class="space-y-3">
                <h1 id="clip-kind" ref="title" tabindex="-1" class="t-section outline-none">{{ spoken ? t('beta.clips.sayThis') : t('beta.clips.singThis') }}</h1>
                <!-- Something to say: the exact words, large enough to read at arm's length; how to say it under them. -->
                <p v-if="spoken" class="text-3xl font-semibold leading-snug text-cream" :lang="clip.language === 'any' ? null : clip.language" translate="no" data-clip-say>{{ clip.say }}</p>
                <p :class="spoken ? 'text-base text-muted' : 'text-xl leading-snug text-cream'" translate="no" data-clip-how>{{ clip.sing }}</p>
                <div v-if="note !== null && !recording" class="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button type="button" class="btn-secondary" data-clip-note @click="hearNote"><Icon name="play" :size="16" /> {{ t('beta.clips.firstNote') }}</button>
                    <button type="button" class="link tap-44 text-sm text-muted" data-clip-change-note @click="$emit('note')">{{ t('beta.clips.changeNote') }}</button>
                </div>
                <button v-else-if="!spoken && note === null && !recording && recordable" type="button" class="btn-secondary" data-clip-find-note @click="$emit('note')">{{ t('beta.clips.findNote') }}</button>
            </div>

            <!-- Recording: three counts, then the seconds going by. -->
            <div v-if="stage === 'counting' || stage === 'singing'" class="space-y-3" data-clip-live>
                <p class="flex items-center gap-3 text-2xl font-bold text-cream" role="status"><span v-if="stage === 'singing'" class="size-3.5 shrink-0 rounded-full bg-record" aria-hidden="true"></span>{{ sounding ? t('beta.clips.hereNote') : stage === 'counting' ? t('beta.clips.countIn', { count: countdown }) : spoken ? t('beta.clips.sayNow') : t('beta.clips.singNow') }}</p>
                <template v-if="stage === 'singing'">
                    <div v-if="!spoken" class="h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div class="h-full rounded-full bg-accent" :style="{ width: progress * 100 + '%' }"></div></div>
                    <p class="text-sm text-muted"><span class="tabular-nums" aria-hidden="true">{{ t('beta.clips.seconds', { seconds }) }} · </span>{{ t('beta.clips.tapDone') }}</p>
                </template>
            </div>

            <template v-else-if="!recording">
                <Notice v-if="missed" tone="warn" data-clip-missed>{{ t(MISSES[missed]) }} {{ t(FIXES[missed]) }} <button v-if="missed === 'silent'" type="button" class="link" data-clip-check-mic @click="checkMic">{{ t('beta.clips.checkMic') }}</button></Notice>
                <Notice v-else-if="misses.length" ref="why" tone="warn" class="scroll-mb-28" data-clip-misses><span v-for="miss in misses" :key="miss" class="block">{{ t(MISSES[miss]) }} {{ t((spoken ? SAY_FIXES : FIXES)[miss], { seconds: clip.seconds }) }}</span></Notice>
                <!-- What they've recorded: heard again, which one when there's more than one, and a way to throw one away. -->
                <div v-if="draft" class="space-y-2" data-clip-takes>
                    <fieldset v-if="takes.length > 1" class="flex flex-wrap items-center gap-x-5 gap-y-1">
                        <legend class="sr-only">{{ t('beta.clips.which') }}</legend>
                        <label v-for="(d, i) in takes" :key="d.id" class="check-row"><input type="radio" class="radio" :name="'take-' + item.id" :checked="d.id === draft.id" @change="choose(d.id)" /> {{ t('beta.clips.take', { number: i + 1 }) }}</label>
                    </fieldset>
                    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <button type="button" class="btn-secondary" data-clip-hear @click="hear"><Icon :name="hearing === 'take' ? 'stop' : 'play'" :size="16" /> {{ hearing === 'take' ? t('beta.clips.stopPlaying') : t('beta.clips.hearBack') }}</button>
                        <button type="button" class="link tap-44 text-sm text-muted" data-clip-delete @click="forget">{{ takes.length > 1 ? t('beta.clips.deleteTake', { number: takes.indexOf(draft) + 1 }) : t('beta.clips.delete') }}</button>
                    </div>
                </div>
                <!-- Which one we have. -->
                <p v-if="have" class="text-sm text-cream" data-clip-have>{{ !recordable ? t('beta.clips.state.used') : draft ? t('beta.clips.replaces') : waiting ? t('beta.clips.onWay') : t('beta.clips.have') }} <button v-if="sentUrl" type="button" class="link tap-44" data-clip-hear-sent @click="hearSent">{{ hearing === 'sent' ? t('beta.clips.stopPlaying') : t('beta.clips.hearSent') }}</button></p>
                <p v-if="!item.recordable" class="text-sm text-muted">{{ t('beta.parts.notOpen') }}</p>
            </template>

            <!-- Where their take stands, said once it's recorded. -->
            <p class="text-sm text-muted" role="status" data-clip-said>{{ !recording && draft && !missed ? t('beta.clips.recorded') : '' }}</p>

            <!-- The one bar, always in view. -->
            <div class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]" data-clip-bar>
                <div class="mx-auto flex max-w-3xl gap-3 px-4 py-3 *:min-h-14 *:min-w-0 *:justify-center *:whitespace-normal *:px-3 *:text-center *:leading-tight">
                    <button v-if="stage === 'opening' || stage === 'counting'" type="button" class="btn-secondary flex-1" :disabled="stage === 'opening'" data-clip-cancel @click="cancel">{{ t('common.cancel') }}</button>
                    <button v-else-if="stage === 'singing'" type="button" class="btn-primary btn-lg flex-1" data-clip-done @click="stop"><Icon name="stop" :size="18" /> {{ t('beta.clips.done') }}</button>
                    <template v-else-if="draft && !missed">
                        <button type="button" class="flex-1" :class="misses.length ? 'btn-primary' : 'btn-secondary'" :disabled="busy" data-clip-record @click="record">{{ t('common.tryAgain') }}</button>
                        <button type="button" class="flex-[1.6]" :class="misses.length ? 'btn-secondary' : 'btn-primary'" :disabled="busy" data-clip-send @click="send">{{ misses.length ? t('beta.clips.sendAnyway') : more ? t('beta.clips.sendNext') : t('beta.clips.send') }}</button>
                    </template>
                    <template v-else>
                        <button v-if="recordable" type="button" class="flex-1" :class="have ? 'btn-secondary' : 'btn-primary btn-lg'" :disabled="busy" data-clip-record @click="record"><Icon name="mic" :size="18" /> {{ missed ? t('common.tryAgain') : have ? t('beta.clips.recordAgain') : t('beta.clips.record') }}</button>
                        <button v-if="missed && draft" type="button" class="btn-secondary flex-1" data-clip-before @click="missed = null">{{ t('beta.clips.takeBefore') }}</button>
                        <button v-else-if="have || !recordable" type="button" class="btn-primary flex-1" data-clip-next @click="next">{{ more ? t('beta.clips.sitting.next') : t('beta.clips.done') }}</button>
                    </template>
                </div>
            </div>
        </section>`,
};

/** Their comfortable note, found once (stores/learning.js setHome, the course's own), so every sung clip matches. */
export const ClipNote = {
    components: { VoiceCapture },
    props: { changing: Boolean },
    emits: ['done'],
    data: () => ({ found: null }),
    template: `
        <section class="space-y-5 pb-28" aria-labelledby="clip-note-title" data-clip-note-step>
            <div class="space-y-2">
                <h1 id="clip-note-title" ref="title" tabindex="-1" class="t-title text-cream outline-none">{{ changing ? t('beta.clips.noteChange') : t('beta.clips.noteTitle') }}</h1>
                <p class="text-cream">{{ t('beta.clips.noteBody') }}</p>
            </div>
            <VoiceCapture mode="note" calm plain color="var(--color-accent)" @found="found = $event" @again="found = null" />
            <div class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
                <div class="mx-auto flex max-w-3xl gap-3 px-4 py-3 *:min-h-14 *:justify-center">
                    <button type="button" class="btn-ghost flex-1" data-clip-note-skip @click="$emit('done')">{{ changing ? t('common.cancel') : t('beta.clips.noteSkip') }}</button>
                    <button type="button" class="btn-primary flex-[1.6]" :disabled="found === null" data-clip-note-use @click="use">{{ t('beta.clips.noteUse') }}</button>
                </div>
            </div>
        </section>`,
    mounted() {
        this.$refs.title.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    },
    methods: {
        t,
        async use() {
            await setHome(this.found).catch((error) => console.error('The note was not kept', error));
            this.$emit('done');
        },
    },
};

/** My parts' top, while there's a clip to record: how far they've got, and the one way on. */
export const ClipStart = {
    components: { Icon, SentBar },
    props: { sent: Number, count: Number, left: Number, retakes: Number, going: { type: String, default: '' }, disabled: Boolean },
    emits: ['start'],
    template: `
        <section class="card space-y-4 p-5" aria-labelledby="clip-start-title" data-clip-start>
            <div class="space-y-2">
                <h2 id="clip-start-title" class="text-xl font-bold tabular-nums text-cream">{{ t('beta.clips.progress', { sent, count }) }}</h2>
                <SentBar :sent="sent" :count="count" />
                <p v-if="going" class="text-sm text-muted" role="status" data-clip-going>{{ going }}</p>
            </div>
            <p v-if="retakes" class="text-cream" data-clip-retakes>{{ t('beta.clips.retakes', { count: retakes }) }}</p>
            <template v-if="left">
                <button type="button" class="btn-primary btn-lg w-full justify-center" :disabled="disabled" data-clip-sit @click="$emit('start')"><Icon name="mic" :size="18" /> {{ sent ? t('beta.clips.carryOn', { count: left }) : t('beta.clips.start') }}</button>
                <p class="text-sm text-muted">{{ t('beta.clips.startHint') }}</p>
            </template>
        </section>`,
};

/** Every clip on a line, by course: its number, its first words and where it is. Tapped, its own screen. */
export const ClipRows = {
    components: { Icon },
    props: { clips: { type: Array, required: true } },
    emits: ['open'],
    template: `
        <div class="space-y-4" data-clip-rows>
            <div v-for="group in groups" :key="group.id" class="space-y-2">
                <h3 class="text-sm font-semibold text-cream" translate="no">{{ group.title }}</h3>
                <ul class="card divide-y divide-line overflow-hidden">
                    <li v-for="row in group.rows" :key="row.id"><button type="button" class="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-start hover:bg-raised" :data-clip-row="row.id" :data-state="row.state" @click="$emit('open', row.id)">
                        <span class="w-6 shrink-0 text-sm tabular-nums text-muted">{{ row.number }}</span>
                        <span class="min-w-0 flex-1 truncate text-sm text-cream" translate="no">{{ row.words }}</span>
                        <span class="flex shrink-0 items-center gap-1 text-xs font-semibold" :class="row.tone"><Icon v-if="row.tone === 'text-good'" name="check" :size="14" />{{ t(row.label) }}</span>
                    </button></li>
                </ul>
            </div>
        </div>`,
    computed: {
        groups() {
            const groups = [];
            this.clips.forEach((item, i) => {
                const { courseId: id, courseTitle: title, say, sing } = item.clip;
                let group = groups.find((g) => g.id === id);
                if (!group) groups.push((group = { id, title, rows: [] }));
                const state = onItsWay(item.id) ? 'sending' : unsent(item.id) ? 'unsent' : item.status;
                group.rows.push({ id: item.id, number: i + 1, words: say ?? sing, state, ...(STATES[state] ?? STATES.to_record) });
            });
            return groups;
        },
    },
};

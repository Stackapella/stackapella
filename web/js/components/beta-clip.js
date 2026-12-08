// A course clip's card on My parts (views/beta.js; the clip's brief from the server, CourseClips):
// the course, what to sing, where it sits against the singer's comfortable note and how long it is,
// then a light recorder right in the card (js/beta-clip.js): three beats counted in, the clip's
// seconds with a bar filling, the device's verdict, Hear it back, and Send (the outbox keeps it until it's sent, as a song's
// part). Each take is kept on the device as it's recorded (js/beta-drafts.js), the earlier ones beside it, until one is sent.

import { audio } from '../audio.js';
import { draftTake, drafts, dropDraft, keepDraft } from '../beta-drafts.js';
import { describeDevice, enqueue } from '../beta-outbox.js';
import { checkClip, COUNT_IN, readyClipMic, recordClip } from '../beta-clip.js';
import { hearNotes, hearTake } from '../creator-audio.js';
import { t, tk } from '../i18n.js';
import { learning } from '../stores/learning.js';
import { BETA_STATUS } from './beta.js';
import { Notice, StatusChip } from './form.js';
import { Icon } from './icon.js';
import { confirmAction } from './confirm.js';
import { toast } from './ui.js';

const MISSES = { interrupted: tk('beta.clips.cutOff'), silent: tk('beta.check.silent'), quiet: tk('beta.check.quiet'), clipping: tk('beta.check.clipping'), short: tk('beta.clips.short') };
const FIXES = { interrupted: tk('beta.clips.cutOffFix'), silent: tk('beta.fix.silent'), quiet: tk('beta.fix.quiet'), clipping: tk('beta.fix.clipping'), short: tk('beta.clips.shortFix') };
const SAY_FIXES = { ...FIXES, quiet: tk('beta.clips.sayQuiet'), clipping: tk('beta.clips.sayLoud') };

export const BetaClip = {
    name: 'BetaClip',
    components: { Icon, Notice, StatusChip },
    props: {
        item: { type: Object, required: true }, // the part on My parts, kind "clip"
        canRecord: { type: Boolean, default: true },
        locked: { type: Boolean, default: false }, // another clip is being recorded: nothing here can sound or record
        alone: { type: Boolean, default: false }, // one at a time (a whole session in a row): bigger words, full-width buttons
    },
    emits: ['queued', 'holding'], // holding: (the part's id, whether it's being recorded)
    setup: () => ({ BETA_STATUS, MISSES, FIXES, SAY_FIXES, COUNT_IN }),
    data: () => ({
        stage: 'idle', // idle | counting | singing (a take recorded and not sent is `draft`)
        at: 0, // seconds into the clip (negative while counting in)
        missed: null, // the last try heard nothing ('silent', or 'interrupted' before it did): said, and not kept
        chosen: null, // which of its takes, when it isn't the newest
        recorder: null,
        opening: false, // Record tapped, the mic opening
        busy: false,
    }),
    computed: {
        clip() {
            return this.item.clip;
        },
        /** Where it sits: the comfortable note, a step from it, or a stretch around it. */
        pitchLine() {
            const pitch = this.clip.pitch;
            if (!pitch || this.spoken) return null;
            if (typeof pitch.step === 'number') {
                if (pitch.step === 0) return t('beta.clips.onHome');
                const count = Math.abs(pitch.step);
                return pitch.step > 0 ? t('beta.clips.aboveHome', { count }) : t('beta.clips.belowHome', { count });
            }
            if (typeof pitch.low === 'number' && typeof pitch.high === 'number') return t('beta.clips.aroundHome', { low: Math.abs(pitch.low), high: Math.abs(pitch.high) });
            return null;
        },
        /** The note to hear first: the comfortable note found in the course, moved by the clip's step. */
        note() {
            const home = learning.progress.home;
            if (typeof home !== 'number' || this.spoken) return null;
            return home + (typeof this.clip.pitch?.step === 'number' ? this.clip.pitch.step : 0);
        },
        recordable() {
            // One sent but not heard yet can be sung again: the newer take is the one that counts.
            return this.item.recordable && this.canRecord && !['in_review', 'guide'].includes(this.item.status);
        },
        /** Something to say: the words are on screen, and only the sound's level is checked. */
        spoken() {
            return !!this.clip.say;
        },
        chip() {
            return BETA_STATUS[this.item.status] ?? BETA_STATUS.to_record;
        },
        misses() {
            return this.check ? Object.keys(MISSES).filter((key) => this.check[key]) : [];
        },
        /** Its takes recorded and not sent, oldest first. */
        takes() {
            return drafts.list.filter((d) => d.assignmentId === this.item.id);
        },
        /** The one that Send would send: the newest, or the one they chose. */
        draft() {
            return this.takes.find((d) => d.id === this.chosen) ?? this.takes.at(-1) ?? null;
        },
        check() {
            return this.stage === 'idle' ? this.draft?.check ?? null : null;
        },
        /** Being recorded. */
        keeping() {
            return this.opening || this.stage !== 'idle';
        },
        progress() {
            return Math.max(0, Math.min(1, this.at / this.clip.seconds));
        },
        countdown() {
            return Math.max(1, Math.ceil(-this.at));
        },
    },
    watch: {
        keeping(on) {
            this.$emit('holding', this.item.id, on);
        },
    },
    beforeUnmount() {
        this.$emit('holding', this.item.id, false);
    },
    unmounted() {
        this.gone = true;
        this.recorder?.stop(); // what was recorded is kept (record, below)
    },
    methods: {
        async hearNote() {
            if (this.note !== null) await hearNotes([{ beat: 0, length: 2, pitch: this.note }], { tempo: 60 });
        },
        async record() {
            if (this.busy) return;
            this.busy = true;
            try {
                this.opening = true;
                this.missed = null;
                if (!(await readyClipMic()) || this.gone) return;
                this.at = -COUNT_IN;
                const recorder = await recordClip({
                    seconds: this.clip.seconds,
                    check: this.clip.check,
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
                // Kept before anything else, wherever they've gone meanwhile. With nothing of it, the one before is still theirs.
                const check = take ? checkClip(take, this.clip.seconds, this.clip.check) : null;
                if (check?.silent) {
                    this.missed = check.interrupted ? 'interrupted' : 'silent';
                } else if (take) {
                    const draft = await keepDraft({ assignmentId: this.item.id, take, check, latencyFrames: audio.latencyFrames ?? 0, device: describeDevice(), mic: audio.mic?.label ?? '' });
                    this.chosen = null;
                    if (draft.unsaved) toast(t('beta.clips.notKept'), { tone: 'error', seconds: 12 });
                }
            } catch (error) {
                console.error('The clip could not record', error);
                toast(t('beta.clips.micFailed'), { tone: 'error', seconds: 10 });
            } finally {
                this.recorder = null;
                this.stage = 'idle';
                this.opening = false;
                this.busy = false;
            }
        },
        stop() {
            this.recorder?.stop();
        },
        async hearBack() {
            const take = this.draft ? await draftTake(this.draft.id) : null;
            if (take) await hearTake(take);
        },
        async forget() {
            const id = this.draft?.id;
            if (id && (await confirmAction({ title: t('beta.clips.deleteTitle'), body: t('beta.clips.deleteBody'), action: t('beta.clips.delete') }))) await dropDraft(id);
        },
        async send() {
            const draft = this.draft;
            if (!draft || !this.check?.ready || this.busy) return;
            this.busy = true;
            let kept = false;
            try {
                const take = await draftTake(draft.id);
                if (!take) throw new Error('The take is no longer on the device');
                // A clip has no song: no template, version or key (the server checks that).
                await enqueue({ assignmentId: this.item.id, templateId: null, partKey: null, samples: take.samples, sampleRate: take.sampleRate, latencyFrames: draft.latencyFrames, device: draft.device, mic: draft.mic, scores: { verdict: 'ready' }, note: null });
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
        <li class="card space-y-3 p-5" :data-clip="item.id">
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                    <h3 class="font-bold text-cream" translate="no">{{ clip.courseTitle }}</h3>
                    <p class="text-xs text-muted">{{ t('beta.clips.details', { seconds: clip.seconds }) }}</p>
                </div>
                <StatusChip :tone="chip.tone" :label="t(chip.label)" />
            </div>
            <div v-if="item.status === 'retake' && item.latestSubmission?.adminNote" class="flex gap-3 rounded-2xl bg-raised p-3">
                <span class="grid size-8 shrink-0 place-items-center rounded-full bg-panel text-xs font-bold text-cream" aria-hidden="true">H</span>
                <p class="min-w-0 text-sm text-cream" translate="no">{{ item.latestSubmission.adminNote }}</p>
            </div>
            <!-- The brief comes from the server in the singer's language. -->
            <!-- Something to say: the exact words, large enough to read at arm's length; how to say it is the brief under them. -->
            <blockquote v-if="spoken" class="rounded-2xl bg-raised p-4 font-semibold text-cream" :class="alone ? 'text-2xl leading-snug' : 'text-xl leading-snug'" :lang="clip.language === 'any' ? null : clip.language" translate="no" data-clip-say>{{ clip.say }}</blockquote>
            <p :class="spoken ? 'text-sm text-muted' : alone ? 'text-lg text-cream' : 'text-sm text-cream'" translate="no">{{ clip.sing }}</p>
            <p v-if="pitchLine" class="text-sm text-muted">{{ pitchLine }}</p>
            <p v-if="!item.recordable" class="text-sm text-muted">{{ t('beta.parts.notOpen') }}</p>
            <p v-else-if="['submitted', 'in_review'].includes(item.status)" class="text-sm text-muted">{{ t('beta.parts.waiting') }}</p>

            <!-- Recording: the count-in, then a bar filling over the clip's seconds. -->
            <div v-if="stage === 'counting' || stage === 'singing'" class="space-y-2" role="status" aria-live="polite">
                <p class="text-sm font-semibold text-cream">{{ stage === 'counting' ? t('beta.clips.countIn', { count: countdown }) : spoken ? t('beta.clips.sayNow') : t('beta.clips.singNow') }}</p>
                <div class="h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div class="h-full rounded-full bg-accent" :style="{ width: progress * 100 + '%' }"></div></div>
            </div>

            <!-- The device's verdict: ready, or what to fix. -->
            <Notice v-if="missed" tone="warn" data-clip-missed>{{ t(MISSES[missed]) }} {{ t(FIXES[missed]) }}</Notice>
            <template v-else-if="check">
                <Notice v-if="check.ready" tone="good">{{ clip.check === 'level' ? t('beta.clips.readyLevel') : t('beta.clips.ready') }}</Notice>
                <Notice v-else tone="warn">
                    <span v-for="miss in misses" :key="miss" class="block">{{ t(MISSES[miss]) }} {{ t((spoken ? SAY_FIXES : FIXES)[miss], { seconds: clip.seconds }) }}</span>
                </Notice>
            </template>

            <!-- Recorded more than once: which one, and one to throw away. -->
            <div v-if="check" class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm" data-clip-takes>
                <label v-for="(d, i) in takes.length > 1 ? takes : []" :key="d.id" class="check-row"><input type="radio" class="radio" :name="'take-' + item.id" :checked="d.id === draft.id" :disabled="busy" @change="chosen = d.id" /> {{ t('beta.clips.take', { number: i + 1 }) }}</label>
                <button type="button" class="link tap-44 text-muted" :disabled="busy" data-clip-delete @click="forget">{{ t('beta.clips.delete') }}</button>
            </div>

            <div v-if="recordable" class="flex flex-wrap gap-2" :class="alone ? 'flex-col *:min-h-12 *:w-full *:justify-center sm:flex-row sm:*:w-auto' : ''">
                <template v-if="stage === 'counting' || stage === 'singing'">
                    <button type="button" class="btn-secondary btn-sm" data-clip-done @click="stop"><Icon name="stop" :size="14" /> {{ spoken ? t('beta.clips.done') : t('studio.stop') }}</button>
                </template>
                <template v-else>
                    <button v-if="note !== null" type="button" class="btn-ghost btn-sm" :disabled="locked || busy" @click="hearNote"><Icon name="play" :size="14" /> {{ t('beta.clips.hearNote') }}</button>
                    <button v-if="check" type="button" class="btn-secondary btn-sm" :disabled="locked || busy" data-clip-hear @click="hearBack"><Icon name="play" :size="14" /> {{ t('beta.clips.hearBack') }}</button>
                    <button type="button" class="btn-sm" :class="check?.ready ? 'btn-secondary' : 'btn-primary'" :disabled="locked || busy" data-clip-record @click="record"><Icon name="mic" :size="14" /> {{ check || missed || item.latestSubmission ? (spoken ? t('beta.clips.sayAgain') : t('beta.clips.recordAgain')) : t('beta.clips.record') }}</button>
                    <button v-if="check?.ready" type="button" class="btn-primary btn-sm" :disabled="locked || busy" data-clip-send @click="send">{{ t('beta.clips.send') }}</button>
                </template>
            </div>
        </li>
    `,
};

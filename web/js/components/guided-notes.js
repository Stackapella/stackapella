// Hold the notes (behind `guided_capture`; js/guided-capture.js): six notes from the singer's range, one at a time. A
// tone plays, then they sing "ah" and then "oo" on one breath while a ring fills; the note's 3 seconds are cut from
// where their voice starts. A note held too briefly, or away from its tone, is asked for again, plainly. Then they can
// hear all six, hold them again, or make the choir. Nothing is kept but the six pieces in memory, and only until sent.
// The tone is the synth on the audio clock; the recording starts on the clock as the tone ends (never a timer).

import { engine, openMic, unlock } from '../audio.js';
import { midiName } from '../dsp.js';
import { formatNumber, t, tk } from '../i18n.js';
import { trackFrame } from '../pitchtrack.js';
import { renderPart } from '../synth.js';
import { count } from '../usage.js';
import { guidedClip, LISTEN_SECONDS, NOTE_SECONDS, notePiece, TONE_SECONDS } from '../guided-capture.js';
import { showMicHelp } from '../mic-help.js';

const RING = 2 * Math.PI * 54;
const VOWEL_SECONDS = NOTE_SECONDS / 2;
const RETRY = { short: tk('ownChoir.guided.again'), off: tk('ownChoir.guided.match') };

/** The note sung in a piece (its middle), in MIDI, or null when it can't be named. */
function sungNote(piece, sampleRate) {
    const size = 2048;
    const readings = [0.3, 0.5, 0.7].map((at) => trackFrame(piece.subarray(Math.floor(piece.length * at), Math.floor(piece.length * at) + size), sampleRate)).filter((r) => r.hz > 0);
    if (!readings.length) return null;
    const hz = readings.map((r) => r.hz).sort((a, b) => a - b)[Math.floor(readings.length / 2)];
    return 12 * Math.log2(hz / 440) + 69;
}

/**
 * One note taken: the tone, then the recording from where the tone ends, `cue(seconds)` called each frame with how
 * long the voice has held (0 until it starts). Swappable for the flows (they can't sing): `guidedIO.take`.
 */
export const guidedIO = {
    async take(note, cue) {
        const ctx = engine.ctx;
        const sr = ctx.sampleRate;
        const tone = renderPart([{ beat: 0, length: TONE_SECONDS, pitch: note }], { bpm: 60, sampleRate: sr });
        engine.preview(tone, sr);
        const from = Math.ceil((ctx.currentTime + 0.03 + TONE_SECONDS) * sr);
        const recording = engine.startCapture(from, from + Math.round(LISTEN_SECONDS * sr));
        let held = 0;
        let run = 0;
        let started = null;
        let frame = 0;
        const tick = () => {
            if (ctx.currentTime * sr >= from) {
                const input = engine.inputFrame();
                const reading = input ? trackFrame(input, sr) : null;
                run = reading?.hz > 0 ? run + 1 : 0;
                if (started === null && run >= 4) started = ctx.currentTime;
                held = started === null ? 0 : ctx.currentTime - started;
            }
            cue(held, ctx.currentTime * sr < from);
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        try {
            return await recording;
        } finally {
            cancelAnimationFrame(frame);
        }
    },
};

export const GuidedNotes = {
    props: {
        notes: { type: Array, required: true }, // six MIDI notes, rising
        ready: { type: Boolean, default: true }, // anything else Make my choir waits for (the human check)
        busy: Boolean,
    },
    emits: ['send', 'back'],
    data: () => ({ phase: 'ready', at: 0, pieces: [], sampleRate: 0, held: 0, toning: false, retry: null, left: false }),
    setup: () => ({ RING, formatNumber, midiName }),
    template: `
        <div class="flex flex-col gap-5" data-guided :data-guided-phase="phase">
            <!-- One dot a note, lit as each is held (lesson 1's bulbs in game mode). -->
            <div class="flex items-center gap-3">
                <ol class="flex gap-2" :aria-label="t('ownChoir.guided.progress', { n: Math.min(at + 1, notes.length), count: notes.length })" data-guided-dots>
                    <li v-for="(n, i) in notes" :key="i" class="size-3 rounded-full" :class="i < pieces.length ? 'bg-accent' : i === at && phase === 'singing' ? 'bg-cream' : 'bg-line'" :data-guided-dot="i < pieces.length ? 'done' : i === at ? 'now' : 'next'" data-ui="step-dot" aria-hidden="true"></li>
                </ol>
                <span class="text-sm text-muted" data-guided-count>{{ t('ownChoir.guided.progress', { n: Math.min(at + 1, notes.length), count: notes.length }) }}</span>
            </div>
            <!-- The note: its name in a ring that fills as it's held, the vowel to sing under it. -->
            <div v-if="phase === 'singing'" class="flex items-center gap-5" data-ui="capture" :data-phase="toning ? 'searching' : held > 0 ? 'holding' : 'searching'" :style="{ '--hold': Math.min(1, held / ${NOTE_SECONDS}) }">
                <svg viewBox="0 0 120 120" class="size-28 shrink-0" aria-hidden="true">
                    <circle cx="60" cy="60" r="54" fill="none" stroke="var(--color-line)" stroke-width="8" />
                    <circle cx="60" cy="60" r="54" fill="none" stroke="var(--color-accent)" stroke-width="8" stroke-linecap="round" :stroke-dasharray="RING" :stroke-dashoffset="RING * (1 - Math.min(1, held / ${NOTE_SECONDS}))" transform="rotate(-90 60 60)" />
                    <text x="60" y="69" text-anchor="middle" font-size="26" font-weight="700" fill="currentColor" class="text-cream" data-guided-note>{{ midiName(notes[at]) }}</text>
                </svg>
                <div class="min-w-0">
                    <p class="text-2xl font-bold text-cream" aria-live="polite" data-guided-word>{{ word }}</p>
                    <p v-if="retry" class="text-sm text-warn" role="status" data-guided-retry>{{ t(retry) }}</p>
                </div>
            </div>
            <p v-if="phase === 'ready'" class="text-[15px] leading-[1.45] text-muted">{{ t('ownChoir.guided.howTo') }}</p>
            <p v-if="phase === 'done'" class="font-semibold text-cream" role="status" data-guided-done>{{ t('ownChoir.guided.done', { count: notes.length }) }}</p>
            <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
                <button v-if="phase === 'ready'" type="button" class="btn-primary h-[52px] px-[26px] text-[17px] font-bold max-sm:w-full" data-guided-start @click="run">{{ t('ownChoir.guided.start') }}</button>
                <template v-else-if="phase === 'done'">
                    <button type="button" class="btn-primary h-[52px] px-[26px] text-[17px] font-bold max-sm:w-full" :disabled="busy || !ready" :aria-busy="busy ? 'true' : null" data-guided-send @click="send">{{ t('ownChoir.voice.again') }}</button>
                    <button type="button" class="btn-secondary h-11" :disabled="busy" data-guided-hear @click="hear">{{ t('ownChoir.guided.hear') }}</button>
                    <button type="button" class="link inline-flex min-h-11 items-center text-[15px] font-medium" :disabled="busy" data-guided-redo @click="redo">{{ t('ownChoir.guided.redo') }}</button>
                </template>
                <button v-if="phase !== 'done'" type="button" class="link inline-flex min-h-11 items-center text-[15px] font-medium" data-guided-back @click="back">{{ t('common.back') }}</button>
            </div>
        </div>`,
    computed: {
        word() {
            if (this.toning) return t('ownChoir.guided.listen');
            if (this.held <= 0) return t('ownChoir.guided.ah');
            return this.held < VOWEL_SECONDS ? t('ownChoir.guided.ah') : t('ownChoir.guided.oo');
        },
    },
    beforeUnmount() {
        this.left = true;
    },
    methods: {
        /** The six notes in turn; a note that can't be used is asked for again, said why. */
        async run() {
            count('cap_guided_started');
            try {
                await unlock();
                if (!(await openMic())) return;
            } catch (error) {
                showMicHelp(error, () => this.run());
                return;
            }
            const running = (this.running = (this.running ?? 0) + 1); // this run, told apart from a newer one
            this.phase = 'singing';
            this.at = this.pieces.length;
            while (this.at < this.notes.length && !this.left) {
                const note = this.notes[this.at];
                this.held = 0;
                let take;
                try {
                    take = await guidedIO.take(note, (held, toning) => {
                        this.held = held;
                        this.toning = toning;
                    });
                } catch (error) {
                    // Another recording began (engine.startCapture's 'replaced', expected): that one has the mic, and this run
                    // ends. A newer run of these notes keeps the screen; anything else leaves Start to go on from the note it was on.
                    if (error?.code !== 'replaced') throw error;
                    console.info('The guided notes stopped: another recording began');
                    if (this.running === running) Object.assign(this, { phase: 'ready', toning: false, held: 0 });
                    return;
                }
                if (this.left) return;
                this.toning = false;
                const piece = take ? notePiece(take.samples, take.sampleRate) : null;
                const sung = piece ? sungNote(piece, take.sampleRate) : null;
                if (!piece) this.retry = RETRY.short;
                else if (sung === null || Math.abs(sung - note) > 2.5) this.retry = RETRY.off;
                else {
                    this.retry = null;
                    this.sampleRate = take.sampleRate;
                    this.pieces = [...this.pieces, piece];
                    this.at += 1;
                }
            }
            if (this.left) return;
            this.held = 0;
            this.phase = 'done';
            count('cap_part1_done');
        },
        hear() {
            engine.preview(guidedClip(this.pieces, this.sampleRate), this.sampleRate);
        },
        redo() {
            count('cap_redo:1');
            this.pieces = [];
            this.at = 0;
            this.retry = null;
            this.phase = 'ready';
        },
        back() {
            count('cap_back:1');
            this.left = true;
            this.$emit('back');
        },
        send() {
            this.$emit('send', { notes: this.notes, samples: guidedClip(this.pieces, this.sampleRate), sampleRate: this.sampleRate });
        },
    },
};

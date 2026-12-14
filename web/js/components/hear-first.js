// Hear it first (experiment mic2, arm b; docs/improvement-log.md row 11; the first-week UX review, 2026-11-12): before
// lesson 1 asks for the mic, one tap plays the chord lesson 1 gives (three voices: the practice voice on a middle note
// and chord-moment.js's chordAround's two guides round it, so the preview and the lesson can't drift apart), then the
// two guides alone round the gap, and says "That gap is for your voice" (docs/first-minute-experiments-2026-11-28.md). Proof before the ask: the tap also wakes the audio on an iPhone, so the first sound
// comes about a second in instead of never. `filled` (Can't sing right now's Listen through it) plays the chord with the
// practice voice in the gap instead. Played on the audio clock, as one buffer; the lanes light by CSS transitions with
// the same delays, never timers.
//
// The hello (docs/human-voice-plan.md, task C): with our host's hello recorded (`hello`, the step's slots for it), the first
// Play gives that, its words as captions with Skip beside them, and then the chord by itself, heard out or skipped: hearing the
// chord is what this screen is for (the coordinator, 2026-12-08). Decided as Play is pressed, not as the step opens: a new
// guest's clip list comes while they read. Not there, not in their language, or not ready within a second, it's the chord
// alone, so nothing on the screen promises it. The mic opening (js/audio.js onHush), the page hidden or left ends it all.

import { engine, onHush, unlock } from '../audio.js';
import { clipCredit } from '../course-clips.js';
import { midiName } from '../dsp.js';
import { renderPart } from '../synth.js';
import { count } from '../usage.js';
import { countSkip, inTime, offeredVoices, voiceFile, voiceGone, voiceSound } from '../voice-clips.js';
import { chordAround } from './chord-moment.js';
import { Icon } from './icon.js';

// Three voices, low to high: lesson 1's live chord round a middle note (C4: the singer's note isn't known yet, so
// chordAround's middle case), and the one that leaves room for yours: the practice voice, on that note.
export const MIDDLE = 60;
export const VOICES = chordAround(MIDDLE).map((p) => p.pitch);
export const GAP = chordAround(MIDDLE).findIndex((p) => p.yours); // the index in VOICES of the voice that leaves room for yours
const CHORD_SECONDS = 2.2;
const REST_SECONDS = 0.5;
const LEVEL = 0.2; // each voice
const FADE = 0.15;
const PEAK = 0.9;
const HELLO = 'hello'; // what it's counted as (js/voice-clips.js voiceGroup)
const visit = { greeted: false, shown: false }; // the hello played, and counted as offered, this visit

/**
 * The chord, then the chord without VOICES[GAP], as one clip: `{ samples, sampleRate, second }` (second: where the gap's
 * chord starts, in seconds). `filled`: the second chord keeps every voice (the guide sings your part).
 */
export function hearFirstClip(sampleRate, { filled = false } = {}) {
    const chord = Math.round(CHORD_SECONDS * sampleRate);
    const rest = Math.round(REST_SECONDS * sampleRate);
    const out = new Float32Array(chord * 2 + rest);
    const voices = VOICES.map((pitch) => renderPart([{ beat: 0, length: CHORD_SECONDS, pitch, vibrato: { cents: 0 } }], { bpm: 60, sampleRate }));
    const fade = FADE * sampleRate;
    for (const [start, skip] of [[0, -1], [chord + rest, filled ? -1 : GAP]]) {
        voices.forEach((voice, v) => {
            if (v === skip) return;
            for (let i = 0; i < chord && i < voice.length; i++) out[start + i] += voice[i] * LEVEL * Math.min(1, i / fade, (chord - 1 - i) / fade);
        });
    }
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    if (peak > PEAK) for (let i = 0; i < out.length; i++) out[i] *= PEAK / peak;
    return { samples: out, sampleRate, second: (chord + rest) / sampleRate };
}

export const HearFirst = {
    components: { Icon },
    props: { color: { type: String, required: true }, filled: Boolean, hello: { type: Array, default: () => [] } }, // hello: the clip slots of our host's hello
    emits: ['heard'],
    data: () => ({ playing: false, heard: false, starting: false, light: null, saying: null, failed: false }), // light: { second, seconds } while the chord plays; saying: the hello, while it plays
    setup: () => ({ clipCredit, midiName, GAP }),
    template: `
        <!-- One card (the 2026-11-23 language): the step's own title is above it, so the card's line is a label and a lead, not a
             second title; the lanes below a hairline. -->
        <section class="card w-full max-w-xl p-5" :aria-label="filled ? t('mic2.filledTitle') : t('mic2.playTitle')" data-hear-first :data-playing="playing ? 'true' : 'false'" :data-heard="heard ? 'true' : 'false'" :data-saying="saying ? '' : null">
            <div class="flex items-center gap-4">
                <button type="button" class="grid size-16 shrink-0 place-items-center rounded-full bubble bubble-primary" :class="!heard && !playing ? 'listen-breathe' : ''" data-disc="play" :aria-label="saying ? t('voiceClip.playing', { name: t('voiceClip.word') }) : playing ? t('mic2.playing') : t('mic2.play')" :aria-busy="starting ? 'true' : 'false'" :aria-disabled="playing ? 'true' : null" ref="play" data-hear-first-play @click="play"><Icon :name="playing ? 'volume' : 'play'" :size="26" /></button>
                <!-- The hello's words take the chord's places while it plays, so nothing moves. -->
                <div class="grid min-w-0 flex-1 items-center *:col-start-1 *:row-start-1">
                    <div :class="saying ? 'invisible' : ''">
                        <p class="t-section" data-hear-first-label>{{ filled ? t('mic2.filledTitle') : t('mic2.playTitle') }}</p>
                        <p class="t-lead">{{ filled ? t('mic2.filledLead') : t('mic2.playLead') }}</p>
                    </div>
                    <div v-if="saying" class="flex items-center gap-3" data-hello-who>
                        <div class="min-w-0 flex-1"><p class="t-section">{{ t('voiceClip.word') }}</p><p class="text-muted" translate="no">{{ clipCredit(saying) }}</p></div>
                        <button type="button" class="btn-ghost btn-sm min-h-11 shrink-0" data-hello-skip @click="skip">{{ t('course.skip') }}</button>
                    </div>
                </div>
            </div>
            <!-- With a hello to come, recorded or not, the lanes leave room for its words (the game's letters are wider). -->
            <div class="mt-4 grid border-t border-line pt-4 *:col-start-1 *:row-start-1" :class="hello.length ? 'min-h-[6.5rem] [[data-skin=game]_&]:min-h-[9rem]' : ''" data-hello-room>
            <ol class="flex flex-col justify-evenly gap-2" :class="saying ? 'invisible' : ''" :aria-label="t('mic2.lanes')">
                <li v-for="lane in lanes" :key="lane.index" class="flex items-center gap-3" :data-hear-lane="lane.index === GAP ? 'gap' : 'voice'">
                    <span class="w-24 shrink-0 text-xs font-semibold" :class="lane.index === GAP ? 'text-cream' : 'text-muted'">{{ lane.index === GAP ? (filled ? t('mic2.guideHere') : t('mic2.yourVoice')) : t('mic2.voice') }}</span>
                    <span class="relative h-2.5 flex-1 overflow-hidden rounded-full" :class="lane.index === GAP && !filled ? 'border border-dashed' : ''" :style="{ background: lane.index === GAP && !filled ? 'transparent' : lane.index === GAP ? color : 'var(--color-muted)', borderColor: lane.index === GAP ? color : null, opacity: lane.index === GAP || playing || heard ? 1 : 0.45 }" aria-hidden="true">
                        <!-- Playing: a light sweeps each lane for as long as it sounds; the gap's lane only in the first chord. -->
                        <span class="absolute inset-y-0 start-0 bg-white/45 motion-reduce:hidden" :style="sweep(lane.index)" data-hear-sweep></span>
                    </span>
                    <span class="w-9 shrink-0 text-end text-xs tabular-nums text-muted" translate="no">{{ midiName(lane.pitch) }}</span>
                </li>
            </ol>
            <!-- Its captions, over the lanes' place and never taller. Kept on the page and filled as it plays, as the line below is. -->
            <p v-if="hello.length" class="h-0 min-h-full overflow-y-auto text-[15px] leading-5 text-cream" :class="saying ? '' : 'pointer-events-none'" role="status" translate="no" :lang="saying?.language ?? null" data-hello-captions>{{ saying?.say ?? '' }}</p>
            </div>
            <!-- Kept on the page and filled once heard: a region made with its words isn't always read. -->
            <p class="font-semibold text-cream" :class="heard ? 'mt-4' : ''" role="status" data-hear-first-line>{{ heard ? (filled ? t('mic2.filledLine') : t('mic2.gapLine')) : '' }}</p>
        </section>`,
    computed: {
        lanes: () => VOICES.map((pitch, index) => ({ pitch, index })).reverse(), // high to low, as a score reads
        /** Our host's hello, when it's recorded, in this language and not taken down; or null. */
        offered: (vm) => offeredVoices(vm.hello).find((clip) => !voiceGone(clip)) ?? null,
    },
    watch: {
        /** The hello's file, as soon as it's listed (a new guest's list comes while they read), so Play has it. */
        offered: {
            immediate: true,
            handler(clip) {
                if (!clip) return;
                if (!visit.shown) count(`hv_shown:${HELLO}`);
                visit.shown = true;
                voiceFile(clip.url).catch((error) => this.without(error));
            },
        },
    },
    created() {
        this.turn = 0; // each Play and each stop is a new one, so a Play still loading knows it's been passed
        this.unhush = onHush(() => this.stop());
        this.away = () => document.hidden && this.stop();
        document.addEventListener('visibilitychange', this.away);
    },
    unmounted() {
        this.left = true;
        this.unhush();
        document.removeEventListener('visibilitychange', this.away);
        this.stop();
    },
    methods: {
        /** A lane's light: across the whole clip, or (the gap, unfilled) only through the first chord. */
        sweep(index) {
            if (!this.light) return { width: '0%', transition: 'none' };
            const seconds = index === GAP && !this.filled ? this.light.second - REST_SECONDS : this.light.seconds;
            return { width: '100%', transition: `width ${seconds}s linear` };
        },
        async play() {
            if (this.playing || this.starting) return;
            this.starting = true;
            const turn = ++this.turn;
            const clip = visit.greeted || this.failed ? null : this.offered;
            const awake = unlock(); // the tap wakes the audio (an iPhone's first sound)
            let hello = null;
            if (clip) {
                try {
                    hello = await inTime(awake.then(() => voiceSound(clip.url)));
                } catch (error) {
                    this.without(error);
                }
            }
            try {
                await awake;
            } catch (error) {
                console.warn('The audio could not start for Hear it first', error);
                this.starting = false;
                return;
            }
            if (turn !== this.turn || this.left || !engine.ctx) return; // the mic opened, or the step was left
            this.starting = false;
            if (hello) this.sayHello(clip, hello);
            else this.playChord();
        },
        sayHello(clip, sound) {
            const source = engine.ctx.createBufferSource();
            source.buffer = sound;
            source.connect(engine.playBus);
            source.onended = () => {
                count(`hv_end:${HELLO}`);
                this.stop();
                this.playChord();
            };
            source.start(engine.ctx.currentTime + 0.03);
            this.source = source;
            this.startedAt = engine.ctx.currentTime + 0.03;
            this.playing = true;
            this.saying = clip;
            visit.greeted = true;
            count(`hv_play:${HELLO}`);
        },
        /** Everything over, the hello and the chord; one still loading never starts. */
        stop() {
            this.turn++;
            this.starting = false;
            if (!this.source) return;
            this.source.onended = null;
            this.source.stop();
            this.source = null;
            this.playing = false;
            this.saying = null;
            this.light = null;
        },
        /** Past the hello, on to the chord. */
        skip() {
            countSkip(HELLO, this.startedAt);
            this.$refs.play.focus(); // Skip hides: the focus stays in the card
            this.stop();
            this.playChord();
        },
        /** No hello this time: the chord instead. */
        without(error) {
            console.info('The hello was left out', error?.message ?? error);
            if (!this.failed) count(`hv_fail:${HELLO}`);
            this.failed = true;
        },
        playChord() {
            const { samples, sampleRate, second } = hearFirstClip(engine.sampleRate ?? engine.ctx.sampleRate, { filled: this.filled });
            const source = engine.ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            source.connect(engine.playBus);
            source.onended = () => {
                if (this.left) return;
                this.playing = false;
                this.light = null;
                this.heard = true;
                this.$emit('heard');
            };
            this.source = source;
            source.start(engine.ctx.currentTime + 0.05);
            this.playing = true;
            this.light = null;
            const seconds = samples.length / sampleRate;
            requestAnimationFrame(() => requestAnimationFrame(() => this.playing && (this.light = { second, seconds }))); // drawn at 0 first, so it moves
        },
    },
};

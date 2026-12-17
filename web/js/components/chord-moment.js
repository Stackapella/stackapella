// The chord moment (docs/onboarding-review.md, session 1 step 3; onboarding item 3): on lesson 1's
// end, the last two seconds of your held note (kept in memory by the note finder, never saved or
// sent) play back once by themselves, and two guide voices join them as a warm major chord, a third
// and a fifth placed to suit your range. Three lanes show it, yours lit. The same in both skins: the
// wonder is musical. Played on the audio clock, after the stars have had their moment.

import { engine, hush, openMic } from '../audio.js';
import { first } from '../funnel.js';
import { hzToMidi, midiName } from '../dsp.js';
import { formatNumber, t } from '../i18n.js';
import { CHORD_SECONDS, measure, resultOf, UP_BY } from '../chord-again.js';
import { keepChordAgain } from '../stores/learning.js';
import { hear, listener, LISTEN_CLARITY } from '../listen.js';
import { trackFrame } from '../pitchtrack.js';
import { renderPart } from '../synth.js';
import { grandChordOn, grandLanes, grandMix } from '../grand-chord.js';
import { count } from '../usage.js';
import { GameOnly } from '../skin.js';
import { Icon } from './icon.js';
import { Panel } from './lesson-ui.js';

const START_AFTER = 1.6; // seconds after the end screen shows: the stars and their chime first
const GUIDE_LEVEL = 0.32; // each guide voice, under yours
const VOICE_RMS = 0.16; // your note, brought to a steady level whatever the mic's gain
const FADE_IN = 0.12;
const FADE_OUT = 0.35;
const PEAK = 0.95;

/**
 * The chord around your note (MIDI, may be fractional), as three pitches low to high with yours
 * marked: low voices are the chord's root (a third and a fifth above), high ones its top (the root
 * and the third below), and the middle its third, so the chord sits around you.
 */
export function chordAround(note) {
    const others = note < 57 ? [4, 7] : note > 67 ? [-7, -3] : [-4, 3];
    return [{ pitch: note, yours: true }, ...others.map((step) => ({ pitch: note + step, yours: false }))].sort((a, b) => a.pitch - b.pitch);
}

/**
 * What a chord is and where the singer sits in it, read from its notes (`[{ pitch, yours }]`, chordAround's shape), never
 * assumed: the seam for a progression later, each chord said as it sounds. A major or minor triad in any voicing, else null.
 */
export function chordOf(lanes) {
    const sorted = [...lanes].sort((a, b) => a.pitch - b.pitch);
    const pcs = new Set(sorted.map((lane) => ((Math.round(lane.pitch) % 12) + 12) % 12));
    const yours = sorted.find((lane) => lane.yours);
    for (const root of pcs) {
        for (const [quality, third] of [['major', 4], ['minor', 3]]) {
            if (pcs.size !== 3 || !pcs.has((root + third) % 12) || !pcs.has((root + 7) % 12)) continue;
            const step = yours ? (((Math.round(yours.pitch) - root) % 12) + 12) % 12 : null;
            const role = step === 0 ? 'root' : step === third ? 'third' : step === 7 ? 'fifth' : null;
            const at = yours ? sorted.indexOf(yours) : -1;
            const place = at === 0 ? 'bottom' : at === sorted.length - 1 ? 'top' : at > 0 ? 'middle' : null;
            const rootPitch = sorted.find((lane) => ((Math.round(lane.pitch) % 12) + 12) % 12 === root).pitch;
            return { root: rootPitch, quality, role, place };
        }
    }
    return null;
}

/** The chord said: "Bb major · you're the root" (no name for a chord that isn't a plain triad). */
export function chordLabel(chord) {
    if (!chord) return '';
    const note = midiName(Math.round(chord.root)).replace(/-?\d+$/, '');
    const name = chord.quality === 'minor' ? t('music.minorKey', { note }) : t('music.majorKey', { note });
    if (chord.role === 'root') return t('chordMoment.role.root', { chord: name });
    if (chord.role === 'third') return t('chordMoment.role.third', { chord: name });
    if (chord.role === 'fifth') return t('chordMoment.role.fifth', { chord: name });
    return name;
}

/** What it means, by where they sit: holding it up from the bottom, in the middle, or on top. */
export function chordPlaceLine(chord) {
    if (chord?.place === 'bottom') return t('chordMoment.place.bottom');
    if (chord?.place === 'top') return t('chordMoment.place.top');
    if (chord?.place === 'middle') return t('chordMoment.place.middle');
    return t('chordMoment.line');
}

/**
 * What lesson 1's chord moment plays: the grand chord (js/grand-chord.js, eight seconds, I IV(add9) I V I round their
 * note) where it's on, else today's held chord. The account wall's take plays the same.
 */
export function momentMix(clip, note) {
    return grandChordOn() ? grandMix(clip, note) : chordMix(clip, note);
}

/** Your clip and the two guide voices, mixed: `{ samples, sampleRate }`. */
export function chordMix(clip, note) {
    const { sampleRate } = clip;
    const length = clip.samples.length;
    let sum = 0;
    for (const v of clip.samples) sum += v * v;
    const gain = VOICE_RMS / Math.max(1e-4, Math.sqrt(sum / length));
    const out = clip.samples.map((v) => v * gain);
    for (const part of chordAround(note).filter((p) => !p.yours)) {
        const guide = renderPart([{ beat: 0, length: length / sampleRate, pitch: part.pitch, vibrato: { cents: 0 } }], { bpm: 60, sampleRate });
        for (let i = 0; i < length && i < guide.length; i++) out[i] += guide[i] * GUIDE_LEVEL;
    }
    // The three come in and go out together.
    const fadeIn = FADE_IN * sampleRate;
    const fadeOut = FADE_OUT * sampleRate;
    for (let i = 0; i < length; i++) out[i] *= Math.min(1, i / fadeIn, (length - 1 - i) / fadeOut);
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    if (peak > PEAK) for (let i = 0; i < length; i++) out[i] *= PEAK / peak;
    return { samples: out, sampleRate };
}

export const ChordMoment = {
    components: { Icon, Panel },
    // `auto`: plays once by itself, after the stars; off, it's here to be played again. `live`: offers the live chord once it has played.
    // `quiet`: changes when our host's line beside it starts (lesson 1's end), and the chord stops: one sound at a time.
    props: { clip: { type: Object, required: true }, note: { type: Number, required: true }, color: { type: String, required: true }, auto: { type: Boolean, default: true }, live: Boolean, quiet: { type: Number, default: 0 } },
    emits: ['live', 'played'], // played: heard to its end (a line beside it may speak now)
    data: (vm) => ({ playing: false, heard: !vm.auto, sweep: null }), // sweep: { seconds, after } while the chord plays
    setup: () => ({ midiName, chordPlaceLine }),
    template: `
        <Panel tag="section" edge class="w-full max-w-xl p-5 text-start" aria-labelledby="chord-moment-title" data-chord-moment :data-playing="playing ? 'true' : 'false'">
            <div class="flex items-center gap-4">
                <button type="button" class="grid size-14 shrink-0 place-items-center bubble bubble-primary" data-disc="play" :aria-label="playing ? t('chordMoment.playing') : t('chordMoment.play')" :disabled="playing" data-chord-play @click="play(0)"><Icon :name="playing ? 'volume' : 'play'" :size="22" /></button>
                <div class="min-w-0"><h2 id="chord-moment-title" class="text-lg font-semibold text-cream">{{ t('chordMoment.title') }}</h2><p v-if="label" class="text-sm text-muted" translate="no" data-chord-label>{{ label }}</p></div>
            </div>
            <ol class="mt-4 space-y-2" :aria-label="t('chordMoment.lanes')">
                <li v-for="lane in lanes" :key="lane.pitch" class="flex items-center gap-3">
                    <span class="w-14 shrink-0 text-xs font-semibold" :class="lane.yours ? 'text-cream' : 'text-muted'">{{ lane.yours ? t('chordMoment.you') : t('chordMoment.guide') }}</span>
                    <span class="relative h-2.5 flex-1 overflow-hidden rounded-full transition-opacity duration-500" :style="{ background: lane.yours ? color : 'var(--color-muted)', opacity: lane.yours ? 1 : playing || heard ? 0.75 : 0.3 }" aria-hidden="true">
                        <!-- Playing: a light sweeps across, for as long as the chord sounds (a transition, never a timer). -->
                        <span class="absolute inset-y-0 start-0 bg-white/45 motion-reduce:hidden" :style="sweep ? { width: '100%', transition: 'width ' + sweep.seconds + 's linear ' + sweep.after + 's' } : { width: '0%', transition: 'none' }" data-chord-sweep></span>
                    </span>
                    <span class="w-9 shrink-0 text-end text-xs tabular-nums text-muted" translate="no">{{ midiName(Math.round(lane.pitch)) }}</span>
                </li>
            </ol>
            <p v-if="heard" class="mt-4 text-cream" role="status" data-chord-line>{{ chordPlaceLine(chord) }}</p>
            <button v-if="live && (heard || !playing)" type="button" class="btn-secondary mt-3 h-auto max-w-full whitespace-normal py-2 text-start" :class="playing ? 'invisible' : ''" :disabled="playing" :aria-hidden="playing ? 'true' : null" data-chord-live @click="$emit('live')"><Icon name="mic" :size="16" />{{ t('chordMoment.live') }}</button>
        </Panel>`,
    computed: {
        lanes() {
            if (grandChordOn()) return grandLanes(this.note); // the grand chord: where it lands, its last chord
            return [...chordAround(this.note)].reverse(); // high to low, as a score reads
        },
        chord: (vm) => chordOf(vm.lanes),
        label: (vm) => chordLabel(vm.chord),
    },
    watch: {
        quiet() {
            if (!this.playing) return;
            this.source.onended = null;
            this.source.stop();
            Object.assign(this, { playing: false, sweep: null, heard: true });
        },
    },
    mounted() {
        if (this.auto) this.play(START_AFTER); // once, by itself
    },
    unmounted() {
        this.left = true;
        this.source?.stop();
    },
    methods: {
        /** Plays the chord `after` seconds from now, on the audio clock. */
        play(after) {
            if (this.playing || engine.ctx?.state !== 'running') return; // no sound yet (a paused context never ends what it's given): its Play is there
            hush(); // our host's line beside it, if it's playing
            const { samples, sampleRate } = momentMix(this.clip, this.note);
            const source = engine.ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            source.connect(engine.playBus);
            source.onended = () => {
                if (this.left) return;
                this.playing = false;
                this.sweep = null;
                this.heard = true;
                this.$emit('played');
                first('f_chord'); // the funnel: the chord moment played to its end
            };
            this.source = source;
            source.start(engine.ctx.currentTime + after);
            this.playing = true;
            this.sweep = null;
            const seconds = samples.length / sampleRate;
            requestAnimationFrame(() => requestAnimationFrame(() => this.playing && (this.sweep = { seconds, after }))); // drawn at 0 first, so it moves
        },
    },
};

// First, by itself, the end of the note they held in its chord (ChordMoment above: Hillel, 2026-12-07, so nobody has to tap and
// hold again to hear harmony), then this, offered under it.
// Live (Hillel, 2026-11-23: lesson 1 must deliver "I just sang harmony"): they hold their note again, and once it's held
// the two guide voices fade in around it, the note they're singing now, so the chord is in tune with them. On the audio
// clock: a gain ramp in, the chord held, a ramp out. Listening stops as the chord starts (the speakers would reach the mic).
const LIVE_HOLD = 0.6; // seconds of a steady note before the chord comes in
const LIVE_SECONDS = 10; // the chord, ramps included (the coming back plan's change 3: about 10 s, was 5)
const MEASURE_FROM = (LIVE_SECONDS - CHORD_SECONDS) / 2; // in tune is read over the middle 5 s, as the week's chord again reads it
const LIVE_IN = 0.8;
const LIVE_OUT = 1.2;
const LIVE_GIVE_UP = 20; // seconds of listening with no note held: stop, and say Try again

/** The two guide voices around `note` (MIDI, may be fractional), mixed: `{ samples, sampleRate }`. Pure. */
export function guidesAround(note, seconds, sampleRate) {
    const length = Math.round(seconds * sampleRate);
    const out = new Float32Array(length);
    for (const part of chordAround(note).filter((p) => !p.yours)) {
        const guide = renderPart([{ beat: 0, length: seconds, pitch: part.pitch, vibrato: { cents: 0 } }], { bpm: 60, sampleRate });
        for (let i = 0; i < length && i < guide.length; i++) out[i] += guide[i] * GUIDE_LEVEL;
    }
    return { samples: out, sampleRate };
}

export const LiveChord = {
    components: { Icon, ChordMoment, GameOnly, Panel },
    // `clip`: the held note kept in memory, for the chord played back first, and again where the mic can't open.
    // `quiet`: as ChordMoment's: our host's line beside it started, so the chord stops (and stops listening).
    props: { note: { type: Number, required: true }, color: { type: String, required: true }, clip: { type: Object, default: null }, quiet: { type: Number, default: 0 } },
    emits: ['heard', 'played'], // played: the chord played back first, heard to its end
    // tries: each heard chord's seconds in tune (of 5), the first being day one's figure; a second is offered once.
    data: (vm) => ({ phase: vm.clip ? 'first' : 'ready', hold: 0, sung: null, tries: [] }), // first (the chord played back), ready, listening, sounding, heard, quiet (gave up), blocked
    setup: () => ({ midiName, CHORD_SECONDS }),
    template: `
        <!-- In your note's colour (the big note's and the keyboard's), as the live card's lane is. -->
        <ChordMoment v-if="clip && (phase === 'first' || phase === 'blocked')" :key="phase" :clip="clip" :note="note" color="var(--color-accent)" :auto="phase === 'first'" :live="phase === 'first'" :quiet="quiet" @live="start" @played="$emit('played')" />
        <Panel v-else tag="section" edge class="w-full max-w-xl p-5 text-start" aria-labelledby="live-chord-title" data-live-chord :data-phase="phase">
            <div class="flex items-center gap-4">
                <button v-if="phase !== 'listening' && phase !== 'sounding'" type="button" class="grid size-14 shrink-0 place-items-center bubble bubble-primary" data-disc="play" :aria-label="phase === 'heard' ? t('chordMoment.again') : t('chordMoment.play')" data-live-chord-go @click="start"><Icon name="mic" :size="22" /></button>
                <span v-else class="grid size-14 shrink-0 place-items-center rounded-full border border-edge" aria-hidden="true"><Icon :name="phase === 'sounding' ? 'volume' : 'mic'" :size="22" class="text-cream" /></span>
                <div class="min-w-0">
                    <h2 id="live-chord-title" class="text-lg font-semibold text-cream">{{ t('chordMoment.title') }}</h2>
                    <p v-if="label" class="text-sm text-muted" translate="no" data-chord-label>{{ label }}</p>
                    <p class="text-sm text-muted" role="status" data-live-chord-say>{{ phase === 'listening' ? t('chordMoment.hold') : phase === 'sounding' ? t('chordMoment.sounding') : phase === 'quiet' ? t('chordMoment.quiet') : phase === 'blocked' ? t('chordMoment.blocked') : t('chordMoment.ask') }}</p>
                </div>
            </div>
            <ol class="mt-4 space-y-2" :aria-label="t('chordMoment.lanes')">
                <li v-for="lane in lanes" :key="lane.pitch" class="flex items-center gap-3">
                    <span class="w-14 shrink-0 text-xs font-semibold" :class="lane.yours ? 'text-cream' : 'text-muted'">{{ lane.yours ? t('chordMoment.you') : t('chordMoment.guide') }}</span>
                    <span class="relative h-2.5 flex-1 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                        <!-- Yours fills as it's held, in your note's colour (the big note's and the keyboard's, not the lesson's); the guides
                             light while they sound (a transition, never a timer). -->
                        <span class="absolute inset-y-0 start-0 rounded-full transition-[width,opacity] duration-700" :style="lane.yours ? { width: (phase === 'listening' ? hold * 100 : sung !== null ? 100 : 0) + '%', background: 'var(--color-accent)' } : { width: phase === 'sounding' || phase === 'heard' ? '100%' : '0%', background: 'var(--color-muted)', opacity: phase === 'sounding' ? 0.85 : 0.5 }" data-live-chord-lane></span>
                    </span>
                    <span class="w-9 shrink-0 text-end text-xs tabular-nums text-muted" translate="no">{{ midiName(Math.round(lane.pitch)) }}</span>
                </li>
            </ol>
            <template v-if="phase === 'heard'">
                <p class="mt-4 text-cream" role="status" data-chord-line>{{ t('chordMoment.liveLine') }}</p>
                <p v-if="tries.length" class="mt-1 text-muted tabular-nums" data-chord-figure>{{ figure }}</p>
                <!-- Game mode: the figure as the power bar the week's chord again fills (its own look, input.css). -->
                <GameOnly><div v-if="tries.length" class="mt-2 h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden="true" data-chord-again-bar><span class="block h-full rounded-full bg-cream/80" :style="{ width: (tries.at(-1) / CHORD_SECONDS) * 100 + '%' }"></span></div></GameOnly>
                <!-- Once more, by itself (the coming back plan's change 3): the second chord is where the buzz is heard. -->
                <button v-if="tries.length === 1" type="button" class="btn-secondary mt-3 h-auto max-w-full whitespace-normal py-2 text-start" data-chord-once-more @click="onceMore">{{ t('chordMoment.onceMore') }}</button>
            </template>
        </Panel>`,
    computed: {
        lanes() {
            return [...chordAround(this.sung ?? this.note)].reverse(); // high to low, as a score reads
        },
        chord: (vm) => chordOf(vm.lanes),
        label: (vm) => chordLabel(vm.chord),
        /** The seconds in tune, said: day one's figure first, then the second try against it, never "worse". */
        figure() {
            const [first, again] = this.tries;
            const seconds = (n) => formatNumber(n, { maximumFractionDigits: 1 });
            if (again === undefined) return t('chordMoment.figure', { seconds: seconds(first) });
            return again - first >= UP_BY ? t('chordMoment.steadier', { seconds: seconds(again) }) : t('chordMoment.same');
        },
    },
    watch: {
        quiet() {
            if (this.phase !== 'listening' && this.phase !== 'sounding') return;
            cancelAnimationFrame(this.frame);
            if (this.source) this.source.onended = null; // stopped, not heard: nothing kept or counted
            this.source?.stop();
            this.phase = 'ready';
        },
    },
    unmounted() {
        this.left = true;
        cancelAnimationFrame(this.frame);
        this.source?.stop();
    },
    methods: {
        onceMore() {
            count('chord_once_more');
            this.start();
        },
        async start() {
            count('chord_live_start');
            this.source?.stop();
            this.sung = null;
            this.hold = 0;
            this.phase = 'listening';
            try {
                if (!(await openMic())) return void (this.phase = 'blocked');
            } catch (error) {
                console.warn('The mic did not open for the chord', error);
                return void (this.phase = 'blocked');
            }
            if (this.left) return;
            this.listen();
        },
        /** Listens until a note is held LIVE_HOLD seconds (any octave, any note: theirs now), then sounds the chord. */
        listen() {
            cancelAnimationFrame(this.frame);
            let state = listener();
            let last = performance.now();
            const tick = () => {
                const now = performance.now();
                const dt = Math.min(0.1, (now - last) / 1000);
                last = now;
                const frame = engine.ctx?.state === 'running' ? engine.inputFrame() : null;
                if (frame) state = hear(state, trackFrame(frame, engine.sampleRate, { minClarity: LISTEN_CLARITY }), dt);
                this.hold = Math.min(1, state.held / LIVE_HOLD);
                if (state.held >= LIVE_HOLD && state.note !== null) return this.sound(state.note);
                if (state.total >= LIVE_GIVE_UP) return void (this.phase = 'quiet');
                this.frame = requestAnimationFrame(tick);
            };
            this.frame = requestAnimationFrame(tick);
        },
        /** The guides around the note they're holding, faded in and out on the audio clock. */
        sound(note) {
            this.sung = note;
            this.phase = 'sounding';
            const ctx = engine.ctx;
            const { samples, sampleRate } = guidesAround(note, LIVE_SECONDS, engine.sampleRate);
            const source = ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            const gain = ctx.createGain();
            const at = ctx.currentTime + 0.03;
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(1, at + LIVE_IN);
            gain.gain.setValueAtTime(1, at + LIVE_SECONDS - LIVE_OUT);
            gain.gain.linearRampToValueAtTime(0, at + LIVE_SECONDS);
            source.connect(gain).connect(engine.playBus);
            // Day one's figure for the first week's "your chord again" (js/chord-again.js): the seconds their note stays in
            // tune inside the chord while it rings, read on the audio clock and kept as numbers only.
            let kept;
            let last = ctx.currentTime;
            const listen = () => {
                if (this.left || this.phase !== 'sounding') return;
                const now = ctx.currentTime;
                const dt = Math.max(0, Math.min(0.1, now - last));
                last = now;
                const frame = ctx.state === 'running' ? engine.inputFrame() : null;
                const read = frame ? trackFrame(frame, engine.sampleRate, { minClarity: LISTEN_CLARITY }) : null;
                if (now >= at + MEASURE_FROM && now < at + MEASURE_FROM + CHORD_SECONDS) kept = measure(kept, read?.hz > 0 ? hzToMidi(read.hz) : null, dt, note);
                this.frame = requestAnimationFrame(listen);
            };
            this.frame = requestAnimationFrame(listen);
            source.onended = () => {
                if (this.left) return;
                cancelAnimationFrame(this.frame);
                const result = resultOf(kept ?? measure());
                // Day one's figure is the first try's: a second try is heard and said, not kept over it.
                if (kept && !this.tries.length) keepChordAgain(result).catch((error) => console.warn('Day one\'s chord was not kept', error));
                this.tries = [...this.tries, result.inTuneSeconds].slice(0, 2);
                this.phase = 'heard';
                first('f_chord'); // the funnel: the chord moment reached
                count('chord_live_heard');
                this.$emit('heard');
            };
            this.source = source;
            source.start(at);
        },
    },
};

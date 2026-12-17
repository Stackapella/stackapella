// Lesson 1 ends inside a song (docs/coming-back-plan.md, decision 4; experiment song1, arm b, against the longer chord):
// they hold their note on "oo" again, and once it's held, the first line of Michael, Row comes in around it, keyed so
// the alto's held A (or the tenor's held C, whichever is nearer) is their note. The other three parts are the "oo"
// practice voices, the tune's words lit as they're sung; then "You held still while the tune moved. That's harmony:
// you were the alto." On the audio clock, like the live chord (chord-moment.js), with the same day one figure kept for
// the week's chord again, and the same counts (the arm tells them apart). Where the mic can't open, or the song can't
// load, the chord as before.

import { engine, openMic } from '../audio.js';
import { first } from '../funnel.js';
import { hzToMidi, midiName } from '../dsp.js';
import { formatNumber, t } from '../i18n.js';
import { CHORD_SECONDS, measure, resultOf, UP_BY } from '../chord-again.js';
import { keepChordAgain } from '../stores/learning.js';
import { hear, listener, LISTEN_CLARITY } from '../listen.js';
import { trackFrame } from '../pitchtrack.js';
import { renderPart } from '../synth.js';
import { loadTemplate } from '../templates.js';
import { count } from '../usage.js';
import { GameOnly } from '../skin.js';
import { ChordMoment, LiveChord } from './chord-moment.js';
import { Icon } from './icon.js';
import { Panel } from './lesson-ui.js';

export const SONG = 'michael-row';
export const LINE_END = 16; // the first line, in beats (its first refrain, to the end of its Hallelujah)
// The parts that hold one pitch through the first line (the alto's A4, the tenor's C4), as written in F.
const HELD = [
    { part: 'alto', pitch: 69 },
    { part: 'tenor', pitch: 60 },
];
const LOWEST = 40; // a guide that would sound under E2 goes up an octave (the bass, for the lowest notes)
const TUNE_LEVEL = 0.34; // the tune, a little forward
const GUIDE_LEVEL = 0.24; // each other guide, under yours
const PEAK = 0.95;
const LIVE_HOLD = 0.6; // seconds of a steady note before the song comes in
const LIVE_IN = 0.15;
const LIVE_OUT = 0.6;
const LIVE_GIVE_UP = 20;

/**
 * The note they hold now, in their found note's octave: what they sing sets the pitch (so the song is in tune with
 * them), the lesson's note sets the octave, so a tracker's octave slip never makes a tenor the alto.
 */
export function inTheirOctave(heard, home) {
    return heard + 12 * Math.round((home - heard) / 12);
}

/** Which part their note is and how far the song moves (semitones, may be fractional): the nearer of the held parts. */
export function songAround(note) {
    let best = null;
    for (const h of HELD) {
        const transpose = note - h.pitch;
        if (!best || Math.abs(transpose) < Math.abs(best.transpose)) best = { part: h.part, transpose };
    }
    return best;
}

/** The other parts' first line, moved: `[{ part, tune, notes }]` (their own part left out: they sing it). */
export function guideParts(template, { part, transpose }) {
    return template.parts
        .filter((p) => p.key !== part)
        .map((p) => {
            const notes = p.guide.notes.filter((n) => n.beat < LINE_END - 1e-6).map((n) => ({ beat: n.beat, length: Math.min(n.length, LINE_END - n.beat), pitch: n.pitch + transpose }));
            const up = notes.length && Math.min(...notes.map((n) => n.pitch)) < LOWEST ? 12 : 0;
            return { part: p.key, tune: !!p.melody, notes: up ? notes.map((n) => ({ ...n, pitch: n.pitch + up })) : notes };
        })
        .filter((p) => p.notes.length);
}

/** The tune's words in the first line: `[{ text, seconds }]`, each syllable at its start. */
export function lineWords(template) {
    const tune = template.parts.find((p) => p.melody) ?? template.parts[0];
    const perBeat = 60 / template.tempo;
    return tune.guide.notes.filter((n) => n.beat < LINE_END - 1e-6 && n.lyric).map((n) => ({ text: n.lyric, seconds: n.beat * perBeat }));
}

/** The first line's seconds. */
export const lineSeconds = (template) => (LINE_END * 60) / template.tempo;

/** The guides around their note, mixed: `{ samples, sampleRate }`. Pure. */
export function songMix(template, around, sampleRate) {
    const length = Math.round((lineSeconds(template) + LIVE_OUT) * sampleRate);
    const out = new Float32Array(length);
    for (const p of guideParts(template, around)) {
        const voice = renderPart(p.notes, { bpm: template.tempo, sampleRate, human: 'guide', seed: 1 });
        const level = p.tune ? TUNE_LEVEL : GUIDE_LEVEL;
        for (let i = 0; i < length && i < voice.length; i++) out[i] += voice[i] * level;
    }
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    if (peak > PEAK) for (let i = 0; i < length; i++) out[i] *= PEAK / peak;
    return { samples: out, sampleRate };
}

export const SongMoment = {
    components: { Icon, ChordMoment, LiveChord, GameOnly, Panel },
    props: { note: { type: Number, required: true }, color: { type: String, required: true }, clip: { type: Object, default: null } },
    emits: ['heard'],
    // phase: loading, ready, listening, sounding, heard, quiet (gave up), blocked; failed: the song didn't load (the chord instead).
    data: () => ({ phase: 'loading', failed: false, hold: 0, sung: null, at: 0, tries: [], words: [] }),
    setup: () => ({ midiName, CHORD_SECONDS }),
    template: `
        <LiveChord v-if="failed" :note="note" :color="color" :clip="clip" @heard="$emit('heard')" />
        <ChordMoment v-else-if="phase === 'blocked' && clip" :clip="clip" :note="note" :color="color" />
        <Panel v-else tag="section" edge class="w-full max-w-xl p-5 text-start" aria-labelledby="song-moment-title" data-song-moment :data-phase="phase" :data-part="around.part">
            <div class="flex items-center gap-4">
                <button v-if="phase !== 'listening' && phase !== 'sounding'" type="button" class="grid size-14 shrink-0 place-items-center bubble bubble-primary" data-disc="play" :aria-label="phase === 'heard' ? t('chordMoment.again') : t('chordMoment.song.title')" :disabled="phase === 'loading'" data-song-moment-go @click="start"><Icon name="mic" :size="22" /></button>
                <span v-else class="grid size-14 shrink-0 place-items-center rounded-full border border-edge" aria-hidden="true"><Icon :name="phase === 'sounding' ? 'volume' : 'mic'" :size="22" class="text-cream" /></span>
                <div class="min-w-0">
                    <h2 id="song-moment-title" class="text-lg font-semibold text-cream">{{ t('chordMoment.song.title') }}</h2>
                    <p class="text-sm text-muted" role="status" data-song-moment-say>{{ phase === 'listening' ? t('chordMoment.hold') : phase === 'sounding' ? t('chordMoment.song.sounding') : phase === 'quiet' ? t('chordMoment.quiet') : phase === 'blocked' ? t('chordMoment.blocked') : t('chordMoment.song.ask') }}</p>
                </div>
            </div>
            <!-- The tune's words, lit as they're sung (a syllable lights at its start; hyphens join a word's syllables). -->
            <p class="mt-4 text-xl font-semibold leading-snug" translate="no" :aria-label="t('chordMoment.song.words')" data-song-words>
                <template v-for="(word, w) in wordGroups" :key="w"><span class="whitespace-nowrap"><span v-for="s in word" :key="s.i" class="transition-colors duration-150 motion-reduce:transition-none" :class="s.i === lit ? '' : s.i < lit ? 'text-cream' : 'text-cream/40'" :style="s.i === lit ? { color: 'var(--color-accent)' } : null" :data-lit="s.i <= lit ? '' : null">{{ s.text }}</span></span>{{ ' ' }}</template>
            </p>
            <!-- Your note, held still: it fills as it's held, then stays full while the song moves round it. -->
            <div class="mt-4 flex items-center gap-3">
                <span class="w-14 shrink-0 text-xs font-semibold text-cream">{{ t('chordMoment.you') }}</span>
                <span class="relative h-2.5 flex-1 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                    <span class="absolute inset-y-0 start-0 rounded-full transition-[width] duration-700" :style="{ width: (phase === 'listening' ? hold * 100 : sung !== null ? 100 : 0) + '%', background: 'var(--color-accent)' }" data-song-moment-lane></span>
                </span>
                <span class="w-9 shrink-0 text-end text-xs tabular-nums text-muted" translate="no">{{ midiName(Math.round(sung ?? note)) }}</span>
            </div>
            <template v-if="phase === 'heard'">
                <p class="mt-4 text-cream" role="status" data-chord-line>{{ around.part === 'alto' ? t('chordMoment.song.lineAlto') : t('chordMoment.song.lineTenor') }}</p>
                <p v-if="tries.length" class="mt-1 text-muted tabular-nums" data-chord-figure>{{ figure }}</p>
                <GameOnly><div v-if="tries.length" class="mt-2 h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden="true" data-chord-again-bar><span class="block h-full rounded-full bg-cream/80" :style="{ width: (tries.at(-1) / CHORD_SECONDS) * 100 + '%' }"></span></div></GameOnly>
                <button v-if="tries.length === 1" type="button" class="btn-secondary mt-3 h-auto max-w-full whitespace-normal py-2 text-start" data-chord-once-more @click="onceMore">{{ t('chordMoment.song.onceMore') }}</button>
            </template>
        </Panel>`,
    computed: {
        around() {
            return songAround(this.sung ?? this.note);
        },
        /** The words, each its syllables (a hyphen joins them), so a line breaks between words, never inside one. */
        wordGroups() {
            const groups = [];
            let open = false;
            this.words.forEach((s, i) => {
                if (!open) groups.push([]);
                groups.at(-1).push({ text: s.text, i });
                open = s.text.endsWith('-');
            });
            return groups;
        },
        /** The syllable sung now (-1 before the tune starts). */
        lit() {
            let index = -1;
            if (this.phase !== 'sounding' && this.phase !== 'heard') return index;
            if (this.phase === 'heard') return this.words.length;
            this.words.forEach((s, i) => {
                if (this.at >= s.seconds - 0.02) index = i;
            });
            return index;
        },
        figure() {
            const [first, again] = this.tries;
            const seconds = (n) => formatNumber(n, { maximumFractionDigits: 1 });
            if (again === undefined) return t('chordMoment.song.figure', { seconds: seconds(first) });
            return again - first >= UP_BY ? t('chordMoment.steadier', { seconds: seconds(again) }) : t('chordMoment.same');
        },
    },
    async mounted() {
        try {
            this.song = await loadTemplate(SONG);
        } catch (error) {
            console.warn('The song for lesson 1\'s end did not load: the chord instead', error);
            if (!this.left) this.failed = true;
            return;
        }
        if (this.left) return;
        this.words = lineWords(this.song);
        this.phase = 'ready';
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
            if (!this.song) return;
            count('chord_live_start');
            this.source?.stop();
            this.sung = null;
            this.hold = 0;
            this.at = 0;
            this.phase = 'listening';
            try {
                if (!(await openMic())) return void (this.phase = 'blocked');
            } catch (error) {
                console.warn('The mic did not open for the song', error);
                return void (this.phase = 'blocked');
            }
            if (this.left) return;
            this.listen();
        },
        /** Listens until a note is held LIVE_HOLD seconds (any note: theirs now), then the song comes in. */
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
        /** The song's first line around the note they're holding, on the audio clock; the words follow its clock. */
        sound(heard) {
            const note = inTheirOctave(heard, this.note);
            this.sung = note;
            this.phase = 'sounding';
            const ctx = engine.ctx;
            const seconds = lineSeconds(this.song);
            const { samples, sampleRate } = songMix(this.song, songAround(note), engine.sampleRate);
            const source = ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            const gain = ctx.createGain();
            const at = ctx.currentTime + 0.03;
            const end = at + samples.length / sampleRate;
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(1, at + LIVE_IN);
            gain.gain.setValueAtTime(1, end - LIVE_OUT);
            gain.gain.linearRampToValueAtTime(0, end);
            source.connect(gain).connect(engine.playBus);
            // Day one's figure, as the live chord reads it: seconds in tune on their own note over the line's middle 5 s.
            const from = at + (seconds - CHORD_SECONDS) / 2;
            let kept;
            let last = ctx.currentTime;
            const follow = () => {
                if (this.left || this.phase !== 'sounding') return;
                const now = ctx.currentTime;
                const dt = Math.max(0, Math.min(0.1, now - last));
                last = now;
                this.at = Math.max(0, now - at);
                const frame = ctx.state === 'running' ? engine.inputFrame() : null;
                const read = frame ? trackFrame(frame, engine.sampleRate, { minClarity: LISTEN_CLARITY }) : null;
                if (now >= from && now < from + CHORD_SECONDS) kept = measure(kept, read?.hz > 0 ? hzToMidi(read.hz) : null, dt, note);
                this.frame = requestAnimationFrame(follow);
            };
            this.frame = requestAnimationFrame(follow);
            source.onended = () => {
                if (this.left) return;
                cancelAnimationFrame(this.frame);
                const result = resultOf(kept ?? measure());
                if (kept && !this.tries.length) keepChordAgain(result).catch((error) => console.warn('Day one\'s chord was not kept', error));
                this.tries = [...this.tries, result.inTuneSeconds].slice(0, 2);
                this.phase = 'heard';
                first('f_chord'); // the funnel: lesson 1's harmony moment reached, in either arm
                count('chord_live_heard');
                this.$emit('heard');
            };
            this.source = source;
            source.start(at);
        },
    },
};

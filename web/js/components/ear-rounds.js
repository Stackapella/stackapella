// Can't sing right now? Train your ear (docs/feature-ideas.md item 5; experiment ear1, arm b, mic2's follow-up): three
// short listening rounds answered by tapping, then "Sing it tonight" with a calendar entry or Send myself the link.
// No mic. Each round is one buffer from the practice synth, played on the audio clock (never timers); its lanes light
// by CSS transitions.
//
// The notes (ai-design as courses lead for the rounds, 2026-11-29, docs/decisions.md): all in G3 to G4, inside lesson
// 1's range, starting from lesson 1's own chord (chord-around.js chordAround(60): Ab3 C4 Eb4).
// 1. Which voice moved: that chord, then its bottom voice steps down to G3 (Ab major to C minor, one voice moving).
// 2. Which one rings: the same chord twice, the middle voice (the singer's place) 40 cents sharp in the first, so it beats.
// 3. Which voice dropped out: C minor in four (G3 C4 Eb4 G4), then without Eb4, the alto's place.

import { engine, unlock } from '../audio.js';
import { renderPart } from '../synth.js';
import { t } from '../i18n.js';
import { count } from '../usage.js';
import { addTonight, sendMyselfTheLink, tonightAt } from '../next-up.js';
import { chordAround } from '../chord-around.js';
import { Icon } from './icon.js';

const LESSON_CHORD = chordAround(60).map((p) => p.pitch); // Ab3 C4 Eb4, low to high
const SHARP = 0.4; // round 2's out-of-tune voice: 40 cents, enough to beat against the synth's partials
const CHORD_SECONDS = 1.8;
const REST_SECONDS = 0.4;
const LEVEL = 0.2;
const FADE = 0.12;
const PEAK = 0.9;

/**
 * The three rounds: each its two chords (low to high), the choices tapped, and the right one. `lanes` rounds are answered
 * by a voice (lanes top to bottom); `order` by which chord.
 */
export const ROUNDS = [
    { kind: 'lanes', chords: [LESSON_CHORD, [55, LESSON_CHORD[1], LESSON_CHORD[2]]], answer: 0, choices: ['bottom', 'middle', 'top'] },
    { kind: 'order', chords: [[LESSON_CHORD[0], LESSON_CHORD[1] + SHARP, LESSON_CHORD[2]], LESSON_CHORD], answer: 1, choices: ['first', 'second'] },
    { kind: 'lanes', chords: [[55, 60, 63, 67], [55, 60, 67]], answer: 2, choices: ['bottom', 'third', 'second', 'top'] },
];
/** Every note the rounds play, for the range check: G3 (55) to G4 (67). */
export const EAR_RANGE = [55, 67];

/** A round's clip: its chords one after the other with a rest between, as `{ samples, sampleRate, seconds }`. */
export function roundClip(round, sampleRate) {
    const chord = Math.round(CHORD_SECONDS * sampleRate);
    const rest = Math.round(REST_SECONDS * sampleRate);
    const out = new Float32Array(chord * round.chords.length + rest * (round.chords.length - 1));
    const fade = FADE * sampleRate;
    round.chords.forEach((pitches, c) => {
        const start = c * (chord + rest);
        for (const pitch of pitches) {
            const voice = renderPart([{ beat: 0, length: CHORD_SECONDS, pitch, vibrato: { cents: 0 } }], { bpm: 60, sampleRate });
            for (let i = 0; i < chord && i < voice.length; i++) out[start + i] += voice[i] * LEVEL * Math.min(1, i / fade, (chord - 1 - i) / fade);
        }
    });
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    if (peak > PEAK) for (let i = 0; i < out.length; i++) out[i] *= PEAK / peak;
    return { samples: out, sampleRate, seconds: out.length / sampleRate };
}

/** Counted once a panel: ear_shown, ear_round:<n>, ear_done, ear_cal. */
function once(vm, kind) {
    if (vm.counted.has(kind)) return;
    vm.counted.add(kind);
    count(kind);
}

export const EarRounds = {
    components: { Icon },
    props: { color: { type: String, required: true }, lessonId: { type: String, required: true } },
    data: () => ({ at: 0, picked: null, playing: false, starting: false, played: false, sweep: null, finished: false, added: false }),
    setup: () => ({ ROUNDS }),
    template: `
        <section class="card w-full max-w-xl p-5" :aria-label="t('ear.title')" data-ear :data-ear-round="finished ? 'end' : at + 1">
            <template v-if="!finished">
                <div class="flex items-center gap-4">
                    <button type="button" class="grid size-16 shrink-0 place-items-center rounded-full bubble bubble-primary" :class="!played && !playing ? 'listen-breathe' : ''" data-disc="play" :aria-label="playing ? t('mic2.playing') : t('ear.play')" :aria-busy="starting ? 'true' : 'false'" :aria-disabled="playing ? 'true' : null" aria-describedby="ear-progress ear-question" data-ear-play @click="play"><Icon :name="playing ? 'volume' : 'play'" :size="26" /></button>
                    <div class="min-w-0">
                        <p id="ear-progress" class="t-section" data-ear-progress>{{ t('ear.progress', { n: at + 1 }) }}</p>
                        <p id="ear-question" class="text-cream" data-ear-question>{{ question }}</p>
                    </div>
                </div>
                <!-- The answers: a voice, top to bottom (each lane lights while the clip plays), or which chord. -->
                <div class="mt-4 border-t border-line pt-4" role="group" :aria-label="question">
                    <ol v-if="round.kind === 'lanes'" class="space-y-2">
                        <li v-for="i in laneOrder" :key="i">
                            <button type="button" class="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-start disabled:cursor-default" :class="picked === null && played ? 'hover:bg-raised' : ''" :disabled="picked !== null || !played" :aria-pressed="picked === i ? 'true' : 'false'" :data-ear-choice="round.choices[i]" @click="answer(i)">
                                <span class="w-32 shrink-0 text-sm font-semibold" :class="mark(i) ? 'text-cream' : 'text-muted'">{{ laneWord(i) }}</span>
                                <span class="relative h-2.5 flex-1 overflow-hidden rounded-full" :style="laneStyle(i)" aria-hidden="true"><span class="absolute inset-y-0 start-0 bg-white/45 motion-reduce:hidden" :style="sweep"></span></span>
                                <Icon v-if="mark(i)" :name="mark(i) === 'right' ? 'check' : 'close'" :size="16" :class="mark(i) === 'right' ? 'text-good' : 'text-muted'" />
                            </button>
                        </li>
                    </ol>
                    <div v-else class="flex flex-col gap-2 sm:flex-row">
                        <button v-for="(choice, i) in round.choices" :key="choice" type="button" class="btn-secondary min-h-11 justify-center sm:flex-1" :class="mark(i) === 'right' ? 'border-good' : ''" :disabled="picked !== null || !played" :aria-pressed="picked === i ? 'true' : 'false'" :data-ear-choice="choice" @click="answer(i)">
                            <Icon v-if="mark(i)" :name="mark(i) === 'right' ? 'check' : 'close'" :size="16" />{{ choice === 'first' ? t('ear.first') : t('ear.second') }}
                        </button>
                    </div>
                    <p v-if="!played" class="t-hint mt-3">{{ t('ear.playFirst') }}</p>
                </div>
                <p class="font-semibold text-cream" :class="picked !== null ? 'mt-4' : ''" role="status" data-ear-said :data-ear-right="picked === null ? null : right ? 'true' : 'false'">{{ picked !== null ? said : '' }}</p>
                <template v-if="picked !== null">
                    <div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                        <button type="button" class="btn-secondary min-h-11" data-ear-next @click="next">{{ at < ROUNDS.length - 1 ? t('ear.next') : t('ear.finish') }}</button>
                        <button type="button" class="link inline-flex min-h-11 items-center text-sm" data-ear-again @click="again">{{ t('ear.again') }}</button>
                    </div>
                </template>
            </template>
            <!-- The end: Sing it tonight, by a calendar entry on the device or the link sent to themselves. -->
            <template v-else>
                <p class="text-lg font-semibold text-cream" data-ear-end>{{ late ? t('ear.end.titleLate') : t('ear.end.title') }}</p>
                <p class="mt-1 text-muted">{{ t('ear.end.lead') }}</p>
                <div class="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    <button type="button" class="btn-secondary min-h-11 max-sm:w-full max-sm:justify-center" data-ear-calendar @click="calendar">{{ late ? t('ear.end.calendarLate') : t('ear.end.calendar') }}</button>
                    <button v-if="canShare" type="button" class="btn-secondary min-h-11 max-sm:w-full max-sm:justify-center" data-ear-link @click="link">{{ t('courses.wall.sendLink') }}</button>
                </div>
                <p class="t-hint" :class="added ? 'mt-3' : ''" role="status" data-ear-added>{{ added ? t('ear.end.added') : '' }}</p>
            </template>
        </section>`,
    computed: {
        round() {
            return ROUNDS[this.at];
        },
        /** Lanes top to bottom (a score's order); the choices are kept low to high. */
        laneOrder() {
            return [...this.round.choices.keys()].reverse();
        },
        question() {
            return [t('ear.r1.q'), t('ear.r2.q'), t('ear.r3.q')][this.at];
        },
        right() {
            return this.picked === this.round.answer;
        },
        said() {
            const yes = [t('ear.r1.yes'), t('ear.r2.yes'), t('ear.r3.yes')][this.at];
            const no = [t('ear.r1.no'), t('ear.r2.no'), t('ear.r3.no')][this.at];
            return this.right ? yes : no;
        },
        late: () => tonightAt().day > 0,
        canShare: () => typeof navigator.share === 'function',
    },
    created() {
        this.counted = new Set();
        once(this, 'ear_shown');
    },
    unmounted() {
        this.left = true;
        this.source?.stop();
    },
    methods: {
        laneWord(i) {
            const choice = this.round.choices[i];
            if (choice === 'top') return t('ear.lane.top');
            if (choice === 'second') return t('ear.lane.second');
            if (choice === 'third') return t('ear.lane.third');
            if (choice === 'middle') return t('ear.lane.middle');
            return t('ear.lane.bottom');
        },
        /** After an answer: the right one ticked, a wrong pick crossed. */
        mark(i) {
            if (this.picked === null) return null;
            if (i === this.round.answer) return 'right';
            return i === this.picked ? 'wrong' : null;
        },
        laneStyle(i) {
            const right = this.mark(i) === 'right';
            return { background: right ? this.color : 'var(--color-muted)', opacity: right || this.playing ? 1 : 0.45 };
        },
        async play() {
            if (this.playing) return;
            this.starting = true;
            try {
                await unlock(); // the tap wakes the audio (an iPhone's first sound)
            } catch (error) {
                console.warn('The audio could not start for Train your ear', error);
                this.starting = false;
                return;
            }
            this.starting = false;
            if (this.left || !engine.ctx) return;
            const { samples, sampleRate, seconds } = roundClip(this.round, engine.sampleRate ?? engine.ctx.sampleRate);
            const source = engine.ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            source.connect(engine.playBus);
            source.onended = () => {
                if (this.left || this.source !== source) return;
                this.playing = false;
                this.sweep = null;
            };
            this.source = source;
            source.start(engine.ctx.currentTime + 0.05);
            this.playing = true;
            this.played = true;
            this.sweep = { width: '0%', transition: 'none' };
            requestAnimationFrame(() => requestAnimationFrame(() => this.playing && (this.sweep = { width: '100%', transition: `width ${seconds}s linear` }))); // drawn at 0 first, so it moves
        },
        /** Hear it again: always ready (the UX check: a dimmed link read as broken), so a tap mid-chord starts it over. */
        again() {
            if (this.playing) {
                const was = this.source;
                this.source = null; // its onended no longer counts
                this.playing = false;
                was?.stop();
            }
            this.play();
        },
        answer(i) {
            if (this.picked !== null) return;
            this.picked = i;
            once(this, `ear_round:${this.at + 1}`);
            if (this.at === ROUNDS.length - 1) once(this, 'ear_done');
            this.$nextTick(() => this.$el.querySelector('[data-ear-next]')?.focus());
        },
        next() {
            this.source?.stop();
            this.source = null;
            this.playing = false;
            this.sweep = null;
            this.picked = null;
            this.played = false;
            if (this.at < ROUNDS.length - 1) this.at += 1;
            else this.finished = true;
            this.$nextTick(() => this.$el.querySelector(this.finished ? '[data-ear-calendar]' : '[data-ear-play]')?.focus());
        },
        calendar() {
            once(this, 'ear_cal');
            addTonight(this.lessonId);
            this.added = true;
        },
        link() {
            sendMyselfTheLink(this.lessonId);
        },
    },
};

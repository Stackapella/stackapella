// The Note lane (the Sing redesign, after Hillel's 2b): your notes as bars in your colour, each
// carrying its word and its name ("grace G4"), scrolling toward a vertical now line; the parts
// either side of yours faint above and below at their real pitches; a keyboard down the side with
// the note now lit; the chord names along the top while the chords play; a looped phrase tinted;
// and, on your turn, your voice as a line (stage 3). Drawn on a canvas each frame from the
// position; the screen reader gets the now card instead. Since Hillel's arcade pass (ux-spec 5.7c):
// the notes are glass gems (js/glass.js), the pitch camera (js/camera.js) frames the notes ahead
// and your voice, and the stage has faint pitch lines, a floor glow, drifting specks and a beam.

import { engine } from '../../audio.js';
import { appearance } from '../../stores/appearance.js';
import { LanePainter } from '../../lane-painter.js';
import { t } from '../../i18n.js';
import { Icon } from '../icon.js';
import { KaraokeLine } from './stage.js';

/** The mic is open and giving sound (never off, refused, or muted by the system). */
const micLive = () => {
    const track = engine.mic?.stream?.getAudioTracks()[0];
    return !!track && track.readyState === 'live' && track.enabled && !track.muted;
};

// The drawing is js/lane-painter.js's (shared with the landing's embedded lane); this is its Vue side.
export const Lane = {
    props: {
        notes: { type: Array, required: true }, // yours: { beat, length, pitch }
        words: { type: Array, default: () => [] }, // your syllables: { beat, text }
        others: { type: Array, default: () => [] }, // [{ name, color, notes, above }]
        transpose: { type: Number, default: 0 },
        beatSeconds: { type: Number, required: true },
        position: { type: Number, default: 0 },
        color: { type: String, required: true },
        state: { type: String, default: 'listen' }, // listen, turn or recording: the now line's colour
        noteName: { type: Function, required: true }, // MIDI to a name, your way ('' for none)
        keyboard: { type: Boolean, default: true },
        chords: { type: Array, default: null }, // [{ seconds, name }] while the chords play
        loop: { type: Object, default: null }, // { startSeconds, endSeconds }
        voice: { type: Array, default: () => [] }, // your voice: [{ seconds, midi }] (live)
        lit: { type: Object, default: () => new Set() }, // the beats of the notes you hit
        hits: { type: Object, default: () => new Map() }, // beat: [[fromSeconds, toSeconds]] where you were in tune
        tolerance: { type: Number, default: 35 }, // cents either side: the in-tune band (bars are at least this tall)
        hint: { type: String, default: null }, // 'higher' or 'lower', shown with an arrow at the head
        hintText: { type: String, default: '' }, // the hint in words, as a chip beside the head (the recording stage)
        trail: { type: String, default: null }, // your voice's ribbon and dot, if not in your colour (game mode's on-fire run)
        nowOnly: Boolean, // only the note now in your colour, the others grey
        nowLine: { type: String, default: null }, // the now line's colour at half strength (a CSS variable will do), if not by `state`
        ghost: { type: Array, default: () => [] }, // game mode's ghost: your best take's line to race
        flat: Boolean, // Hillel's Notes view look (js/lane-painter.js LANE_DEFAULTS.flat): Sing's lane
        barLines: { type: Array, default: () => [] }, // the numbered bar lines, [{ beat, number }] (with flat)
    },
    template: `<div class="relative h-full w-full"><canvas ref="canvas" class="touch-pan-y block h-full w-full" aria-hidden="true"></canvas></div>`,
    watch: {
        // A new theme, or a colour that came with it: its tokens again, and drawn again.
        'appearance.version'() {
            this.painter?.readTokens();
            this.draw();
        },
    },
    mounted() {
        this.painter = new LanePainter(this.$refs.canvas, this.$el);
        this.observer = new ResizeObserver(() => this.draw());
        this.observer.observe(this.$refs.canvas);
        this.draw();
    },
    unmounted() {
        this.observer?.disconnect();
        this.painter?.destroy();
    },
    created() {
        // Any prop that changes (the position each frame, the voice, a hit) draws again, through the
        // painter: the template reads none of them, so nothing re-renders by itself.
        this.$watch(() => Object.keys(this.$props).map((key) => this[key]), () => this.draw());
    },
    setup: () => ({ appearance }),
    methods: {
        draw() {
            this.painter?.set({ ...this.$props, listening: this.state !== 'listen' && micLive() }).draw();
        },
    },
};

/**
 * The note now, as a row (Hillel's Notes view design, 2026-11-23): the note in a tile in your colour ("now" under it),
 * the line being sung with its syllable lit (Sing's one KaraokeLine, so the words are read in one way) and what's next,
 * and from a wide screen a pitch meter: your voice against the note, the state in words first (In tune, Slightly sharp)
 * and the colour repeating it (green, amber, grey; docs/design-rules.md "Live readings"). Without a line (a part with no
 * words), the word as before.
 */
const TUNE_CENTS = 35; // in tune within this many cents either way (the lane's band)
const SLIGHT_CENTS = 60; // past this, sharp or flat outright

/** One line said as fully as it has room for: `options`, the fullest first; the last wraps rather than be cut. */
const FitLine = {
    props: { options: { type: Array, required: true } },
    data: () => ({ room: 0, font: '' }),
    template: `<p :class="fits ? 'whitespace-nowrap' : ''">{{ said }}</p>`,
    computed: {
        chosen() {
            if (!this.room) return this.options.at(-1);
            ink.font = this.font;
            return this.options.find((o) => ink.measureText(o).width <= this.room - 1);
        },
        fits: (vm) => vm.chosen !== undefined && vm.room > 0,
        said: (vm) => vm.chosen ?? vm.options.at(-1),
    },
    mounted() {
        const look = () => {
            const { font, fontWeight, fontSize, fontFamily } = getComputedStyle(this.$el);
            this.font = font || `${fontWeight} ${fontSize} ${fontFamily}`;
            this.room = this.$el.clientWidth;
        };
        look();
        this.sizes = new ResizeObserver(look);
        this.sizes.observe(this.$el);
    },
    beforeUnmount() {
        this.sizes?.disconnect();
    },
};
const ink = document.createElement('canvas').getContext('2d');

export const NowCard = {
    components: { FitLine, Icon, KaraokeLine },
    props: {
        note: { type: String, default: '' },
        word: { type: String, default: '' },
        next: { type: Array, default: () => [''] }, // what comes after, the fullest way of saying it first
        color: { type: String, required: true },
        outlined: Boolean,
        hint: { type: String, default: null },
        line: { type: Object, default: null }, // the line now: { syllables: [{ text, seconds }] }
        position: { type: Number, default: 0 },
        tuning: { type: Object, default: null }, // your voice now: { cents }, or null
        live: Boolean, // the mic is listening (your turn, or recording)
    },
    template: `
        <div class="flex items-center gap-5" aria-live="off" data-now-row>
            <!-- The note to sing is the ring in front of you, in every place it's drawn. -->
            <div class="pa-now-ring" data-now-tile>
                <span class="leading-none"><span class="pa-now-note" translate="no">{{ note || '·' }}</span><span class="mt-0.5 block text-[13px] font-bold">{{ t('sing.card.now') }}</span></span>
            </div>
            <div class="min-w-0 flex-1 space-y-1.5">
                <KaraokeLine v-if="line" :line="line" :position="position" :color="color" pill class="pa-now-line max-md:line-clamp-2 md:truncate" />
                <p v-else-if="word" class="pa-now-line truncate text-cream" translate="no">{{ t('sing.card.word', { word }) }}</p>
                <p v-if="hint" data-ui="facts" class="flex items-center gap-1.5 text-sm font-bold text-cream" role="status"><span class="grid size-5 place-items-center rounded-full text-[10px] text-ink" :style="{ background: color }" aria-hidden="true">{{ hint === 'higher' ? '▲' : '▼' }}</span>{{ hint === 'higher' ? t('sing.hint.higher') : t('sing.hint.lower') }}</p>
                <FitLine v-else class="text-base text-cream max-md:text-sm" :options="next" data-now-next />
            </div>
            <div class="hidden w-[220px] shrink-0 flex-col gap-2 lg:flex" data-pitch-meter :data-state="meter.state">
                <p class="flex min-h-[26px] items-center justify-between text-[15px]"><span class="text-cream">{{ t('sing.meter.label') }}</span><span class="pa-meter-words font-bold" :class="meter.tone"><Icon v-if="meter.state === 'in-tune'" name="check" :size="14" />{{ meter.words }}</span></p>
                <div class="relative h-2.5 rounded-full border border-edge bg-raised" aria-hidden="true">
                    <span class="absolute inset-y-0 left-[35%] right-[35%] bg-good/30"></span>
                    <span class="absolute -inset-y-1 left-1/2 w-px bg-cream/40"></span>
                    <span class="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left] duration-100 motion-reduce:transition-none" :class="meter.dot" :style="{ left: meter.at + '%' }"></span>
                </div>
                <p class="flex justify-between text-[13.5px] text-cream" aria-hidden="true"><span>{{ t('sing.meter.flat') }}</span><span>{{ t('sing.meter.sharp') }}</span></p>
            </div>
        </div>`,
    computed: {
        meter() {
            const cents = this.tuning?.cents;
            if (!this.live || cents == null) return { state: 'ready', words: t('sing.meter.ready'), tone: 'text-subtle', dot: 'bg-subtle/60', at: 50 };
            const off = Math.abs(cents);
            const at = Math.max(4, Math.min(96, 50 + cents * 0.5));
            if (off <= TUNE_CENTS) return { state: 'in-tune', words: t('sing.meter.inTune'), tone: 'text-good', dot: 'bg-good', at };
            const words = cents > 0 ? (off <= SLIGHT_CENTS ? t('sing.meter.slightlySharp') : t('sing.meter.sharpNow')) : off <= SLIGHT_CENTS ? t('sing.meter.slightlyFlat') : t('sing.meter.flatNow');
            return { state: 'off', words, tone: 'text-warn', dot: 'bg-warn', at };
        },
    },
};

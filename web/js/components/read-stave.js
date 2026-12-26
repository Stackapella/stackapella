// Sight-singing's stave (docs/sight-singing-plan.md, slice 1): a lesson step with `staff` is drawn as
// music, not on the lane. The line in the key whose do is the singer's own note (so it always matches
// what's sung), in the clef its range wants, engraved as the printable parts are (js/print-score.js,
// components/score-system.js) in the skin's ink, with names under the notes (on, faint or off: the
// step's `staff.names`) in the reader's style (solfege first; letters or numbers by choice), the note
// to sing now lit, and the look count before it starts. A long line on a phone turns pages (js/score-pages.js): as many whole
// lines as fit, ending where the line rests, turning as a page's last note is sung, or by a swipe, with a quiet page count.

import { formatNumber, t, tk } from '../i18n.js';
import { printLayout } from '../print-score.js';
import { noteLabel } from '../notes.js';
import { naming, namingSample } from '../note-names.js';
import { prefs } from '../stores/prefs.js';
import { joined, onSwipe, pageForNote, pagesOf } from '../score-pages.js';
import { ScoreSystem } from './score-system.js';

// Each do (a pitch class) as the key that puts it at home, the fewer sharps or flats.
const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const READ_STYLES = ['solfege', 'letters', 'numbers'];
const STYLE_LABELS = { solfege: tk('course.read.style.solfege'), numbers: tk('course.read.style.numbers') };
// Letters say themselves in the naming in use (C D E, Do Re Mi with fixed Do, C D E ... A H in German: note-names.js).
const styleLabel = (s) => (s === 'letters' ? namingSample(naming()) : t(STYLE_LABELS[s]));
const FAINT = 0.35;

/**
 * The reader's clef, from their do (MIDI), never from a line's range, so do sits in the same place in
 * every lesson (the courses lead), whichever puts the course's whole range (a fourth under do to a
 * fifth over) on the fewest ledger lines: bass for a do under G3, treble with an 8 below under E4,
 * else treble (the ties fall at F#3 and E4, the clean breaks).
 */
export function readClef(home) {
    return home < 55 ? 'bass' : home < 64 ? 'treble8' : 'treble';
}

/**
 * The reading line as a one-part song for the engraver: `notes` ({ beat, length, pitch }, the
 * pitches sung) moved so the bars fall from the first note's bar (or, a song's, from its `pickup`), in
 * the clef of `home` (the singer's do, MIDI) and its key, or a song's own `key` ("Am": la-based, its own
 * signature), 4/4 by default. Returns `{ template, shift }` (`shift` the beats taken off).
 */
export function readSong(notes, { home, tempo = 72, timeSignature = '4/4', key = null, pickup = 0 }) {
    const perBar = { '4/4': 4, '3/4': 3, '2/4': 2, '6/8': 2, '9/8': 3, '12/8': 4 }[timeSignature] ?? 4;
    const first = Math.min(...notes.map((n) => n.beat));
    // A song's line (`pickup`: beats before its first bar line) keeps the song's bars; a lesson's line
    // starts its bars from its first note's bar.
    const shift = pickup ? 0 : Math.floor(first / perBar + 1e-9) * perBar;
    const clef = readClef(home);
    const part = { key: clef === 'bass' ? 'bass' : clef === 'treble8' ? 'tenor' : 'soprano', name: '', melody: true, guide: { type: 'notes', notes: notes.map((n) => ({ beat: n.beat - shift, length: n.length, pitch: n.pitch })) } };
    return { template: { key: key ?? KEYS[((home % 12) + 12) % 12], timeSignature, pickupBeats: pickup, tempo, chords: [], parts: [part] }, shift };
}

export const ReadStave = {
    components: { ScoreSystem },
    props: {
        notes: { type: Array, required: true }, // the line to read: { beat, length, pitch } (pitches as sung)
        home: { type: Number, required: true }, // the singer's do (MIDI)
        tempo: { type: Number, default: 72 },
        names: { type: String, default: 'on' }, // the step's staff.names: on, faint or off
        lit: { type: Number, default: -1 }, // the note being sung now (its index in `notes`)
        look: { type: Number, default: null }, // seconds left to look before it starts, or null
        counting: { type: Number, default: null }, // the count-in's beat now (1, 2, 3...), or null
        time: { type: String, default: '4/4' }, // the line's time signature (staff.time)
        pickup: { type: Number, default: 0 }, // a song's line: beats before its first bar line
        musicKey: { type: String, default: null }, // a song's own key, a minor one with its m; else the key of `home`
        color: { type: String, required: true },
    },
    setup: () => ({ prefs, READ_STYLES, styleLabel }),
    template: `
        <div class="space-y-3" data-read-stave>
            <!-- A long part (a song's) scrolls in its card, the line being sung kept in view; on a phone it turns pages -->
            <div ref="card" class="overflow-y-auto rounded-2xl border border-line px-3 py-4 text-cream" :style="layout.systems.length > 3 && !pages.length ? { maxHeight: '45vh' } : null" :aria-label="label" role="img" :data-pages="pages.length ? '' : null">
                <ScoreSystem v-for="(sys, s) in layout.systems" v-show="onPage(s)" :key="s" ref="systems" :sys="sys" :layout="layout" :song-key="song.key" ink="currentColor" :label-of="nameOf" :label-opacity="names === 'faint' ? FAINT : 1" :lit="lit" :lit-color="color" class="mx-auto max-w-xl" :class="s ? 'mt-4' : ''" aria-hidden="true" />
            </div>
            <p v-if="pages.length" class="-mt-1 text-end text-xs tabular-nums text-muted" aria-live="polite" data-read-page>{{ formatNumber(page + 1) }} / {{ formatNumber(pages.length) }}</p>
            <div class="flex flex-wrap items-center justify-between gap-3">
                <p class="min-h-6 text-sm font-semibold text-cream" aria-live="polite" data-read-look>{{ look !== null && look > 0 ? t('course.read.look', { seconds: formatNumber(Math.ceil(look)) }) : counting ? t('course.read.counting', { beat: formatNumber(counting) }) : '' }}</p>
                <div v-if="names !== 'off'" class="flex rounded-full border border-line p-0.5" role="group" :aria-label="t('course.read.names')">
                    <button v-for="s in READ_STYLES" :key="s" type="button" class="rounded-full px-3 py-1 text-xs" :class="style === s ? 'bg-raised font-semibold text-cream' : 'text-muted'" :aria-pressed="style === s ? 'true' : 'false'" @click="prefs.readNames = s">{{ styleLabel(s) }}</button>
                </div>
            </div>
        </div>`,
    data: () => ({ FAINT, narrow: window.innerWidth < 640, pages: [], page: 0 }),
    mounted() {
        this.onResize = () => (this.narrow = window.innerWidth < 640);
        window.addEventListener('resize', this.onResize);
        this.stopSwipe = onSwipe(this.$refs.card, (step) => {
            if (this.pages.length) this.page = Math.max(0, Math.min(this.pages.length - 1, this.page + step));
        });
        this.paginate();
    },
    unmounted() {
        window.removeEventListener('resize', this.onResize);
        this.stopSwipe?.();
    },
    watch: {
        layout() {
            this.paginate();
        },
        /** The line with the lit note scrolled into the card's view (at once with reduced motion); on a phone's pages, its page. */
        /** On a phone's pages, the page the sung note is on, or the next once the page's last note sounds. */
        lit() {
            if (this.pages.length && this.litSystem >= 0) this.page = this.pageFor(this.litSystem);
        },
        litSystem(index) {
            if (this.pages.length) return;
            const card = this.$refs.card;
            const sys = this.$refs.systems?.[index]?.$el;
            if (index < 0 || !card || !sys || card.scrollHeight <= card.clientHeight) return;
            const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            card.scrollTo({ top: sys.offsetTop - card.offsetTop - 8, behavior: still ? 'auto' : 'smooth' });
        },
    },
    computed: {
        style: () => (READ_STYLES.includes(prefs.readNames) ? prefs.readNames : 'solfege'),
        song() {
            return readSong(this.notes, { home: this.home, tempo: this.tempo, timeSignature: this.time, key: this.musicKey, pickup: this.pickup }).template;
        },
        /** Two bars a line on a phone (the plan: readable at 375 px), the page's four on a wider screen, every line drawn at one size. */
        layout() {
            const layout = printLayout(this.song, { names: false, perSystem: this.narrow ? 2 : null, page: this.narrow ? 460 : 760, fullFirst: true });
            return { ...layout, width: Math.max(...layout.systems.map((s) => s.right)) + 8 };
        },
        /** Each line's beats, from the notes it draws. */
        spans() {
            const seen = new Set(); // a note tied over a line's end starts the line it began on
            return joined(this.layout.systems.map((s) => {
                const mine = s.staves[0].items.filter((i) => i.note != null && this.notes[i.note] && !seen.has(i.note));
                mine.forEach((i) => seen.add(i.note));
                const notes = mine.map((i) => this.notes[i.note]);
                return notes.length ? { from: Math.min(...notes.map((n) => n.beat)), to: Math.max(...notes.map((n) => n.beat + n.length)) } : null;
            }));
        },
        /** Where the line rests (half a beat or more between notes): its phrases' ends. */
        rests() {
            const sorted = [...this.notes].sort((a, b) => a.beat - b.beat);
            return sorted.filter((n, i) => sorted[i + 1] && sorted[i + 1].beat - (n.beat + n.length) >= 0.5).map((n) => n.beat + n.length);
        },
        litSystem() {
            return this.lit < 0 ? -1 : this.layout.systems.findIndex((s) => s.staves[0].items.some((i) => i.note === this.lit));
        },
        /** For a screen reader: the notes to read, named in the reader's style. */
        label() {
            return t('course.read.label', { notes: this.notes.map((n) => this.styled(n.pitch, null)).join(', ') });
        },
    },
    methods: {
        formatNumber,
        /** On a phone, a line longer than three of its lines in pages: as many as fit under half the screen, ending where it rests. */
        paginate() {
            this.pages = [];
            this.page = 0;
            if (!this.narrow || this.layout.systems.length <= 3) return;
            this.$nextTick(() => {
                const els = (this.$refs.systems ?? []).map((c) => c.$el);
                if (els.length !== this.layout.systems.length) return;
                const pages = pagesOf({ heights: els.map((el) => el.getBoundingClientRect().height), room: window.innerHeight * 0.45 - 32, spans: this.spans, ends: this.rests });
                this.pages = pages.length > 1 ? pages : [];
                if (this.litSystem >= 0 && this.pages.length) this.page = this.pageFor(this.litSystem);
            });
        },
        /** Whether line `s` is on the page shown (every line when there are no pages). */
        onPage(s) {
            return !this.pages.length || (s >= this.pages[this.page][0] && s <= this.pages[this.page][1]);
        },
        pageFor(index) {
            const note = this.notes[this.lit];
            return note ? pageForNote(this.pages, this.spans, index, { beat: note.beat, length: note.length }) : 0;
        },

        styled(pitch, spelled) {
            if (this.style === 'letters') return (spelled ?? noteLabel(pitch, 'letters', this.song.key)).replace(/-?\d+$/, '');
            return noteLabel(pitch, this.style, this.song.key);
        },
        nameOf(item) {
            return this.names === 'off' ? null : this.styled(item.pitch, item.name);
        },
    },
};

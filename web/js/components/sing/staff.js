// The Staff (docs/singing-ux-plan.md, "Staff"): the current line as a music stand would show it, from
// staffLayout (js/sing.js): the clef by part, the key signature, the notes with their accidentals,
// ledger lines, stems and the words beneath, and the note being sung lit. It pages line by line.
// SVG, so it's sharp at any size; it only changes when the line or the lit note does.
// On a phone (Sing's `wrap`): a note is never closer to the next than their words need, and a line too long to read at
// that width wraps at its bar lines into rows, each with its clef and key, as printed music does (busy 6/8 lines shrank
// until their words ran together). It shows the row being sung and the next, turning like a stand's page, so a long line
// never pushes the words off the screen. A line that fits stays one row, as it always was; the editor keeps exact spacing.
// A triplet has its "3" in a bracket over its notes and their stems, never among the words; a note held into one is tied to its part of it.

const GAP = 10; // between staff lines
const TOP = 34; // room above the staff for high ledger lines
const LEFT = 64; // the clef and key signature
const BEAT = 46; // width per beat
const METRE = 22; // room for a time signature where the metre changes (docs/meters-plan.md)
// Where each sharp and flat of a signature sits (0 is the bottom line), on the treble clef; the bass
// clef's sit two steps lower.
const SHARP_AT = [8, 5, 9, 6, 3, 7, 4];
const FLAT_AT = [4, 7, 3, 6, 2, 5, 1];
const GLYPH = { sharp: '\u266F', flat: '\u266D', natural: '\u266E', doubleSharp: '\u{1D12A}', doubleFlat: '\u{1D12B}' };
const CLEF = { treble: '\u{1D11E}', treble8: '\u{1D120}', bass: '\u{1D122}' };
const MUSIC_FONT = "'Noto Music', 'Apple Symbols', 'Segoe UI Symbol', serif"; // i18n-ignore: fonts with the clefs
const CHAR = 8; // a word's width per letter at 13px, generously (the game skin's pixel face is the widest)
const NOTE_GAP = 18; // heads never closer than this
const WORD_GAP = 6; // between two words
const MIN_SCALE = 0.85; // a line drawn smaller than this on its screen wraps instead

const wordWidth = (note) => (note.lyric ? note.lyric.length * CHAR : 0);

/**
 * Each note's x from the line's first beat: by its beat (BEAT a beat), pushed right only where its head or its word would
 * touch the one before. `end`: where the line's last note's time ends. `spaced` false: by beat alone (the editor's). `stops`:
 * every head in order, `{ beat, x }`, the ones a note is tied to as well.
 */
export function staffSpacing(notes, { spaced = true } = {}) {
    const start = notes[0]?.beat ?? 0;
    const xs = [];
    const stops = [];
    let shift = 0;
    const put = (beat, least) => {
        const x = Math.max((beat - start) * BEAT + shift, spaced ? least : -Infinity);
        shift = x - (beat - start) * BEAT;
        stops.push({ beat, x });
        return x;
    };
    notes.forEach((n, i) => {
        const near = i > 0 ? stops.at(-1).x + NOTE_GAP + (n.accidental ? 10 : 0) : -Infinity;
        xs.push(put(n.beat, i > 0 ? Math.max(near, xs[i - 1] + (wordWidth(notes[i - 1]) + wordWidth(n)) / 2 + WORD_GAP) : -Infinity));
        for (const head of n.tied ?? []) put(head.beat, stops.at(-1).x + NOTE_GAP);
    });
    const last = notes.at(-1);
    const end = last ? Math.max((last.beat + last.length - start) * BEAT + shift, stops.at(-1).x + 8, xs.at(-1) + wordWidth(last) / 2 + WORD_GAP) : 4 * BEAT;
    return { xs, end, stops };
}

/** A row's width in the staff's units (its px at full size): the clef and key, the notes spaced, at least four beats. */
export function staffRowWidth(notes, signatureCount, { spaced = true } = {}) {
    return LEFT + signatureCount * 7 + Math.max(4 * BEAT, staffSpacing(notes, { spaced }).end + 14) + 12;
}

/**
 * Where a line breaks into rows to be read at `room` px: at bar lines, as many bars to a row as fit (at least one), and never
 * inside a triplet a note is held into, unless its row wouldn't fit otherwise. Returns the note index each row starts at. One row when the whole line fits at MIN_SCALE or better.
 */
export function staffRows(layout, signatureCount, room) {
    const notes = layout.notes;
    if (!room || notes.length < 2 || staffRowWidth(notes, signatureCount) * MIN_SCALE <= room) return [0];
    const cuts = [...new Set(layout.bars.map((beat) => notes.findIndex((n) => n.beat >= beat - 1e-6)).filter((i) => i > 0))].sort((a, b) => a - b);
    const held = (c) => notes[c - 1].tied?.some((head) => layout.bars.some((beat) => head.beat >= beat - 1e-6 && notes[c].beat > beat + 1e-6 && notes[c - 1].beat < beat - 1e-6));
    const fits = (from, to) => staffRowWidth(notes.slice(from, to), signatureCount) <= room;
    const starts = [0];
    let from = 0;
    for (;;) {
        const later = [...cuts.filter((c) => c > from), notes.length];
        const whole = later.filter((c) => c === notes.length || !held(c));
        const ends = fits(from, whole[0]) ? whole : later;
        let end = ends[0];
        for (const c of ends.slice(1)) {
            if (fits(from, c)) end = c;
            else break;
        }
        if (end >= notes.length) break;
        starts.push(end);
        from = end;
    }
    return starts;
}

const StaffRow = {
    props: {
        layout: { type: Object, required: true },
        current: { type: Number, default: -1 }, // index of the lit note, in this row
        offset: { type: Number, default: 0 }, // this row's first note in the whole line (data-staff-note stays the line's)
        spaced: Boolean, // by the words (staffSpacing), not by beat alone
        fit: { type: Number, default: null }, // a wrapped row: drawn at its own width (px), never stretched to the screen's
        color: { type: String, required: true },
        // Sing's Staff view (Hillel's 2026-11-23 design): the staff as wide as the stage (no height cap), each note's name under
        // its word, and the notes already sung quieter.
        big: Boolean,
        // The note editor's staff: a note pressed is picked, a press elsewhere places a note there
        // (`pick`, index; `place`, { beat, position } from the line's start), with two beats' room after.
        editable: Boolean,
    },
    emits: ['pick', 'place'],
    setup: () => ({ GAP, BEAT, METRE, GLYPH, CLEF, MUSIC_FONT }),
    template: `
        <svg ref="svg" :viewBox="'0 0 ' + width + ' ' + height" class="overflow-visible" :class="[big ? 'max-h-[min(46vh,28rem)]' : 'max-h-56', editable ? 'cursor-crosshair touch-none' : '', fit ? 'block' : 'w-full']" :style="fit ? { width: fit + 'px', maxWidth: '100%' } : null" role="img" :aria-label="label" translate="no" @pointerdown="place">
            <line v-for="i in 5" :key="'l' + i" :x1="0" :x2="width" :y1="y(2 * (i - 1))" :y2="y(2 * (i - 1))" stroke="currentColor" stroke-opacity="0.45" stroke-width="1" />
            <text :x="4" :y="clefY" :font-size="layout.clef === 'bass' ? 34 : 44" fill="currentColor" :font-family="MUSIC_FONT">{{ CLEF[layout.clef] }}</text>
            <text v-for="(at, i) in signature" :key="'k' + i" :x="34 + i * 7" :y="y(at) + 5" font-size="18" fill="currentColor" :font-family="MUSIC_FONT">{{ GLYPH[layout.signature.type] }}</text>
            <line v-for="b in layout.bars" :key="'b' + b" :x1="barX(b)" :x2="barX(b)" :y1="y(8)" :y2="y(0)" stroke="currentColor" stroke-opacity="0.45" />
            <!-- A new time signature where the metre changes, after its bar line: stacked figures, as printed. -->
            <g v-for="m in changes" :key="'m' + m.beat" fill="currentColor" font-weight="700" font-size="17" text-anchor="middle" data-staff-metre>
                <text :x="barX(m.beat) + METRE / 2" :y="y(6) + 6">{{ m.timeSignature.split('/')[0] }}</text>
                <text :x="barX(m.beat) + METRE / 2" :y="y(2) + 6">{{ m.timeSignature.split('/')[1] }}</text>
            </g>
            <!-- A triplet's 3, in a bracket over its notes: over their stems too, so it's never on a note, a word or a name. -->
            <g v-for="(tr, i) in triplets" :key="'t' + i" fill="currentColor" stroke="currentColor" data-staff-triplet>
                <path v-if="tr.right > tr.left" :d="bracket(tr)" fill="none" stroke-width="1" stroke-opacity="0.8" />
                <text :x="(tr.left + tr.right) / 2" :y="tr.y + 4.5" font-size="14" font-weight="600" font-style="italic" text-anchor="middle" stroke="none">3</text>
            </g>
            <g v-for="(n, i) in layout.notes" :key="'n' + i" :fill="i === current ? color : 'currentColor'" :stroke="i === current ? color : 'currentColor'" :opacity="big && current >= 0 && i < current ? 0.5 : null" :class="editable ? 'cursor-pointer' : ''" :data-staff-note="i + offset" @pointerdown.stop="editable && $emit('pick', i)">
                <line v-for="p in n.ledgers" :key="p" :x1="x(n.beat) - 10" :x2="x(n.beat) + 10" :y1="y(p)" :y2="y(p)" stroke-width="1.2" />
                <text v-if="n.accidental" :x="x(n.beat) - 22" :y="y(n.position) + 5" font-size="17" stroke="none" :font-family="MUSIC_FONT">{{ GLYPH[n.accidental] }}</text>
                <ellipse :cx="x(n.beat)" :cy="y(n.position)" rx="6.2" ry="4.4" :transform="'rotate(-20 ' + x(n.beat) + ' ' + y(n.position) + ')'" :fill="n.hollow ? 'none' : undefined" stroke-width="1.6" />
                <line v-if="!n.stemless" :x1="stemX(n)" :x2="stemX(n)" :y1="y(n.position)" :y2="stemEnd(n)" stroke-width="1.3" />
                <path v-for="k in n.flags" :key="'f' + k" :d="flag(n, k)" fill="none" stroke-width="1.6" />
                <circle v-if="n.dotted" :cx="x(n.beat) + 11" :cy="y(n.position % 2 === 0 ? n.position + 1 : n.position)" r="1.8" stroke="none" />
                <g v-for="(h, j) in n.tied" :key="'h' + j" data-staff-tied>
                    <line v-for="p in n.ledgers" :key="p" :x1="x(h.beat) - 10" :x2="x(h.beat) + 10" :y1="y(p)" :y2="y(p)" stroke-width="1.2" />
                    <path :d="tie(n, j)" fill="none" stroke-width="1.2" />
                    <ellipse :cx="x(h.beat)" :cy="y(n.position)" rx="6.2" ry="4.4" :transform="'rotate(-20 ' + x(h.beat) + ' ' + y(n.position) + ')'" :fill="h.hollow ? 'none' : undefined" stroke-width="1.6" />
                    <line v-if="!h.stemless" :x1="stemX(n, h.beat)" :x2="stemX(n, h.beat)" :y1="y(n.position)" :y2="stemEnd(n)" stroke-width="1.3" />
                    <path v-for="k in h.flags" :key="'f' + k" :d="flag(n, k, h.beat)" fill="none" stroke-width="1.6" />
                    <circle v-if="h.dotted" :cx="x(h.beat) + 11" :cy="y(n.position % 2 === 0 ? n.position + 1 : n.position)" r="1.8" stroke="none" />
                </g>
                <text v-if="n.lyric" :x="x(n.beat)" :y="lyricY" font-size="13" :font-weight="big ? (i === current ? 700 : 600) : null" text-anchor="middle" stroke="none" translate="no">{{ n.lyric.replace('--', '-') }}</text>
                <text v-if="big && n.name" :x="x(n.beat)" :y="lyricY + (n.lyric ? 13 : 0)" font-size="8.5" font-weight="600" letter-spacing="0.3" fill-opacity="0.7" text-anchor="middle" stroke="none" translate="no" data-staff-name>{{ n.name }}</text>
            </g>
        </svg>`,
    computed: {
        start: (vm) => vm.layout.notes[0]?.beat ?? 0,
        changes: (vm) => vm.layout.changes ?? [],
        beats() {
            const last = this.layout.notes[this.layout.notes.length - 1];
            return last ? last.beat + last.length - this.start : 4;
        },
        width() {
            if (this.spaced) return staffRowWidth(this.layout.notes, this.signature.length) + this.changes.length * METRE;
            return LEFT + this.signature.length * 7 + (Math.max(4, this.beats) + (this.editable ? 2 : 0)) * BEAT + 12 + this.changes.length * METRE;
        },
        /** Each note's x from the row's start (by beat, or by the words when `spaced`). */
        spacing: (vm) => staffSpacing(vm.layout.notes, { spaced: vm.spaced }),
        /** The line's triplets with a note in this row: which of its heads each is over, and how high above the staff's top line its bracket has to be. */
        groups() {
            const heads = this.layout.notes.flatMap((n) => [n, ...(n.tied ?? [])].map(({ beat }) => ({ beat, up: (8 - n.position) * (GAP / 2) + (n.stem === 'up' ? -32 : -5) })));
            return (this.layout.triplets ?? []).map((tr) => {
                const over = heads.filter((h) => h.beat > tr.beat - 1e-3 && h.beat < tr.end - 1e-3);
                if (!over.length) return null;
                const [first, last] = [heads[0].beat, heads.at(-1).beat]; // a rest at the row's own ends isn't drawn, so nothing's over it
                return { from: Math.max(tr.beat, first), to: Math.min(tr.until, last), up: Math.min(0, ...over.map((h) => h.up)) - 10 };
            }).filter(Boolean);
        },
        /** The room above the staff: more when a bracket needs it. */
        top: (vm) => TOP + Math.max(0, ...vm.groups.map((g) => 11 - g.up - TOP)),
        /** Each bracket, a little wider than its heads, but never touching the next one's (by beat alone two are close). */
        triplets() {
            const all = this.groups.map((g) => ({ left: this.x(g.from), right: this.x(g.to), y: this.top + g.up }));
            const beside = (a, b) => (a && b ? Math.min(7, Math.max(0, (b.left - a.right) / 2 - 1.5)) : 7);
            return all.map((one, i) => ({ ...one, before: beside(all[i - 1], one), after: beside(one, all[i + 1]) }));
        },
        lowest: (vm) => Math.min(0, ...vm.layout.notes.map((n) => n.position)),
        height: (vm) => vm.top + 8 * (GAP / 2) + Math.max(0, -vm.lowest - 1) * (GAP / 2) + (vm.big ? 54 : 40),
        lyricY: (vm) => vm.y(Math.min(-3, vm.lowest - 3)) + 6,
        clefY: (vm) => (vm.layout.clef === 'bass' ? vm.y(6) + 14 : vm.y(2) + 14),
        signature() {
            const s = this.layout.signature;
            const at = s.type === 'sharp' ? SHARP_AT : FLAT_AT;
            const shift = this.layout.clef === 'bass' ? -2 : 0;
            return at.slice(0, s.count).map((p) => p + shift);
        },
        label() {
            return this.layout.notes.map((n) => n.name).join(', ');
        },
    },
    methods: {
        /** A press on the staff, not on a note: where it is, as a beat from the line's start and a staff position. */
        place(event) {
            if (!this.editable) return;
            const svg = this.$refs.svg;
            const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
            const beat = (at.x - LEFT - this.signature.length * 7 - 14) / BEAT + this.start;
            this.$emit('place', { beat: Math.max(this.start, beat), position: Math.round(8 - (at.y - this.top) / (GAP / 2)) });
        },
        x(beat) {
            const room = this.changes.filter((m) => m.beat <= beat + 1e-6).length * METRE; // each time signature written so far
            return LEFT + this.signature.length * 7 + this.along(beat) + 14 + room;
        },
        /** A beat's place along the row: each note where it's spaced, a beat between two notes in proportion (a bar line). */
        along(beat) {
            const notes = this.layout.notes;
            const { stops } = this.spacing;
            if (!this.spaced || !notes.length) return (beat - this.start) * BEAT;
            if (beat < notes[0].beat) return (beat - notes[0].beat) * BEAT;
            let i = stops.length - 1;
            while (i > 0 && stops[i].beat > beat + 1e-6) i--;
            if (i === stops.length - 1) return stops[i].x + (beat - stops[i].beat) * BEAT;
            const span = stops[i + 1].beat - stops[i].beat;
            return stops[i].x + (span > 0 ? ((beat - stops[i].beat) / span) * (stops[i + 1].x - stops[i].x) : 0);
        },
        /** A bar line's x: before the bar's first note, and before a time signature written there. */
        barX(beat) {
            const here = this.changes.some((m) => Math.abs(m.beat - beat) < 1e-6) ? METRE : 0;
            return this.x(beat) - BEAT / 4 - here;
        },
        y(position) {
            return this.top + (8 - position) * (GAP / 2);
        },
        stemX(n, beat = n.beat) {
            return this.x(beat) + (n.stem === 'up' ? 5.6 : -5.6);
        },
        stemEnd(n) {
            return this.y(n.position) + (n.stem === 'up' ? -32 : 32);
        },
        /** An eighth's (or sixteenth's second) flag, curling away from the stem's end. */
        flag(n, k, beat = n.beat) {
            const x = this.stemX(n, beat);
            const dir = n.stem === 'up' ? 1 : -1;
            const y = this.stemEnd(n) + dir * (k - 1) * 7;
            return `M ${x} ${y} q 8 ${dir * 6} 7 ${dir * 16}`;
        },
        /** The tie to a note's head `j` of `tied` from the one before it, on the side away from the stem. */
        tie(n, j) {
            const [x1, x2] = [this.x((n.tied[j - 1] ?? n).beat) + 4, this.x(n.tied[j].beat) - 4];
            const side = n.stem === 'up' ? 1 : -1;
            const y = this.y(n.position) + side * 7;
            return `M ${x1} ${y} Q ${(x1 + x2) / 2} ${y + side * 7} ${x2} ${y}`;
        },
        bracket({ left, right, y, before, after }) {
            const middle = (left + right) / 2;
            return `M ${left - before} ${y + 5} V ${y} H ${middle - 7} M ${middle + 7} ${y} H ${right + after} V ${y + 5}`;
        },
    },
};

/** The line as rows (`wrap`), or one row as it always was. */
export const StaffLine = {
    components: { StaffRow },
    props: {
        layout: { type: Object, required: true },
        current: { type: Number, default: -1 }, // index of the lit note
        color: { type: String, required: true },
        editable: Boolean, // the note editor's staff (StaffRow says what that means)
        wrap: Boolean, // Sing's: spaced by the words, and in rows when the screen is too narrow for the line
        big: Boolean, // Sing's Staff view (StaffRow's big)
    },
    emits: ['pick', 'place'],
    data: () => ({ room: 0 }),
    template: `
        <div ref="box" class="space-y-2" data-staff :data-rows="rows.length" :data-row-at="at">
            <StaffRow v-for="row in shown" :key="row.from" :layout="row.layout" :offset="row.from" :current="current - row.from" :color="color" :editable="editable" :spaced="wrap" :big="big" :fit="row.fit" @pick="(i) => $emit('pick', i + row.from)" @place="(at) => $emit('place', at)" />
        </div>`,
    computed: {
        signatureCount: (vm) => vm.layout.signature?.count ?? 0,
        /** The row with the lit note (the first before any is lit). */
        at() {
            if (this.current < 0) return 0;
            let at = 0;
            this.rows.forEach((row, r) => {
                if (row.from <= this.current) at = r;
            });
            return at;
        },
        /** That row and the next. */
        shown: (vm) => vm.rows.slice(vm.at, vm.at + 2),
        rows() {
            const notes = this.layout.notes;
            const starts = this.wrap ? staffRows(this.layout, this.signatureCount, this.room) : [0];
            if (starts.length === 1) return [{ from: 0, layout: this.layout, fit: null }];
            return starts.map((from, r) => {
                const to = starts[r + 1] ?? notes.length;
                const first = notes[from].beat;
                const next = to < notes.length ? notes[to].beat : Infinity;
                const sub = notes.slice(from, to);
                return {
                    from,
                    layout: { ...this.layout, notes: sub, bars: this.layout.bars.filter((b) => b > first + 1e-6 && b < next - 1e-6), changes: (this.layout.changes ?? []).filter((m) => m.beat >= first - 1e-6 && m.beat < next - 1e-6) },
                    fit: staffRowWidth(sub, this.signatureCount),
                };
            });
        },
    },
    mounted() {
        if (!this.wrap || typeof ResizeObserver === 'undefined') return;
        this.observer = new ResizeObserver(() => (this.room = this.$refs.box?.clientWidth ?? 0));
        this.observer.observe(this.$refs.box);
        this.room = this.$refs.box.clientWidth;
    },
    beforeUnmount() {
        this.observer?.disconnect();
    },
};

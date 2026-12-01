// A chord's diagram for Play along (docs/play-along-plan.md, item 3): one inline SVG drawn from a shape (js/chord-shapes.js
// shapeFor), strings upright and frets across as a chord chart has them, the nut at the top (or the first fret's number,
// "5fr", beside it), open and muted strings marked above, a dot a fretted string with its finger in it, and the barre as
// one bar. Left-handed mirrors the strings in the data (the low string on the right), never by a CSS transform, so the
// fret number and the fingers read the right way round.
//
// The chord strip (components/sing/chord-strip.js, ai-design) sizes it from CSS (the svg has a viewBox and no width or
// height), names the chord outside it, and restyles the parts by class in the game skin: .chord-box, .cb-nut, .cb-fret,
// .cb-string, .cb-dot, .cb-barre, .cb-open, .cb-muted, .cb-base, .cb-finger. Strokes and words are currentColor; the
// dots fill var(--chord-dot) and their fingers var(--chord-finger). Every dot and mark is a <rect rx> so CSS can square
// them into bulbs. Nothing moves per frame: it redraws only when its shape changes.

import { t, tk, formatList } from '../i18n.js';
import { nameKeyNote } from '../note-names.js';
import { INSTRUMENTS, drawnOrder, noteIn, parseChord } from '../chord-shapes.js';

// The drawing's grid, in viewBox units: a string every 10, a fret every 12, room above for o and x and beside for "5fr".
const SX = 10;
const FY = 12;
const LEFT = 21;
const RIGHT = 5;
const TOP = 12;
const DOT = 8;

const QUALITY_WORDS = {
    maj: tk('chords.quality.maj'),
    min: tk('chords.quality.min'),
    dim: tk('chords.quality.dim'),
    aug: tk('chords.quality.aug'),
    sus2: tk('chords.quality.sus2'),
    sus4: tk('chords.quality.sus4'),
    maj7: tk('chords.quality.maj7'),
    min7: tk('chords.quality.min7'),
    dom7: tk('chords.quality.dom7'),
    dim7: tk('chords.quality.dim7'),
    hdim7: tk('chords.quality.hdim7'),
    maj6: tk('chords.quality.maj6'),
    min6: tk('chords.quality.min6'),
    add9: tk('chords.quality.add9'),
};

/** A note said aloud, its sharp or flat in words, in the singer's note names: "F sharp", "Fa sostenido". */
export function spokenNote(letters) {
    const [, letter, accidental] = /^([A-G])([#b]?)$/.exec(letters);
    const note = nameKeyNote(letter);
    if (accidental === '#') return t('chords.sharp', { note });
    if (accidental === 'b') return t('chords.flat', { note });
    return note;
}

/** A chord said aloud: "G major", "D 7", "C major over E". */
export function spokenChord(chord, key = null) {
    const name = t('chords.spoken', { root: spokenNote(noteIn(chord.root, key)), quality: t(QUALITY_WORDS[chord.quality]) });
    const bass = chord.bass === null || chord.bass === undefined || chord.bass % 12 === chord.root % 12 ? null : spokenNote(noteIn(chord.bass, key));
    return bass ? t('chords.over', { chord: name, bass }) : name;
}

/** A string's name: "low E", "A", "high E" (the guitar's two E strings told apart), in the singer's note names. */
function stringName(instrument, i) {
    const strings = INSTRUMENTS[instrument].strings;
    const letters = strings[i].replace(/\d$/, '');
    const note = nameKeyNote(letters);
    const twin = strings.findIndex((s, j) => j !== i && s.replace(/\d$/, '') === letters);
    if (twin < 0 || instrument === 'ukulele') return note;
    return twin > i ? t('chords.box.low', { note }) : t('chords.box.high', { note });
}

/**
 * The diagram's words for a screen reader, string by string from the low one: "G major: 3rd fret on the low E string,
 * 2nd fret on the A string, open D, G and B strings, 3rd fret on the high E string". A barre first, then what's over it.
 */
export function shapeLabel(instrument, shape, chord, key = null) {
    const { frets, barre } = shape;
    if (shape.bassDropped) chord = { ...chord, bass: null }; // what's drawn is the plain chord
    const parts = [];
    if (barre) {
        const all = barre.from === 0 && barre.to === frets.length - 1;
        const under = Array.from({ length: barre.to - barre.from + 1 }, (_, k) => stringName(instrument, barre.from + k));
        parts.push(all ? t('chords.box.barreAll', { fret: barre.fret, count: frets.length }) : t('chords.box.barre', { fret: barre.fret, strings: formatList(under) }));
    }
    let i = 0;
    while (i < frets.length) {
        const f = frets[i];
        if (barre && f === barre.fret && i >= barre.from && i <= barre.to) {
            i++;
            continue;
        }
        if (f <= 0) {
            let j = i;
            while (j + 1 < frets.length && frets[j + 1] === f) j++;
            const names = Array.from({ length: j - i + 1 }, (_, k) => stringName(instrument, i + k));
            parts.push(t(f === 0 ? tk('chords.box.open') : tk('chords.box.muted'), { strings: formatList(names), count: names.length }));
            i = j + 1;
            continue;
        }
        parts.push(t('chords.box.fret', { fret: f, string: stringName(instrument, i) }));
        i++;
    }
    return t('chords.box.label', { name: spokenChord(chord, key), parts: parts.join(', ') });
}

/** The frets the diagram shows: four, or five when the shape reaches further. */
const shownFrets = (shape) => {
    const fretted = shape.frets.filter((f) => f > 0);
    const reach = fretted.length ? Math.max(...fretted) - shape.base + 1 : 1;
    return Math.max(4, Math.min(5, reach));
};

/** The drawing's parts, in viewBox units: what the template draws. Pure, so the tests read it. */
export function layout(shape, { leftHanded = false } = {}) {
    const n = shape.frets.length;
    const rows = shownFrets(shape);
    const order = drawnOrder(n, leftHanded);
    const x = (i) => LEFT + order.indexOf(i) * SX;
    const y = (fret) => TOP + (fret - shape.base + 0.5) * FY;
    const width = LEFT + (n - 1) * SX + RIGHT;
    const height = TOP + rows * FY + 4;
    const barre = shape.barre
        ? { x: Math.min(x(shape.barre.from), x(shape.barre.to)) - DOT / 2, y: y(shape.barre.fret) - DOT / 2, w: Math.abs(x(shape.barre.to) - x(shape.barre.from)) + DOT, finger: shape.barre.finger }
        : null;
    const dots = [];
    const marks = [];
    shape.frets.forEach((f, i) => {
        if (f < 0) marks.push({ kind: 'muted', x: x(i), string: i });
        else if (f === 0) marks.push({ kind: 'open', x: x(i), string: i });
        else if (!(shape.barre && f === shape.barre.fret && i >= shape.barre.from && i <= shape.barre.to)) dots.push({ x: x(i), y: y(f), finger: shape.fingers[i], string: i });
    });
    return {
        width,
        height,
        nut: shape.base === 1,
        base: shape.base,
        strings: order.map((i) => ({ x: x(i), string: i })),
        frets: Array.from({ length: rows + 1 }, (_, k) => TOP + k * FY),
        left: LEFT,
        right: LEFT + (n - 1) * SX,
        dots,
        marks,
        barre,
    };
}

export const ChordBox = {
    props: {
        shape: { type: Object, required: true }, // shapeFor()'s
        chord: { type: Object, default: null }, // { root, quality, bass }, for the spoken name; else the shape's own
        instrument: { type: String, default: 'guitar' },
        leftHanded: { type: Boolean, default: false },
        fingers: { type: Boolean, default: true },
        label: { type: String, default: '' },
        musicKey: { type: Object, default: null }, // the song's key, for spelling the spoken name
    },
    computed: {
        box() {
            return layout(this.shape, { leftHanded: this.leftHanded });
        },
        spoken() {
            if (this.label) return this.label;
            const chord = this.chord ?? this.shapeChord;
            return chord ? shapeLabel(this.instrument, this.shape, chord, this.musicKey) : '';
        },
        // A shape named "D/F#" without a chord given: the chord its name says.
        shapeChord() {
            try {
                const chord = parseChord(this.shape.name ?? '');
                return chord.quality ? chord : null;
            } catch {
                return null; // no name to read: no spoken name either, unless a label or chord is given
            }
        },
        baseWords() {
            return t('chords.box.base', { fret: this.box.base });
        },
    },
    methods: {
        mutedPath(x) {
            const r = DOT / 2 - 1;
            const cy = TOP - 6;
            return `M${x - r} ${cy - r}L${x + r} ${cy + r}M${x + r} ${cy - r}L${x - r} ${cy + r}`;
        },
    },
    template: `
        <svg class="chord-box" role="img" :aria-label="spoken" :viewBox="'0 0 ' + box.width + ' ' + box.height" :data-left-handed="leftHanded ? '' : null" focusable="false">
            <title>{{ spoken }}</title>
            <rect v-if="box.nut" class="cb-nut" :x="box.left - 1" :y="box.frets[0] - 2.5" :width="box.right - box.left + 2" height="3" rx="1" fill="currentColor"></rect>
            <text v-else class="cb-base" :x="box.left - ${DOT / 2 + 1.5}" :y="box.frets[0] + ${FY / 2} + 2.5" text-anchor="end" font-size="7" fill="currentColor">{{ baseWords }}</text>
            <line v-for="(y, k) in box.frets" :key="'f' + k" class="cb-fret" :x1="box.left" :x2="box.right" :y1="y" :y2="y" stroke="currentColor" stroke-width="0.8" :opacity="k === 0 && box.nut ? 0 : 0.6"></line>
            <line v-for="s in box.strings" :key="'s' + s.string" class="cb-string" :x1="s.x" :x2="s.x" :y1="box.frets[0]" :y2="box.frets[box.frets.length - 1]" stroke="currentColor" stroke-width="0.9"></line>
            <template v-for="m in box.marks" :key="'m' + m.string">
                <rect v-if="m.kind === 'open'" class="cb-open" :x="m.x - ${DOT / 2 - 1}" :y="${TOP - 6 - (DOT / 2 - 1)}" width="${DOT - 2}" height="${DOT - 2}" rx="${DOT / 2 - 1}" fill="none" stroke="currentColor" stroke-width="1"></rect>
                <path v-else class="cb-muted" :d="mutedPath(m.x)" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" fill="none"></path>
            </template>
            <g v-if="box.barre" class="cb-barre-group">
                <rect class="cb-barre" :x="box.barre.x" :y="box.barre.y" :width="box.barre.w" height="${DOT}" rx="${DOT / 2}" style="fill: var(--chord-dot, currentColor)"></rect>
                <text v-if="fingers" class="cb-finger" :x="box.barre.x + ${DOT / 2}" :y="box.barre.y + ${DOT / 2} + 2.2" text-anchor="middle" font-size="6.2" font-weight="700" style="fill: var(--chord-finger, var(--color-panel, #fff))">{{ box.barre.finger }}</text>
            </g>
            <g v-for="d in box.dots" :key="'d' + d.string">
                <rect class="cb-dot" :x="d.x - ${DOT / 2}" :y="d.y - ${DOT / 2}" width="${DOT}" height="${DOT}" rx="${DOT / 2}" style="fill: var(--chord-dot, currentColor)"></rect>
                <text v-if="fingers" class="cb-finger" :x="d.x" :y="d.y + 2.2" text-anchor="middle" font-size="6.2" font-weight="700" style="fill: var(--chord-finger, var(--color-panel, #fff))">{{ d.finger }}</text>
            </g>
        </svg>`,
};

// The painted look's small pieces (Hillel's learning screens, 2026-12-24; docs/design-rules.md, "The painted app"): the strip of
// painting a screen opens on, a title whose last words are in the deep red, a voice's lettered badge, the four voices as lanes on
// paper, and the paths. How they look is all in css/painted.css.

import { Icon } from './icon.js';
import { tk } from '../i18n.js';
import { templatePartName } from '../templates.js';

/** A strip of the valley behind a screen's top, its foot torn: `scene` morning (a first visit), golden, or night (what's done), with a few stars that twinkle; the evening's by dark. */
export const PaintedBand = {
    props: { scene: { type: String, required: true } },
    template: `<div class="pa-band" :data-scene="scene" aria-hidden="true"><template v-if="scene === 'night'"><i v-for="n in 6" :key="n"></i></template></div>`,
};

/**
 * A title with its last words in the deep red, on a line of their own. `end` is those words as the language has them (a
 * second string beside the title's); a title that doesn't end with them stays whole.
 */
export const RedEnd = {
    props: { title: { type: String, required: true }, end: { type: String, default: '' } },
    template: `<template v-if="head">{{ head }} <span class="pa-red pa-apart">{{ end }}</span></template><template v-else>{{ title }}</template>`,
    computed: {
        head: (vm) => (vm.end && vm.title.length > vm.end.length && vm.title.endsWith(vm.end) ? vm.title.slice(0, -vm.end.length).trimEnd() : ''),
    },
};

const VOICES = ['soprano', 'alto', 'tenor', 'bass'];

/** Which of the four voices a part's key names (soprano2 is a soprano), or null. */
export const voiceOf = (part) => VOICES.find((v) => String(part?.key ?? part).toLowerCase().startsWith(v)) ?? null;

/** A voice's letter in a disc of its color (S, A, T, B); a part that isn't one of the four takes its name's first letter. */
export const PartBadge = {
    props: { part: { type: String, required: true } },
    template: '<span class="pa-badge" :data-part-voice="voice" aria-hidden="true">{{ letter }}</span>',
    computed: {
        voice: (vm) => voiceOf(vm.part),
        letter: (vm) => [...templatePartName({ key: vm.part, name: vm.part })][0]?.toUpperCase() ?? '',
    },
};

// The welcome's four voices: the first line of our Amazing Grace, note for note ([start, length, pitch, word], beats from the start;
// tests/painted.test.js holds it to web/templates/amazing-grace.json). Kept here, so a first visit draws it with no request.
export const WELCOME = {
    soprano: [[0, 1, 62, 'A'], [1, 2, 67, 'maz'], [3, 0.5, 71, 'ing'], [3.5, 0.5, 67, ''], [4, 2, 71, 'grace,'], [6, 1, 69, 'how'], [7, 2, 67, 'sweet'], [9, 1, 64, 'the'], [10, 1, 62, 'sound'], [12, 1, 62, 'that'], [13, 1.5, 67, 'saved']],
    alto: [[1, 2, 59, 'maz'], [3, 1, 62, 'ing'], [4, 2, 67, 'grace,'], [6, 1, 66, 'how'], [7, 2, 64, 'sweet'], [9, 1, 60, 'the'], [10, 1, 59, 'sound'], [12, 1, 59, 'that'], [13, 1.5, 59, 'saved']],
    tenor: [[1, 2, 55, 'maz'], [3, 1, 55, 'ing'], [4, 2, 55, 'grace,'], [6, 1, 55, 'how'], [7, 2, 55, 'sweet'], [9, 1, 55, 'the'], [10, 1, 55, 'sound'], [12, 1, 55, 'that'], [13, 1.5, 55, 'saved']],
    bass: [[1, 3, 43, 'oo'], [4, 3, 43, ''], [7, 3, 48, ''], [10, 2, 43, ''], [13, 1.5, 43, 'oo']],
};
export const WELCOME_NOW = 7; // the beat it has got to
const WELCOME_LANES = Object.entries(WELCOME).map(([voice, notes]) => {
    const pitches = notes.map((n) => n[2]);
    const [low, high] = [Math.min(...pitches), Math.max(...pitches)];
    return { voice, notes: notes.map(([start, length, pitch, word]) => ({ word, state: voice !== 'alto' ? null : start < WELCOME_NOW ? 'sung' : start === WELCOME_NOW ? 'now' : null, style: { '--s': start, '--l': length, '--y': high > low ? (high - pitch) / Math.max(high - low, 7) : 0.5 } })) };
});
const PART_WORDS = { soprano: tk('parts.soprano'), alto: tk('parts.alto'), tenor: tk('parts.tenor'), bass: tk('parts.bass') };

/** The welcome's four lanes: yours (alto) outlined, the notes you've sung gold, the one you're on glowing at the playhead. */
export const VoiceLanes = {
    components: { PartBadge },
    setup: () => ({ PART_WORDS, WELCOME_LANES, WELCOME_NOW }),
    template: `
        <ul class="pa-lanes" aria-hidden="true" data-lead-lanes :style="{ '--now': WELCOME_NOW }">
            <li v-for="{ voice, notes } in WELCOME_LANES" :key="voice" class="pa-lane" :data-part-voice="voice" :data-you="voice === 'alto' ? '' : null">
                <span class="pa-lane-name"><PartBadge :part="voice" /><b>{{ t(PART_WORDS[voice]) }}</b><span v-if="voice === 'alto'" class="pa-tag">{{ t('home.lead.youTag') }}</span></span>
                <span class="pa-lane-notes" translate="no"><i v-for="(n, i) in notes" :key="i" :data-note="n.state" :style="n.style">{{ n.word }}</i></span>
            </li>
        </ul>`,
};

// A unit as a flight: the dotted path its lessons sit on, drawn once in a 560 by 118 box and stretched to the panel.
export const FLIGHT = 'M70 78 C 150 34, 230 34, 300 58 S 450 84, 520 46';
const CURVES = [[[70, 78], [150, 34], [230, 34], [300, 58]], [[300, 58], [370, 82], [450, 84], [520, 46]]];

/** Where lesson `i` of `n` sits on the flight's path, in hundredths of its box: { '--x', '--y' }, for its style. */
export function onFlight(i, n) {
    const x = 70 + (450 * i) / Math.max(1, n - 1);
    const curve = CURVES[x <= 300 ? 0 : 1];
    const at = (t, axis) => curve.reduce((sum, p, k) => sum + p[axis] * [1, 3, 3, 1][k] * t ** k * (1 - t) ** (3 - k), 0);
    let [low, high] = [0, 1]; // x only grows along the curve, so halving finds it
    for (let k = 0; k < 20; k++) [low, high] = at((low + high) / 2, 0) < x ? [(low + high) / 2, high] : [low, (low + high) / 2];
    return { '--x': `${((x / 560) * 100).toFixed(2)}%`, '--y': `${((at(low, 1) / 118) * 100).toFixed(2)}%` };
}

const TOPS = [84, 50, 80, 44, 76, 48, 70];

/** The other units' own flight: how high each of `n` rings hangs, and the dotted path through them, 100 wide a ring. */
export function unitTrail(n) {
    const tops = Array.from({ length: n }, (_, i) => TOPS[i % TOPS.length]);
    let [path, x, y] = ['M-10 112', -10, 112];
    for (const [i, top] of tops.entries()) {
        const next = i * 100 + 50;
        const middle = (x + next) / 2;
        path += ` C ${middle} ${y}, ${middle} ${top}, ${next} ${top}`;
        [x, y] = [next, top];
    }
    return { tops, path };
}

const DAY_LETTERS = [tk('course.day.mon'), tk('course.day.tue'), tk('course.day.wed'), tk('course.day.thu'), tk('course.day.fri'), tk('course.day.sat'), tk('course.day.sun')];

/** This week's days (js/course.js weekDays): a gold coin for each one sung, a violet ring round today, dashed while still to come. */
export const WeekCoins = {
    components: { Icon },
    props: { days: { type: Array, required: true } },
    setup: () => ({ DAY_LETTERS }),
    template: `
        <ol class="pa-week grid grid-cols-7 gap-1 sm:gap-2">
            <li v-for="(d, i) in days" :key="d.day" class="flex flex-col items-center gap-1.5">
                <span class="grid size-8 place-items-center rounded-full border border-line sm:size-9" :data-node="d.done ? 'done' : d.today ? 'now' : d.future ? 'next' : 'locked'" :data-today="d.today ? '' : null" aria-hidden="true"><Icon v-if="d.done" name="check" :size="14" /></span>
                <span class="text-[11px] font-semibold" :class="d.today ? 'text-cream' : 'text-muted'">{{ t(DAY_LETTERS[i]) }}</span>
            </li>
        </ol>`,
};

/** The parts that may suit, each a chip in its voice's color with its letter. `parts` are their words' keys ('parts.alto'). */
export const PartChips = {
    components: { PartBadge },
    props: { parts: { type: Array, required: true } },
    template: '<span v-for="key in parts" :key="key" class="pa-part-chip" :data-part-voice="key.slice(6)" data-ui="chip"><PartBadge :part="key.slice(6)" />{{ t(key) }}</span>',
};

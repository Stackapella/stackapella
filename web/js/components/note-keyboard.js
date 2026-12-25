// The keyboard round your comfortable note (ux-spec 5.8): the easy range tinted, the note a gem. Drawn by the lesson's
// note result (components/results.js) and the voice card (components/voice-card.js); its own module so the voice card
// doesn't bring the lesson's results with it, which load after lesson 1 shows (components/lazy-lesson.js).

import { midiName } from '../dsp.js';
import { t } from '../i18n.js';
import { keyboard } from '../results.js';

export const NoteKeyboard = {
    props: { home: { type: Number, required: true }, range: { type: Object, required: true } },
    template: `
        <figure class="w-full" :aria-label="t('results.keyboard', { note: midiName(home), low: midiName(range.low), high: midiName(range.high) })" role="img">
            <div class="relative flex h-28 w-full gap-[3px] md:h-32" aria-hidden="true">
                <span v-for="key in keys.whites" :key="key.midi" class="flex flex-1 items-end justify-center rounded-b-lg pb-2 text-[11px] font-bold"
                    :class="key.isNote ? 'gem gem-bar rounded-t-sm' : key.inRange ? 'key-range' : 'key-white'" :style="key.isNote ? { '--gem-ink': 'var(--color-accent-ink)' } : null" translate="no">{{ key.name }}</span>
                <span v-for="key in keys.blacks" :key="key.midi" class="absolute top-0 h-[60%] -translate-x-1/2 rounded-b-md"
                    :class="key.isNote ? 'gem gem-bar z-[1]' : key.inRange ? 'key-black-range' : 'key-black'" :style="{ left: ((key.after + 1) / keys.whites.length) * 100 + '%', width: (60 / keys.whites.length) + '%' }"></span>
            </div>
            <figcaption class="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted">
                <span class="flex items-center gap-2"><span class="key-range size-3 rounded-sm"></span>{{ range.guess ? t('results.legend.likely') : t('results.legend.easy') }}</span>
                <span class="flex items-center gap-2"><span class="size-3 rounded-sm bg-accent"></span>{{ t('results.legend.note') }}</span>
            </figcaption>
        </figure>`,
    setup: () => ({ midiName }),
    computed: {
        keys: (vm) => keyboard(vm.home, vm.range),
    },
};

const BLACK = new Set([1, 3, 6, 8, 10]);

/**
 * A strip of keys round one note, that key lit (lesson 1, Hillel's design 2, 2026-12-15): on the card as an example (no
 * name: nobody has sung yet), and with the note found, its name in a pill over its key. Drawn only: the words say it.
 */
export const KeyStrip = {
    props: { note: { type: Number, required: true }, label: { type: String, default: '' } },
    template: `
        <svg :viewBox="'-1 ' + (label ? -21 : 0) + ' ' + (whites.length * 20 + 2) + ' ' + (label ? (middleX === null ? 101 : 113) : 80)" class="w-full" aria-hidden="true" data-key-strip>
            <path v-for="(w, i) in whites" :key="'w' + w" :d="'M' + i * 20 + ' .5h20v74a4 4 0 0 1-4 4h-12a4 4 0 0 1-4-4z'" data-key="white" :data-lit="w === note ? '' : null" />
            <path v-for="b in blacks" :key="'b' + b.pitch" :d="'M' + b.x + ' 0h12v46a2.5 2.5 0 0 1-2.5 2.5h-7a2.5 2.5 0 0 1-2.5-2.5z'" data-key="black" :data-lit="b.pitch === note ? '' : null" />
            <g v-if="label" data-key-name><rect :x="litX - 13" y="-20.5" width="26" height="16.5" rx="8.25" /><text :x="litX" y="-8.8" text-anchor="middle" font-size="9.5" font-weight="800">{{ label }}</text></g>
            <!-- Middle C named under its key, the one landmark (Hillel's learning screens, 2026-12-24). -->
            <text v-if="label && middleX !== null" :x="middleX" y="89.5" text-anchor="middle" font-size="9" font-weight="600" data-key-middle>{{ t('capture.keys.middleCLabel') }}</text>
        </svg>`,
    computed: {
        /** About an octave and a half of white keys, the note's in the middle. */
        whites: (vm) => Array.from({ length: 30 }, (_, i) => vm.note - 13 + i).filter((p) => !BLACK.has(((p % 12) + 12) % 12)).slice(0, 15),
        blacks: (vm) => vm.whites.flatMap((w, i) => (BLACK.has((w + 1) % 12) && i < vm.whites.length - 1 ? [{ pitch: w + 1, x: i * 20 + 14 }] : [])),
        /** Middle C's place, where it's on these keys and isn't the note itself (whose name is over it). */
        middleX: (vm) => (vm.whites.includes(60) && vm.note !== 60 ? vm.whites.indexOf(60) * 20 + 10 : null),
        litX: (vm) => {
            const i = vm.whites.indexOf(vm.note);
            if (i >= 0) return i * 20 + 10;
            return (vm.blacks.find((b) => b.pitch === vm.note)?.x ?? 0) + 6;
        },
    },
};

/** Where a note sits, in words: "a B-flat, just over an octave below middle C" (lesson 1's note found, beside the keys). */
export function keysLine(note) {
    const away = Math.round(note) - 60;
    if (away === 0) return t('capture.keys.middleC');
    const size = Math.abs(away);
    const band = size <= 4 ? 1 : size <= 8 ? 2 : size <= 11 ? 3 : size === 12 ? 4 : size <= 16 ? 5 : size <= 20 ? 6 : size <= 23 ? 7 : 8;
    const name = t('capture.keys.name', { pc: ((Math.round(note) % 12) + 12) % 12 });
    return t('capture.keys.line', { name, where: away < 0 ? t('capture.keys.below', { band }) : t('capture.keys.above', { band }) });
}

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
        <svg :viewBox="'0 ' + (label ? -34 : 0) + ' ' + whites.length * 20 + ' ' + (label ? 134 : 100)" class="w-full" aria-hidden="true" data-key-strip>
            <rect v-for="(w, i) in whites" :key="'w' + w" :x="i * 20 + 1" y="0" width="18" height="100" rx="2" :fill="w === note ? 'var(--color-accent)' : 'var(--color-cream)'" :opacity="w === note ? 1 : 0.9" :data-lit="w === note ? '' : null" />
            <rect v-for="b in blacks" :key="'b' + b.pitch" :x="b.x" y="0" width="12" height="60" rx="2" :fill="b.pitch === note ? 'var(--color-accent)' : 'var(--color-ink)'" :data-lit="b.pitch === note ? '' : null" />
            <g v-if="label"><rect :x="litX - 22" y="-32" width="44" height="24" rx="12" fill="var(--color-accent)" /><text :x="litX" y="-15" text-anchor="middle" fill="var(--color-ink)" font-size="13" font-weight="700">{{ label }}</text></g>
        </svg>`,
    computed: {
        /** About an octave and a half of white keys, the note's in the middle. */
        whites: (vm) => Array.from({ length: 30 }, (_, i) => vm.note - 13 + i).filter((p) => !BLACK.has(((p % 12) + 12) % 12)).slice(0, 15),
        blacks: (vm) => vm.whites.flatMap((w, i) => (BLACK.has((w + 1) % 12) && i < vm.whites.length - 1 ? [{ pitch: w + 1, x: i * 20 + 14 }] : [])),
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

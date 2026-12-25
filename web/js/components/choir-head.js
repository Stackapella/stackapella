// The AI choir's way through (Hillel's "Choir Onboarding", 2026-12-08, screens 2a to 6a; docs/design-rules.md "The AI choir,
// step by step"): back, three bars for its three steps (your note, sing, your choir) and which one this is. The same head on
// the take (components/sing/choir-take.js), its review (choir-review.js), the wait and the finished choir (choir-result.js).

import { PART_COLORS } from '../theme.js';
import { formatNumber, t } from '../i18n.js';
import { Icon } from './icon.js';

export const CHOIR_STEPS = 3;

const VOICES = ['soprano', 'alto', 'tenor', 'bass'];

/** A choir part's colour: the four voices always in theirs, another by its place. */
export const choirColor = (key, i = 0) => PART_COLORS[(VOICES.includes(key) ? VOICES.indexOf(key) : i) % PART_COLORS.length];

export const ChoirHead = {
    components: { Icon },
    props: {
        step: { type: Number, required: true }, // 1 to 3
        done: Boolean, // all three behind them
    },
    emits: ['back'],
    setup: () => ({ CHOIR_STEPS }),
    computed: {
        of: (vm) => (vm.done ? t('ownChoir.steps.done') : t('ownChoir.steps.of', { n: formatNumber(vm.step), total: formatNumber(CHOIR_STEPS) })),
    },
    methods: {
        bar(i) {
            if (this.done || i === this.step) return 'bg-cream';
            return i < this.step ? 'bg-subtle' : 'bg-raised';
        },
    },
    template: `
        <div class="flex items-center gap-3.5" data-choir-head :data-choir-head-step="done ? 'done' : step">
            <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full bg-raised text-cream transition hover:bg-line" data-header-btn data-pa-back :aria-label="t('common.back')" @click="$emit('back')"><Icon name="back" :size="20" /><span class="hidden">{{ t('common.back') }}</span></button>
            <span class="grid flex-1 grid-cols-3 gap-1.5" aria-hidden="true"><span v-for="i in CHOIR_STEPS" :key="i" class="h-1 rounded-sm" :class="bar(i)" :data-bar="done || i < step ? 'done' : i === step ? 'now' : 'ahead'"></span></span>
            <p class="flex shrink-0 items-center gap-2 text-sm text-subtle tabular-nums" data-choir-of><span v-if="done" class="pa-coin" aria-hidden="true"><Icon name="check" :size="9" /></span>{{ of }}</p>
        </div>`,
};

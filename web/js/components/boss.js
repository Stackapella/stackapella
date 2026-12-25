// A unit's review (docs/boss-round-plan.md, a "boss" in the code and the data): its intro and its end, an honest score with
// no bar and no fanfare. Its line to pass is js/boss.js's.

import { formatNumber, t } from '../i18n.js';
import { BOSS_PASS } from '../boss.js';

/** Before the round: what it is, the line to beat, your best, and the way in (or Not now). */
export const BossIntro = {
    props: {
        unit: { type: Number, required: true }, // 1-based
        unitTitle: { type: String, required: true },
        title: { type: String, required: true },
        best: { type: Number, default: null },
        beaten: { type: Boolean, default: false },
        ready: { type: Boolean, default: true }, // its songs' notes are in
    },
    emits: ['start', 'later'],
    setup: () => ({ t, formatNumber, BOSS_PASS }),
    template: `
        <section class="flex flex-col gap-5" data-boss-intro data-unit-review aria-labelledby="boss-title">
            <p class="text-sm font-semibold text-accent-strong" translate="no">{{ unitTitle }}</p>
            <h1 id="boss-title" ref="heading" tabindex="-1" class="text-3xl font-bold tracking-tight text-cream outline-none">{{ t('boss.review.title') }}</h1>
            <p class="text-lg text-cream" translate="no">{{ title }}</p>
            <p class="max-w-prose text-muted">{{ t('boss.review.lineSerious', { percent: formatNumber(BOSS_PASS) }) }}</p>
            <p v-if="best !== null" class="text-sm text-muted" data-boss-best>{{ beaten ? t('boss.review.bestPassed', { percent: formatNumber(best) }) : t('boss.best', { percent: formatNumber(best) }) }}</p>
            <div class="flex flex-wrap gap-3 max-sm:flex-col">
                <button type="button" class="btn-primary" :disabled="!ready" data-boss-start @click="$emit('start')">{{ ready ? t('boss.review.start') : t('course.loading') }}</button>
                <button type="button" class="btn-secondary" data-boss-later @click="$emit('later')">{{ t('game.versus.notNow') }}</button>
            </div>
        </section>`,
    methods: {
        focus() {
            this.$refs.heading?.focus({ preventScroll: true });
        },
    },
};

/** The round's end: passed, not yet, or not counted (a step not heard or skipped). */
export const BossEnd = {
    props: {
        done: { type: Object, required: true }, // { counted, percent, beaten, first, newBest, gained, skipped }
        title: { type: String, required: true },
    },
    emits: ['again', 'back'],
    setup: () => ({ t, formatNumber }),
    template: `
        <section class="flex flex-col items-center gap-5 text-center" data-boss-end data-unit-review :data-beaten="done.beaten ? '' : null" aria-labelledby="boss-end-title">
            <h1 id="boss-end-title" ref="heading" tabindex="-1" class="text-3xl font-bold tracking-tight text-cream outline-none">{{ !done.counted ? t('boss.notCounted.title') : done.beaten ? t('boss.review.passed', { percent: formatNumber(done.percent) }) : t('boss.review.notYet', { percent: formatNumber(done.percent) }) }}</h1>
            <p class="max-w-prose text-muted" data-boss-line>{{ line }}</p>
            <div class="flex flex-wrap justify-center gap-3 max-sm:w-full max-sm:flex-col">
                <button type="button" class="btn-primary" data-boss-again-or-back @click="$emit(done.beaten ? 'back' : 'again')">{{ done.beaten ? t('boss.backToMap') : t('boss.tryAgain') }}</button>
                <button type="button" class="btn-secondary" data-boss-other @click="$emit(done.beaten ? 'again' : 'back')">{{ done.beaten ? t('boss.playAgain') : t('course.backToCourse') }}</button>
            </div>
        </section>`,
    computed: {
        /** The honest line under it: what happened, and what beats it. */
        line() {
            const d = this.done;
            if (!d.counted) return d.skipped ? t('boss.notCounted.skipped') : t('boss.notCounted.unheard');
            if (d.beaten) return t('boss.review.passedLine');
            const values = { percent: formatNumber(d.percent), pass: formatNumber(BOSS_PASS) };
            return t('boss.review.under', values);
        },
    },
    methods: {
        focus() {
            this.$refs.heading?.focus({ preventScroll: true });
        },
    },
};

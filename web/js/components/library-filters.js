// The song library's filters, over Home's Browse all (js/library-filter.js sorts and filters): a title search and
// the categories as one row of chips with their counts (in season first), side by side at one height from a tablet up,
// stacked on a phone (Hillel, 2026-12-06). The chips scroll sideways when they run out of room, faded where more are
// (docs/design-rules.md: chips fit one row or scroll with a fade, never one alone on a second line). Light on purpose: no new screen, nothing that isn't the library's own list.

import { t, tk } from '../i18n.js';
import { MORE } from '../library-filter.js';
import { Icon } from './icon.js';

export const GROUP_WORDS = {
    christmas: tk('home.songs.group.christmas'),
    'jewish-songs': tk('home.songs.group.jewish'),
    rounds: tk('home.songs.group.rounds'),
    spirituals: tk('home.songs.group.spirituals'),
    hymns: tk('home.songs.group.hymns'),
    'sea-shanties': tk('home.songs.group.shanties'),
    'folk-songs': tk('home.songs.group.folk'),
    classical: tk('home.songs.group.classical'),
    'barbershop-songs': tk('home.songs.group.barbershop'),
    [MORE]: tk('home.songs.group.more'),
};

export const LibraryFilters = {
    components: { Icon },
    // `groups`: groupCounts(); `total`: every song; `filters`: { group, query } (v-model).
    props: { groups: { type: Array, required: true }, total: { type: Number, required: true }, filters: { type: Object, required: true } },
    emits: ['update:filters'],
    setup: () => ({ GROUP_WORDS }),
    data: () => ({ fade: { left: false, right: false } }),
    template: `
        <div class="mb-4 flex flex-col gap-3 md:flex-row" data-library-filters>
            <label class="relative md:w-76 md:shrink-0">
                <span class="sr-only">{{ t('home.songs.filter.searchLabel') }}</span>
                <Icon name="search" :size="18" class="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted" />
                <input type="search" class="input ps-11 md:h-10 md:min-h-10 md:py-0" :value="filters.query" :placeholder="t('home.songs.filter.search', { count: total })" autocomplete="off" enterkeyhint="search" data-library-search @input="set({ query: $event.target.value })" />
            </label>
            <div ref="row" class="-mx-4 flex min-w-0 scroll-px-10 gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-1 md:px-0 [mask-image:linear-gradient(90deg,transparent,#000_var(--fade-left),#000_calc(100%-var(--fade-right)),transparent)]" :style="{ '--fade-left': fade.left ? '2.5rem' : '0px', '--fade-right': fade.right ? '2.5rem' : '0px' }" role="group" :aria-label="t('home.songs.filter.groups')" data-library-groups @scroll.passive="measure">
                <button type="button" class="filter-chip shrink-0 md:min-h-10" :aria-pressed="!filters.group" data-library-group="" @click="set({ group: null })">{{ t('home.songs.filter.all') }}<span class="tabular-nums opacity-70">{{ total }}</span></button>
                <button v-for="g in groups" :key="g.key" type="button" class="filter-chip shrink-0 md:min-h-10" :aria-pressed="filters.group === g.key" :data-library-group="g.key" :data-season="g.season ? '' : null" @click="set({ group: filters.group === g.key ? null : g.key })">{{ t(GROUP_WORDS[g.key] ?? GROUP_WORDS.more) }}<span class="tabular-nums opacity-70">{{ g.count }}</span></button>
            </div>
        </div>`,
    mounted() {
        this.observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.measure()) : null;
        this.observer?.observe(this.$refs.row);
        this.measure();
    },
    updated() {
        this.measure();
    },
    watch: {
        /** The chosen chip in sight: on a phone the row scrolls, and the one that's on may be past its edge. */
        'filters.group'() {
            this.$nextTick(() => this.$refs.row?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
        },
    },
    beforeUnmount() {
        this.observer?.disconnect();
    },
    methods: {
        /** Which ends have chips out of sight, so only those fade (the last chip is never faded once reached). */
        measure() {
            const row = this.$refs.row;
            if (!row) return;
            const over = row.scrollWidth - row.clientWidth;
            // From the left edge either way round: right to left, scrollLeft runs from 0 down to -over.
            const at = row.scrollLeft + (getComputedStyle(row).direction === 'rtl' ? over : 0);
            const [left, right] = [at > 1, at < over - 1];
            if (left !== this.fade.left || right !== this.fade.right) this.fade = { left, right };
        },
        set(change) {
            this.$emit('update:filters', { ...this.filters, ...change });
        },
    },
};

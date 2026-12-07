// Your first song's four bars (docs/first-song-plan.md, task 6; the coordinator's pick for Hillel, 2026-12-07: bars):
// Stackapella's own mark, four bars on one left edge at the mark's lengths and in its colours, one a part. A bar is
// filled once that part is yours, dashed while it waits; the next one says when. All four filled, the whole mark is you.
// Nothing looks locked: no day numbers, only Tomorrow (or Next) on the next one.

import { t, tk } from '../i18n.js';

/** The first song's parts as the mark stacks them, high to low, each with its place in the order they're sung. */
export const FIRST_SONG = [
    { key: 'high', turn: 4, name: tk('yourSong.part.high') },
    { key: 'tune', turn: 2, name: tk('yourSong.part.tune') },
    { key: 'held', turn: 1, name: tk('yourSong.part.held') },
    { key: 'low', turn: 3, name: tk('yourSong.part.low') },
];

/** The part to sing next, given the keys sung (any order), or null once they're all yours. */
export const nextSongPart = (sung) => [...FIRST_SONG].sort((a, b) => a.turn - b.turn).find((part) => !sung.includes(part.key))?.key ?? null;

/** Each bar's state: 'you' (sung), 'next' (the one to sing next) or 'later'. Pure. */
export function barStates(sung) {
    const next = nextSongPart(sung);
    return FIRST_SONG.map((part, i) => ({ ...part, bar: i + 1, state: sung.includes(part.key) ? 'you' : part.key === next ? 'next' : 'later' }));
}

const SOON = { tomorrow: tk('yourSong.tomorrow'), next: tk('yourSong.next') };
const STATE_WORDS = { next: tk('yourSong.state.next'), later: tk('yourSong.state.later') };

export const SongBars = {
    props: {
        sung: { type: Array, required: true }, // the keys of the parts that are yours
        song: { type: String, required: true }, // its title
        soon: { type: String, default: 'tomorrow' }, // what the next bar says: 'tomorrow', 'next', or '' for nothing
        mine: Boolean, // only yours, full width (the wall)
        fresh: { type: String, default: null }, // the part sung just now: its bar grows in from the left, once
        sounding: { type: Array, default: null }, // while it plays, the keys heard now: your other bars dim
    },
    setup: () => ({ SOON, STATE_WORDS }),
    template: `
        <ul data-song-bars :data-mine="mine ? '' : null" :aria-label="t('yourSong.barsLabel', { song })">
            <li v-for="bar in bars" :key="bar.key" :data-bar="bar.bar" :data-state="bar.state" :data-fresh="bar.key === fresh ? '' : null" :data-quiet="sounding && bar.state === 'you' && !sounding.includes(bar.key) ? '' : null">
                <span data-bar-name>{{ t(bar.name) }}</span>
                <span v-if="bar.state === 'you'" data-bar-you>{{ t('yourSong.you') }}</span>
                <template v-else><span v-if="bar.state === 'next' && SOON[soon]" data-bar-soon>{{ t(SOON[soon]) }}</span><span v-else class="sr-only">, {{ t(STATE_WORDS[bar.state]) }}</span></template>
            </li>
        </ul>`,
    computed: {
        bars() {
            const bars = barStates(this.sung);
            return this.mine ? bars.filter((bar) => bar.state === 'you') : bars;
        },
    },
    methods: { t },
};

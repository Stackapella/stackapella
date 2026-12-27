// The song of the day on Fly the Song's start card (js/flight-today.js): one line for somebody who has flown before, with the song's own small watercolor, its name and why it's theirs. A tap makes it the song.

import { Icon } from './icon.js';
import { flownTitle } from '../flight-songs.js';
import { paintingOf } from '../song-painting.js';

export const FlightToday = {
    props: { song: { type: Object, required: true }, why: { type: String, required: true }, low: Boolean, busy: Boolean },
    emits: ['pick'],
    components: { Icon },
    data: () => ({ painting: undefined }), // undefined: on its way, and its place is kept; null: it has none, it didn't load, or data's spared, and the line is its words
    setup: () => ({ flownTitle }),
    async created() {
        const spared = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType ?? '');
        this.painting = spared ? null : await paintingOf(this.song.id);
    },
    computed: {
        said() {
            return { step: this.t('kite.today.step'), land: this.t('kite.today.land'), easy: this.t('kite.today.easy'), again: this.t('kite.today.again') }[this.why];
        },
    },
    template: `
        <button type="button" class="fly-chip pointer-events-auto min-w-0" :style="{ gap: '10px', padding: painting !== null ? '5px 12px 5px 6px' : '5px 14px 5px 20px', maxWidth: 'min(100%, 25rem)' }" :disabled="busy" :aria-busy="busy" data-kite-today @click="$emit('pick', song.id)">
            <span v-if="painting !== null" class="fly-thumb" :style="{ width: low ? '46px' : '52px', height: low ? '34px' : '40px', borderRadius: '17px' }" aria-hidden="true" :title="painting?.credit ?? null"><img v-if="painting" :src="painting.src(480)" alt="" width="480" height="360" decoding="async" :style="{ objectPosition: painting.focus }" @error="painting = null" /></span>
            <span class="min-w-0" :class="{ 'flex flex-wrap items-baseline gap-x-2': low }">
                <span class="block truncate" data-kite-today-song>{{ t('kite.today.song', { song: flownTitle(song) }) }}</span>
                <span class="fly-of block truncate" style="font-size: 0.875rem;" data-kite-today-why>{{ said }}</span>
            </span>
            <Icon name="chevron" :size="17" class="shrink-0" style="rotate: -90deg;" />
        </button>`,
};

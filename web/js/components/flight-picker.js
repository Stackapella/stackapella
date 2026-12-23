// Fly the Song's song picker (docs/kite-game-plan.md, "Any song, and the picker"): the list to choose a song from, opened by the
// song's name on the start and by the end card, on the game's paper card in both skins (its shapes and weights are inline, so
// game mode's skin never squares them). The songs are js/flight-songs.js's: the open ones, never one withheld where the singer
// is. `dress` is the view's look.

import { Icon } from './icon.js';
import { searchSongs } from '../flight-songs.js';
import { locale } from '../i18n.js';
import { boldParts } from '../mic-help.js';
import { songTitle } from '../song-titles.js';

/** The list of songs, with a search: a tap picks one (`busy` while its notes come), Escape or Close goes back. */
export const FlightPicker = {
    props: { songs: { type: Array, required: true }, current: { type: String, default: null }, busy: { type: String, default: null }, failed: Boolean, more: { type: String, default: null }, dress: { type: Object, required: true } },
    emits: ['pick', 'close', 'more'], // more: to a free account, by `more`, its address
    components: { Icon },
    data: () => ({ query: '' }),
    setup: () => ({ boldParts, songTitle }),
    computed: {
        found() {
            return searchSongs(this.songs, this.query, locale.lang);
        },
    },
    mounted() {
        this.$refs.heading.focus(); // the heading, not the search: a phone's keyboard would cover the list
    },
    template: `
        <div class="absolute inset-0 flex items-center justify-center px-4" style="padding-top: 72px; padding-bottom: max(16px, env(safe-area-inset-bottom));" @keydown.esc.stop="$emit('close')">
            <div class="flex w-full max-w-sm flex-col p-5" style="max-height: 100%;" :style="dress.card" role="dialog" aria-labelledby="flight-picker-title" data-flight-picker>
                <div class="flex items-center justify-between gap-3">
                    <h2 id="flight-picker-title" ref="heading" tabindex="-1" class="outline-none" :style="dress.heading">{{ t('kite.songs.title') }}</h2>
                    <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full" :aria-label="t('common.close')" data-flight-close @click="$emit('close')"><Icon name="close" :size="20" /></button>
                </div>
                <input v-model="query" type="search" class="mt-3 w-full px-4 text-base" style="min-height: 48px; border-radius: 14px; background: rgba(255, 255, 255, 0.6);" :style="{ border: '1.5px solid ' + dress.line, color: dress.card.color, fontFamily: dress.font }" :placeholder="t('kite.songs.search')" :aria-label="t('kite.songs.search')" autocomplete="off" data-flight-search />
                <p v-if="failed" class="mt-3 text-sm font-semibold" role="alert" data-flight-failed>{{ t('kite.songs.failed') }}</p>
                <p v-if="!found.length" class="mt-4 text-sm" role="status" data-flight-none>{{ t('kite.songs.none') }}</p>
                <ul v-else class="mt-3 min-h-0 flex-1 overflow-y-auto" :aria-busy="!!busy" data-flight-list>
                    <li v-for="song in found" :key="song.id">
                        <button type="button" class="flex w-full items-center justify-between gap-3 rounded-lg px-3 text-start text-base" style="min-height: 48px;" :style="{ fontFamily: dress.font, fontWeight: song.id === current ? 700 : 500, opacity: busy && busy !== song.id ? 0.5 : 1 }" :aria-current="song.id === current ? 'true' : null" :disabled="!!busy" :data-flight-pick="song.id" @click="$emit('pick', song.id)">
                            <span class="min-w-0" translate="no">{{ songTitle(song) }}</span>
                            <span v-if="busy === song.id" class="shrink-0 text-sm">{{ t('kite.songs.opening') }}</span>
                            <Icon v-else-if="song.id === current" name="check" :size="18" />
                        </button>
                    </li>
                </ul>
                <p v-if="more" class="mt-2 px-3 pt-3 text-sm" :style="{ fontFamily: dress.font, borderTop: '1px solid rgba(59, 44, 42, 0.18)' }" data-flight-more><template v-for="(part, i) in boldParts(t('kite.songs.more'))" :key="i"><a v-if="part.bold" :href="more" class="font-semibold underline" style="padding-block: 12px;" @click.prevent="$emit('more', more)">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></p>
            </div>
        </div>`,
};

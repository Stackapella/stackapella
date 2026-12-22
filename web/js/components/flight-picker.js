// Fly the Song's song picker (docs/kite-game-plan.md, "Any song, and the picker"): on the start card, the song to fly and
// its part (FlightSong), and the list to choose another from (FlightPicker), on the game's paper card in both skins (its shapes and
// weights are inline, so game mode's skin never squares them). The
// songs are js/flight-songs.js's: the open ones, never one withheld where the singer is. `dress` is the view's look.

import { Icon } from './icon.js';
import { searchSongs } from '../flight-songs.js';
import { locale } from '../i18n.js';
import { songTitle } from '../song-titles.js';
import { templatePartName } from '../templates.js';

const CARD_COLOR = '#f7f0e1'; // the card's paper, as a chosen chip's words

/** The start card's song and part: the song opens the list, a part is a tap. */
export const FlightSong = {
    props: { title: { type: String, required: true }, parts: { type: Array, required: true }, part: { type: String, default: null }, busy: Boolean, dress: { type: Object, required: true } },
    emits: ['choose', 'part'],
    setup: () => ({ templatePartName, CARD_COLOR }),
    template: `
        <div class="mt-4" data-flight-song>
            <button type="button" class="flex w-full items-center justify-between gap-3 px-4 text-start" style="min-height: 48px; border-radius: 14px;" :style="{ border: '1.5px solid ' + dress.line, fontFamily: dress.font }" aria-haspopup="dialog" :disabled="busy" data-flight-choose @click="$emit('choose')">
                <span class="min-w-0 truncate text-base font-semibold" translate="no" data-flight-title>{{ title }}</span>
                <span class="shrink-0 text-sm font-semibold underline">{{ t('kite.songs.change') }}</span>
            </button>
            <div v-if="parts.length > 1" class="mt-2 flex flex-wrap justify-center gap-2" role="radiogroup" :aria-label="t('kite.songs.part')" data-flight-parts>
                <button v-for="p in parts" :key="p.key" type="button" role="radio" :aria-checked="part === p.key" class="px-3 text-sm font-semibold" style="min-height: 44px; border-radius: 999px;" :disabled="busy"
                    :style="{ fontFamily: dress.font, border: '1.5px solid ' + dress.line, background: part === p.key ? dress.card.color : 'transparent', color: part === p.key ? CARD_COLOR : dress.card.color }" :data-flight-part="p.key" @click="$emit('part', p.key)">{{ p.tune ? t('kite.songs.tune') : templatePartName(p) }}</button>
            </div>
        </div>`,
};

/** The list of songs, with a search: a tap picks one (`busy` while its notes come), Escape or Close goes back. */
export const FlightPicker = {
    props: { songs: { type: Array, required: true }, current: { type: String, default: null }, busy: { type: String, default: null }, failed: Boolean, dress: { type: Object, required: true } },
    emits: ['pick', 'close'],
    components: { Icon },
    data: () => ({ query: '' }),
    setup: () => ({ songTitle }),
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
                    <h2 id="flight-picker-title" ref="heading" tabindex="-1" class="text-xl font-bold outline-none" :style="{ fontFamily: dress.font, fontWeight: 700, letterSpacing: '-0.01em', textTransform: 'none', textShadow: 'none' }">{{ t('kite.songs.title') }}</h2>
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
            </div>
        </div>`,
};

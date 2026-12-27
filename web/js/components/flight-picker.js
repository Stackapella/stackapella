// Fly the Song's song picker (docs/kite-game-plan.md, "Any song, and the picker"), as Hillel drew it (2026-12-24): four to start with, each with its own
// picture, how much there is to fly and the singer's own best; then all the songs, with a search, on the same sheet. Opened by Change song on the start and
// by Another song on the end card. The songs are js/flight-songs.js's: the open ones, never one withheld where the singer is.

import { FlightSheet } from './flight-look.js';
import { Icon } from './icon.js';
import { flownTitle, searchSongs } from '../flight-songs.js';
import { locale } from '../i18n.js';
import { boldParts } from '../mic-advice.js';

/** The list of songs, with a search: a tap picks one (`busy` while its notes come), Escape, Close or a tap outside goes back. `facts`: by song id, `{ said, best }`. */
export const FlightPicker = {
    props: { songs: { type: Array, required: true }, four: { type: Array, default: () => [] }, facts: { type: Object, default: () => ({}) }, current: { type: String, default: null }, busy: { type: String, default: null }, failed: Boolean, more: { type: String, default: null } },
    emits: ['pick', 'close', 'more'], // more: to a free account, by `more`, its address
    components: { FlightSheet, Icon },
    data() {
        return { query: '', all: this.four.length < 2, unpainted: {} };
    },
    // credit: who a song's watercolor was painted from, where the license asks for it to be said
    setup: () => ({ boldParts, flownTitle, credit: (id) => window.stackapellaPaper?.paintingOf?.(id)?.credit ?? null }),
    computed: {
        found() {
            return searchSongs(this.songs, this.query, locale.lang);
        },
    },
    methods: {
        /** The song's own watercolor (js/fly-song-painting.js), the picture its page has; null without one, when it didn't load, or where data's spared. */
        painted(id) {
            const slow = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType ?? '');
            return this.unpainted[id] || slow ? null : (window.stackapellaPaper?.paintingOf?.(id) ?? null);
        },
        /** Else the land it's flown through, at the moment of its flight that tells it apart (tool/fly_paper.py four). */
        land(id) {
            return this.painted(id) ? null : { backgroundImage: `url('/icons/fly/songs/${id}.webp')` };
        },
        async showAll() {
            this.all = true;
            await this.$nextTick();
            this.$refs.heading.focus(); // the heading, not the search: a phone's keyboard would cover the list
        },
    },
    template: `
        <FlightSheet :label="'flight-picker-title'" about="flight-picker-why" :width="660" class="fly-songs" @close="$emit('close')" data-flight-picker>
            <div class="fly-songs-head">
                <div class="min-w-0">
                    <h2 id="flight-picker-title" ref="heading" tabindex="-1" class="fly-title outline-none" data-focus>{{ t('kite.songs.title') }}</h2>
                    <p id="flight-picker-why" class="fly-small">{{ t('kite.songs.why') }}</p>
                </div>
                <button type="button" class="fly-round is-soft" :aria-label="t('common.close')" data-flight-close @click="$emit('close')"><Icon name="close" :size="20" /></button>
            </div>
            <p v-if="failed" class="fly-text" style="font-weight: 600;" role="alert" data-flight-failed>{{ t('kite.songs.failed') }}</p>
            <template v-if="!all">
                <ul class="fly-four" :aria-busy="!!busy" data-flight-four>
                    <li v-for="song in four" :key="song.id">
                        <button type="button" class="fly-pic" :class="{ 'is-on': song.id === current, 'is-away': busy && busy !== song.id }" :aria-current="song.id === current ? 'true' : null" :disabled="!!busy" :data-flight-pick="song.id" @click="$emit('pick', song.id)">
                            <span class="fly-pic-land" :style="land(song.id)" aria-hidden="true"><img v-if="painted(song.id)" :src="painted(song.id).src(480)" alt="" width="480" height="360" loading="lazy" decoding="async" :style="{ objectPosition: painted(song.id).focus }" data-flight-painted @error="unpainted[song.id] = true" /></span>
                            <span v-if="song.id === current" class="fly-tag"><Icon name="check" :size="14" />{{ t('kite.songs.selected') }}</span>
                            <span class="fly-pic-words">
                                <span class="fly-pic-name" translate="no">{{ flownTitle(song) }}</span>
                                <span v-if="busy === song.id" class="fly-of">{{ t('kite.songs.opening') }}</span>
                                <template v-else>
                                    <span class="fly-of" data-flight-rings>{{ facts[song.id]?.said ?? '\\u00a0' }}</span>
                                    <span v-if="facts[song.id]?.best" class="fly-pic-best" data-flight-best><Icon name="starFilled" :size="15" class="shrink-0" style="color: #b97a14;" />{{ t('kite.fact.bestRings', facts[song.id].best) }}</span>
                                    <span v-else class="fly-of" data-flight-new>{{ t('kite.songs.new') }}</span>
                                </template>
                            </span>
                        </button>
                    </li>
                </ul>
                <button type="button" class="fly-btn is-line is-small fly-all" data-flight-all @click="showAll">{{ t('kite.songs.all', { count: songs.length }) }}<Icon name="chevron" :size="17" class="shrink-0" style="rotate: -90deg;" /></button>
            </template>
            <template v-else>
                <input v-model="query" type="search" class="fly-find" :placeholder="t('kite.songs.search')" :aria-label="t('kite.songs.search')" autocomplete="off" data-flight-search />
                <p v-if="!found.length" class="fly-text" role="status" data-flight-none>{{ t('kite.songs.none') }}</p>
                <ul v-else class="fly-list" :aria-busy="!!busy" data-flight-list>
                    <li v-for="song in found" :key="song.id">
                        <button type="button" class="fly-row" :class="{ 'is-on': song.id === current, 'is-away': busy && busy !== song.id }" :aria-current="song.id === current ? 'true' : null" :disabled="!!busy" :data-flight-pick="song.id" @click="$emit('pick', song.id)">
                            <span class="min-w-0" translate="no">{{ flownTitle(song) }}<small v-if="credit(song.id)" class="fly-of block" lang="en" data-flight-credit>{{ credit(song.id) }}</small></span>
                            <span v-if="busy === song.id" class="fly-of shrink-0">{{ t('kite.songs.opening') }}</span>
                            <Icon v-else-if="song.id === current" name="check" :size="18" class="shrink-0" />
                        </button>
                    </li>
                </ul>
                <p v-if="more" class="fly-small" data-flight-more><template v-for="(part, i) in boldParts(t('kite.songs.more'))" :key="i"><a v-if="part.bold" :href="more" style="padding-block: 12px;" @click.prevent="$emit('more', more)">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></p>
            </template>
        </FlightSheet>`,
};

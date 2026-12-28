// Share for a flight of Fly the Song (docs/design-rules.md, "Share and Plus, from a flight"; Hillel's own design, 2026-12-24): one torn sheet of the game's
// paper, the link and the ways to send it at one side, and past a tear line at the other what friends will see, or the one video a flight has. One under
// the other on a phone. What they do is the share sheet's (share.js), which this is the look of.

import { t, tk } from '../i18n.js';
import { Icon } from './icon.js';

/** What friends will see, before there's a link: the flight's picture and, as its page has them, its title, who sang it and how it went. Side by side on a phone, one over the other beside the form. */
export const FlightCard = {
    props: { seen: { type: String, default: null }, title: { type: String, required: true }, name: { type: String, required: true }, badge: Boolean, facts: { type: String, required: true }, choir: Boolean },
    data: () => ({ lost: null }),
    methods: { t },
    template: `
        <section class="fly-side is-first flex flex-col gap-2.5 outline-none" aria-labelledby="flight-seen" tabindex="-1" data-autofocus data-share-card>
            <h3 id="flight-seen" class="text-cream" style="font: 600 0.9375rem/1.3 var(--fly-ui);">{{ t('kite.share.friendsSee') }}</h3>
            <div class="flex flex-1 overflow-hidden rounded-xl md:flex-col" style="background: var(--fly-page); box-shadow: 0 0 0 1px var(--fly-edge);">
                <div class="relative w-[31%] shrink-0 md:max-h-60 md:min-h-42 md:w-full md:grow-[9]" style="background: linear-gradient(#1b2a6b, #3f6fb0 60%, #22315e);" aria-hidden="true" data-share-seen>
                    <img v-if="seen && lost !== seen" :src="seen" alt="" class="absolute inset-0 h-full w-full" style="object-fit: cover; object-position: 58% 59%;" @error="lost = seen" />
                </div>
                <div class="min-w-0 flex-1 space-y-[3px] px-3.5 py-2.5 text-cream md:flex-[1_0_auto] md:px-4 md:pt-3 md:pb-4">
                    <p style="font: 800 min(1.4375rem, 6vw)/1.15 var(--fly-head); overflow-wrap: anywhere;" translate="no" data-share-card-title>{{ title }}</p>
                    <p class="flex flex-wrap items-center gap-x-2 gap-y-1" style="overflow-wrap: anywhere;" data-share-card-who>{{ t('kite.share.sungBy', { name }) }}<span v-if="badge" class="fly-plus is-by" data-share-card-plus>{{ t('home.plus') }}</span></p>
                    <p class="fly-small">{{ facts }}</p>
                    <p v-if="choir" class="fly-small">{{ t('kite.choir.with') }}</p>
                </div>
            </div>
        </section>`,
};

/** What a link does, in three short lines, before it's made. */
export const FlightTerms = {
    components: { Icon },
    data: () => ({ LINES: [['link', tk('kite.share.anyone')], ['unlisted', tk('kite.share.unlisted')], ['stopped', tk('kite.share.anyTime')]] }),
    methods: { t },
    template: `
        <ul class="fly-points" data-share-terms>
            <li v-for="[icon, words] in LINES" :key="icon"><Icon :name="icon" :size="18" class="shrink-0" />{{ t(words) }}</li>
        </ul>`,
};

/** The link being made: the step it's at, in words, and the steps as rings on the flight's own line, green once done. `at` counts from 0. */
export const FlightMaking = {
    props: { words: { type: String, required: true }, at: { type: Number, required: true }, of: { type: Number, required: true } },
    template: `
        <div class="flex flex-col items-start justify-center gap-5 py-6" data-share-making>
            <p class="text-cream" style="font: 800 min(1.5rem, 6.5vw)/1.15 var(--fly-head); text-wrap: balance;" role="status">{{ words }}</p>
            <svg :viewBox="'0 0 ' + (of * 44) + ' 36'" :width="of * 44" height="36" fill="none" aria-hidden="true">
                <path :d="'M2 18H' + (of * 44 - 2)" stroke="#8e2414" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="1 7" />
                <circle v-for="n in of" :key="n" :cx="n * 44 - 22" cy="18" r="11" stroke-width="4" :stroke="n - 1 < at ? '#1f5e3a' : n - 1 === at ? '#5a3ec8' : 'rgb(58 43 40 / 0.3)'" fill="#fefaf2" />
            </svg>
        </div>`,
};

// The window opens with the name focused, and a browser puts a focused field's caret where it was, the name's end, after the
// focus event: a long one showed only its end on a phone ("winkle, Little Star"). So it's at the start before that, whenever
// the field comes (the window can be up before the account is known). After v-model on the field, which writes the name first.
// A link's field too, or one opened while the page isn't in focus, so with no focus event, shows its address's end.
// And again when the name (`v-from-its-start="name"`) becomes an earlier link's a moment later, unless they're in the field by then.
export const fromItsStart = {
    mounted: (field) => field.setSelectionRange(0, 0),
    updated: (field, { value, oldValue }) => value !== oldValue && field !== document.activeElement && field.setSelectionRange(0, 0),
};

/** A link's whole address chosen on focus, from its end back to its start: a field shows the end of a selection that's moving, and it's the site's name that should be seen. */
export const chosenFromItsStart = ({ target }) => target.setSelectionRange(0, target.value.length, 'backward');

/** The link with its own Copy inside the field, which says so once it's copied, and what the link does, with the way to stop it. */
export const FlightLink = {
    directives: { fromItsStart },
    components: { Icon },
    // sheet: the phone's own share sheet is there, and comes first
    props: { url: { type: String, required: true }, copied: Boolean, along: Boolean, off: Boolean, sheet: Boolean },
    emits: ['copy', 'send', 'stop'],
    methods: { t, chosenFromItsStart },
    template: `
        <button v-if="sheet" type="button" class="fly-btn w-full" :disabled="off" data-share-sheet @click="$emit('send')"><Icon name="share" :size="20" class="shrink-0" />{{ t('kite.share.sendLink') }}</button>
        <div class="flex items-center gap-3 rounded-full border-[1.5px] p-1.5 ps-5" style="background: var(--fly-page); border-color: #8a776c;">
            <input v-from-its-start="url" :value="url.replace(/^https?:\\/\\//, '')" readonly class="min-w-0 flex-1 border-0 bg-transparent font-semibold text-cream outline-none" style="font-size: 16px; text-overflow: ellipsis; mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent);" :aria-label="t('share.link')" @focus="chosenFromItsStart" data-share-address />
            <button type="button" class="fly-btn is-copy shrink-0" :class="{ 'is-done': copied, 'is-line': sheet && !copied }" data-share-copy @click="$emit('copy')"><Icon :name="copied ? 'check' : 'copy'" :size="17" class="shrink-0" />{{ copied ? t('kite.share.copied') : t('share.copy') }}</button>
        </div>
        <p class="sr-only" role="status">{{ copied ? t('share.copied') : '' }}</p>
        <div class="flex flex-wrap items-center justify-between gap-x-2 text-[0.9375rem] text-cream" style="border-block: var(--fly-tear);">
            <p class="flex min-w-0 flex-[1_1_9rem] items-center gap-2 py-1.5 leading-[1.35]"><Icon name="globe" :size="16" class="shrink-0" /><span :data-sing-along="along ? 'on' : null">{{ along ? t('kite.share.listenAlong') : t('kite.share.listen') }}</span></p>
            <button type="button" class="fly-link is-gone" :disabled="off" data-share-stop @click="$emit('stop')">{{ t('share.stop') }}</button>
        </div>`,
};

/** The ways to send it, in words: as many as this device has. */
export const FlightSend = {
    props: { sms: { type: String, required: true }, mail: { type: String, required: true }, x: { type: String, required: true }, bluesky: { type: String, required: true }, canShare: Boolean },
    emits: ['more'],
    data: () => ({ BLUESKY: 'Bluesky' }), // i18n-ignore: the name
    methods: { t },
    template: `
        <div class="flex flex-col gap-2" role="group" aria-labelledby="flight-send" data-share-send>
            <h3 id="flight-send" class="text-cream" style="font: 600 0.9375rem/1.3 var(--fly-ui);">{{ t('kite.share.sendWith') }}</h3>
            <div class="fly-sends">
                <a :href="sms" class="fly-send">{{ t('share.message') }}</a>
                <a :href="mail" class="fly-send">{{ t('share.email') }}</a>
                <a :href="x" target="_blank" rel="noopener noreferrer" class="fly-send">{{ t('share.postX') }}</a>
                <a :href="bluesky" target="_blank" rel="noopener noreferrer" class="fly-send" :aria-label="t('share.postBluesky')" translate="no">{{ BLUESKY }}</a>
                <button v-if="canShare" type="button" class="fly-send" :aria-label="t('kite.share.moreWays')" data-share-more @click="$emit('more')">{{ t('kite.share.more') }}</button>
            </div>
        </div>`,
};

/** A picture of the flight, tall as a video is, its words in it as they'll be in the video. Only a picture: the button beside it says what it does, and a tap here does the same. `small`: on Plus's sheet, where it does nothing. `film`: with a play mark, where it stands for a video. */
export const FlightStill = {
    components: { Icon },
    props: { seen: { type: String, default: null }, small: Boolean, film: { type: Boolean, default: true } },
    data: () => ({ lost: null }), // lost: a picture that didn't come
    template: `
        <div class="relative shrink-0 overflow-hidden rounded-[10px]" :class="{ 'cursor-pointer': !small }" :style="{ width: small ? '78px' : '108px', height: small ? '141px' : '196px', background: 'linear-gradient(#1b2a6b, #3f6fb0 60%, #22315e)' }" aria-hidden="true" data-share-seen>
            <img v-if="seen && lost !== seen" :src="seen" alt="" class="block h-full w-full" style="object-fit: cover;" @error="lost = seen" />
            <span v-if="film" class="absolute grid place-items-center rounded-full" :style="{ left: '50%', top: '25%', width: small ? '26px' : '36px', height: small ? '26px' : '36px', transform: 'translate(-50%, -50%)', background: 'rgb(248 241 227 / 0.92)', color: '#3a2b28' }"><Icon name="play" :size="small ? 13 : 18" /></span>
        </div>`,
};

/** A guest's: their own flight, what a link of it is, and the account it takes. `film`: whether this browser can make its video, which takes none. */
export const FlightGuest = {
    components: { FlightStill },
    props: { seen: { type: String, default: null }, film: Boolean },
    emits: ['make', 'film'],
    methods: { t },
    template: `
        <section class="flex flex-col gap-5" :aria-label="t('kite.share.guest')" data-share-guest>
            <div class="flex items-center gap-[18px]">
                <FlightStill :seen="seen" @click="$emit('make')" />
                <p class="min-w-0 flex-1 text-[1.0625rem] leading-[1.4] text-cream">{{ t('kite.share.guestWhat') }}</p>
            </div>
            <!-- Under both, at the sheet's whole width: beside the picture there isn't room for its words on a phone. -->
            <a href="/signin?mode=signup&for=share" class="fly-btn" data-share-signup @click.prevent="$emit('make')">{{ t('share.makeAccount') }}</a>
            <button v-if="film" type="button" class="fly-btn is-line -mt-2" data-share-just-video @click="$emit('film')">{{ t('kite.share.justVideo') }}</button>
        </section>`,
};

/**
 * A flight's video: its picture, what it is, and the button; `access`, whether it's theirs to make ('owned'), their free one or Plus's ('locked').
 * While one is made, or once it is, that's in the slot instead. `alone`: the sheet is only this, and its title says what it is.
 * `short`: how long the short one is, in words, where it's offered: the last line and the landing, which makes itself (`percent` of it so far) and is in the slot `ready` once it's there.
 * The whole song stands under it, as a quiet line, and asks for itself with `whole`.
 */
export const FlightFilm = {
    components: { FlightStill },
    props: { seen: { type: String, default: null }, time: { type: String, required: true }, access: { type: String, required: true }, busy: Boolean, alone: Boolean, short: { type: String, default: null }, percent: { type: Number, default: 0 }, ready: Boolean },
    emits: ['make', 'whole'],
    methods: { t },
    template: `
        <section class="flex flex-col gap-4" :class="{ 'fly-side': !alone }" :aria-label="t('share.video.title')" data-share-film>
            <slot v-if="busy" />
            <template v-else-if="short">
                <div data-short-video tabindex="-1" style="outline: none;">
                    <slot v-if="ready" name="ready" />
                    <div v-else class="flex flex-col gap-4">
                        <div class="flex gap-4">
                            <FlightStill :seen="seen" :film="access === 'locked'" @click="access === 'locked' && $emit('make')" />
                            <div class="flex min-w-0 flex-1 flex-col items-start gap-2" :class="{ 'justify-center': alone }">
                                <span v-if="access === 'free'" class="fly-plus is-tag" data-film-free>{{ t('kite.video.first') }}</span>
                                <h3 v-if="!alone" class="text-cream" style="font: 800 min(1.6875rem, 7vw)/1.1 var(--fly-head); text-wrap: balance;">{{ t('share.video.title') }}</h3>
                                <p class="text-[0.9375rem] leading-[1.4] text-cream">{{ t('kite.video.lastLine', { time: short }) }}</p>
                                <template v-if="access !== 'locked'">
                                    <p class="fly-small">{{ t('kite.video.gettingReady') }}</p>
                                    <div class="fly-done w-full" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="percent" :aria-label="t('kite.video.gettingReady')" data-short-making><div :style="{ width: percent + '%' }"></div></div>
                                </template>
                            </div>
                        </div>
                        <button v-if="access === 'locked'" type="button" class="fly-btn is-make" :class="{ 'is-line': !alone }" data-save-video @click="$emit('make')">{{ t('share.video.make') }}<span class="fly-plus is-by">{{ t('home.plus') }}</span></button>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-x-2" style="border-top: var(--fly-tear);" data-whole-song>
                    <button type="button" class="fly-link" data-save-whole @click="$emit('whole')">{{ t('kite.video.wholeSong') }}</button>
                    <span class="fly-small">{{ t('kite.video.takesShort', { time }) }}</span>
                </div>
            </template>
            <template v-else>
                <div class="flex gap-4">
                    <FlightStill :seen="seen" @click="$emit('make')" />
                    <div class="flex min-w-0 flex-1 flex-col items-start gap-2" :class="{ 'justify-center': alone }">
                        <span v-if="access === 'free'" class="fly-plus is-tag" data-film-free>{{ t('kite.video.first') }}</span>
                        <h3 v-if="!alone" class="text-cream" style="font: 800 min(1.6875rem, 7vw)/1.1 var(--fly-head); text-wrap: balance;">{{ t('share.video.title') }}</h3>
                        <p class="text-[0.9375rem] leading-[1.4] text-cream">{{ t('kite.video.whole') }}</p>
                        <p class="fly-small">{{ t('kite.video.takes', { time }) }}</p>
                    </div>
                </div>
                <button type="button" class="fly-btn is-make" :class="{ 'is-line': !alone }" data-save-video @click="$emit('make')">{{ t('share.video.make') }}<span v-if="access === 'locked'" class="fly-plus is-by">{{ t('home.plus') }}</span></button>
            </template>
        </section>`,
};

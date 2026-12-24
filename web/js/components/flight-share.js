// Share for a flight of Fly the Song (docs/design-rules.md, "Share, for a flight"; Hillel's own design, 2026-12-23): one torn sheet of the game's paper,
// the link and the ways to send it at one side, and on a darker sheet at the other a picture of the flight and the one video it has. One under the
// other on a phone. What they do is the share sheet's (share.js), which this is the look of.

import { HEAD, SONG } from '../flight-paper.js';
import { t } from '../i18n.js';
import { Icon } from './icon.js';

const SAND = '#ecdfc8';
const HAIR = 'inset 0 0 0 1.5px rgb(59 44 42 / 0.45)';

/** What friends will see, before there's a link: the flight's picture and, as its page has them, its title, who sang it and how it went. Side by side on a phone, one over the other beside the form. */
export const FlightCard = {
    props: { seen: { type: String, default: null }, title: { type: String, required: true }, name: { type: String, required: true }, badge: Boolean, facts: { type: String, required: true }, choir: Boolean },
    data: () => ({ SAND, HEAD, lost: null }),
    methods: { t },
    template: `
        <section class="flex flex-col gap-2 rounded-2xl p-3 outline-none md:gap-3 md:p-4" :style="{ background: SAND }" aria-labelledby="flight-seen" tabindex="-1" data-autofocus data-share-card>
            <h3 id="flight-seen" class="text-muted" style="font: 600 15px/1.3 var(--font-sans);">{{ t('kite.share.friendsSee') }}</h3>
            <div class="flex flex-1 overflow-hidden md:flex-col" style="border-radius: 14px; background: #fffbf3;">
                <div class="relative w-[31%] shrink-0 md:min-h-44 md:w-full md:flex-1" style="background: linear-gradient(#1b2a6b, #3f6fb0 60%, #22315e);" aria-hidden="true" data-share-seen>
                    <img v-if="seen && lost !== seen" :src="seen" alt="" class="absolute inset-0 h-full w-full" style="object-fit: cover; object-position: 58% 59%;" @error="lost = seen" />
                </div>
                <div class="min-w-0 flex-1 space-y-1 px-3.5 py-2.5 md:space-y-1.5 text-cream md:flex-none md:px-4 md:pb-4">
                    <p :style="{ font: '800 min(1.4rem, 6vw)/1.12 ' + HEAD, overflowWrap: 'anywhere' }" translate="no" data-share-card-title>{{ title }}</p>
                    <p class="flex flex-wrap items-center gap-x-2 gap-y-1" style="overflow-wrap: anywhere;" data-share-card-who>{{ t('kite.share.sungBy', { name }) }}<span v-if="badge" class="rounded-full px-2.5 text-sm font-bold" style="background: #5b3cc4; color: #fffbf3; line-height: 1.6;" data-share-card-plus>{{ t('home.plus') }}</span></p>
                    <p class="text-sm text-muted">{{ facts }}</p>
                    <p v-if="choir" class="text-sm text-muted">{{ t('kite.choir.with') }}</p>
                </div>
            </div>
        </section>`,
};

/** The link being made: the step it's at, in words, and the steps as rings on the flight's own line, gold once done. `at` counts from 0. */
export const FlightMaking = {
    props: { words: { type: String, required: true }, at: { type: Number, required: true }, of: { type: Number, required: true } },
    data: () => ({ HEAD }),
    template: `
        <div class="flex flex-col items-start justify-center gap-5 py-6" data-share-making>
            <p class="text-cream" :style="{ font: '800 min(1.5rem, 6.5vw)/1.15 ' + HEAD, textWrap: 'balance' }" role="status">{{ words }}</p>
            <svg :viewBox="'0 0 ' + (of * 44) + ' 36'" :width="of * 44" height="36" fill="none" aria-hidden="true">
                <path :d="'M2 18H' + (of * 44 - 2)" stroke="#b4472e" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="1 7" />
                <circle v-for="n in of" :key="n" :cx="n * 44 - 22" cy="18" r="11" stroke-width="4" :stroke="n - 1 < at ? '#d99a2b' : n - 1 === at ? '#5b3cc4' : 'rgb(59 44 42 / 0.3)'" fill="#f8f1e2" />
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

/** The link with its own Copy inside the field, and the ways to send it. */
export const FlightLink = {
    directives: { fromItsStart },
    components: { Icon },
    props: { url: { type: String, required: true }, sms: { type: String, required: true }, mail: { type: String, required: true }, x: { type: String, required: true }, bluesky: { type: String, required: true }, canShare: Boolean },
    emits: ['copy', 'more'],
    data: () => ({ HAIR }),
    methods: { t, chosenFromItsStart },
    template: `
        <div class="flex items-center rounded-full p-1.5 ps-5" :style="{ background: '#fffaf0', boxShadow: HAIR }">
            <input v-from-its-start="url" :value="url.replace(/^https?:\\/\\//, '')" readonly class="min-w-0 flex-1 border-0 bg-transparent text-cream outline-none" style="font-size: 16px; text-overflow: ellipsis; margin-inline-end: 6px; mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent);" :aria-label="t('share.link')" @focus="chosenFromItsStart" data-share-address />
            <button type="button" class="btn-primary shrink-0" data-share-copy @click="$emit('copy')">{{ t('share.copy') }}</button>
        </div>
        <div class="grid grid-cols-2 gap-2.5">
            <a :href="sms" class="btn-secondary gap-2 px-2"><Icon name="message" :size="19" class="shrink-0" />{{ t('share.message') }}</a>
            <a :href="mail" class="btn-secondary gap-2 px-2"><Icon name="mail" :size="19" class="shrink-0" />{{ t('share.email') }}</a>
            <a :href="x" target="_blank" rel="noopener noreferrer" class="btn-secondary px-2">{{ t('share.postX') }}</a>
            <a :href="bluesky" target="_blank" rel="noopener noreferrer" class="btn-secondary px-2">{{ t('share.postBluesky') }}</a>
        </div>
        <button v-if="canShare" type="button" class="-my-2 self-start font-semibold text-cream underline underline-offset-4" style="min-height: 44px;" data-share-more @click="$emit('more')">{{ t('kite.share.moreWays') }}</button>`,
};

/** A picture of the flight, tall as a video is, its first words under it. Only a picture: the button beside it says what it does, and a tap here does the same. */
const FlightStill = {
    components: { Icon },
    props: { seen: { type: String, default: null }, line: { type: String, default: '' } },
    data: () => ({ SONG, lost: null }), // lost: a picture that didn't come
    template: `
        <div class="relative shrink-0 cursor-pointer overflow-hidden" style="width: 44%; max-width: 236px; aspect-ratio: 9 / 16; border-radius: 12px; background: linear-gradient(#1b2a6b, #3f6fb0 60%, #22315e);" aria-hidden="true" data-share-seen>
            <img v-if="seen && lost !== seen" :src="seen" alt="" class="block h-full w-full" style="object-fit: cover;" @error="lost = seen" />
            <span class="absolute grid place-items-center rounded-full" style="left: 50%; top: 25%; width: 52px; height: 52px; margin: -26px; background: rgb(248 241 226 / 0.92); color: #3b2c2a;"><Icon name="play" :size="24" /></span>
            <span v-if="line" class="absolute text-center" :style="{ inset: 'auto 6px 6px', padding: '6px 4px', borderRadius: '8px', background: '#17224f', color: '#fffaf0', font: '700 min(1.1rem, 3.4vw)/1.2 ' + SONG, textWrap: 'balance' }" translate="no">{{ line }}</span>
        </div>`,
};

/** A guest's: their own flight, what a link of it is, and the account it takes. `film`: whether this browser can make its video too. */
export const FlightGuest = {
    components: { FlightStill },
    props: { seen: { type: String, default: null }, line: { type: String, default: '' }, film: Boolean },
    emits: ['make'],
    data: () => ({ HEAD }),
    methods: { t },
    template: `
        <section class="space-y-4" aria-labelledby="flight-guest" data-share-guest>
            <div class="flex items-center gap-4">
                <FlightStill :seen="seen" :line="line" @click="$emit('make')" />
                <div class="min-w-0 flex-1 space-y-3">
                    <h3 id="flight-guest" class="text-cream" :style="{ font: '800 min(1.5rem, 6vw)/1.1 ' + HEAD, textWrap: 'balance' }">{{ t('kite.share.guest') }}</h3>
                    <p class="text-cream">{{ t('kite.share.guestWhat') }}</p>
                    <p v-if="film" class="text-sm text-muted" data-share-guest-film>{{ t('kite.share.guestFilm') }}</p>
                </div>
            </div>
            <!-- Under both, at the sheet's whole width: beside the picture there isn't room for its words on a phone. -->
            <a href="/signin?mode=signup&for=share" class="btn-primary w-full px-3" data-share-signup @click.prevent="$emit('make')">{{ t('share.makeAccount') }}</a>
        </section>`,
};

/** The one video a flight has: its picture, what it is, and the button; `access`, whether it's theirs to make ('owned'), their free one or Plus's ('locked'). While one is made, or once it is, that's in the slot instead. */
export const FlightFilm = {
    components: { FlightStill },
    props: { seen: { type: String, default: null }, line: { type: String, default: '' }, time: { type: String, required: true }, access: { type: String, required: true }, busy: Boolean },
    emits: ['make'],
    data: () => ({ SAND, HEAD }),
    methods: { t },
    template: `
        <section class="rounded-2xl p-4" :style="{ background: SAND }" aria-labelledby="flight-video" data-share-film>
            <template v-if="busy"><h3 id="flight-video" class="sr-only">{{ t('share.video.title') }}</h3><slot /></template>
            <div v-else class="space-y-3">
                <div class="flex items-center gap-4">
                    <FlightStill :seen="seen" :line="line" @click="$emit('make')" />
                    <div class="min-w-0 flex-1 space-y-3">
                        <h3 id="flight-video" class="text-cream" :style="{ font: '800 min(1.5rem, 6vw)/1.1 ' + HEAD, textWrap: 'balance' }">{{ t('share.video.title') }}</h3>
                        <p class="text-sm text-muted">{{ t('kite.video.whole') }}</p>
                        <p v-if="access === 'free'" class="text-sm font-semibold text-cream" data-film-free>{{ t('kite.video.free') }}</p>
                        <p class="text-sm text-muted">{{ t('kite.video.takes', { time }) }}</p>
                    </div>
                </div>
                <button type="button" class="btn-primary w-full gap-2 px-3" data-save-video @click="$emit('make')">{{ t('share.video.make') }}<span v-if="access === 'locked'" class="rounded-full px-2 text-xs font-bold" style="background: #f8f1e2; color: #3b2c2a; line-height: 1.6;">{{ t('home.plus') }}</span></button>
            </div>
        </section>`,
};

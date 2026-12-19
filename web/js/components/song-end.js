// Your first song's ends and its card on Home (docs/first-song-plan.md, task 6), in the lesson complete screen's family
// (components/lesson-complete.js; Hillel's design): what you did on the left, what's next on the right in the accent's
// tint, the one primary, stacked on a phone with the primary in view. Nothing here knows the song, the account or the
// audio: the lanes pass what's true and take the events, behind YOUR_SONG (js/your-song.js).
//
// - SongEnd: a part's end. Day 1 (the held note, lesson 1's end), days 2 and 3, and all four.
// - SongCard: Home's lead while the song is under way. With `parts`, the same card for a song someone came for.

import { midiName } from '../dsp.js';
import { localized, t, tk } from '../i18n.js';
import { game } from '../skin.js';
import { Icon } from './icon.js';
import { Eyebrow } from './lesson-ui.js';
import { StarDiscs } from './results.js';
import { FIRST_SONG, nextSongPart, SongBars } from './song-bars.js';
import { partEmailPrivacy } from './song-email.js';

const TOTAL = FIRST_SONG.length;
/** The chip over a part's end names the part just sung: the headline already says how many are theirs (say a thing once). */
const PART_NAMES = Object.fromEntries(FIRST_SONG.map((part) => [part.key, part.name]));
const MINUTES = 2; // a part, about
const SING = { held: tk('yourSong.sing.held'), tune: tk('yourSong.sing.tune'), low: tk('yourSong.sing.low'), high: tk('yourSong.sing.high') };
const NOW = { tune: tk('yourSong.now.tune'), low: tk('yourSong.now.low'), high: tk('yourSong.now.high') };
const AHEAD = { held: tk('yourSong.ahead.held'), tune: tk('yourSong.ahead.tune'), low: tk('yourSong.ahead.low'), high: tk('yourSong.ahead.high') };
// part1's arm b: a link named the part, or a song page's arrival had it picked for them.
const CAME = { came: tk('yourSong.card.came'), picked: tk('yourSong.card.picked') };
const TOMORROW = { tune: tk('yourSong.tomorrowDo.tune'), low: tk('yourSong.tomorrowDo.low'), high: tk('yourSong.tomorrowDo.high') };

export const SongEnd = {
    components: { Eyebrow, Icon, SongBars, StarDiscs },
    props: {
        sung: { type: Array, required: true }, // the parts that are yours, this one with them: ['held'], ['held', 'tune']...
        song: { type: String, required: true }, // its title
        just: { type: String, default: null }, // the part sung just now (its bar grows in)
        guest: Boolean, // a guest's primary keeps the part (the wall); signed in it's the next lesson
        next: { type: Object, default: null }, // the next lesson, { number, title, minutes }, or null
        place: { type: Object, default: null }, // day 1's place in its unit, { place, total }, for the chip
        note: { type: Number, default: null }, // day 1's note and its range, listed under the panels
        range: { type: Object, default: null }, // { low, high, guess }
        email: { type: String, default: null }, // 'offer' (Email me when my next part is ready), 'on' (said yes), or null
        longer: Boolean, // day 1's note can be sung all the way through (its lesson is here)
        playing: Boolean, // Hear it is sounding
        sounding: { type: Array, default: null }, // the parts heard now, while all four come in one at a time
        heard: Boolean, // all four heard to the end once: then the whole song is what's next
        stars: { type: Number, default: 0 }, // game mode's, day 1's
        fresh: Boolean,
    },
    // keep: the wall; next: the next lesson; sing: the next part; hear: play or stop what they have; again: their note once
    // more, all the way through; email; whole: the library's song; back: the course.
    emits: ['keep', 'next', 'sing', 'hear', 'again', 'email', 'whole', 'back'],
    setup: () => ({ game, localized, midiName, MINUTES, TOTAL, PART_NAMES, partEmailPrivacy }),
    template: `
        <section data-lesson-end data-lesson-complete data-song-end :data-sung="sung.length" :data-end-case="all ? 'course' : 'unit'">
            <div data-lc-head>
                <div data-song-top>
                    <p id="song-chip" data-lc-chip><span data-lc-tick aria-hidden="true"><Icon name="check" :size="12" /></span><span data-end-place>{{ place ? t('results.lessonOf', place) : just ? t(PART_NAMES[just]) : t('yourSong.count', { sung: sung.length, total: TOTAL }) }}</span></p>
                    <StarDiscs v-if="game() && stars" ref="stars" :stars="stars" :fresh="fresh" small />
                </div>
                <h1 ref="heading" tabindex="-1" class="text-cream outline-none" aria-describedby="song-chip song-line">{{ first ? t('yourSong.first.title') : all ? t('yourSong.all.title') : t('yourSong.more.title', { sung: sung.length, total: TOTAL }) }}</h1>
                <p id="song-line" data-lc-line><template v-if="first">{{ t('yourSong.first.line') }} <strong>{{ t('yourSong.first.one', { total: TOTAL, song }) }}</strong></template><template v-else>{{ all ? t('yourSong.all.line') : t('yourSong.more.line') }}</template></p>
                <SongBars :sung="sung" :song="song" :fresh="just" :sounding="sounding" />
                <!-- What they have so far, heard. With all four it's the panel's primary instead. -->
                <button v-if="!all" type="button" data-song-hear @click="$emit('hear')"><span class="grid size-11 shrink-0 place-items-center bubble bubble-primary" aria-hidden="true"><Icon :name="playing ? 'stop' : 'play'" :size="18" /></span><span>{{ playing ? t('yourSong.stop') : first ? t('yourSong.first.hear') : t('yourSong.more.hear') }}</span></button>
                <slot />
            </div>
            <aside :aria-label="t('results.upNext')" data-end-next>
                <template v-if="all">
                    <div data-lc-ahead>
                        <Eyebrow tone="muted" data-lc-eyebrow>{{ heard ? t('results.upNext') : t('yourSong.all.by', { song }) }}</Eyebrow>
                        <h2 class="text-cream">{{ heard ? t('yourSong.all.whole', { song }) : t('yourSong.all.how') }}</h2>
                        <p v-if="heard" data-lc-about>{{ t('yourSong.all.inside') }}</p>
                    </div>
                    <div data-lc-go>
                        <button v-if="heard" type="button" class="btn-primary btn-lg w-full" data-song-whole @click="$emit('whole')">{{ t('yourSong.all.sing') }} <Icon name="arrow" :size="18" class="rtl:-scale-x-100" /></button>
                        <button v-else type="button" class="btn-primary btn-lg w-full" data-song-hear @click="$emit('hear')"><Icon :name="playing ? 'stop' : 'play'" :size="18" /> {{ playing ? t('yourSong.stop') : t('yourSong.all.hear') }}</button>
                        <div data-lc-ways>
                            <button v-if="heard" type="button" class="btn-secondary" data-song-hear @click="$emit('hear')">{{ playing ? t('yourSong.stop') : t('yourSong.all.again') }}</button>
                            <slot name="share" />
                        </div>
                        <button v-if="heard" type="button" class="link tap-44 self-start text-sm" data-end-back @click="$emit('back')">{{ t('course.backToCourse') }}</button>
                    </div>
                    <!-- One path's offer past week one (components/one-path.js PathOffer), quiet under the end's own primary. -->
                    <slot name="path" />
                </template>
                <!-- A guest: keeping it is now, tomorrow is what comes after, in that order, so nobody waits a day to keep it. -->
                <template v-else-if="guest">
                    <div data-lc-ahead><h2 class="text-cream">{{ sung.length > 1 ? t('yourSong.keep.titleMany') : t('yourSong.keep.title') }}</h2></div>
                    <div data-lc-go>
                        <button type="button" class="btn-primary btn-lg w-full" data-song-keep @click="$emit('keep')">{{ sung.length > 1 ? t('yourSong.keep.goMany') : t('yourSong.keep.go') }} <Icon name="arrow" :size="18" class="rtl:-scale-x-100" /></button>
                        <p data-song-tomorrow>{{ t(tomorrow) }} {{ t('yourSong.minutes', { minutes: MINUTES }) }}</p>
                    </div>
                </template>
                <!-- Signed in: the lesson and the song, each over its own button. -->
                <template v-else>
                    <div data-lc-ahead>
                        <Eyebrow v-if="next" tone="muted" data-lc-eyebrow>{{ t('results.upNextLesson', { number: next.number, minutes: next.minutes }) }}</Eyebrow>
                        <h2 v-if="next" class="text-cream" translate="no">{{ localized(next.title) }}</h2>
                    </div>
                    <div data-lc-go><button type="button" class="btn-primary btn-lg w-full" :data-end-back="next ? null : ''" @click="$emit(next ? 'next' : 'back')">{{ next ? t('course.next') : t('course.backToCourse') }} <Icon v-if="next" name="arrow" :size="18" class="rtl:-scale-x-100" /></button></div>
                    <div data-song-later>
                        <p data-song-tomorrow>{{ t(tomorrow) }}</p>
                        <button type="button" class="btn-secondary w-full" data-song-now @click="$emit('sing', nextKey)">{{ t(now) }}</button>
                        <button v-if="email === 'offer'" type="button" class="link tap-44 self-start text-start text-sm" data-song-email @click="$emit('email')">{{ t('yourSong.email.offer') }}</button>
                        <a v-if="email === 'offer'" :href="partEmailPrivacy()" target="_blank" rel="noopener" class="link-quiet self-start text-xs text-muted" data-song-email-privacy>{{ t('yourSong.email.privacy') }}</a>
                        <p v-else-if="email === 'on'" class="text-sm" role="status" data-song-email-on>{{ t('yourSong.email.on') }}</p>
                    </div>
                </template>
            </aside>
            <!-- Day 1: the note they found, its range, and their part sung for real in place of the held note repeated. -->
            <div v-if="note !== null" data-lc-list data-song-note>
                <Eyebrow tag="h2" tone="muted" data-lc-unit>{{ t('yourSong.about.title') }}</Eyebrow>
                <ul>
                    <li><span class="flex-1">{{ t('results.found.note') }}</span><b class="text-cream" translate="no">{{ midiName(Math.round(note)) }}</b></li>
                    <li v-if="range"><span class="flex-1">{{ t('results.found.range') }}<span v-if="range.guess" class="block text-xs">{{ t('results.found.rangeGuess') }}</span></span><b class="text-cream" translate="no">{{ t('results.found.lowHigh', { low: midiName(range.low), high: midiName(range.high) }) }}</b></li>
                    <li v-if="longer"><span class="flex-1">{{ t('yourSong.about.longer') }}</span><button type="button" class="link tap-44" data-song-again @click="$emit('again')">{{ t('yourSong.about.again') }}</button></li>
                </ul>
                <slot name="note" />
            </div>
        </section>`,
    computed: {
        first: (vm) => vm.sung.length === 1 && vm.sung[0] === 'held',
        all: (vm) => vm.sung.length === TOTAL,
        nextKey: (vm) => nextSongPart(vm.sung),
        tomorrow: (vm) => TOMORROW[vm.nextKey] ?? TOMORROW.tune,
        now: (vm) => NOW[vm.nextKey] ?? NOW.tune,
    },
    methods: {
        t,
        focus() {
            this.$refs.heading?.focus({ preventScroll: true });
        },
        starsEl() {
            const el = this.$refs.stars?.$el;
            return el?.nodeType === 1 ? el : null;
        },
    },
};

/** Home's lead while the song is under way: whose it is so far, the next part, and the one way on. */
export const SongCard = {
    components: { Eyebrow, Icon, SongBars },
    props: {
        sung: { type: Array, required: true }, // the keys of the parts that are yours
        song: { type: String, required: true }, // its title
        quiet: Boolean, // Home's one primary is elsewhere
        parts: { type: Array, default: null }, // another song's parts, high to low: [{ key, name, color }] (SongBars)
        next: { type: String, default: null }, // and the key of the one to sing next (null: no card)
        came: { type: Object, default: null }, // part1's arm b: { part, picked }, the part a link brought them for (docs/part1-test-plan.md)
    },
    emits: ['sing'],
    setup: () => ({ MINUTES, TOTAL }),
    template: `
        <section v-if="nextKey" data-your-song :aria-labelledby="titleId">
            <div data-song-card-words>
                <Eyebrow tone="muted">{{ t('yourSong.card.eyebrow') }}</Eyebrow>
                <h2 :id="titleId" class="text-cream" translate="no">{{ song }}</h2>
                <p v-if="cameLine" data-song-came>{{ cameLine }}</p>
                <p v-else-if="parts"><strong>{{ t('yourSong.card.countAny', { count: sung.length, total: parts.length }) }}</strong> {{ t('yourSong.card.next', { part: nextName }) }}</p>
                <p v-else><strong>{{ t('yourSong.card.count', { count: sung.length, total: TOTAL }) }}</strong> {{ t(ahead) }} {{ t('yourSong.minutes', { minutes: MINUTES }) }}</p>
                <button type="button" :class="quiet ? 'btn-secondary' : 'btn-primary btn-lg'" data-song-card-sing @click="$emit('sing', nextKey)">{{ cameFirst ? t('yourSong.card.cameGo', { part: lower(came.part) }) : parts ? (sung.length ? t('yourSong.card.sing') : t('yourSong.card.singFirst')) : t(sing) }} <Icon name="arrow" :size="18" class="rtl:-scale-x-100" /></button>
            </div>
            <SongBars :sung="sung" :song="song" :parts="parts" :next="next" soon="next" />
        </section>`,
    computed: {
        nextKey: (vm) => (vm.parts ? vm.next : nextSongPart(vm.sung)),
        nextName: (vm) => vm.parts?.find((part) => part.key === vm.next)?.name ?? '',
        /** The part they came for, not theirs yet: it's the one to sing. */
        cameFirst: (vm) => !!vm.came && !!vm.parts && !vm.sung.includes(vm.came.part),
        /** part1's arm b: why this song, in place of the count. */
        cameLine(vm) {
            if (!vm.came || !vm.parts) return '';
            if (vm.cameFirst) return t(vm.came.picked ? CAME.picked : CAME.came, { part: vm.lower(vm.came.part) });
            return t('yourSong.card.cameDone', { part: vm.lower(vm.came.part), next: vm.lower(vm.next) });
        },
        titleId: (vm) => (vm.parts ? 'song-card-title-parts' : 'song-card-title'), // both cards may be on one page
        ahead: (vm) => AHEAD[vm.nextKey],
        sing: (vm) => SING[vm.nextKey],
    },
    methods: {
        t,
        /** A part's name mid-sentence ("the alto"; "la voz de contralto"). */
        lower(key) {
            return (this.parts?.find((part) => part.key === key)?.name ?? '').toLocaleLowerCase();
        },
    },
};

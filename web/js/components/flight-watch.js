// What's over the picture while a flight is in the air, sung or watched again (views/kite.js; docs/fly-replay-plan.md), as Hillel drew it (2026-12-24): a bar
// with the way out, how far the song has come, and pause; and, when it stands still, a sheet that says so, with the ways on from there. As in any video, the
// whole picture stops it and sets it going again, by a tap or the space bar.

import { FlightSheet } from './flight-look.js';
import { Icon } from './icon.js';

const TOUCHED = 'cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;';

/** The picture as the button it is. For a pointer only: the keyboard has the bar's pause and the space bar, and a screen reader the same button. */
export const FlightTouch = {
    emits: ['toggle'],
    data: () => ({ touched: TOUCHED }),
    template: '<div class="pointer-events-auto absolute inset-0" :style="touched" aria-hidden="true" data-flight-touch @click="$emit(\'toggle\')"></div>',
};

const MOVED = 12; // px: further than this between down and up, it was a drag
const HELD = 700; // ms: and longer than this, a finger resting there
const SETTLES = 600; // ms the start has been there: a tap meant for the sheet that just closed, or a second one, turns no mic on
/** Whether a press on the start's picture is a tap meant for it: `down` and `up`, `{ x, y, at }`, `since` when that picture was there to be tapped. */
export const isTap = (down, up, since) => !!down && Math.hypot(up.x - down.x, up.y - down.y) <= MOVED && up.at - down.at <= HELD && down.at - since >= SETTLES;

/**
 * The start's picture, as the one button on it (Hillel, 2026-12-23: "the entire thing should be clickable to start and stop"): there only while there's one thing
 * to press, so with two ways to sing the picture chooses none. For a pointer only, as above: the button itself is the keyboard's and a screen reader's.
 */
export const FlightStartTouch = {
    emits: ['start'],
    data: () => ({ touched: TOUCHED }),
    created() {
        this.since = performance.now();
    },
    methods: {
        at: (event) => ({ x: event.clientX, y: event.clientY, at: performance.now() }),
        down(event) {
            this.from = event.isPrimary && !event.button ? this.at(event) : null; // a second finger is no tap
        },
        up(event) {
            const from = this.from;
            this.from = null;
            if (isTap(from, this.at(event), this.since)) this.$emit('start');
        },
    },
    template: '<div class="pointer-events-auto absolute inset-0" :style="touched" aria-hidden="true" data-flight-start-touch @pointerdown="down" @click="up"></div>',
};

/** `far`: `{ name, said, at, of, done }`, `said` a word in place of the rest (a line's next go, flight-again.js), the song, the ring it has come to, how many there are, and how far that is, 0 to 1; `at` null where there are none to count. */
export const FlightBar = {
    components: { Icon },
    props: { far: { type: Object, required: true }, quiet: Boolean, outAttrs: { type: Object, default: () => ({}) }, pauseAttrs: { type: Object, default: () => ({}) }, outTo: { type: String, required: true } },
    emits: ['out', 'pause'],
    // A header, so the app's messages show under it (components/ui.js, topBarBottom), never over what's in it.
    template: `
        <header class="fly-bar" data-flight-bar>
            <button type="button" class="fly-chip fly-out" :aria-label="outTo" v-bind="outAttrs" @click.stop="$emit('out')"><Icon name="close" :size="18" /><span>{{ t('kite.air.exit') }}</span></button>
            <div v-if="!quiet" class="fly-chip fly-far" data-flight-far>
                <p v-if="far.said" class="fly-far-said" data-flight-said>{{ far.said }}</p>
                <p v-else><span class="fly-far-name" translate="no">{{ far.name }}</span><span v-if="far.at" class="fly-of" data-flight-ring>{{ t('kite.air.ring', { at: far.at, of: far.of }) }}</span></p>
                <div class="fly-done" aria-hidden="true"><div :style="{ width: 100 * far.done + '%' }"></div></div>
            </div>
            <span class="fly-bar-gap"></span>
            <div v-if="!quiet" class="fly-hold">
                <slot></slot>
                <button type="button" class="fly-round" :aria-label="t('studio.pause')" v-bind="pauseAttrs" @click.stop="$emit('pause')"><Icon name="pause" :size="20" /></button>
            </div>
        </header>`,
};

/** It stands still: on, or from the start, and the way out. `clears`: how many rings starting again takes away; `listens`: what they listen on, named, where that can be changed; `beside`: how far right the plane is, px, so the sheet stands beside it where there's room; `keeps`: how high it is, for a phone (flight-look.js). `unheard`: it stopped by itself, since nobody was heard in a whole line: said so, with the `mic`'s name, and a way to change it where there are `otherMics`. */
export const FlightPaused = {
    components: { FlightSheet, Icon },
    props: { far: { type: Object, required: true }, watched: Boolean, again: { type: Boolean, default: true }, clears: { type: Number, default: 0 }, listens: { type: String, default: null }, loud: Boolean, unheard: Boolean, noSound: Boolean, mic: { type: String, default: null }, otherMics: Boolean, beside: { type: Number, default: 0 }, keeps: { type: Object, default: null }, outTo: { type: String, default: null } },
    emits: ['on', 'again', 'listen', 'mic', 'out'],
    template: `
        <FlightSheet :label="'flight-paused'" about="flight-paused-at" :width="460" :beside="beside" :keeps="keeps" deep class="fly-paused" @close="$emit('on')" @click.stop data-flight-paused>
            <div class="fly-head">
                <h2 id="flight-paused" class="fly-title">{{ unheard ? t('kite.air.unheard') : t('kite.air.paused') }}</h2>
                <p v-if="unheard" id="flight-paused-at" class="fly-text" data-flight-unheard>{{ t('kite.air.unheardHow') }}</p>
                <p v-else-if="noSound" id="flight-paused-at" class="fly-text" data-flight-no-sound>{{ t('kite.air.noSound') }}</p>
                <p v-else id="flight-paused-at" class="fly-text"><span translate="no">{{ far.name }}</span><template v-if="far.at">{{ ' ' }}<span class="fly-nowrap">\u00b7 {{ t('kite.air.ring', { at: far.at, of: far.of }) }}</span></template><span v-if="far.passed && !watched" class="sr-only" data-flight-so-far>{{ '. ' + t('kite.air.soFar', { caught: far.caught, of: far.passed }) }}</span></p>
            </div>
            <button type="button" class="fly-btn is-main" data-focus v-bind="watched ? { 'data-flight-watch-held': '' } : { 'data-flight-held': '' }" @click="$emit('on')"><Icon name="play" :size="18" />{{ watched ? t('kite.air.watchOn') : t('kite.air.flyOn') }}</button>
            <button v-if="again" type="button" class="fly-btn is-line" :aria-describedby="clears ? 'flight-paused-clears' : null" v-bind="watched ? { 'data-flight-watch-over': '' } : { 'data-flight-over': '' }" @click="$emit('again')"><Icon name="again" :size="18" />{{ watched ? t('kite.watch.again') : t('kite.air.again') }}</button>
            <p v-if="again && clears" id="flight-paused-clears" class="fly-small" data-flight-clears>{{ t('kite.air.clears', { count: clears }) }}</p>
            <div class="fly-lines" :class="{ 'has-mic': unheard && mic }">
            <button v-if="unheard && mic && otherMics" type="button" class="fly-line" aria-haspopup="dialog" data-flight-mic @click="$emit('mic')"><Icon name="mic" :size="20" /><span class="fly-line-what">{{ t('kite.sound.micIs') }}</span><span class="fly-of min-w-0"><span class="truncate" translate="no">{{ mic }}</span><span class="sr-only">{{ t('capture.change') }}</span><Icon name="chevron" :size="16" style="rotate: -90deg;" /></span></button>
            <p v-else-if="unheard && mic" class="fly-line" data-flight-mic-name><Icon name="mic" :size="20" /><span class="fly-line-what">{{ t('kite.sound.micIs') }}</span><span class="fly-of min-w-0 truncate" translate="no">{{ mic }}</span></p>
            <button v-if="listens" type="button" class="fly-line" aria-haspopup="dialog" data-flight-listen @click="$emit('listen')"><Icon :name="loud ? 'volume' : 'headphones'" :size="20" /><span class="fly-line-what">{{ t('kite.sound.on') }}</span><span class="fly-of">{{ listens }}<Icon name="chevron" :size="16" style="rotate: -90deg;" /></span></button>
            <button type="button" class="fly-line is-gone" data-flight-exit @click="$emit('out')"><Icon name="exit" :size="20" /><span>{{ watched ? t('kite.air.watchOff') : (outTo ?? t('kite.air.toStart')) }}</span></button>
            </div>
        </FlightSheet>`,
};

/** A flight watched again. `state` is 'opening' while its country is painted, then 'playing' or 'paused'. */
export const FlightWatch = {
    components: { FlightBar, FlightPaused, FlightTouch },
    props: { state: { type: String, required: true }, far: { type: Object, required: true }, beside: { type: Number, default: 0 }, keeps: { type: Object, default: null } },
    emits: ['toggle', 'again', 'close'],
    template: `
        <div class="absolute inset-0" style="pointer-events: none; outline: none; z-index: 1;" tabindex="-1" @keydown.esc="$emit('close')" @keydown.space.self.prevent="state !== 'opening' && !$event.repeat && $emit('toggle')" data-flight-watch>
            <FlightTouch v-if="state !== 'opening'" data-flight-watch-picture @toggle="$emit('toggle')" />
            <FlightBar :far="far" :quiet="state === 'opening'" :out-to="t('kite.air.watchOff')" :out-attrs="{ 'data-flight-watch-close': '' }" :pause-attrs="{ 'data-flight-watch-toggle': '' }" @out="$emit('close')" @pause="$emit('toggle')"><slot></slot></FlightBar>
            <FlightPaused v-if="state === 'paused'" class="pointer-events-auto" watched :far="far" :beside="beside" :keeps="keeps" @on="$emit('toggle')" @again="$emit('again')" @out="$emit('close')" />
            <!-- It opens on the game's own paper, where words come only after a truly long wait (js/fly-paper.js): here it's said, not shown. -->
            <p v-if="state === 'opening'" class="sr-only" role="status">{{ t('kite.painting') }}</p>
        </div>`,
};

/** Who's heard as a flight is watched, while there's more than the music: `choices` `[{ key, name }]`, the one `on`, and `busy` while another is on its way. */
export const FlightBehind = {
    props: {
        choices: { type: Array, required: true },
        on: { type: String, required: true },
        busy: { type: Boolean, default: false },
    },
    emits: ['choose'],
    data: () => ({ asked: null }), // the one just touched, shown as chosen while it's on its way
    computed: { shown: (vm) => (vm.busy && vm.asked) || vm.on },
    methods: {
        choose(key) {
            if (this.busy) return;
            this.asked = key;
            this.$emit('choose', key);
        },
        turn(step) {
            const all = [...this.$el.querySelectorAll('[role=radio]')];
            const to = all[(this.choices.findIndex(({ key }) => key === this.shown) + step + all.length) % all.length];
            to.focus();
            to.click();
        },
    },
    template: `
        <div class="fly-hear" data-flight-behind>
            <span id="flight-hear" class="fly-of">{{ t('kite.air.hear') }}</span>
            <div class="fly-seg" role="radiogroup" aria-labelledby="flight-hear" :aria-busy="busy" @keydown.left.prevent="turn(-1)" @keydown.right.prevent="turn(1)">
                <button v-for="{ key, name } in choices" :key="key" type="button" role="radio" :aria-checked="shown === key ? 'true' : 'false'" :tabindex="shown === key ? 0 : -1" :data-flight-behind-pick="key" @click.stop="choose(key)"><span>{{ name }}</span></button>
            </div>
        </div>`,
};

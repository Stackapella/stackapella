// Fly the Song's question before the mic opens: headphones or a speaker, two large choices with a small thing painted on each (icons/fly/things/, by tool/fly_objects.py),
// so it's answered at a glance (docs/design-rules.md, "What you chose for sound is always in sight and can be changed"). Which kind of headphones matters, since
// Bluetooth reaches the ear late and the flight reckons with that; but an open mic's names often say it. So before a flight 'headphones' is an answer (`later`), and only
// whoever's names didn't tell is asked the kind (`untold`). What it asks for is the answer itself, 'wired', 'bluetooth' or 'speakers', or 'headphones' (flight-take.js, heardOn).
//
//   <FlightListen :on="heardOn()" :with="t('...')" :after="t('...')" @choose="..." />   on a FlightSheet, whose title is `kite-route`

import { Icon } from './icon.js';
import { t, tk } from '../i18n.js';

const KINDS = { wired: tk('kite.route.cable'), bluetooth: tk('timing.route.bluetooth') };

export const FlightListen = {
    components: { Icon },
    props: {
        on: { type: String, default: null }, // the last answer, marked
        later: Boolean, // a flight comes next: which kind can wait
        untold: Boolean, // they said headphones: which kind?
        with: { type: String, required: true }, // what's heard with headphones
        after: { type: String, required: true }, // and on a speaker
    },
    emits: ['choose'],
    data: (vm) => ({ which: vm.on in KINDS || vm.untold }), // the kinds in sight
    methods: {
        t,
        /** Headphones: which kind, unless the last answer still stands: then it's one tap. */
        headphones() {
            if (this.which && this.on in KINDS) return this.$emit('choose', this.on);
            if (this.later && !this.which) return this.$emit('choose', 'headphones');
            this.which = true;
            this.$nextTick(() => this.$refs.kinds.querySelector('button').focus({ preventScroll: true }));
        },
        /** The arrows go between the choices, chosen only by Enter, a space or a tap: choosing here starts something. */
        turn(event, step) {
            const all = [...event.currentTarget.querySelectorAll('[role=radio]')];
            all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
        },
    },
    setup: () => ({ KINDS }),
    template: `
        <div data-flight-listen-ask>
            <div class="fly-two" role="radiogroup" aria-labelledby="kite-route" @keydown.left.prevent="turn($event, -1)" @keydown.right.prevent="turn($event, 1)">
                <button type="button" role="radio" class="fly-thing" :class="{ 'is-open': which }" :aria-checked="on in KINDS || untold ? 'true' : 'false'" :aria-expanded="which ? 'true' : 'false'" aria-controls="kite-route-kinds" :data-focus="on === 'speakers' || untold ? null : ''" data-kite-route-choice="headphones" @click="headphones">
                    <picture><source srcset="/icons/fly/things/headphones.avif" type="image/avif" /><img src="/icons/fly/things/headphones.webp" alt="" width="360" height="264" decoding="async" /></picture>
                    <span class="fly-thing-words"><span class="fly-choice-name">{{ t('kite.sound.headphones') }} <span class="fly-tip">{{ t('kite.route.best') }}</span></span><span class="fly-choice-what">{{ $props.with }}</span></span>
                </button>
                <button type="button" role="radio" class="fly-thing" :aria-checked="on === 'speakers' ? 'true' : 'false'" :data-focus="on === 'speakers' ? '' : null" data-kite-route-choice="speakers" @click="$emit('choose', 'speakers')">
                    <picture><source srcset="/icons/fly/things/speaker.avif" type="image/avif" /><img src="/icons/fly/things/speaker.webp" alt="" width="360" height="264" decoding="async" /></picture>
                    <span class="fly-thing-words"><span class="fly-choice-name">{{ t('kite.sound.speakers') }}</span><span class="fly-choice-what">{{ after }}</span></span>
                </button>
            </div>
            <div id="kite-route-kinds">
                <div v-if="which" ref="kinds" class="fly-kinds" role="radiogroup" aria-labelledby="kite-route-which" @keydown.left.prevent="turn($event, -1)" @keydown.right.prevent="turn($event, 1)">
                    <span id="kite-route-which" class="fly-of">{{ t('kite.route.which') }}</span>
                    <button v-for="(name, key) in KINDS" :key="key" type="button" role="radio" class="fly-btn is-next" :aria-checked="on === key ? 'true' : 'false'" :data-focus="untold && key === 'wired' ? '' : null" :data-kite-route-choice="key" @click="$emit('choose', key)">{{ t(name) }}</button>
                </div>
            </div>
        </div>`,
};

// A flight being watched again (views/kite.js, watchFlight; docs/fly-replay-plan.md): close at one side, start over and pause at the other,
// and nothing over the picture while it plays (its slot, beside them, is for what plays behind them: FlightBehind). As in any video, the whole picture stops it and sets it
// going again, by a tap or the space bar, and a big play sign stands in the middle while it's held; the small button is there for keys and screen readers too.
// `state` is 'opening' while its country is painted, then 'playing' or 'paused'.

import { Icon } from './icon.js';

const TOUCHED = 'cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; outline-offset: -4px;';
const SIGN = 'rgba(20, 16, 30, 0.42)';

/** The same while someone is singing (js/flight-pause.js): the picture is the button, and says so to a screen reader. The space bar is the view's, wherever the focus is. */
export const FlightTouch = {
    components: { Icon },
    props: { held: { type: Boolean, required: true }, dress: { type: Object, required: true } },
    emits: ['toggle'],
    data: () => ({ touched: TOUCHED, sign: SIGN }),
    template: `
        <div class="absolute inset-0 grid place-items-center" :style="touched" role="button" tabindex="0" :aria-label="held ? t('studio.play') : t('studio.pause')" @click="$emit('toggle')" @keydown.enter="!$event.repeat && $emit('toggle')" data-flight-touch>
            <span v-if="held" class="grid place-items-center rounded-full" style="width: 88px; height: 88px;" :style="{ color: dress.hud, background: sign }" data-flight-held><Icon name="play" :size="44" /></span>
        </div>`,
};

export const FlightWatch = {
    components: { Icon },
    props: { state: { type: String, required: true }, dress: { type: Object, required: true } },
    emits: ['toggle', 'again', 'close'],
    computed: {
        disc() {
            return { color: this.dress.hud, background: SIGN };
        },
    },
    template: `
        <div class="absolute inset-0" style="pointer-events: none; outline: none;" tabindex="-1" @keydown.esc="$emit('close')" @keydown.space.self.prevent="state !== 'opening' && !$event.repeat && $emit('toggle')" data-flight-watch>
            <div v-if="state !== 'opening'" class="pointer-events-auto absolute inset-0 grid place-items-center" style="cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;" aria-hidden="true" data-flight-watch-picture @click="$emit('toggle')">
                <span v-if="state === 'paused'" class="grid place-items-center rounded-full" style="width: 88px; height: 88px;" :style="disc" data-flight-watch-held><Icon name="play" :size="44" /></span>
            </div>
            <!-- A header, so the app's messages show under it (components/ui.js, topBarBottom), never over what's in it. -->
            <header class="pointer-events-auto absolute inset-x-0 top-0 flex flex-wrap items-center gap-2" style="padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));">
                <button type="button" class="grid size-11 place-items-center rounded-full" :style="disc" :aria-label="t('common.close')" data-flight-watch-close @click="$emit('close')"><Icon name="close" :size="20" /></button>
                <span class="flex-1"></span>
                <slot v-if="state !== 'opening'"></slot>
                <button v-if="state !== 'opening'" type="button" class="grid size-11 place-items-center rounded-full" :style="disc" :aria-label="t('kite.watch.again')" data-flight-watch-over @click="$emit('again')"><Icon name="again" :size="20" /></button>
                <button v-if="state !== 'opening'" type="button" class="grid size-11 place-items-center rounded-full" :style="disc" :aria-label="state === 'paused' ? t('studio.play') : t('studio.pause')" data-flight-watch-toggle @click="$emit('toggle')"><Icon :name="state === 'paused' ? 'play' : 'pause'" :size="20" /></button>
            </header>
            <div class="absolute inset-x-0 flex justify-center px-4" style="bottom: max(20px, env(safe-area-inset-bottom));" data-flight-watch-foot></div>
            <!-- It opens on the game's own paper, where words come only after a truly long wait (js/fly-paper.js): here it's said, not shown. -->
            <p v-if="state === 'opening'" class="sr-only" role="status">{{ t('kite.painting') }}</p>
        </div>`,
};

/** What plays behind them as a flight is watched, while there's more than the music: `choices` `[{ key, name }]`, the one `on`, and `busy` while another is on its way. */
export const FlightBehind = {
    components: { Icon },
    props: {
        choices: { type: Array, required: true },
        on: { type: String, required: true },
        busy: { type: Boolean, default: false },
        dress: { type: Object, required: true },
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
    // Three don't fit between the buttons on a phone: a line of their own under them.
    template: `
        <div :class="choices.length > 2 ? 'flex w-full justify-end' : 'flex'" :style="choices.length > 2 ? { order: 9 } : null">
            <div class="flex p-1" style="border-radius: 999px;" role="radiogroup" :aria-label="t('kite.choir.behind')" :aria-busy="busy" :style="{ background: dress.card.background, fontFamily: dress.font }" data-flight-behind @keydown.left.prevent="turn(-1)" @keydown.right.prevent="turn(1)">
                <button v-for="{ key, name } in choices" :key="key" type="button" role="radio" :aria-checked="shown === key ? 'true' : 'false'" :tabindex="shown === key ? 0 : -1" class="flex min-w-0 items-center gap-1 px-3 text-sm font-semibold" style="min-height: 44px; border-radius: 999px;" :style="shown === key ? { background: dress.card.color, color: '#f7f0e1', opacity: busy ? 0.75 : 1 } : { color: dress.card.color }" :data-flight-behind-pick="key" @click="choose(key)"><Icon v-if="shown === key" name="check" :size="16" class="shrink-0" /><span class="truncate" style="max-width: 9rem;">{{ name }}</span></button>
            </div>
        </div>`,
};

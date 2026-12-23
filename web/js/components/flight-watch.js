// A flight being watched again (views/kite.js, watchFlight; docs/fly-replay-plan.md): close at one side, start over and pause at the other,
// and nothing over the picture while it plays (its slot, beside them, is for the choir's switch). As in any video, the whole picture stops it and sets it
// going again, by a tap or the space bar, and a big play sign stands in the middle while it's held; the small button is there for keys and screen readers too.
// `state` is 'opening' while its country is painted, then 'playing' or 'paused'.

import { Icon } from './icon.js';

export const FlightWatch = {
    components: { Icon },
    props: { state: { type: String, required: true }, dress: { type: Object, required: true } },
    emits: ['toggle', 'again', 'close'],
    computed: {
        disc() {
            return { color: this.dress.hud, background: 'rgba(20, 16, 30, 0.42)' };
        },
    },
    template: `
        <div class="absolute inset-0" style="pointer-events: none; outline: none;" tabindex="-1" @keydown.esc="$emit('close')" @keydown.space.self.prevent="state !== 'opening' && !$event.repeat && $emit('toggle')" data-flight-watch>
            <div v-if="state !== 'opening'" class="pointer-events-auto absolute inset-0 grid place-items-center" style="cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;" aria-hidden="true" data-flight-watch-picture @click="$emit('toggle')">
                <span v-if="state === 'paused'" class="grid place-items-center rounded-full" style="width: 88px; height: 88px;" :style="disc" data-flight-watch-held><Icon name="play" :size="44" /></span>
            </div>
            <!-- A header, so the app's messages show under it (components/ui.js, topBarBottom), never over what's in it. -->
            <header class="pointer-events-auto absolute inset-x-0 top-0 flex items-center gap-2" style="padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));">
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

// "Are you wearing headphones?", asked before the mic opens. Apart from the studio's dialogs (dialogs.js), as a lesson, a warm-up
// and the ear trainers ask it and need none of the others. Imported by the screens that ask, never fetched when it's due: a
// recording can't start before its question is there.

import { audio, chooseRoute, measuredFor } from '../audio.js';
import { t, tk } from '../i18n.js';
import { Icon } from './icon.js';
import { Modal } from './ui.js';

// The shared buttons (css/input.css, the forms system).
const primary = 'primary btn-primary';
const secondary = 'btn-secondary';

export const HeadphonesDialog = {
    components: { Modal, Icon },
    // speakerOption: the course can go on without headphones (it quiets what plays under the voice).
    // action: the primary's words (Start recording, unless the screen says otherwise).
    // simple: a lesson's ask (onboarding review 2, 8): two buttons and why, the kinds and timing left to Settings.
    // needed: a lesson that needs headphones (`headphones: "needed"`: what plays under you rests through a speaker), asked
    // firmly but never a wall: the speaker stays a choice.
    // player: the instrument of a take played and sung (Play along), or '': where the guides and the phone go.
    props: { speakerOption: Boolean, action: { type: String, default: '' }, simple: Boolean, needed: Boolean, player: { type: String, default: '' } },
    emits: ['ok', 'close', 'speaker'],
    data: () => ({ never: false, picked: audio.route === 'bluetooth' ? 'bluetooth' : 'wired', primary, secondary }),
    setup: () => ({ measuredFor, KINDS: { wired: { name: tk('headphones.wired'), line: tk('headphones.wiredLine') }, bluetooth: { name: tk('headphones.bluetooth'), line: tk('headphones.bluetoothLine') } } }),
    // 102.png: the two kinds as radio cards, Ready or Needs timing check; Don't ask again, Not now, Start recording.
    template: `
        <Modal v-if="simple" :title="needed ? t('headphones.needed.title') : t('headphones.title')" @close="$emit('close')">
            <div class="space-y-5" data-headphones data-headphones-simple :data-headphones-needed="needed ? '' : null">
                <p class="text-cream">{{ needed ? t('headphones.needed.body') : t('headphones.lessonBody') }}</p>
                <div class="grid grid-cols-2 gap-3">
                    <button type="button" :class="secondary" @click="$emit('speaker')">{{ needed ? t('headphones.needed.speaker') : t('headphones.none') }}</button>
                    <button type="button" :class="primary" data-autofocus @click="$emit('ok', false)">{{ action || t('headphones.on') }}</button>
                </div>
            </div>
        </Modal>
        <Modal v-else :title="t('headphones.title')" :subtitle="t('headphones.body')" wide @close="$emit('close')">
            <div class="space-y-5" data-headphones>
                <div class="space-y-2" role="radiogroup" :aria-label="t('headphones.kind')">
                    <button v-for="(kind, name) in KINDS" :key="name" type="button" role="radio" :aria-checked="picked === name ? 'true' : 'false'" class="radio-card w-full items-center gap-4 p-4" @click="pick(name)">
                        <span class="radio-mark" aria-hidden="true"></span>
                        <span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ t(kind.name) }}</span><span class="block text-sm text-muted">{{ t(kind.line) }}</span></span>
                        <span class="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold" :class="ready(name) ? 'bg-good/15 text-good' : 'bg-warn/15 text-warn'">{{ ready(name) ? t('headphones.ready') : t('headphones.needsCheck') }}</span>
                    </button>
                </div>
                <ul v-if="player" class="list-disc space-y-1 ps-5 text-sm text-muted" data-headphones-player>
                    <li>{{ player === 'ukulele' ? t('sing.play.headphonesUkulele') : player === 'baritone' ? t('sing.play.headphonesBaritone') : t('sing.play.headphonesGuitar') }}</li>
                    <li>{{ t('sing.play.phone') }}</li>
                </ul>
                <div class="-mx-6 flex flex-wrap items-center justify-end gap-3 border-t border-line px-6 pt-5">
                    <label class="check-row me-auto basis-full text-muted sm:basis-auto"><input v-model="never" type="checkbox" class="checkbox" /> {{ t('headphones.dontAsk') }}</label>
                    <button v-if="speakerOption" type="button" :class="secondary" @click="$emit('speaker')">{{ t('headphones.none') }}</button>
                    <button v-else type="button" :class="secondary" @click="$emit('close')">{{ t('headphones.notNow') }}</button>
                    <button type="button" :class="primary" @click="$emit('ok', never)">{{ action || t('headphones.start') }}</button>
                </div>
            </div>
        </Modal>`,
    methods: {
        /** Wired is ready as it is; Bluetooth once its timing is measured with this mic. */
        ready(name) {
            return name === 'wired' || this.measuredFor(name);
        },
        pick(name) {
            this.picked = name;
            chooseRoute(name);
        },
    },
};

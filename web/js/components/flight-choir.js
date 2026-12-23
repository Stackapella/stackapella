// The AI choir's switch while a flight is watched again (views/kite.js; docs/fly-replay-plan.md, step 5): on, the parts they didn't sing come in behind
// them, in the choir made from their own singing (flight-choir.js). With none made for this song and key yet, the same button says what it
// would take, on one paper card, and their voice waits. It asks for nothing by itself.

import { Icon } from './icon.js';
import { account } from '../stores/account.js';
import { behindThem, choirAskedFrom, choirKey, choirOffer } from '../flight-choir.js';
import { choirRefusal, clipSongs, loadOwnChoir, makeFromVoice, markSeen, ownChoir, partMinutes, termsNeeded, tunePart } from '../own-choir.js';
import { loadChoir } from '../own-choir-player.js';
import { lendToChoir } from '../flight-take.js';
import { navigate } from '../router.js';
import { songTitle } from '../song-titles.js';
import { count } from '../usage.js';
import { t } from '../i18n.js';

const POLL_MS = 15000; // as the choir's own notice looks (components/choir-banner.js)

export const FlightChoir = {
    components: { Icon },
    props: {
        flown: { type: Object, required: true }, // the flight: `course`, `part` (none: the tune), `forks`, `slot`, `speaker`, and `choir` while it's on
        template: { type: Object, required: true },
        state: { type: String, required: true }, // the flight's: 'playing' or 'paused'
        dress: { type: Object, required: true },
        first: Boolean, // opened to hear it: on by itself
    },
    emits: ['hold', 'go-on', 'behind', 'card'], // card: whether it's open, so the song's words make room; hold: the flight waits while the card is read, then goes on; behind: the choir's voices and their parts' ids, or null for the chords again
    data: (vm) => ({ on: !!vm.flown.choir, open: false, busy: false, problem: '', held: false, poll: null }),
    setup: () => ({ ownChoir }),
    computed: {
        offer: (vm) => choirOffer(ownChoir.data, { template: vm.template, shift: vm.flown.course.shift, minutes: partMinutes(vm.template), agreed: !termsNeeded() }),
        making: (vm) => vm.offer.state === 'making',
        parts: (vm) => vm.offer.request?.progress ?? [],
        ready: (vm) => vm.parts.filter((part) => part.status === 'ready').length,
        /** Their flight can be what the choir's voice is made from: the tune itself, of a song it's made from. */
        lends: (vm) => !ownChoir.data?.voice && (vm.flown.part ?? tunePart(vm.template)) === tunePart(vm.template) && !String(vm.flown.forks ?? '').includes('c') && clipSongs().some((song) => song.templateId === vm.template.id),
        words() {
            const { state, minutes, left, request } = this.offer;
            if (state === 'making') return [t('kite.choir.making', { n: this.ready, count: this.parts.length || this.template.parts.length })];
            if (state === 'busy') return [t('kite.choir.busy', { song: songTitle({ id: request.templateId, title: request.title }) })];
            const more = state === 'make' ? [t('kite.choir.wait'), t('choirWait.hold.costMinutes', { m: minutes, left })] : this.lends ? [t('kite.choir.lend')] : ownChoir.data?.voice ? [] : [t('kite.choir.sing')];
            return [t('kite.choir.about'), more.join(' ')].filter(Boolean);
        },
        action: (vm) => (vm.offer.state === 'make' ? t('kite.choir.make') : vm.offer.state === 'start' ? (vm.lends ? t('kite.choir.lendIt') : t('kite.choir.next')) : null),
    },
    watch: {
        open(now) {
            this.$emit('card', now);
        },
        state(now) {
            if (now === 'playing') this.open = false;
        },
        making: {
            immediate: true,
            handler(on) {
                clearInterval(this.poll);
                this.poll = on ? setInterval(() => !document.hidden && loadOwnChoir().catch((error) => console.info('The choir was not checked', error?.message ?? error)), POLL_MS) : null;
            },
        },
    },
    created() {
        if (this.first && !this.on && this.offer.state === 'ready') this.turnOn();
    },
    beforeUnmount() {
        clearInterval(this.poll);
        this.$emit('card', false);
    },
    methods: {
        press() {
            if (this.on) {
                this.on = false;
                this.$emit('behind', null);
            } else if (this.offer.state === 'ready') this.turnOn();
            else if (this.open) this.close();
            else this.show();
        },
        show(problem = '') {
            this.held = this.state === 'playing';
            this.$emit('hold');
            this.problem = problem;
            this.open = true;
            this.$nextTick(() => this.$refs.card?.focus());
        },
        close() {
            this.open = false;
            if (this.held) this.$emit('go-on');
        },
        async turnOn() {
            if (this.busy) return;
            const { request } = this.offer;
            const sung = this.flown.part ?? tunePart(this.template);
            this.busy = true;
            this.open = false;
            try {
                const voices = await loadChoir(request);
                if (!this.$el?.isConnected) return; // closed meanwhile
                this.on = true;
                this.$emit('behind', { voices: behindThem(voices, sung), parts: request.parts.filter(({ partKey }) => partKey !== sung).map(({ id }) => id) });
                markSeen(request);
                count('flight_choir_on');
            } catch (error) {
                console.warn('The choir did not load', error);
                this.show(t('common.loadFailed'));
            } finally {
                this.busy = false;
            }
        },
        async go() {
            if (this.busy) return;
            this.busy = true;
            this.problem = '';
            const { template, flown } = this;
            const choirPage = `/t/${encodeURIComponent(template.id)}/choir`;
            try {
                if (this.offer.state === 'make') {
                    const request = await makeFromVoice(template.id, { transpose: choirKey(flown.course.shift) });
                    choirAskedFrom(request.id, flown.slot.id);
                    count('flight_choir_asked');
                } else {
                    if (this.lends) await lendToChoir(template, flown.slot.id, { shift: flown.course.shift, silent: !!flown.speaker });
                    count(this.lends ? 'flight_choir_lent' : 'flight_choir_start');
                    navigate(choirPage);
                }
            } catch (error) {
                console.warn('The choir was not asked for', error);
                this.problem = error?.code ? choirRefusal(error) : t('common.didntWork');
            } finally {
                this.busy = false;
            }
        },
    },
    template: `
        <!-- A switch to look at too: its knob at one side or the other, with a check in it when it's on, so nobody has to know the colors. -->
        <button type="button" role="switch" :aria-checked="on" :aria-busy="busy" class="flex items-center gap-2 pe-3 ps-4 text-sm font-semibold" style="min-height: 44px; border-radius: 999px;" :style="{ fontFamily: dress.font, color: on ? dress.card.color : dress.hud, background: on ? dress.card.background : 'rgba(20, 16, 30, 0.42)', opacity: busy ? 0.6 : 1 }" data-flight-choir :data-offer="offer.state" @click="press">{{ t('kite.choir.name') }}<span v-if="making" class="tabular-nums" aria-hidden="true">{{ ready }}/{{ parts.length || template.parts.length }}</span><span v-else class="relative shrink-0" style="width: 38px; height: 22px; border-radius: 999px; border: 2px solid currentColor;" :style="{ background: on ? dress.card.color : 'transparent' }" aria-hidden="true" data-flight-choir-mark><span class="absolute grid place-items-center" style="top: 2px; width: 14px; height: 14px; border-radius: 999px;" :style="{ left: on ? '18px' : '2px', background: on ? dress.card.background : 'currentColor' }"><Icon v-if="on" name="check" :size="12" /></span></span></button>
        <Teleport defer to="[data-flight-watch-foot]">
            <div v-if="open" ref="card" tabindex="-1" class="pointer-events-auto w-full max-w-sm p-5 text-center" style="outline: none;" :style="dress.card" role="dialog" aria-labelledby="flight-choir-title" @keydown.esc.stop="close" data-flight-choir-card>
                <h2 id="flight-choir-title" :style="dress.heading">{{ t('kite.choir.name') }}</h2>
                <p v-for="line in words" :key="line" class="mt-2 text-base" style="text-wrap: balance;" :style="{ fontFamily: dress.font }">{{ line }}</p>
                <p v-if="problem" role="alert" class="mt-2 text-base font-semibold" :style="{ fontFamily: dress.font, color: dress.now }" data-flight-choir-problem>{{ problem }}</p>
                <button v-if="action" type="button" class="mt-4 w-full px-5 text-base font-bold" style="min-height: 48px; border-radius: 999px;" :style="{ fontFamily: dress.font, background: dress.card.color, color: '#f7f0e1', opacity: busy ? 0.6 : 1 }" :disabled="busy" data-flight-choir-go @click="go">{{ action }}</button>
                <button type="button" class="mt-1 px-4 text-sm font-semibold underline" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-flight-choir-close @click="close">{{ t(action ? 'common.notNow' : 'common.close') }}</button>
            </div>
        </Teleport>`,
};

// The singer's AI choir in Fly the Song (views/kite.js; docs/kite-game-plan.md, "A choir of you"): one quiet row on the end card (offered, being made,
// ready, or not made), the one card that says yes, and the choice while a flight is watched, there only when both can play. What each says is
// decided in flight-choir.js; "AI choir" is said plainly wherever one plays.

import { defineAsyncComponent } from 'vue';
import { Icon } from './icon.js';
import { api } from '../api.js';
import { askForChoir } from '../flight-voice.js';
import { choirBehind, choirWait } from '../flight-choir.js';
import { aiOptional, hideAi } from '../ai-choice.js';
import { checkKey, choirRefusal, loadOwnChoir, markSeen, partList, termsNeeded, tunePart } from '../own-choir.js';
import { TurnstileBox } from '../turnstile.js';
import { count } from '../usage.js';
import { toast } from './ui.js';
import { t } from '../i18n.js';

const POLL_MS = 15000; // as the choir's own notice looks (components/choir-banner.js)
const PAPER_TEXT = { '--color-cream': '#3b2c2a' }; // the terms' own page is a dark one's

/** The mark beside the words: four parts, one over the other. */
const Parts = { template: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" class="shrink-0" aria-hidden="true"><path d="M3 5h15" stroke="#c2553a" /><path d="M6 10h15" stroke="#d9a441" /><path d="M3 15h13" stroke="#4d8a83" /><path d="M6 20h11" stroke="#6b5fa8" /></svg>` };

/** The end card's row. `row`: choirRow's. */
export const FlightChoirRow = {
    components: { Icon, Parts },
    props: { row: { type: Object, required: true }, dress: { type: Object, required: true } },
    emits: ['ask', 'hear'], // ask: with what can be offered; hear: with the ready choir's request
    data: () => ({ poll: null, hiding: false }),
    computed: {
        state: (vm) => vm.row.state,
        making: (vm) => vm.state === 'making',
        voices: (vm) => vm.row.request?.progress ?? [],
        done: (vm) => vm.voices.filter((part) => part.status === 'ready').length,
        failure: (vm) => (vm.state === 'failed' ? vm.row.request : null),
    },
    watch: {
        state: {
            immediate: true,
            handler(state) {
                if (state === 'offer') count('flight_choir_offered');
            },
        },
        making: {
            immediate: true,
            handler(on) {
                clearInterval(this.poll);
                this.poll = on ? setInterval(() => !document.hidden && this.look(), POLL_MS) : null;
                if (on) this.look();
            },
        },
    },
    beforeUnmount() {
        clearInterval(this.poll);
        if (this.failure) markSeen(this.failure); // said once
    },
    methods: {
        look: () => loadOwnChoir().catch((error) => console.info('The choir was not checked', error?.message ?? error)),
        again() {
            const { offer } = this.row;
            markSeen(this.failure);
            this.$emit('ask', offer);
        },
        /** No to AI, once and for good; Settings has the way back. */
        async no() {
            if (this.hiding) return;
            this.hiding = true;
            try {
                await hideAi('flight');
                toast(t('kite.choir.offer.hidden'));
            } catch (error) {
                console.warn('AI features were not hidden', error);
                toast(t('common.didntWork'), { tone: 'error' });
            } finally {
                this.hiding = false;
            }
        },
    },
    setup: () => ({ aiOptional }),
    template: `
        <div v-if="state !== 'none'" class="mt-2" :style="{ fontFamily: dress.font }" :data-flight-choir-row="state">
            <div v-if="state === 'offer'" class="flex items-center gap-1">
                <button type="button" class="flex min-w-0 flex-1 items-center gap-3 px-3 text-start" style="min-height: 48px; border-radius: 16px;" :style="{ border: '1.5px solid ' + dress.line }" data-flight-choir-offer @click="$emit('ask', row.offer)">
                    <Parts /><span class="min-w-0 leading-tight"><span class="block text-sm font-bold">{{ t('kite.choir.offer.name') }}</span><span class="block" style="font-size: 13px;">{{ t('kite.choir.offer.what') }}</span></span>
                </button>
                <button v-if="aiOptional()" type="button" class="shrink-0 px-2 font-semibold underline" style="min-height: 44px; font-size: 13px;" :disabled="hiding" data-flight-choir-no @click="no">{{ t('kite.choir.offer.no') }}</button>
            </div>
            <div v-else-if="state === 'making'" class="flex items-center gap-3 px-1 text-start" style="min-height: 48px;" role="status">
                <Parts /><div class="min-w-0 flex-1 leading-tight">
                    <p class="text-sm font-bold">{{ t('kite.choir.making.name') }}</p>
                    <p style="font-size: 13px;">{{ row.request.startsAfter ? t('kite.choir.making.tomorrow') : t('kite.choir.making.ready', { n: done, total: voices.length || row.parts }) }}</p>
                    <div class="mt-1 h-1 overflow-hidden rounded-full" style="background: rgba(59, 44, 42, 0.18);" aria-hidden="true"><div class="h-full rounded-full" :style="{ background: dress.now, width: Math.max(4, 100 * done / (voices.length || 1)) + '%', transition: 'width 600ms ease' }"></div></div>
                </div>
            </div>
            <button v-else-if="state === 'ready'" type="button" class="flex w-full items-center gap-3 px-4 text-start text-sm font-bold" style="min-height: 48px; border-radius: 16px; color: #f7f0e1;" :style="{ background: dress.card.color }" data-flight-choir-hear @click="$emit('hear', row.request)">
                <Parts /><span class="min-w-0 flex-1">{{ t('kite.choir.ready') }}</span><Icon name="play" :size="20" />
            </button>
            <div v-else class="flex items-center gap-2 px-1 text-start" style="min-height: 48px;" role="status">
                <p class="min-w-0 flex-1 text-sm leading-tight"><span class="block font-bold">{{ t('kite.choir.failed.name') }}</span><span class="block" style="font-size: 13px;">{{ t('kite.choir.failed.saved') }} {{ failure.counted === false ? t('kite.choir.failed.free') : '' }}</span></p>
                <button v-if="row.offer" type="button" class="shrink-0 px-2 text-sm font-semibold underline" style="min-height: 44px;" data-flight-choir-again @click="again">{{ t('common.tryAgain') }}</button>
            </div>
        </div>`,
};

/** The one yes: what it is, how long, what it costs, and (until they've agreed) what is kept. In the end card's place; nothing is sent before it. */
export const FlightChoirAsk = {
    components: { Agreement: defineAsyncComponent(() => import('../views/beta.js').then((m) => m.Agreement)), TurnstileBox },
    props: { flown: { type: Object, required: true }, template: { type: Object, required: true }, offer: { type: Object, required: true }, minutes: { type: Number, required: true }, dress: { type: Object, required: true }, primary: { type: Object, required: true } },
    emits: ['close', 'asked'],
    data: () => ({ busy: false, problem: '', terms: null, reading: false, token: null, round: 0 }),
    computed: {
        agreed: () => !termsNeeded(),
        siteKey: () => checkKey(),
        sung: (vm) => vm.flown.part ?? tunePart(vm.template),
        about() {
            const others = this.template.parts.map((part) => part.key).filter((key) => key !== this.sung);
            return others.length > 4 ? t('kite.choir.ask.aboutMany') : t('kite.choir.ask.about', { parts: partList(others, this.template) });
        },
        cost() {
            const { free, unit, minutes, left } = this.offer;
            return free ? t('kite.choir.ask.free') : unit === 'minutes' ? t('kite.choir.ask.minutes', { m: minutes, left }) : t('kite.choir.ask.songs', { left });
        },
        wait: (vm) => t('kite.choir.ask.wait', { n: choirWait(vm.minutes) }),
    },
    methods: {
        async read() {
            this.problem = '';
            try {
                this.terms ??= (await api.beta.agreement.show({ lang: 'en', for: 'own_choir' })).data;
                this.reading = true;
            } catch (error) {
                console.warn('The terms did not load', error);
                this.problem = t('common.loadFailed');
            }
        },
        async go() {
            if (this.busy) return;
            this.busy = true;
            this.problem = '';
            try {
                await askForChoir({ flown: this.flown, template: this.template, from: this.offer.from, octave: this.flown.voice?.octave, clip: this.flown.clip, turnstileToken: this.token });
                this.$emit('asked');
            } catch (error) {
                console.warn('The choir was not asked for', error);
                // Newer terms than the ones shown: read again, and asked again.
                if (error?.code === 'agreement_changed') {
                    this.terms = null;
                    await loadOwnChoir().catch((unread) => console.info('The choir was not checked', unread?.message ?? unread));
                }
                this.problem = error?.code && error.code !== 'agreement_changed' ? choirRefusal(error) : t('common.didntWork');
                this.token = null;
                this.round += 1; // a check's answer works once
            } finally {
                this.busy = false;
            }
        },
    },
    setup: () => ({ paperText: PAPER_TEXT }),
    template: `
        <div v-if="reading" class="text-start" data-flight-choir-terms>
            <h2 class="text-center" :style="dress.heading">{{ terms.title }}</h2>
            <div class="mt-3 overflow-y-auto" style="max-height: 46dvh; outline: none;" :style="paperText" tabindex="0" role="region" :aria-label="terms.title"><Agreement :agreement="terms" /></div>
            <button type="button" class="mt-3" :style="primary" data-flight-choir-terms-back @click="reading = false">{{ t('common.back') }}</button>
        </div>
        <template v-else>
            <h2 id="flight-choir-ask" :style="dress.heading">{{ t('kite.choir.ask.name') }}</h2>
            <p class="mt-2 text-base leading-snug" style="text-wrap: balance;" :style="{ fontFamily: dress.font }">{{ about }}</p>
            <p class="mt-2" style="text-wrap: balance;" :style="dress.red">{{ wait }} {{ cost }}</p>
            <p class="mt-2 leading-snug" style="font-size: 13px; text-wrap: pretty;" :style="{ fontFamily: dress.font }" data-flight-choir-small><template v-if="!agreed">{{ t('kite.choir.ask.small') }}</template><template v-else>{{ offer.from === 'voice' ? t('kite.choir.ask.saved') : t('kite.choir.ask.agreed') }}</template> <button type="button" class="font-semibold underline" style="padding-block: 12px; margin-block: -12px;" data-flight-choir-read @click="read">{{ t('kite.choir.ask.terms') }}</button></p>
            <TurnstileBox v-if="siteKey" :key="round" :site-key="siteKey" class="mt-3 flex justify-center" @token="token = $event" @failed="token = null" />
            <p v-if="problem" role="alert" class="mt-2 text-base font-semibold" :style="{ fontFamily: dress.font, color: dress.now }" data-flight-choir-problem>{{ problem }}</p>
            <button type="button" class="mt-4" :style="{ ...primary, opacity: busy || (siteKey && !token) ? 0.6 : 1 }" :disabled="busy || (!!siteKey && !token)" :aria-busy="busy" data-flight-choir-yes @click="go">{{ agreed ? t('kite.choir.ask.make') : t('kite.choir.ask.agree') }}</button>
            <button type="button" class="mt-1 px-4 text-sm font-semibold underline" style="min-height: 44px;" :style="{ fontFamily: dress.font }" :disabled="busy" data-flight-choir-close @click="$emit('close')">{{ t('common.notNow') }}</button>
        </template>`,
};

/** While a flight is watched, and only with a choir ready for it: which plays behind them. */
export const FlightBehind = {
    components: { Icon },
    props: {
        flown: { type: Object, required: true }, // `choir` while it's the choir
        template: { type: Object, required: true },
        request: { type: Object, required: true },
        dress: { type: Object, required: true },
    },
    emits: ['behind'], // the choir's voices and their parts' ids, or null for the band
    data: (vm) => ({ on: !!vm.flown.choir, busy: false }),
    methods: {
        async choose(choir) {
            if (this.busy || this.on === choir) return;
            if (!choir) {
                this.on = false;
                this.$emit('behind', null);
                return;
            }
            this.busy = true;
            try {
                const behind = await choirBehind(this.request, this.flown.part ?? tunePart(this.template));
                if (!this.$el?.isConnected) return; // closed meanwhile
                this.on = true;
                this.$emit('behind', behind);
                markSeen(this.request);
                count('flight_choir_on');
            } catch (error) {
                console.warn('The choir did not load', error);
                toast(t('common.loadFailed'), { tone: 'error' });
            } finally {
                this.busy = false;
            }
        },
        turn(event) {
            const to = event.target.closest('[role=radiogroup]').querySelector('[aria-checked=false]');
            to?.focus();
            to?.click();
        },
    },
    template: `
        <div class="flex p-1" style="border-radius: 999px;" role="radiogroup" :aria-label="t('kite.choir.behind')" :aria-busy="busy" :style="{ background: dress.card.background, fontFamily: dress.font, opacity: busy ? 0.75 : 1 }" data-flight-behind @keydown.left.prevent="turn" @keydown.right.prevent="turn">
            <button v-for="choir in [false, true]" :key="String(choir)" type="button" role="radio" :aria-checked="on === choir ? 'true' : 'false'" :tabindex="on === choir ? 0 : -1" class="flex items-center gap-1 px-3 text-sm font-semibold" style="min-height: 44px; border-radius: 999px;" :style="on === choir ? { background: dress.card.color, color: '#f7f0e1' } : { color: dress.card.color }" :data-flight-behind-pick="choir ? 'choir' : 'band'" @click="choose(choir)"><Icon v-if="on === choir" name="check" :size="16" class="shrink-0" />{{ choir ? t('kite.choir.name') : t('kite.choir.band') }}</button>
        </div>`,
};

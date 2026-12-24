// The singer's AI choir in Fly the Song (views/kite.js; docs/kite-game-plan.md, "A choir of you"): the end card's one next step (offered, being made,
// ready, or not made), the one card that says yes, (the choice of it while a flight is watched is flight-watch.js's). What each says is
// decided in flight-choir.js; "AI choir" is said plainly wherever one plays.

import { defineAsyncComponent } from 'vue';
import { Icon } from './icon.js';
import { FlightNext } from './flight-look.js';
import { api } from '../api.js';
import { askForChoir } from '../flight-voice.js';
import { choirWait } from '../flight-choir.js';
import { aiOptional, hideAi } from '../ai-choice.js';
import { checkKey, choirRefusal, loadOwnChoir, markSeen, partList, termsNeeded, tunePart } from '../own-choir.js';
import { TurnstileBox } from '../turnstile.js';
import { count } from '../usage.js';
import { toast } from './ui.js';
import { t } from '../i18n.js';

const POLL_MS = 15000; // as the choir's own notice looks (components/choir-banner.js)
const PAPER_TEXT = { '--color-cream': '#3b2c2a' }; // the terms' own page is a dark one's

/** The end card's row. `row`: choirRow's. */
export const FlightChoirRow = {
    components: { FlightNext },
    props: { row: { type: Object, required: true } },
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
        <FlightNext v-if="state === 'offer'" :name="t('kite.choir.offer.name')" :what="t('kite.choir.offer.what')" :label="t('kite.next.choirGo')" :later="aiOptional() ? t('kite.choir.offer.no') : null" drawn="voices" :attrs="{ 'data-flight-choir-offer': '' }" :later-attrs="{ 'data-flight-choir-no': '', disabled: hiding }" data-flight-choir-row="offer" @go="$emit('ask', row.offer)" @later="no" />
        <FlightNext v-else-if="making" :name="t('kite.choir.making.name')" :what="row.request.startsAfter ? t('kite.choir.making.tomorrow') : t('kite.choir.making.ready', { n: done, total: voices.length || row.parts })" :done="done / (voices.length || 1)" drawn="voices" data-flight-choir-row="making" />
        <FlightNext v-else-if="state === 'ready'" :name="t('kite.choir.ready')" :what="t('kite.next.choirHow')" :label="t('kite.next.choirHear')" drawn="voices" :attrs="{ 'data-flight-choir-hear': '' }" data-flight-choir-row="ready" @go="$emit('hear', row.request)" />
        <FlightNext v-else-if="state === 'failed'" :name="t('kite.choir.failed.name')" :what="t('kite.choir.failed.saved') + (failure.counted === false ? ' ' + t('kite.choir.failed.free') : '')" :label="row.offer ? t('common.tryAgain') : null" drawn="voices" :attrs="{ 'data-flight-choir-again': '' }" role="status" data-flight-choir-row="failed" @go="again" />`,
};

/** The one yes: what it is, how long, what it costs, and (until they've agreed) what is kept. In the end card's place; nothing is sent before it. */
export const FlightChoirAsk = {
    components: { Agreement: defineAsyncComponent(() => import('../views/beta.js').then((m) => m.Agreement)), Icon, TurnstileBox },
    props: { flown: { type: Object, required: true }, template: { type: Object, required: true }, offer: { type: Object, required: true }, minutes: { type: Number, required: true } },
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
        <div v-if="reading" class="flex flex-col gap-4 text-start" data-flight-choir-terms>
            <h2 class="fly-title">{{ terms.title }}</h2>
            <div class="overflow-y-auto outline-none" style="max-height: 46dvh;" :style="paperText" tabindex="0" role="region" :aria-label="terms.title"><Agreement :agreement="terms" /></div>
            <button type="button" class="fly-btn is-soft self-start" data-flight-choir-terms-back @click="reading = false">{{ t('common.back') }}</button>
        </div>
        <div v-else class="flex flex-col gap-4 text-start">
            <h2 id="flight-choir-ask" class="fly-title">{{ t('kite.choir.ask.name') }}</h2>
            <p class="text-[1.0625rem] leading-[1.4]" style="text-wrap: pretty;">{{ about }}</p>
            <ul class="fly-points">
                <li><Icon name="clock" :size="18" class="shrink-0" />{{ wait }}</li>
                <li><Icon name="check" :size="18" class="shrink-0" />{{ cost }}</li>
            </ul>
            <p class="fly-small" data-flight-choir-small><template v-if="!agreed">{{ t('kite.choir.ask.small') }}</template><template v-else>{{ offer.from === 'voice' ? t('kite.choir.ask.saved') : t('kite.choir.ask.agreed') }}</template> <button type="button" class="fly-link is-inline" data-flight-choir-read @click="read">{{ t('kite.choir.ask.terms') }}</button></p>
            <TurnstileBox v-if="siteKey" :key="round" :site-key="siteKey" class="flex justify-center" @token="token = $event" @failed="token = null" />
            <p v-if="problem" role="alert" class="fly-problem" data-flight-choir-problem>{{ problem }}</p>
            <div class="flex flex-col-reverse gap-3 sm:flex-row">
                <button type="button" class="fly-btn is-soft sm:w-[175px]" :disabled="busy" data-flight-choir-close @click="$emit('close')">{{ t('common.notNow') }}</button>
                <button type="button" class="fly-btn min-w-0 sm:flex-1" :disabled="busy || (!!siteKey && !token)" :aria-busy="busy" data-flight-choir-yes @click="go">{{ agreed ? t('kite.choir.ask.make') : t('kite.choir.ask.agree') }}</button>
            </div>
        </div>`,
};

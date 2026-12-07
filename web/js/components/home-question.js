// Home's one question (js/home-question.js says when and which; Hillel's option 1a, 2026-12-06): the question, a box to
// answer in, Send (outline: the plan keeps Home's one primary) and Not now, in the plan's featured band, or on a phone's
// short Home in a card of its own. It opens up once something is typed: what goes, and a guest's optional email. Sent
// through Contact us's support.create, the answer and the question's key only. A failed send keeps the words. Loaded when due.

import { api, ApiError } from '../api.js';
import { homeQuestion, holdOthers, notNow, seen, sent } from '../home-question.js';
import { formatWait, t, tk } from '../i18n.js';
import { account } from '../stores/account.js';
import { TurnstileBox } from '../turnstile.js';
import { Notice } from './form.js';

const WORDS = { away: tk('home.question.away'), firstWeek: tk('home.question.firstWeek'), regular: tk('home.question.regular') };
const REFUSED = { turnstile_required: tk('contact.refused.check'), turnstile_failed: tk('contact.refused.check'), offline: tk('common.offline') };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const HomeQuestion = {
    components: { Notice, TurnstileBox },
    emits: ['gone'],
    data: () => ({ opened: homeQuestion.text !== '', busy: false, refusal: null, emailWrong: false, website: '', turnstile: null, turnstileKey: 0 }),
    setup: () => ({ account, homeQuestion, WORDS }),
    template: `
        <div v-if="homeQuestion.state === 'sent'" ref="thanks" tabindex="-1" class="col-span-full w-full outline-none" role="status" data-home-question="sent">
            <p class="font-semibold leading-snug text-cream" data-plan-title>{{ t('home.question.thanks') }}</p>
            <p v-if="homeQuestion.canReply" class="mt-1 text-sm text-muted" data-question-reply>{{ t('home.question.reply') }}</p>
        </div>
        <form v-else-if="homeQuestion.key" class="relative col-span-full grid w-full grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 min-[900px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)_auto]" :class="open ? 'min-[900px]:items-start' : 'min-[900px]:items-center'" novalidate data-home-question="ask" :data-question="homeQuestion.key" :data-open="open ? '' : null" @submit.prevent="send">
            <div class="min-w-0">
                <p class="t-section" data-plan-eyebrow>{{ t('home.question.eyebrow') }}</p>
                <label :for="uid + '-answer'" class="mt-1 block font-semibold leading-snug text-cream" data-plan-title>{{ t(WORDS[homeQuestion.key]) }}</label>
            </div>
            <div class="min-w-0 space-y-3">
                <textarea :id="uid + '-answer'" v-model="homeQuestion.text" :rows="open ? 3 : 1" maxlength="5000" class="input block resize-none" :class="open ? '' : 'h-12 overflow-hidden whitespace-nowrap rounded-[var(--r-control)]'" :placeholder="t('home.question.placeholder')" :aria-describedby="open ? uid + '-goes' : null" data-question-answer @input="opened = true"></textarea>
                <template v-if="open">
                    <div v-if="!account.me" class="space-y-1.5" data-question-email>
                        <label :for="uid + '-email'" class="block text-sm text-muted"><span class="font-semibold text-cream">{{ t('contact.email') }}</span> {{ t('contact.emailOptional') }}</label>
                        <input :id="uid + '-email'" v-model="homeQuestion.email" type="email" inputmode="email" autocomplete="email" class="input" :placeholder="t('contact.emailPlaceholder')" :aria-invalid="emailWrong ? 'true' : null" :aria-describedby="emailWrong ? uid + '-email-wrong' : null" @input="emailWrong = false" />
                        <p v-if="emailWrong" :id="uid + '-email-wrong'" class="text-sm text-bad" role="alert">{{ t('contact.need.validEmail') }}</p>
                    </div>
                    <p :id="uid + '-goes'" class="text-sm text-muted" data-question-goes>{{ account.me ? t('home.question.goesMember') : t('home.question.goesGuest') }}</p>
                    <!-- Left empty by people; bots fill it in. -->
                    <div class="absolute -start-[9999px]" aria-hidden="true"><label>{{ t('auth.nickname') }}<input v-model="website" tabindex="-1" autocomplete="off" /></label></div>
                    <TurnstileBox v-if="account.config?.turnstileSiteKey" :key="turnstileKey" :site-key="account.config.turnstileSiteKey" @token="turnstile = $event" @failed="turnstile = null" />
                </template>
                <Notice v-if="refusal" tone="bad" data-question-refused>{{ refusal }}</Notice>
            </div>
            <div class="flex items-center gap-2">
                <button type="submit" class="btn-secondary btn-sm min-h-11" :disabled="!ready || busy" data-question-send>{{ busy ? t('contact.sending') : t('common.send') }}</button>
                <button type="button" class="btn-ghost btn-sm min-h-11" :disabled="busy" data-question-later @click="later">{{ t('common.notNow') }}</button>
            </div>
        </form>`,
    computed: {
        uid: (vm) => 'home-question-' + vm.$.uid,
        /** Opened by the first letter typed, and open from then on, so it doesn't jump as words are rubbed out. */
        open: (vm) => vm.opened,
        /** The server takes 2 letters or more. */
        ready: () => homeQuestion.text.trim().length >= 2,
    },
    mounted() {
        holdOthers(homeQuestion.state === 'ask');
        if (homeQuestion.state !== 'ask') return;
        // Seen once half of it is on screen: below the fold and never reached, it hasn't been asked.
        this.observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && this.markSeen(), { threshold: 0.5 });
        this.observer.observe(this.$el);
    },
    unmounted() {
        this.observer?.disconnect();
        holdOthers(false);
    },
    methods: {
        markSeen() {
            this.observer?.disconnect();
            if (homeQuestion.state === 'ask') seen();
        },
        later() {
            notNow();
            holdOthers(false);
            this.$emit('gone');
        },
        async send() {
            if (!this.ready || this.busy) return;
            const email = homeQuestion.email.trim();
            if (!account.me && email && !EMAIL.test(email)) {
                this.emailWrong = true;
                return;
            }
            this.busy = true;
            this.refusal = null;
            try {
                await api.support.create({
                    body: {
                        message: homeQuestion.text.trim(),
                        moment: 'home',
                        question: homeQuestion.key,
                        ...(!account.me && email ? { email } : {}),
                        website: this.website,
                        ...(this.turnstile ? { turnstileToken: this.turnstile } : {}),
                    },
                });
                sent({ canReply: !!account.me?.email || (!account.me && !!email) });
                holdOthers(false);
                this.$nextTick(() => this.$refs.thanks?.focus({ preventScroll: true }));
            } catch (error) {
                // Their words stay in the box, whatever went wrong.
                if (!(error instanceof ApiError)) console.error('The answer did not send', error);
                if (error.code === 'validation_failed' && error.errors?.email) this.emailWrong = true;
                else if (error.code === 'rate_limited') this.refusal = t('contact.refused.wait', { wait: formatWait(error.retryAfter ?? 600) });
                else this.refusal = t(REFUSED[error.code] ?? tk('contact.refused.other'));
                this.turnstile = null;
                this.turnstileKey++;
            } finally {
                this.busy = false;
            }
        },
    },
};

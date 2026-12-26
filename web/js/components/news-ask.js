// "Want to hear when there's something new?" (Hillel, 2026-12-24: "just show a card on app screen for user to decide"): one card on
// Home with two buttons of the same size and look, nothing chosen for them. It's one of Home's one-card-a-visit cards
// (js/home-card-slot.js) and never comes up beside another ask: then it waits for the next visit. Whom it's for, and what closing
// it means, is js/news-emails.js; the words are kept by version with a yes.

import { askHeld, askHold, askSeen } from '../asks.js';
import { homeCardSlot } from '../home-card-slot.js';
import { answerNews, newsQuestionDue, shutNewsQuestion } from '../news-emails.js';
import { Notice } from './form.js';
import { Icon } from './icon.js';
import { toast } from './ui.js';
import { t } from '../i18n.js';

const ASK = 'news_emails'; // its name among the app's asks (js/asks.js)

export const NewsAsk = {
    components: { Icon, Notice },
    mixins: [homeCardSlot],
    data: () => ({ up: false, waits: false, busy: false, failed: false }),
    template: `
        <section v-if="cardShown" tabindex="-1" class="card pa-sheet relative p-5 outline-none md:p-7" aria-labelledby="news-ask" data-news-ask>
            <h2 id="news-ask" class="pe-10 text-xl leading-snug font-bold text-balance text-cream">{{ t('newsEmails.question') }}</h2>
            <p class="mt-1 text-sm text-pretty wrap-anywhere text-muted">{{ t('newsEmails.hint') }}</p>
            <div class="mt-4 grid auto-rows-fr grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3 md:max-w-sm">
                <button type="button" class="btn-secondary justify-center px-3! text-center leading-tight whitespace-normal!" :disabled="busy" data-news-yes @click="answer(true)">{{ t('newsEmails.yes') }}</button>
                <button type="button" class="btn-secondary justify-center px-3! text-center leading-tight whitespace-normal!" :disabled="busy" data-news-no @click="answer(false)">{{ t('newsEmails.no') }}</button>
            </div>
            <Notice v-if="failed" tone="bad" class="mt-3">{{ t('newsEmails.failed') }}</Notice>
            <button type="button" class="absolute end-2 top-2 grid h-11 w-11 place-items-center rounded-full text-cream" :aria-label="t('common.close')" data-news-shut @click="shutNewsQuestion"><Icon name="close" :size="20" /></button>
        </section>`,
    setup: () => ({ shutNewsQuestion }),
    computed: {
        /** Another ask is up, or was this visit. */
        shown: (vm) => newsQuestionDue() && (vm.up || !(vm.waits || askHeld(ASK))),
        otherAsk: () => askHeld(ASK),
    },
    watch: {
        otherAsk: {
            immediate: true,
            handler(on) {
                if (on) this.waits = true;
            },
        },
        cardShown: {
            immediate: true,
            handler(on) {
                this.up = on;
                askHold(ASK, on); // the others step aside while it's up
            },
        },
    },
    unmounted() {
        askHold(ASK, false);
    },
    methods: {
        /** On screen (js/home-card-slot.js): the day's ask, so the others rest till tomorrow. */
        onScreen() {
            askSeen(ASK);
        },
        async answer(on) {
            if (this.busy) return;
            this.busy = true;
            this.failed = false;
            try {
                await answerNews(on, 'card');
                if (on) toast(t('newsEmails.thanks'));
            } catch (error) {
                console.warn('The answer about news was not saved', error);
                this.failed = true;
            } finally {
                this.busy = false;
            }
        },
    },
};

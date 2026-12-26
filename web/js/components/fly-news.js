// Fly the Song's announcement on Home (Hillel, 2026-12-24: news is told in the app): one card for people who were here before the
// game, in the everyday Fly the Song card's place (components/fly-card.js) until it's closed, one of its buttons is tapped or
// they've flown (js/fly-news.js). Then the question about news by email may stand there (components/news-ask.js). A still painting,
// no words on it; the pictures are drawn by server/tool/link_cards.py announce.

import { contactPath } from '../feedback.js';
import { doneWithFlyNews } from '../fly-news.js';
import { navigate } from '../router.js';
import { count } from '../usage.js';
import { Icon } from './icon.js';

const GAME = '/fly-the-song';
const TWINKLE = `${GAME}?song=twinkle-twinkle-little-star`; // where newcomers begin

export const FlyNews = {
    components: { Icon },
    data: () => ({ TWINKLE, picture: true }),
    template: `
        <section class="card pa-sheet relative flex flex-col p-3 md:min-h-68 md:flex-row md:items-stretch md:p-3.5" aria-labelledby="fly-news" data-fly-news>
            <!-- Its words beside the picture, never on it (docs/design-rules.md, titles over a picture). -->
            <picture v-if="picture" class="block overflow-hidden rounded-lg md:relative md:w-[45%] md:shrink-0">
                <source media="(min-width: 768px)" srcset="/icons/fly/announce-wide.avif" type="image/avif" />
                <source media="(min-width: 768px)" srcset="/icons/fly/announce-wide.webp" type="image/webp" />
                <source srcset="/icons/fly/announce-phone.avif" type="image/avif" />
                <img src="/icons/fly/announce-phone.webp" alt="" width="780" height="440" decoding="async" class="block w-full object-cover md:absolute md:inset-0 md:h-full" style="aspect-ratio: 39 / 22; object-position: 42% 47%;" data-fly-news-picture @error="picture = false" />
            </picture>
            <div class="flex min-w-0 flex-1 flex-col justify-center px-2 pt-5 pb-2 md:px-8 md:py-8">
                <p class="t-section" :class="picture ? 'md:pe-12' : 'pe-12'">{{ t('flyNews.new') }}</p>
                <h2 id="fly-news" class="mt-1 text-2xl font-semibold text-balance text-cream md:text-3xl">{{ t('kite.title') }}</h2>
                <p class="mt-2 text-balance text-cream" data-fly-news-line>{{ t('flyNews.line') }}</p>
                <div class="mt-5 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-3">
                    <a :href="TWINKLE" class="btn-primary justify-center" data-fly-news-go @click.prevent="fly">{{ t('flyNews.go') }}</a>
                    <a :href="tellHref" class="btn-ghost justify-center px-3 text-center leading-tight whitespace-normal! md:whitespace-nowrap!" data-fly-news-tell @click.prevent="tell">{{ t('flyNews.tell') }}</a>
                </div>
            </div>
            <button type="button" class="absolute end-5 top-5 grid h-11 w-11 place-items-center rounded-full bg-panel text-cream md:end-2 md:top-2" :aria-label="t('common.close')" data-fly-news-close @click="close"><Icon name="close" :size="20" /></button>
        </section>`,
    computed: {
        /** Contact us, already about the game: its page goes along with the message, shown there as what's sent. */
        tellHref: () => contactPath({ from: '/', topic: 'idea', page: GAME }),
    },
    mounted() {
        count('fly_news_shown');
    },
    methods: {
        fly() {
            count('fly_news_tap');
            doneWithFlyNews();
            navigate(TWINKLE);
        },
        tell() {
            doneWithFlyNews();
            navigate(this.tellHref);
        },
        async close() {
            count('fly_news_close');
            doneWithFlyNews();
            await this.$nextTick();
            document.querySelector('[data-news-ask]')?.focus({ preventScroll: true }); // the question, if it took the place: a keyboard goes with it
        },
    },
};

// Home's one card for Fly the Song (js/fly-song.js; the fly_song switch): the game's own picture, its name and what you do,
// all one link into the game. Straight under what leads Home, for everyone (views/projects.js); its button is a second one, never the main one.
// The picture is Hillel's painted meadow, wide (tool/app_pictures.py), the plane's dotted path and the game's own painted ring over it.
// Once they've flown, it says what's next, as the game's start does there: the harmony over their own last flight (js/flight-offer.js), while its
// take is here and another voice is theirs to add. By night it's the lake, with the plane a small picture of its own (css/painted.css).

import { flySongOn } from '../fly-song.js';
import { locale, t } from '../i18n.js';
import { savedRange } from '../public/saved-range.js';
import { navigate } from '../router.js';
import { account } from '../stores/account.js';
import { learning } from '../stores/learning.js';
import { projects } from '../stores/projects.js';
import { count } from '../usage.js';
import { Icon } from './icon.js';

const PICTURE = '/icons/app/fly.webp';
const PATH = 'M486 336 C 556 306, 622 262, 676 220'; // from the plane's nose to the middle of the ring

export const FlyCard = {
    components: { Icon },
    setup: () => ({ PATH }),
    data: () => ({ picture: PICTURE, seen: false, offer: null, reading: false }),
    template: `
        <a :href="href" class="card-interactive flex flex-col overflow-hidden md:flex-row md:items-stretch" aria-labelledby="fly-card" aria-describedby="fly-card-line" data-fly-card @click.prevent="open">
            <!-- Its words beside the picture, never on it (docs/design-rules.md, titles over a picture). -->
            <span v-if="picture" class="pa-fly relative block h-40 overflow-hidden md:shrink-0"><span class="pa-fly-in">
                <picture><source srcset="/icons/app/fly.avif" type="image/avif" /><img :src="picture" alt="" width="1280" height="472" loading="lazy" decoding="async" class="block size-full object-cover" data-fly-picture @error="picture = null" /></picture>
                <svg viewBox="0 0 1280 472" fill="none" class="absolute inset-0 size-full" aria-hidden="true"><path :d="PATH" stroke="#3a2b28" stroke-opacity=".3" stroke-width="13" stroke-linecap="round" stroke-dasharray="0 25" /><path :d="PATH" stroke="#fffcf5" stroke-width="9.5" stroke-linecap="round" stroke-dasharray="0 25" /></svg>
                <i class="pa-fly-ring" aria-hidden="true"></i><i class="pa-plane" aria-hidden="true"></i>
            </span></span>
            <div class="flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-5">
                <h2 id="fly-card" class="text-lg font-semibold text-cream">{{ t('kite.title') }}</h2>
                <p id="fly-card-line" class="text-sm text-pretty text-muted" :class="reading ? 'invisible' : ''" :data-fly-next="offer?.song ?? null">{{ line }}</p>
                <span class="btn-secondary mt-2 self-start" :class="reading ? 'invisible' : ''" aria-hidden="true" data-fly-go><Icon name="plane" :size="16" />{{ go }}</span>
            </div>
        </a>`,
    computed: {
        href: (vm) => (vm.offer ? `/fly-the-song?song=${encodeURIComponent(vm.offer.song)}` : '/fly-the-song'),
        line() {
            if (!this.offer) return t('home.fly.line');
            const { part, round } = this.offer;
            const song = this.offer.song === 'twinkle-twinkle-little-star' ? t('home.fly.twinkle') : this.offer.title; // as everyone calls it
            // Inside a sentence: "Sing the alto".
            return round ? t('home.fly.round', { song }) : t('home.fly.harmony', { song, part: part.replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLocaleLowerCase(locale.lang)) });
        },
        go: (vm) => (!vm.offer ? t('home.fly.go') : vm.offer.round ? t('kite.next.roundGo') : t('home.fly.harmonyGo')),
        /** What the offer hangs on: the flights here, and whose they are (a third voice is Plus's). Empty with none. */
        flown() {
            const flights = projects.list.filter((project) => project.flownAt).map((project) => `${project.id}:${project.flownAt}:${project.transpose ?? 0}`);
            return flights.length ? [...flights, account.me?.id, account.me?.plan, !!account.config, !!learning.loaded].join() : '';
        },
    },
    watch: {
        flown: { immediate: true, handler: 'read' },
    },
    mounted() {
        // Seen, once the server has said the game is open: on a first visit the card is there a moment before that (js/fly-song.js flyCardShown).
        this.$watch(flySongOn, (on) => {
            if (!on || this.seen) return;
            this.seen = true;
            count('home_fly_shown');
        }, { immediate: true });
    },
    methods: {
        /** The offer, read again as the flights change; its words wait the moment it takes, so they never change in sight. */
        async read(flown) {
            if (!flown) return void Object.assign(this, { offer: null, reading: false });
            this.reading = !this.offer;
            let offer = null;
            try {
                const { harmonyOffer } = await import('../flight-offer.js');
                offer = await harmonyOffer(projects.list, learning.progress?.range ?? savedRange());
            } catch (error) {
                console.warn('What to fly next was not read', error);
            }
            if (this.flown === flown) Object.assign(this, { offer, reading: false });
        },
        open() {
            count('home_fly_tap');
            navigate(this.href);
        },
    },
};

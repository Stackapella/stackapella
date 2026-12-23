// Home's one card for Fly the Song (js/fly-song.js; the fly_song switch): the game's own picture, its name and what you do,
// all one link into the game. Straight under what leads Home, for everyone (views/projects.js); its button is a second one, never the main one.
// The picture is a still of a flight, cut by server/tool/link_cards.py fly.

import { flySongOn } from '../fly-song.js';
import { navigate } from '../router.js';
import { count } from '../usage.js';

const PICTURE = '/icons/og/fly/fly-the-song-home.jpg';

export const FlyCard = {
    data: () => ({ picture: PICTURE, seen: false }),
    template: `
        <a href="/fly-the-song" class="card-interactive flex flex-col overflow-hidden md:flex-row md:items-stretch" aria-labelledby="fly-card" aria-describedby="fly-card-line" data-fly-card @click.prevent="open">
            <!-- Its words beside the picture, never on it (docs/design-rules.md, titles over a picture). -->
            <img v-if="picture" :src="picture" alt="" width="800" height="400" loading="lazy" decoding="async" class="block h-40 w-full object-cover md:h-44 md:w-96 md:shrink-0" style="object-position: 50% 40%;" data-fly-picture @error="picture = null" />
            <div class="flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-5">
                <h2 id="fly-card" class="text-lg font-semibold text-cream">{{ t('kite.title') }}</h2>
                <p id="fly-card-line" class="text-sm text-pretty text-muted">{{ t('home.fly.line') }}</p>
                <span class="btn-secondary mt-2 self-start" aria-hidden="true" data-fly-go>{{ t('home.fly.go') }}</span>
            </div>
        </a>`,
    mounted() {
        // Seen, once the server has said the game is open: on a first visit the card is there a moment before that (js/fly-song.js flyCardShown).
        this.$watch(flySongOn, (on) => {
            if (!on || this.seen) return;
            this.seen = true;
            count('home_fly_shown');
        }, { immediate: true });
    },
    methods: {
        open() {
            count('home_fly_tap');
            navigate('/fly-the-song');
        },
    },
};

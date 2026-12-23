// Home's one card for Fly the Song (js/fly-song.js; the fly_song switch): the game's own picture, its name and what you do,
// all one link into the game. Under the lesson, what they came for and their songs, never above them (views/projects.js).
// The picture is a still of a flight, cut by server/tool/link_cards.py fly.

import { navigate } from '../router.js';
import { count } from '../usage.js';

const PICTURE = '/icons/og/fly/fly-the-song-home.jpg';

export const FlyCard = {
    data: () => ({ picture: PICTURE }),
    template: `
        <a href="/fly-the-song" class="card-interactive flex flex-col overflow-hidden md:flex-row md:items-stretch" aria-labelledby="fly-card" aria-describedby="fly-card-line" data-fly-card @click.prevent="open">
            <!-- Its words beside the picture, never on it (docs/design-rules.md, titles over a picture). -->
            <img v-if="picture" :src="picture" alt="" width="800" height="400" loading="lazy" decoding="async" class="block h-40 w-full object-cover md:h-44 md:w-96 md:shrink-0" style="object-position: 50% 40%;" data-fly-picture @error="picture = null" />
            <div class="flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-5">
                <div class="flex items-start justify-between gap-3"><h2 id="fly-card" class="text-lg font-semibold text-cream">{{ t('kite.title') }}</h2><span class="go-corner" aria-hidden="true"></span></div>
                <p id="fly-card-line" class="text-sm text-pretty text-muted">{{ t('home.fly.line') }}</p>
            </div>
        </a>`,
    mounted() {
        count('home_fly_shown');
    },
    methods: {
        open() {
            count('home_fly_tap');
            navigate('/fly-the-song');
        },
    },
};

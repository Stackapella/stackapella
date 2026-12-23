// The words at the picture's foot in Fly the Song, while it's sung, watched again or sung with a friend (flight-words.js draws them). `draw({ course, beat })`
// each frame: the page isn't made again for a syllable.

import { wordsCard } from '../flight-words.js';

export const FlightWords = {
    methods: {
        draw({ course, beat }) {
            if (this.course !== course) {
                this.card?.away();
                this.course = course;
                this.card = wordsCard(this.$refs.place, course, { still: matchMedia('(prefers-reduced-motion: reduce)').matches });
            }
            this.card.show(beat);
        },
    },
    unmounted() {
        this.card?.away();
    },
    template: `
        <div class="pointer-events-none absolute inset-x-0" style="padding: 0 max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left)); bottom: max(clamp(8px, 10vh - 31px, 20px), env(safe-area-inset-bottom));"><div ref="place" data-kite-words></div></div>`,
};

// The words in Fly the Song, coming in along the staff, while it's sung or watched again (flight-words.js). `draw(course, beat, { scene, line, counts })` each frame, and `ready(course, scene)`
// while the first note is waited for, a little of them painted at a time: the page isn't made again for a syllable. `line`: where a flight stopped was gone on from (flight-pause.js); `counts`: whether the count is written.

import { wordsInPicture } from '../flight-words.js';

export const FlightWords = {
    methods: {
        of(course) {
            if (this.course !== course) {
                this.words?.away();
                this.course = course;
                this.words = wordsInPicture(this.$refs.place, course, { kept: (this.kept ??= new Map()), still: matchMedia('(prefers-reduced-motion: reduce)').matches });
            }
            return this.words;
        },
        ready(course, scene) {
            return this.of(course).ready(3, scene);
        },
        draw(course, beat, how) {
            this.of(course).show(beat, how);
        },
    },
    unmounted() {
        this.words?.away();
    },
    template: '<div ref="place" class="pointer-events-none absolute inset-0" data-kite-words></div>',
};

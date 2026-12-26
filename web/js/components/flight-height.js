// The way to the note, for whoever can't see it (docs/kite-game-plan.md, "Reading the height"): held off the note, "Higher" or "Lower" is said to a
// screen reader. The picture itself shows the notes to come (flight-notes.js) and says sharp or flat by where the plane is in its ring (flight-middle.js): no word stands over it (Hillel,
// 2026-12-23: it "feels very out of place"), and nothing is drawn here, also for the seconds the phone has the picture away: the words and their lines go on at their notes' heights.
//
// The view calls `draw({ course, state, scene, position })` on each of its frames, `position` the audio clock's beat: nothing
// here keeps time. When the word comes and goes is flight-sign.js's.

import { tk } from '../i18n.js';
import { flightSign } from '../flight-sign.js';

const WAY_WORDS = { higher: tk('kite.height.higher'), lower: tk('kite.height.lower') };

export const FlightHeight = {
    setup: () => ({ WAY_WORDS }),
    data: () => ({ way: null }),
    created() {
        this.sign = flightSign();
    },
    methods: {
        /** One frame. `position` is the beat heard now; `scene` is null while there's no picture. */
        draw({ course, state, scene, position }) {
            this.way = this.sign.at(state, course, position, scene?.hold ?? null)?.way ?? null;
        },
    },
    template: `
        <div class="pointer-events-none absolute inset-0" :data-flight-way="way">
            <p class="sr-only" aria-live="polite" data-kite-hint>{{ way ? t(WAY_WORDS[way]) : '' }}</p>
        </div>`,
};

// Our host's welcome back on Home (js/welcome-back.js): a slim row over the lead card, the lessons' own player (Play, her words
// as captions, Skip), never a card of its own. Drawn only when the clip is already listed here as Home opens, so nothing
// appears late; the lists are asked for again for the next visit.

import { loadVoices, offeredVoices } from '../voice-clips.js';
import { BACK, welcomeBackDone, welcomeBackSlot } from '../welcome-back.js';
import { VoiceClips } from './voice-clips.js';

export const WelcomeBack = {
    components: { VoiceClips },
    data: () => ({ slot: null }),
    // Heard out or skipped, it stays for this visit with its Replay (Hillel, 2026-12-14: "a way to play again if needed").
    // chip: in the plan's header row (Home's top, option B, 2026-12-20); else a full-width row over the lead.
    props: { chip: Boolean },
    template: `<VoiceClips v-if="slot" :slots="[slot]" :chip="chip" wide data-welcome-back :data-slot="slot" @done="finish" />`,
    created() {
        const slot = welcomeBackSlot();
        this.slot = slot && offeredVoices([slot]).length ? slot : null;
        loadVoices(BACK);
    },
    methods: {
        finish() {
            welcomeBackDone();
        },
    },
};

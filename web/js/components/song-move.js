// Too low? Move it up (docs/first-song-plan.md, "The key"): one nervous hum can set Your first song's key too low, so day 2 asks
// for the first note once more, a little higher. Held, it's their new first part, in its key. Only a higher note moves the
// song; any other is asked for again, and Cancel leaves it as it was.

import { t } from '../i18n.js';
import { heldPart } from '../held-note.js';
import { heldSpans, lineSeconds, loadLine } from '../song-line.js';
import { keepPart } from '../your-song.js';
import { toast } from './ui.js';
import { VoiceCapture } from './voice-capture.js';

export const SongMove = {
    components: { VoiceCapture },
    props: {
        home: { type: Number, required: true }, // the song's key now (MIDI)
        color: { type: String, required: true },
    },
    emits: ['moved', 'cancel'],
    data: () => ({ tries: 0, said: '' }),
    template: `
        <section class="flex flex-col gap-5" aria-labelledby="song-move-title" data-song-move>
            <h1 id="song-move-title" ref="title" tabindex="-1" class="t-title text-cream outline-none">{{ t('yourSong.move.title') }}</h1>
            <VoiceCapture :key="tries" mode="note" calm asked :color="color" @found="found" />
            <p class="text-center text-cream" role="status" data-song-move-said>{{ said }}</p>
            <button type="button" class="btn-ghost self-center" data-song-move-cancel @click="$emit('cancel')">{{ t('common.cancel') }}</button>
        </section>`,
    mounted() {
        loadLine().catch((error) => console.info('The line will be read when it is needed', error?.message ?? error)); // ahead of the note
        this.$refs.title.focus({ preventScroll: true });
    },
    unmounted() {
        this.gone = true;
    },
    methods: {
        t,
        async found(note, clip) {
            const home = Math.round(note);
            if (home <= this.home) return this.again(t('yourSong.move.higher'));
            try {
                const line = await loadLine();
                const part = heldPart(clip, home, heldSpans(line), lineSeconds(line));
                if (this.gone) return; // cancelled meanwhile
                if (!part) return this.again(t('listening.nudge.unsteady'));
                await keepPart('held', part, { home, made: true, move: true });
                if (!this.gone) this.$emit('moved');
            } catch (error) {
                console.error('The song was not moved up', error);
                toast(t('common.didntWork'), { tone: 'error' });
                if (!this.gone) this.again('');
            }
        },
        /** Listening again, saying why. */
        again(why) {
            this.said = why;
            this.tries += 1;
        },
    },
};

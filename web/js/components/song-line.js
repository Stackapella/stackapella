// Day 1 of your first song, inside lesson 1 (docs/first-song-plan.md): the moment their note is found, on the same breath, the
// first line of Amazing Grace comes in around it, its words lit as they're sung. They're one of its four parts, and nothing is
// asked of them: it plays to its end whether or not they keep holding, and the mic isn't read while it does (it would hear the
// speaker). On the audio clock. `done` says whether it was heard to its end (Stop ends it early).
// `whole`: for someone who can't sing just now, the practice voices sing all four parts, and it can be heard again.

import { engine, unlock } from '../audio.js';
import { midiName } from '../dsp.js';
import { first } from '../funnel.js';
import { t } from '../i18n.js';
import { lineMix, lineWords } from '../song-line.js';
import { Icon } from './icon.js';

const IN_SECONDS = 0.15;
const OUT_SECONDS = 0.6;

export const SongLine = {
    // `line`: the song (js/song-line.js loadLine); `note`: what they're singing, as sung, so the song is in tune with them.
    components: { Icon },
    props: { line: { type: Object, required: true }, note: { type: Number, required: true }, whole: Boolean },
    emits: ['done'],
    data: () => ({ at: -1, ended: false }),
    setup: () => ({ midiName }),
    template: `
        <section v-if="whole" class="card w-full max-w-xl space-y-4 p-5" :aria-label="t('chordMoment.song.words')" data-song-line="whole">
            <p class="text-2xl font-semibold leading-snug" lang="en" translate="no" data-song-words><template v-for="(word, w) in wordGroups" :key="w"><span class="whitespace-nowrap"><span v-for="s in word" :key="s.i" class="transition-colors duration-150 motion-reduce:transition-none" :class="ended || s.i < lit ? 'text-cream' : s.i === lit ? '' : 'text-cream/40'" :style="!ended && s.i === lit ? { color: 'var(--color-accent)' } : null" :data-lit="s.i <= lit ? '' : null">{{ s.text.replace('--', '-') }}</span></span>{{ ' ' }}</template></p>
            <p v-if="ended" class="text-cream" role="status" data-song-line-yours>{{ t('yourSong.first.yours') }}</p>
            <button type="button" class="btn-secondary" data-song-line-play @click="ended ? play() : end(false)"><Icon :name="ended ? 'play' : 'stop'" :size="16" /> {{ ended ? t('chordMoment.again') : t('yourSong.stop') }}</button>
        </section>
        <section v-else class="flex flex-col items-center gap-5 py-4 text-center" aria-labelledby="song-line-title" data-song-line>
            <p class="t-hero" style="color: var(--color-accent-strong)" translate="no" data-note>{{ midiName(Math.round(note)) }}</p>
            <h1 id="song-line-title" class="text-[17px] font-semibold text-cream" role="status">{{ t('chordMoment.song.sounding') }}</h1>
            <p class="max-w-md text-3xl font-semibold leading-snug" lang="en" translate="no" :aria-label="t('chordMoment.song.words')" data-song-words>
                <template v-for="(word, w) in wordGroups" :key="w"><span class="whitespace-nowrap"><span v-for="s in word" :key="s.i" class="transition-colors duration-150 motion-reduce:transition-none" :class="s.i === lit ? '' : s.i < lit ? 'text-cream' : 'text-cream/40'" :style="s.i === lit ? { color: 'var(--color-accent)' } : null" :data-lit="s.i <= lit ? '' : null">{{ s.text.replace('--', '-') }}</span></span>{{ ' ' }}</template>
            </p>
            <p class="text-sm text-muted">{{ t('yourSong.first.air') }}</p>
            <button type="button" class="link-quiet min-h-11 text-sm" data-song-line-stop @click="end(false)">{{ t('yourSong.stop') }}</button>
        </section>`,
    computed: {
        words() {
            return lineWords(this.line);
        },
        /** The words, each its syllables (a hyphen joins them), so a line breaks between words, never inside one. */
        wordGroups() {
            const groups = [];
            let open = false;
            this.words.forEach((s, i) => {
                if (!open) groups.push([]);
                groups.at(-1).push({ text: s.text, i });
                open = s.text.endsWith('-');
            });
            return groups;
        },
        /** The syllable sung now (-1 before the tune starts). */
        lit() {
            return this.words.findLastIndex((s) => this.at >= s.seconds - 0.02);
        },
    },
    mounted() {
        this.play();
    },
    unmounted() {
        this.left = true;
        this.halt();
    },
    methods: {
        async play() {
            this.ended = false;
            if (this.whole) await unlock(); // the note finder's mic has it running already, and waits for nothing
            if (this.left) return;
            const ctx = engine.ctx;
            if (ctx?.state !== 'running') return this.end(false); // a paused context never ends what it's given
            const { samples, sampleRate } = lineMix(this.line, this.note, engine.sampleRate, { without: this.whole ? [] : ['held'] });
            const source = ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            const gain = ctx.createGain();
            const start = ctx.currentTime + 0.03;
            const stop = start + samples.length / sampleRate;
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(1, start + IN_SECONDS);
            gain.gain.setValueAtTime(1, stop - OUT_SECONDS);
            gain.gain.linearRampToValueAtTime(0, stop);
            source.connect(gain).connect(engine.playBus);
            source.onended = () => this.end(true);
            this.source = source;
            source.start(start);
            const follow = () => {
                this.at = Math.max(0, ctx.currentTime - start);
                this.frame = requestAnimationFrame(follow);
            };
            this.frame = requestAnimationFrame(follow);
        },
        halt() {
            cancelAnimationFrame(this.frame);
            if (this.source) this.source.onended = null;
            this.source?.stop();
            this.source = null;
        },
        /** Once: heard to its end, or stopped. */
        end(heard) {
            if (this.left || this.ended) return;
            this.ended = true;
            this.halt();
            if (heard && !this.whole) first('f_chord'); // the funnel: harmony heard to its end in lesson 1
            this.$emit('done', heard);
        },
    },
};

// Day one beside today (docs/first-week-plan.md change 4): on the first week's card (days 7 to 10), "Hear day one beside
// today" plays day one's note in its chord (the 2 seconds lesson 1 kept on this device, js/day-one-note.js), then the
// singer holds today's note inside the same chord while 2 seconds are taken, then both play, day one first. Everything
// is placed on the audio clock (never a timer); today's 2 seconds stay in memory only. Without day one's note the card
// says the two numbers instead (the skill line, change 3), so this shows only with one kept.

import { engine, openMic } from '../audio.js';
import { t } from '../i18n.js';
import { count } from '../usage.js';
import { chordMix, guidesAround } from './chord-moment.js';
import { Icon } from './icon.js';

const HOLD = 2; // seconds of today's note taken, as day one's
const LEAD = 0.8; // the chord sounds this long before today's 2 seconds are taken
const GAP = 0.6; // between day one and today

export const WeekThenNow = {
    components: { Icon },
    props: { kept: { type: Object, required: true } }, // day one's note: { samples, sampleRate, note, at }
    data: () => ({ phase: 'idle' }), // idle, dayOne, sing, both, done, blocked
    template: `
        <div class="space-y-2 border-t border-line pt-4" data-week-then-now :data-phase="phase">
            <p v-if="phase === 'sing'" class="text-sm text-cream" role="status">{{ t('wrap.week.thenNow.sing') }}</p>
            <p v-else-if="phase === 'dayOne'" class="text-sm text-muted" role="status">{{ t('wrap.week.thenNow.dayOne') }}</p>
            <p v-else-if="phase === 'both'" class="text-sm text-muted" role="status">{{ t('wrap.week.thenNow.both') }}</p>
            <p v-else-if="phase === 'done'" class="text-sm text-cream" role="status" data-week-then-now-done>{{ t('wrap.week.thenNow.done') }}</p>
            <p v-else-if="phase === 'blocked'" class="text-sm text-muted" role="status">{{ t('wrap.week.thenNow.noMic') }}</p>
            <button v-if="phase === 'idle' || phase === 'done'" type="button" class="btn-secondary" data-week-then-now-play @click="phase === 'done' ? playBoth() : start()"><Icon name="play" :size="16" />{{ phase === 'done' ? t('wrap.week.thenNow.again') : t('wrap.week.thenNow.start') }}</button>
        </div>`,
    mounted() {
        count('week_then_now_shown');
    },
    unmounted() {
        this.left = true;
        for (const source of this.sources ?? []) source.stop();
    },
    methods: {
        /** A clip in its chord, started at `at` on the audio clock; returns when it ends there. */
        play(mix, at) {
            const ctx = engine.ctx;
            const source = ctx.createBufferSource();
            source.buffer = engine.toBuffer(mix.samples, mix.sampleRate);
            source.connect(engine.playBus);
            source.start(at);
            this.sources = [...(this.sources ?? []), source];
            return at + mix.samples.length / mix.sampleRate;
        },
        /** Waits for the audio clock to pass `until` (read once a frame, never a timer). */
        waitFor(until) {
            return new Promise((done) => {
                const check = () => (this.left || engine.ctx.currentTime >= until ? done() : requestAnimationFrame(check));
                requestAnimationFrame(check);
            });
        },
        async start() {
            try {
                if (!(await openMic())) return void (this.phase = 'blocked');
            } catch (error) {
                console.warn('The mic did not open for day one beside today', error);
                return void (this.phase = 'blocked');
            }
            const ctx = engine.ctx;
            const note = this.kept.note;
            this.dayOneMix = chordMix({ samples: this.kept.samples, sampleRate: this.kept.sampleRate }, note);
            // Day one's note in its chord.
            this.phase = 'dayOne';
            const end = this.play(this.dayOneMix, ctx.currentTime + 0.05);
            await this.waitFor(end + GAP);
            if (this.left) return;
            // Today's: the chord on the same note, and 2 seconds taken while it rings.
            this.phase = 'sing';
            const sr = ctx.sampleRate;
            const at = ctx.currentTime + 0.05;
            const chord = guidesAround(note, LEAD + HOLD + 0.4, sr);
            this.play(chord, at);
            const from = Math.ceil((at + LEAD) * sr);
            let today;
            try {
                today = await engine.startCapture(from, from + Math.round(HOLD * sr));
            } catch (error) {
                console.warn('Today\'s note was not taken', error);
                this.phase = 'idle';
                return;
            }
            if (this.left) return;
            this.todayMix = chordMix({ samples: today.samples, sampleRate: today.sampleRate }, note);
            await this.playBoth();
        },
        /** Day one, then today, each in its chord. */
        async playBoth() {
            const ctx = engine.ctx;
            this.phase = 'both';
            const first = this.play(this.dayOneMix, ctx.currentTime + 0.05);
            const end = this.play(this.todayMix, first + GAP);
            await this.waitFor(end);
            if (this.left) return;
            this.phase = 'done';
            count('week_then_now_played');
        },
    },
};

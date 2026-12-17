// Your chord again (docs/first-week-plan.md, change 2; js/chord-again.js does the sums): on days 2 to 7, at the end of
// the day's first lesson, one quiet line, "Hear yesterday's chord. Sing your note inside it.", Start and Not today. Two
// guide voices sound the chord built on the note they found (it doesn't follow them this time) for 5 seconds, played on
// the audio clock, and the seconds they hold their note inside it are counted, also by the audio clock (never a timer).
// The result is a number in harmony terms, against day one; never "worse". Kept as numbers only (stores/learning.js
// keepChordAgain). Game mode restyles the result's bar as its power bar (input.css), no new row.

import { engine, openMic } from '../audio.js';
import { formatNumber, t } from '../i18n.js';
import { LISTEN_CLARITY } from '../listen.js';
import { hzToMidi, midiName } from '../dsp.js';
import { trackFrame } from '../pitchtrack.js';
import { count } from '../usage.js';
import { CHORD_SECONDS, compare, dayOne, measure, resultOf } from '../chord-again.js';
import { weekStart } from '../first-week.js';
import { learning, keepChordAgain } from '../stores/learning.js';
import { guidesAround } from './chord-moment.js';
import { dayOneNote } from '../day-one-note.js';
import { addDaySeven } from '../next-up.js';
import { claimOffer } from '../asks.js';
import { CHORD_SECONDS_FOR_IT, FROM_DAY, H1, lineAddress, lineSung, offerAllowed, offerRecord, offerShown, tuneKept } from '../harmony-line.js';
import { loadProjects, projects, startFromTemplate } from '../stores/projects.js';
import { loadTemplate } from '../templates.js';
import { navigate } from '../router.js';
import { Icon } from './icon.js';
import { Panel } from './lesson-ui.js';

/** Whole days since the start, on the device's own clock (0 on day one). */
const daysIn = (started, at = Date.now()) => (started ? Math.round((new Date(at).setHours(12, 0, 0, 0) - new Date(started).setHours(12, 0, 0, 0)) / 86400000) : null);

const RAMP_IN = 0.6;
const RAMP_OUT = 0.8;

export const ChordAgain = {
    components: { Icon, Panel },
    // note: the note they found (learning.progress.home); screen: the lesson end it's on (the offers' budget); home: a returning
    // guest's Home, before the wall (docs/coming-back-plan.md change 2), which greets them with their note.
    props: { note: { type: Number, required: true }, screen: { type: String, default: '' }, home: Boolean },
    emits: ['done', 'skip'],
    data: () => ({ phase: 'offer', heard: 0, result: null, first: null, promise: null, h1: null, opening: false }), // offer, sounding, result, blocked
    template: `
        <Panel tag="section" edge class="w-full max-w-xl space-y-3 p-5 text-start" aria-labelledby="chord-again-title" data-chord-again :data-phase="phase">
            <h2 id="chord-again-title" class="font-semibold text-cream">{{ home ? t('chordMoment.week.welcomeTitle') : t('chordMoment.week.title') }}</h2>
            <template v-if="phase === 'offer'">
                <p class="text-sm text-muted" :translate="home ? 'no' : null">{{ home ? t('chordMoment.week.welcome', { note: midiName(Math.round(note)) }) : t('chordMoment.week.body') }}</p>
                <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <button type="button" class="btn-secondary" data-chord-again-start @click="start"><Icon name="play" :size="16" />{{ t('chordMoment.week.start') }}</button>
                    <button type="button" class="link-quiet tap-44 text-sm" data-chord-again-skip @click="$emit('skip')">{{ t('chordMoment.week.notToday') }}</button>
                </div>
            </template>
            <template v-else-if="phase === 'sounding'">
                <p class="text-sm text-cream" role="status">{{ t('chordMoment.week.hold') }}</p>
                <div class="h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden="true" data-chord-again-bar><span class="block h-full rounded-full bg-cream/80 transition-[width] duration-200" :style="{ width: (heard / CHORD_SECONDS) * 100 + '%' }"></span></div>
            </template>
            <template v-else-if="phase === 'result'">
                <p class="text-cream" role="status" data-chord-again-result :data-compare="verdict">{{ resultLine }}</p>
                <div class="h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden="true" data-chord-again-bar><span class="block h-full rounded-full bg-cream/80" :style="{ width: (result.inTuneSeconds / CHORD_SECONDS) * 100 + '%' }"></span></div>
                <p v-if="verdict === 'same'" class="text-sm text-muted">{{ t('chordMoment.week.settles') }}</p>
                <!-- Your first harmony line (change 5): from day 4, after 3 of 5 seconds or more inside the chord. -->
                <div v-if="h1" class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3" data-h1-offer="chord">
                    <p class="text-sm text-cream">{{ t('course.h1.chord') }}</p>
                    <button type="button" class="btn-secondary btn-sm" :disabled="opening" data-h1-open @click="openLine">{{ t('course.h1.open') }}</button>
                </div>
                <!-- Day 2's promise (change 4): day 7 hears day one beside it (or sees the numbers, without the kept note). -->
                <div v-if="promise" class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3" data-chord-again-promise>
                    <p class="text-sm text-cream">{{ promise === 'hear' ? t('chordMoment.week.promiseHear') : t('chordMoment.week.promiseSee') }}</p>
                    <button type="button" class="link tap-44 text-sm" data-chord-again-calendar @click="addDaySeven(weekStart(learning.progress))">{{ t('chordMoment.week.calendar') }}</button>
                </div>
            </template>
            <p v-else class="text-sm text-muted" role="status">{{ t('chordMoment.week.noMic') }}</p>
        </Panel>`,
    setup: () => ({ CHORD_SECONDS, learning, addDaySeven, midiName, weekStart }),
    computed: {
        verdict() {
            return this.result ? compare(this.result, this.first) : null;
        },
        resultLine() {
            const seconds = formatNumber(this.result.inTuneSeconds);
            // Day one's number only beside a better one: never two numbers that read as worse (the kind line says the rest).
            if (this.verdict !== 'up') return t('chordMoment.week.result', { seconds });
            return t('chordMoment.week.resultVs', { seconds, first: formatNumber(this.first.inTuneSeconds) });
        },
    },
    mounted() {
        count('chord_again_shown');
        if (this.home) count('chord_again_shown:home');
    },
    unmounted() {
        this.left = true;
        cancelAnimationFrame(this.frame);
        this.source?.stop();
    },
    methods: {
        async start() {
            try {
                if (!(await openMic())) return void (this.phase = 'blocked');
            } catch (error) {
                console.warn('The mic did not open for the chord again', error);
                return void (this.phase = 'blocked');
            }
            if (this.left) return;
            this.first = dayOne(learning.progress?.chordAgain ?? []);
            this.sound();
        },
        /** The chord on their found note, faded in and out on the audio clock; their note measured while it rings. */
        sound() {
            this.phase = 'sounding';
            this.heard = 0;
            const ctx = engine.ctx;
            const total = CHORD_SECONDS + RAMP_IN + RAMP_OUT;
            const { samples, sampleRate } = guidesAround(this.note, total, engine.sampleRate);
            const source = ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            const gain = ctx.createGain();
            const at = ctx.currentTime + 0.05;
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(1, at + RAMP_IN);
            gain.gain.setValueAtTime(1, at + RAMP_IN + CHORD_SECONDS);
            gain.gain.linearRampToValueAtTime(0, at + total);
            source.connect(gain).connect(engine.playBus);
            this.source = source;
            source.start(at);
            // Counted only while the chord rings at full: from the end of its fade-in for CHORD_SECONDS, read on the audio clock.
            const from = at + RAMP_IN;
            const to = from + CHORD_SECONDS;
            let kept;
            let last = ctx.currentTime;
            const tick = () => {
                if (this.left) return;
                const now = ctx.currentTime;
                const dt = Math.max(0, Math.min(0.1, now - last));
                last = now;
                const frame = ctx.state === 'running' ? engine.inputFrame() : null;
                const read = frame ? trackFrame(frame, engine.sampleRate, { minClarity: LISTEN_CLARITY }) : null;
                if (now >= from && now < to) {
                    // A frame with no clear pitch counts as not in tune (its seconds pass, held or not).
                    kept = measure(kept, read?.hz > 0 ? hzToMidi(read.hz) : null, dt, this.note);
                    this.heard = Math.min(CHORD_SECONDS, kept?.inTune ?? 0);
                }
                if (now >= to) return this.finish(kept);
                this.frame = requestAnimationFrame(tick);
            };
            this.frame = requestAnimationFrame(tick);
        },
        /** Your first harmony line's offer here: their Michael, Row (or none yet), unless the line is sung or Home has today's offer. */
        async harmonyLine() {
            await loadProjects();
            const song = projects.list.find((p) => p.template?.id === H1.templateId && !p.deleted && !p.choir && !p.beta && !p.shared && tuneKept(p))
                ?? projects.list.find((p) => p.template?.id === H1.templateId && !p.deleted && !p.choir && !p.beta && !p.shared);
            if (!offerAllowed('chord', { sung: lineSung(song), record: offerRecord() }) || !claimOffer('h1:chord', this.screen || 'chord-again')) return null;
            offerShown('chord');
            return { projectId: song?.id ?? null };
        },
        /** Sing on the alto's first line: over their kept tune, or a new Michael, Row over the guide's. */
        async openLine() {
            this.opening = true;
            try {
                let id = this.h1.projectId;
                // A new Michael, Row keeps its written key (the tune F4 to D5): never fitted on the whole alto, whose second line
                // drops to A3 (ai-modal, content lead, 2026-11-24).
                if (!id) id = (await startFromTemplate(await loadTemplate(H1.templateId), { focusKey: H1.tuneKey, keyChosen: true })).id;
                count('h1_open');
                navigate(lineAddress(id));
            } catch (error) {
                console.warn('The harmony line did not open', error);
                this.opening = false;
            }
        },
        async finish(kept) {
            this.result = resultOf(kept ?? { inTune: 0, centsSum: 0, frames: 0 });
            this.phase = 'result';
            count('chord_again_done');
            if (this.verdict === 'up') count('chord_again_up');
            await keepChordAgain(this.result).catch((error) => console.warn('The chord again result was not kept', error));
            // Day 2 (the day after the start): the promise of day 7, heard if day one's note is kept on this device.
            const days = daysIn(weekStart(learning.progress));
            if (days === 1) this.promise = (await dayOneNote().catch(() => null)) ? 'hear' : 'see';
            if (days >= FROM_DAY && this.result.inTuneSeconds >= CHORD_SECONDS_FOR_IT) this.h1 = await this.harmonyLine().catch(() => null);
            this.$emit('done', this.result);
        },
    },
};

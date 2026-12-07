// A step's clips of a person speaking or singing (docs/human-voice-plan.md, task A; js/voice-clips.js): Play, its words as
// captions while it plays, and Skip. Never by itself, and nothing waits for it: what's offered is settled as the step
// opens, so nothing appears late; one that won't load or isn't ready within a second of Play goes quietly, keeping its
// room so nothing moves. The mic opening, an exercise starting or the step being left stops it (js/audio.js onHush).

import { engine, onHush, unlock } from '../audio.js';
import { clipCredit } from '../course-clips.js';
import { t, tk } from '../i18n.js';
import { count } from '../usage.js';
import { offeredVoices, READY_MS, voiceFile, voiceGone, voiceGroup, voiceSound } from '../voice-clips.js';
import { Icon } from './icon.js';
import { ReportVoice } from './report-voice.js';

const WORD = tk('voiceClip.word');
const SOUND = tk('voiceClip.sound');

/** `promise`, or a failure once READY_MS have passed (a screen's timer, never audio). */
const soon = (promise) => {
    let timer;
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('the clip was not ready in time')), READY_MS)));
    return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

export const VoiceClips = {
    components: { Icon, ReportVoice },
    props: { slots: { type: Array, required: true } },
    emits: ['gone'], // the clip that had the focus went: the step takes it
    data: (vm) => ({ clips: offeredVoices(vm.slots), failed: {}, starting: null, playing: null, reporting: null }),
    setup: () => ({ clipCredit }),
    template: `
        <section v-if="clips.length" class="card w-full max-w-xl divide-y divide-line" :class="clips.every(out) ? 'invisible' : ''" :aria-label="t('voiceClip.title')" data-voice-clips>
            <div v-for="clip in clips" :key="clip.slot" class="flex items-center gap-3 px-4 py-3" :class="out(clip) ? 'invisible' : ''" :data-voice-clip="clip.slot" :data-state="out(clip) ? 'gone' : playing === clip.slot ? 'playing' : 'ready'">
                <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full bubble bubble-clear" data-disc="play" :aria-label="playing === clip.slot ? t('voiceClip.playing', { name: name(clip) }) : t('voiceClip.play', { name: name(clip) })" :aria-busy="starting === clip.slot ? 'true' : 'false'" :aria-disabled="playing === clip.slot ? 'true' : null" data-voice-play @click="play(clip)"><Icon :name="playing === clip.slot ? 'volume' : 'play'" :size="18" /></button>
                <!-- The name and the captions share one place, as tall as the taller, so playing moves nothing. -->
                <div class="grid min-w-0 flex-1 items-center *:col-start-1 *:row-start-1">
                    <div :class="playing === clip.slot && clip.say ? 'invisible' : ''"><p class="font-semibold text-cream">{{ name(clip) }}</p>
                        <p v-if="clipCredit(clip)" class="text-sm text-muted" translate="no">{{ clipCredit(clip) }} <button type="button" class="inline-flex min-h-6 items-center underline decoration-line underline-offset-4 hover:text-cream" :aria-label="t('voices.report.button', { who: clipCredit(clip) })" data-report-clip @click="reporting = clip">{{ t('voices.report.short') }}</button></p></div>
                    <p v-if="clip.say" class="invisible" aria-hidden="true" translate="no">{{ clip.say }}</p>
                    <!-- Kept on the page and filled as it plays: a region made with its words isn't always read. -->
                    <p class="text-cream" role="status" translate="no" :lang="clip.say ? clip.language : null" data-voice-captions>{{ playing === clip.slot ? clip.say : '' }}</p>
                </div>
                <button type="button" class="btn-ghost btn-sm shrink-0" :class="playing === clip.slot ? '' : 'invisible'" data-voice-skip @click="skip(clip)">{{ t('course.skip') }}</button>
            </div>
            <ReportVoice v-if="reporting" :clip-slot="reporting.slot" :who="clipCredit(reporting)" @close="reporting = null" />
        </section>`,
    created() {
        this.turn = 0; // each Play and each stop is a new one, so a Play still loading knows it's been passed
        for (const clip of this.clips) {
            count(`hv_shown:${voiceGroup(clip.slot)}`);
            voiceFile(clip.url).catch((error) => this.fail(clip, error));
        }
        this.unhush = onHush(() => this.stop());
    },
    unmounted() {
        this.unhush();
        this.stop();
    },
    methods: {
        name: (clip) => t(clip.say ? WORD : SOUND),
        /** Not to be heard: its file failed, or it's been taken down (one playing is let finish). */
        out(clip) {
            return !!this.failed[clip.slot] || (voiceGone(clip) && this.playing !== clip.slot);
        },
        async play(clip) {
            if (this.playing === clip.slot || this.starting === clip.slot) return;
            this.stop();
            const turn = this.turn;
            this.starting = clip.slot;
            let sound;
            try {
                sound = await soon(unlock().then(() => voiceSound(clip.url)));
            } catch (error) {
                if (turn === this.turn) this.fail(clip, error);
                return;
            }
            if (turn !== this.turn) return; // the mic opened, the step was left, or another was played
            const source = engine.ctx.createBufferSource();
            source.buffer = sound;
            source.connect(engine.playBus);
            source.onended = () => {
                this.stop();
                count(`hv_end:${voiceGroup(clip.slot)}`);
            };
            source.start(engine.ctx.currentTime + 0.03);
            this.source = source;
            this.starting = null;
            this.playing = clip.slot;
            count(`hv_play:${voiceGroup(clip.slot)}`);
        },
        stop() {
            this.turn++;
            if (this.source) {
                this.source.onended = null;
                this.source.stop();
                this.source = null;
            }
            this.starting = null;
            this.playing = null;
        },
        skip(clip) {
            const row = this.$el.querySelector(`[data-voice-clip="${CSS.escape(clip.slot)}"]`);
            this.stop();
            count(`hv_skip:${voiceGroup(clip.slot)}`);
            row?.querySelector('[data-voice-play]').focus(); // Skip hides: the focus stays in the row
        },
        fail(clip, error) {
            console.info('A clip was left out', error?.message ?? error);
            const held = this.$el?.querySelector?.(`[data-voice-clip="${CSS.escape(clip.slot)}"]`)?.contains(document.activeElement);
            this.failed[clip.slot] = true;
            if (this.starting === clip.slot) this.starting = null;
            if (held) this.$emit('gone');
        },
    },
};

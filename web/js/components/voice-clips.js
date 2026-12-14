// A step's clips of a person speaking or singing (docs/human-voice-plan.md, task A; js/voice-clips.js): Play, its words as
// captions while it plays, and Skip. A spoken line plays by itself only for someone who has played one (voice-clips.js
// mayPlayItself), once ever on a device, and never over another sound; a demonstration is always a tap. Nothing waits for it: what's offered
// is settled as the step opens, so nothing appears late; one that won't load or isn't ready within a second of Play goes
// quietly, keeping its room so nothing moves. The mic opening, an exercise starting or the step being left stops it
// (js/audio.js onHush).

import { engine, onHush, unlock } from '../audio.js';
import { clipCredit } from '../course-clips.js';
import { formatList, t, tk } from '../i18n.js';
import { count } from '../usage.js';
import { firstLine, inTime, keepPlayed, lineHeard, mayPlayItself, offeredVoices, sounding, voiceFile, voiceGone, voiceGroup, voiceSound } from '../voice-clips.js';
import { Icon } from './icon.js';
import { ReportVoice } from './report-voice.js';

const WORD = tk('voiceClip.word');
const SOUND = tk('voiceClip.sound');
const LOOK_MS = 100; // how often a line about to play by itself looks (a screen's timer, never audio)
const QUIET_MS = 600; // it plays after this long with nothing else sounding
const GIVE_UP_MS = 3000; // or waits for a tap after this

export const VoiceClips = {
    components: { Icon, ReportVoice },
    props: { slots: { type: Array, required: true }, hold: Boolean, tap: Boolean, slim: Boolean }, // hold: something covers the step (game mode's title card), or is sounding; tap: never by itself; slim: one line, its captions opening under it as it plays (lesson 1's card, Hillel 2026-12-14)
    emits: ['gone', 'play', 'done'], // gone: the clip that had the focus went, so the step takes it; play: one is about to sound; done: one heard out or skipped
    data: (vm) => ({ clips: offeredVoices(vm.slots), failed: {}, starting: null, playing: null, reporting: null }),
    setup: () => ({ clipCredit, lengthOf: (clip) => `${Math.floor(Math.round(clip.durationSeconds) / 60)}:${String(Math.round(clip.durationSeconds) % 60).padStart(2, '0')}` }), // i18n-ignore: a length
    computed: {
        /** The step's one credit line, on its first clip: who sang or spoke it, or (several clips) whose voices they are. */
        credit() {
            const heard = this.clips.filter((clip) => !this.out(clip));
            const names = [...new Set(heard.map((clip) => clip.credit).filter(Boolean))];
            const line = heard.length === 1 ? clipCredit(heard[0]) : names.length ? t('voiceClip.by', { names: formatList(names) }) : '';
            return { slot: heard[0]?.slot, line };
        },
    },
    watch: {
        hold(on) {
            if (on && this.itself) this.stop(); // the title card came up after the line began
        },
    },
    template: `
        <section v-if="clips.length" class="w-full max-w-xl divide-y divide-line" :class="[slim ? 'rounded-2xl border border-line' : 'card', clips.every(out) ? 'invisible' : '']" :aria-label="t('voiceClip.title')" data-voice-clips>
            <div v-for="clip in clips" :key="clip.slot" class="flex items-center gap-3" :class="[slim ? 'flex-wrap px-3 py-2' : 'px-4 py-3', out(clip) ? 'invisible' : '']" :data-voice-clip="clip.slot" :data-state="out(clip) ? 'gone' : playing === clip.slot ? 'playing' : 'ready'">
                <button type="button" class="grid shrink-0 place-items-center rounded-full bubble bubble-clear" :class="slim ? 'size-9' : 'size-11'" data-disc="play" :aria-label="playing === clip.slot ? t('voiceClip.playing', { name: name(clip) }) : t('voiceClip.play', { name: name(clip) })" :aria-busy="starting === clip.slot ? 'true' : 'false'" :aria-disabled="playing === clip.slot ? 'true' : null" data-voice-play @click="play(clip)"><Icon :name="playing === clip.slot ? 'volume' : 'play'" :size="18" /></button>
                <!-- Slim: the name and who, on one line; the captions open under it as it plays (the row grows, the steps stay put above the fold). -->
                <p v-if="slim" class="min-w-0 flex-1 text-sm leading-snug"><span class="font-semibold text-cream">{{ name(clip) }}</span><span v-if="clip.credit" class="text-muted" translate="no" data-voice-credit>{{ ' ' + t('voiceClip.fromCoach', { name: clip.credit }) }}</span></p>
                <span v-if="slim && clip.durationSeconds && playing !== clip.slot" class="shrink-0 text-[13px] tabular-nums text-muted" data-voice-length>{{ lengthOf(clip) }}</span>
                <p v-if="slim" :class="playing === clip.slot && clip.say ? 'order-last basis-full pb-1 text-sm text-cream' : 'sr-only'" role="status" translate="no" :lang="clip.say ? clip.language : null" data-voice-captions>{{ playing === clip.slot ? clip.say : '' }}</p>
                <!-- The name and the captions share one place, as tall as the taller, so playing moves nothing. -->
                <div v-else class="grid min-w-0 flex-1 items-center *:col-start-1 *:row-start-1">
                    <div :class="playing === clip.slot && clip.say ? 'invisible' : ''"><p class="font-semibold text-cream">{{ name(clip) }}</p>
                        <p v-if="credit.line && credit.slot === clip.slot" class="text-sm text-muted" translate="no" data-voice-credit>{{ credit.line }}</p>
                        <!-- Report, on a volunteer's clip only: our own singers were asked (the coordinator, 2026-12-07). -->
                        <p v-if="clip.asked !== true && clipCredit(clip)" class="text-sm text-muted"><button type="button" class="inline-flex min-h-6 items-center underline decoration-line underline-offset-4 hover:text-cream" :aria-label="t('voices.report.button', { who: clipCredit(clip) })" data-report-clip @click="reporting = clip">{{ t('voices.report.short') }}</button></p></div>
                    <p v-if="clip.say" class="invisible" aria-hidden="true" translate="no">{{ clip.say }}</p>
                    <!-- Kept on the page and filled as it plays: a region made with its words isn't always read. -->
                    <p class="text-cream" role="status" translate="no" :lang="clip.say ? clip.language : null" data-voice-captions>{{ playing === clip.slot ? clip.say : '' }}</p>
                </div>
                <button type="button" class="btn-ghost btn-sm shrink-0" :class="playing === clip.slot ? '' : slim ? 'hidden' : 'invisible'" data-voice-skip @click="skip(clip)">{{ t('course.skip') }}</button>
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
    mounted() {
        const line = this.tap ? null : firstLine(this.clips);
        if (line && mayPlayItself()) this.playItself(line);
    },
    unmounted() {
        clearTimeout(this.looking);
        this.unhush();
        this.stop();
    },
    methods: {
        name: (clip) => t(clip.say && voiceGroup(clip.slot) !== 'demo' ? WORD : SOUND),
        /** Not to be heard: its file failed, or it's been taken down (one playing is let finish). */
        out(clip) {
            return !!this.failed[clip.slot] || (voiceGone(clip) && this.playing !== clip.slot);
        },
        /** A spoken line on its own: once the step shows and nothing else has sounded for a moment; else it waits for a tap. */
        playItself(clip) {
            const turn = this.turn;
            let waited = 0;
            let quiet = 0;
            const look = () => {
                if (turn !== this.turn || this.out(clip) || !mayPlayItself()) return; // played, stopped, gone, or something else is playing
                if (this.hold || document.querySelector('[role=dialog]')) quiet = 0;
                else {
                    waited += LOOK_MS;
                    quiet = sounding() ? 0 : quiet + LOOK_MS;
                    if (quiet >= QUIET_MS) return void this.play(clip, { itself: true });
                    if (waited >= GIVE_UP_MS) return;
                }
                this.looking = setTimeout(look, LOOK_MS);
            };
            this.looking = setTimeout(look, LOOK_MS);
        },
        async play(clip, { itself = false } = {}) {
            if (this.playing === clip.slot || this.starting === clip.slot) return;
            this.stop();
            const turn = this.turn;
            this.starting = clip.slot;
            let sound;
            try {
                sound = await inTime(unlock().then(() => voiceSound(clip.url)));
            } catch (error) {
                if (turn !== this.turn) return;
                if (itself) this.starting = null; // not pressed, so nothing's lost: its Play stays
                else this.fail(clip, error);
                return;
            }
            if (turn !== this.turn || (itself && (!mayPlayItself() || this.hold))) return void (turn === this.turn && (this.starting = null)); // the mic opened, the step was left, or another was played
            this.$emit('play');
            const source = engine.ctx.createBufferSource();
            source.buffer = sound;
            source.connect(engine.playBus);
            source.onended = () => {
                this.stop();
                if (clip.say) lineHeard('end');
                count(`hv_end:${voiceGroup(clip.slot)}`);
                this.$emit('done', clip.slot);
            };
            source.start(engine.ctx.currentTime + 0.03);
            this.source = source;
            this.starting = null;
            this.playing = clip.slot;
            this.itself = itself;
            if (clip.say) keepPlayed(clip.slot);
            if (clip.say && !itself) lineHeard('tap');
            count(`${itself ? 'hv_auto' : 'hv_play'}:${voiceGroup(clip.slot)}`);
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
            this.itself = false;
        },
        skip(clip) {
            const row = this.$el.querySelector(`[data-voice-clip="${CSS.escape(clip.slot)}"]`);
            if (this.itself) lineHeard('skip');
            this.stop();
            count(`hv_skip:${voiceGroup(clip.slot)}`);
            this.$emit('done', clip.slot);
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

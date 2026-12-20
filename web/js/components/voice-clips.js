// A step's clips of a person speaking or singing (docs/human-voice-plan.md, task A; js/voice-clips.js): Play, its words as
// captions while it plays, and Skip. A spoken line plays by itself unless voices are off (Hillel, 2026-12-14), once ever on a
// device, then offers Replay; while it plays by itself, "Turn off voices" sits by Skip. Never over another sound or the mic,
// and where nothing may sound yet it waits for the first harmless tap (voice-clips.js playOnFirstTap). A demonstration is
// always a tap. Nothing waits for it: what's offered
// is settled as the step opens, so nothing appears late; one that won't load or isn't ready within a second of Play goes
// quietly, keeping its room so nothing moves. The mic opening, an exercise starting or the step being left stops it
// (js/audio.js onHush).

import { engine, onHush, unlock } from '../audio.js';
import { clipCredit } from '../course-clips.js';
import { formatList, t, tk } from '../i18n.js';
import { prefs } from '../stores/prefs.js';
import { count } from '../usage.js';
import { chooseVoices, countSkip, firstLine, inTime, keepPlayed, linePlayed, mayPlayItself, offeredVoices, playedItself, playOnFirstTap, READY_MS, sounding, TAPPED_MS, voiceFile, voiceGone, voiceGroup, voiceSound, wantsItself } from '../voice-clips.js';
import { Icon } from './icon.js';
import { ReportVoice } from './report-voice.js';

const WORD = tk('voiceClip.word');
const SOUND = tk('voiceClip.sound');
const LOOK_MS = 100; // how often a line about to play by itself looks (a screen's timer, never audio)
const QUIET_MS = 600; // it plays after this long with nothing else sounding
const GIVE_UP_MS = 3000; // or waits for a tap after this
const FADE_IN_S = 0.5; // a line playing by itself comes in over this, on the audio clock

export const VoiceClips = {
    components: { Icon, ReportVoice },
    props: { slots: { type: Array, required: true }, hold: Boolean, tap: Boolean, slim: Boolean, chip: Boolean, wide: Boolean }, // wide: no width cap (Home's row over the lead: max-w-none lost to max-w-xl in app.css) // hold: something covers the step (game mode's title card), or is sounding; tap: never by itself; slim: one line, its captions opening under it as it plays (lesson 1's card, Hillel 2026-12-14)
    emits: ['gone', 'play', 'done'], // gone: the clip that had the focus went, so the step takes it; play: one is about to sound; done: one heard out or skipped
    // heard: the slots heard out or played here (their Replay); autoSlot: the line that may play by itself, settled as the row is
    // drawn, so the room its Turn off voices needs is there from the start; offAtDraw: voices were off then, so a spoken line's
    // row keeps room for Turn voices back on (Hillel, 2026-12-14: "if i then play a voice i see an option to re-enable them?").
    data: (vm) => {
        const clips = offeredVoices(vm.slots);
        const line = vm.tap ? null : firstLine(clips);
        return { clips, failed: {}, starting: null, playing: null, reporting: null, heard: {}, itself: false, autoSlot: line && wantsItself() ? line.slot : null, offAtDraw: prefs.voices === false };
    },
    setup: () => ({ prefs, clipCredit, initials: (name) => String(name).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase(), lengthOf: (clip) => `${Math.floor(Math.round(clip.durationSeconds) / 60)}:${String(Math.round(clip.durationSeconds) % 60).padStart(2, '0')}` }), // i18n-ignore: a length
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
        <!-- Chip (Home's plan header, option B, Hillel 2026-12-20: "lots of dead space"): sized to its words at the header row's
             end, her initials, the word and who, Play; while she speaks, her words with Turn off voices and Skip open in a
             full-width row under the header (the header's flex-wrap: order-last, basis-full), so the steps don't move sideways. -->
        <section v-if="chip && clips.length" class="contents" :aria-label="t('voiceClip.title')" data-voice-clips data-voice-chip>
            <template v-for="clip in clips" :key="clip.slot">
                <div class="ms-auto flex max-w-full items-center gap-3 rounded-full max-[899.98px]:w-full border border-line bg-panel py-1.5 pe-1.5 ps-1.5" :class="out(clip) ? 'invisible' : ''" :data-voice-clip="clip.slot" :data-state="out(clip) ? 'gone' : playing === clip.slot ? 'playing' : 'ready'">
                    <span v-if="clip.credit" class="grid size-8 shrink-0 place-items-center rounded-full bg-accent/15 text-xs font-bold text-accent-strong" aria-hidden="true" translate="no" data-voice-initials>{{ initials(clip.credit) }}</span>
                    <p class="min-w-0 flex-1 leading-tight" :class="clip.credit ? '' : 'ps-2'"><span class="block truncate text-sm font-semibold text-cream" translate="no" data-voice-credit>{{ name(clip) }}<template v-if="clip.credit">{{ ' ' + t('voiceClip.fromName', { name: clip.credit }) }}</template></span><span class="block text-xs tabular-nums text-muted">{{ clip.credit ? t('voiceClip.yourCoach') : '' }}<template v-if="clip.credit && clip.durationSeconds"> · </template><span v-if="clip.durationSeconds" data-voice-length>{{ lengthOf(clip) }}</span></span></p>
                    <!-- Kept on the page and filled as it plays: a region made with its words isn't always read. -->
                    <p class="sr-only" role="status" translate="no" :lang="clip.say ? clip.language : null">{{ playing === clip.slot ? clip.say : '' }}</p>
                    <button type="button" class="grid size-10 shrink-0 place-items-center rounded-full bubble bubble-clear" data-disc="play" :aria-label="playing === clip.slot ? t('voiceClip.playing', { name: name(clip) }) : again(clip) ? t('voiceClip.again', { name: name(clip) }) : t('voiceClip.play', { name: name(clip) })" :aria-busy="starting === clip.slot ? 'true' : 'false'" :aria-disabled="playing === clip.slot ? 'true' : null" data-voice-play :data-voice-replay="again(clip) && playing !== clip.slot ? '' : null" @click="play(clip)"><Icon :name="playing === clip.slot ? 'volume' : again(clip) ? 'again' : 'play'" :size="18" /></button>
                </div>
                <div v-if="playing === clip.slot" class="order-last flex basis-full flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-line bg-panel px-4 py-2" data-voice-words>
                    <p class="min-w-0 flex-1 py-1 text-cream" aria-hidden="true" translate="no" :lang="clip.say ? clip.language : null" data-voice-captions>{{ clip.say }}</p>
                    <button v-if="itself" type="button" class="inline-flex min-h-11 items-center text-sm text-muted underline decoration-line underline-offset-4 hover:text-cream" data-voice-off @click="turnOff(clip)">{{ t('voiceClip.turnOff') }}</button>
                    <button v-else-if="clip.say && prefs.voices === false" type="button" class="inline-flex min-h-11 items-center text-sm text-muted underline decoration-line underline-offset-4 hover:text-cream" data-voice-on @click="turnOn(clip)">{{ t('voiceClip.turnOn') }}</button>
                    <button type="button" class="btn-ghost btn-sm shrink-0" data-voice-skip @click="skip(clip)">{{ t('course.skip') }}</button>
                </div>
            </template>
        </section>
        <section v-else-if="clips.length" class="w-full divide-y divide-line" :class="[wide ? '' : 'max-w-xl', slim ? 'rounded-2xl border border-line bg-panel' : 'card', clips.every(out) ? 'invisible' : '']" :aria-label="t('voiceClip.title')" data-voice-clips>
            <div v-for="clip in clips" :key="clip.slot" class="flex flex-wrap items-center gap-3" :class="[slim ? 'px-3.5 py-3' : 'px-4 py-3', out(clip) ? 'invisible' : '']" :data-voice-clip="clip.slot" :data-state="out(clip) ? 'gone' : playing === clip.slot ? 'playing' : 'ready'">
                <span v-if="slim && clip.credit" class="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-[13px] font-bold text-accent-strong" aria-hidden="true" translate="no" data-voice-initials>{{ initials(clip.credit) }}</span>
                <button type="button" class="grid shrink-0 place-items-center rounded-full bubble bubble-clear" :class="slim ? 'order-2 size-10' : 'size-11'" data-disc="play" :aria-label="playing === clip.slot ? t('voiceClip.playing', { name: name(clip) }) : again(clip) ? t('voiceClip.again', { name: name(clip) }) : t('voiceClip.play', { name: name(clip) })" :aria-busy="starting === clip.slot ? 'true' : 'false'" :aria-disabled="playing === clip.slot ? 'true' : null" data-voice-play @click="play(clip)"><Icon :name="playing === clip.slot ? 'volume' : again(clip) ? 'again' : 'play'" :size="18" /></button>
                <!-- Slim (Hillel's lesson 1 design 2, 2026-12-15): her initials, the name of the word and who over her role and its length,
                     Play at the end; the captions open under it as it plays (the row grows, the steps stay put above the fold). -->
                <p v-if="slim" class="order-1 min-w-0 flex-1 leading-snug"><span class="block text-[15px] font-semibold text-cream" translate="no" data-voice-credit>{{ name(clip) }}<template v-if="clip.credit">{{ ' ' + t('voiceClip.fromName', { name: clip.credit }) }}</template></span><span v-if="clip.credit || clip.durationSeconds" class="block text-[13px] tabular-nums text-muted">{{ clip.credit ? t('voiceClip.yourCoach') : '' }}<template v-if="clip.credit && clip.durationSeconds && playing !== clip.slot && !again(clip)"> · </template><span v-if="clip.durationSeconds && playing !== clip.slot && !again(clip)" data-voice-length>{{ lengthOf(clip) }}</span></span></p>
                <p v-if="slim" :class="playing === clip.slot && clip.say ? 'order-last basis-full pb-1 text-sm text-cream' : 'sr-only'" role="status" translate="no" :lang="clip.say ? clip.language : null" data-voice-captions>{{ playing === clip.slot ? clip.say : '' }}</p>
                <!-- The name and the captions share one place, as tall as the taller, so playing moves nothing. -->
                <div v-else class="grid min-w-0 flex-1 items-center *:col-start-1 *:row-start-1">
                    <div :class="playing === clip.slot && clip.say ? 'invisible' : ''"><p class="font-semibold text-cream">{{ name(clip) }}</p>
                        <p v-if="credit.line && credit.slot === clip.slot" class="text-sm text-muted" translate="no" data-voice-credit>{{ credit.line }}</p>
                        <!-- Report, on a volunteer's clip only: our own singers were asked (the coordinator, 2026-12-07). -->
                        <p v-if="clip.asked !== true && clipCredit(clip)" class="text-sm text-muted"><button type="button" class="inline-flex min-h-6 items-center underline decoration-line underline-offset-4 hover:text-cream" :aria-label="t('voices.report.button', { who: clipCredit(clip) })" data-report-clip @click="reporting = clip">{{ t('voices.report.short') }}</button></p></div>
                    <!-- As tall as her words, and, for a line that may play by itself, its Turn off voices under them. -->
                    <div v-if="clip.say" class="invisible" aria-hidden="true"><p translate="no">{{ clip.say }}</p><p v-if="autoSlot === clip.slot || offAtDraw" class="min-h-11"></p></div>
                    <!-- Kept on the page and filled as it plays: a region made with its words isn't always read. -->
                    <div><p class="text-cream" role="status" translate="no" :lang="clip.say ? clip.language : null" data-voice-captions>{{ playing === clip.slot ? clip.say : '' }}</p>
                        <p v-if="playing === clip.slot && itself"><button type="button" class="inline-flex min-h-11 items-center text-sm text-muted underline decoration-line underline-offset-4 hover:text-cream" data-voice-off @click="turnOff(clip)">{{ t('voiceClip.turnOff') }}</button></p>
                        <p v-else-if="playing === clip.slot && clip.say && prefs.voices === false"><button type="button" class="inline-flex min-h-11 items-center text-sm text-muted underline decoration-line underline-offset-4 hover:text-cream" data-voice-on @click="turnOn(clip)">{{ t('voiceClip.turnOn') }}</button></p></div>
                </div>
                <!-- Heard: Replay, in Skip's place. -->
                <button v-if="playing !== clip.slot && again(clip)" type="button" class="btn-ghost btn-sm shrink-0" data-voice-replay @click="play(clip)">{{ t('voiceClip.replay') }}</button>
                <button v-else type="button" class="btn-ghost btn-sm shrink-0" :class="playing === clip.slot ? '' : slim ? 'hidden' : 'invisible'" data-voice-skip @click="skip(clip)">{{ t('course.skip') }}</button>
                <!-- Slim, playing by itself: a quiet way to turn voices off, on its own line under the words (the row grows as they open). -->
                <p v-if="slim && playing === clip.slot && itself" class="order-last basis-full"><button type="button" class="inline-flex min-h-11 items-center text-sm text-muted underline decoration-line underline-offset-4 hover:text-cream" data-voice-off @click="turnOff(clip)">{{ t('voiceClip.turnOff') }}</button></p>
                <!-- Voices off, and a spoken line played: the way to have them again, in the same place (Hillel, 2026-12-14). -->
                <p v-else-if="slim && playing === clip.slot && clip.say && prefs.voices === false" class="order-last basis-full"><button type="button" class="inline-flex min-h-11 items-center text-sm text-muted underline decoration-line underline-offset-4 hover:text-cream" data-voice-on @click="turnOn(clip)">{{ t('voiceClip.turnOn') }}</button></p>
            </div>
            <ReportVoice v-if="reporting" :clip-slot="reporting.slot" :who="clipCredit(reporting)" @close="reporting = null" />
        </section>`,
    created() {
        this.turn = 0; // each Play and each stop is a new one, so a Play still loading knows it's been passed
        for (const clip of this.clips) {
            count(`hv_shown:${voiceGroup(clip.slot)}`);
            voiceFile(clip.url).catch((error) => this.fail(clip, error));
        }
        // Told just before the step listens or plays (its mic or Start): after a demo heard out, that's a try (hv_try:demo).
        this.unhush = onHush(() => {
            if (this.demoHeard) count('hv_try:demo');
            this.demoHeard = false;
            this.stop();
        });
    },
    mounted() {
        const line = this.clips.find((clip) => clip.slot === this.autoSlot);
        if (line) this.playItself(line);
    },
    unmounted() {
        clearTimeout(this.looking);
        this.unwait?.();
        this.unhush();
        this.stop();
    },
    methods: {
        name: (clip) => t(clip.say && voiceGroup(clip.slot) !== 'demo' ? WORD : SOUND),
        /** Heard before (here, or a spoken line on this device): its Play is a Replay. */
        again(clip) {
            return !!this.heard[clip.slot] || (!!clip.say && linePlayed(clip.slot));
        },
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
                if (turn !== this.turn || this.out(clip) || !wantsItself()) return; // played, stopped, gone, off, or something else is playing
                // Nothing may sound yet (no tap so far): on the first harmless tap instead.
                if (engine.ctx?.state !== 'running') return void (this.unwait = playOnFirstTap(() => firstLine(this.clips) === clip && this.playItself(clip)));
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
            this.unwait?.(); // played now: no longer waiting for a first tap
            this.stop();
            const turn = this.turn;
            this.starting = clip.slot;
            let sound;
            try {
                // By itself it gives up after READY_MS (nothing's lost: its Play stays); pressed, it waits for its sound.
                sound = await inTime(unlock().then(() => voiceSound(clip.url)), itself ? READY_MS : TAPPED_MS);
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
            const at = engine.ctx.currentTime + 0.03;
            // By itself, it fades in over FADE_IN_S on the audio clock, so it never starts hard (Hillel worried it might startle);
            // a tapped Play starts at full level.
            if (itself) {
                const fade = engine.ctx.createGain();
                fade.gain.setValueAtTime(0, at);
                fade.gain.linearRampToValueAtTime(1, at + FADE_IN_S);
                source.connect(fade).connect(engine.playBus);
            } else source.connect(engine.playBus);
            source.onended = () => {
                this.stop();
                this.heard[clip.slot] = true;
                count(`hv_end:${voiceGroup(clip.slot)}`);
                this.demoHeard = voiceGroup(clip.slot) === 'demo';
                this.$emit('done', clip.slot);
            };
            source.start(at);
            this.source = source;
            this.startedAt = at;
            this.starting = null;
            this.playing = clip.slot;
            this.itself = itself;
            const again = !itself && this.again(clip);
            if (clip.say) keepPlayed(clip.slot);
            if (itself) playedItself();
            count(`${itself ? 'hv_auto' : again ? 'hv_replay' : 'hv_play'}:${voiceGroup(clip.slot)}`);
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
            this.heard[clip.slot] = true;
            this.stop();
            countSkip(voiceGroup(clip.slot), this.startedAt);
            this.$emit('done', clip.slot);
            row?.querySelector('[data-voice-play]').focus(); // Skip hides: the focus stays in the row
        },
        /** "Turn off voices", on a line playing by itself: off here and from now on (Settings turns them on again). */
        turnOff(clip) {
            chooseVoices(false, 'row');
            this.heard[clip.slot] = true;
            this.stop();
            this.$nextTick(() => this.$el.querySelector(`[data-voice-clip="${CSS.escape(clip.slot)}"] [data-voice-play]`)?.focus());
        },
        /** "Turn voices back on", on a line played while they're off: on from now on (it goes on playing). */
        turnOn(clip) {
            chooseVoices(true, 'row');
            this.$nextTick(() => this.$el.querySelector(`[data-voice-clip="${CSS.escape(clip.slot)}"] [data-voice-play]`)?.focus());
        },
        fail(clip, error) {
            console.info('A clip was left out', error?.message ?? error);
            count(`hv_fail:${voiceGroup(clip.slot)}`);
            const held = this.$el?.querySelector?.(`[data-voice-clip="${CSS.escape(clip.slot)}"]`)?.contains(document.activeElement);
            this.failed[clip.slot] = true;
            if (this.starting === clip.slot) this.starting = null;
            if (held) this.$emit('gone');
        },
    },
};

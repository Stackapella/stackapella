// Evening Kite (docs/kite-game-plan.md; Hillel's "yes build the kite prototype with amazing grace", 2026-12-21): a paper
// kite at dusk flown by the singer's pitch through Amazing Grace. A prototype at /play/kite, for staff only (anyone else
// goes Home) and noindex; linked from nowhere yet. The rules are kite-game.js's, the drawing kite-scene.js's; the mic is
// the site's live reader (public/live-mic.js: the app's own tracker in a worker), with the browser's echo cancellation
// on, so a quiet chord pad can play under it without headphones. Everything that sounds is on the AudioContext clock;
// the frames are drawn from requestAnimationFrame and read the beat from that clock. Counted: kite_start, kite_end and
// kite_song (the song page from the end), nothing else.

import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { Icon } from '../components/icon.js';
import { droneNotes } from '../drone.js';
import { siteLinkTarget, sitePageUrl } from '../hosts.js';
import { locale, t } from '../i18n.js';
import { courseFrom, flight, freshMidi, result, step, wordsAt } from '../kite-game.js';
import { savedRange } from '../public/saved-range.js';
import { goBack, navigate } from '../router.js';
import { account } from '../stores/account.js';
import { learning, loadLearning } from '../stores/learning.js';
import { songTitle } from '../song-titles.js';
import { loadTemplate } from '../templates.js';
import { count } from '../usage.js';

const SONG = 'amazing-grace';
const PAD_LEVEL = 0.035; // the chord pad, well under a voice: heard, but never the tune at full volume
const CLICK_LEVEL = 0.1;
const PULL_BACK_SECONDS = 3; // after the end, frames are drawn this long for the camera's pull-back, then stop

export const KiteView = {
    components: { Icon },
    setup() {
        const canvas = ref(null);
        const ui = reactive({ phase: 'loading', count: null, score: 0, combo: 0, glow: false, words: [], result: null, title: '', y: null, through: 0, rings: '', error: null });
        const staff = computed(() => !!account.me?.staff);
        let template = null;
        let course = null;
        let scene = null;
        let state = null;
        let mic = null;
        let voices = null;
        let sounds = [];
        let reading = null;
        let raf = 0;
        let start = 0; // beat 0 on the audio clock
        let last = 0;
        let endedAt = null;
        const robots = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' });

        // Staff only: anyone else, once the account is known, goes Home.
        watch(() => [account.loaded, staff.value], ([loaded, on]) => {
            if (loaded && !on) navigate('/', { replace: true });
        }, { immediate: true });

        const range = () => learning.progress?.range ?? savedRange();

        async function prepare() {
            template = await loadTemplate(SONG);
            await loadLearning().catch((error) => console.warn('The range could not be read', error));
            course = courseFrom(template, { range: range() });
            ui.title = songTitle(template) || template.title;
            const { kiteScene } = await import('../kite-scene.js');
            try {
                scene = kiteScene(canvas.value, course, { phone: Math.min(window.innerWidth, window.innerHeight) < 700, still: matchMedia('(prefers-reduced-motion: reduce)').matches });
            } catch (error) {
                console.warn('The kite could not be drawn', error);
                ui.error = String(error?.message ?? error);
                ui.phase = 'noDrawing';
                return;
            }
            state = flight(course);
            scene.update(state, -course.beatsPerBar, 0);
            scene.render();
            ui.phase = 'ready';
        }

        /** The count-in's clicks (on the first note, so it's in the ear) and the chord pad, all on the audio clock. */
        function schedule(c) {
            const { voice, hz } = voices;
            const beat = course.secondsPerBeat;
            const now = c.currentTime;
            const first = course.notes[0].midi;
            for (let i = course.beatsPerBar; i >= 1; i--) {
                const at = start - i * beat;
                const click = voice(hz(first), { timbre: 'pluck', level: CLICK_LEVEL, at, attack: 0.005, release: 0.06 });
                click.stop(at + 0.15 - now);
                sounds.push(click);
            }
            // The song's chords, low and soft, moved with the tune into the singer's key.
            for (const note of droneNotes(template, 'chord', { around: course.low - course.shift + 3 })) {
                const at = start + note.beat * beat;
                const pad = voice(hz(note.pitch + course.shift), { timbre: 'oo', level: PAD_LEVEL, at, attack: 0.25, release: 0.35 });
                pad.stop(start + (note.beat + note.length) * beat - now);
                sounds.push(pad);
            }
        }

        async function play() {
            if (ui.phase !== 'ready' && ui.phase !== 'done' && ui.phase !== 'refused') return;
            ui.phase = 'starting';
            voices = await import('../public/voices.js');
            const c = voices.audio();
            const { listen } = await import('../public/live-mic.js');
            try {
                mic = await listen({ cancelEcho: true, onFrame: (frame) => { reading = frame; } });
            } catch (error) {
                console.warn('The mic could not be opened', error);
                ui.phase = 'refused';
                return;
            }
            if (c.state !== 'running') await c.resume().catch((error) => console.warn('The audio did not resume', error));
            if (state.done || state.trail.length) {
                scene.dispose();
                const { kiteScene } = await import('../kite-scene.js');
                scene = kiteScene(canvas.value, course, { phone: Math.min(window.innerWidth, window.innerHeight) < 700, still: matchMedia('(prefers-reduced-motion: reduce)').matches });
            }
            state = flight(course);
            reading = null;
            endedAt = null;
            start = c.currentTime + 0.3 + course.beatsPerBar * course.secondsPerBeat;
            schedule(c);
            count('kite_start');
            ui.result = null;
            ui.phase = 'flying';
            last = performance.now();
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame);
        }

        function frame(time) {
            raf = requestAnimationFrame(frame);
            const c = voices.audio();
            const dt = Math.min(0.1, (time - last) / 1000);
            last = time;
            const beat = (c.currentTime - start) / course.secondsPerBeat;
            if (ui.phase === 'flying') {
                step(state, course, { beat, midi: freshMidi(reading, c.currentTime), dt });
                ui.count = beat < 0 ? Math.ceil(-beat) : null;
                ui.score = Math.round(state.score);
                ui.combo = state.combo;
                ui.glow = state.glow;
                ui.words = wordsAt(course, beat);
                ui.y = Math.round(state.y * 10) / 10;
                ui.through = state.rings.filter((ring) => ring.state === 'through').length;
                ui.rings = state.rings.map((ring) => ring.state[0]).join(''); // a for ahead, t through, m missed
                if (state.done) land();
            } else if (endedAt !== null && time - endedAt > PULL_BACK_SECONDS * 1000) {
                cancelAnimationFrame(raf);
            }
            scene.update(state, Math.min(beat, course.beats + 1), dt);
            scene.render();
        }

        function land() {
            mic?.stop();
            mic = null;
            scene.finish(state);
            ui.result = result(state);
            ui.words = [];
            ui.phase = 'done';
            endedAt = performance.now();
            count('kite_end');
        }

        function stopAll() {
            cancelAnimationFrame(raf);
            mic?.stop();
            mic = null;
            sounds.forEach((sound) => sound.stop());
            sounds = [];
        }

        // Hidden mid-flight (a call, another app): the flight ends quietly, to fly again on return.
        function hidden() {
            if (!document.hidden || ui.phase !== 'flying') return;
            stopAll();
            state = flight(course);
            ui.phase = 'ready';
            ui.count = null;
            ui.words = [];
        }

        const resize = () => {
            scene?.resize();
            if (ui.phase !== 'flying' && scene && state) {
                scene.render();
            }
        };

        onMounted(() => {
            document.head.append(robots);
            // The whole screen is the game: no scrollbar's gutter beside it (input.css keeps one on every other page).
            Object.assign(document.documentElement.style, { scrollbarGutter: 'auto', overflow: 'hidden' });
            document.addEventListener('visibilitychange', hidden);
            window.addEventListener('resize', resize);
            // Drawn once the account says staff (on a fresh load it may not have yet), when the canvas is there.
            const stop = watch(staff, async (on) => {
                if (!on) return;
                queueMicrotask(() => stop());
                await nextTick();
                prepare().catch((error) => {
                    console.error('The kite could not start', error);
                    ui.error = String(error?.message ?? error);
                    ui.phase = 'noDrawing';
                });
            }, { immediate: true });
        });
        onBeforeUnmount(() => {
            robots.remove();
            Object.assign(document.documentElement.style, { scrollbarGutter: '', overflow: '' });
            document.removeEventListener('visibilitychange', hidden);
            window.removeEventListener('resize', resize);
            stopAll();
            scene?.dispose();
        });

        const songUrl = () => sitePageUrl(`/songs/${SONG}`, locale.lang);
        const notes = () => JSON.stringify(course?.notes.map((note) => [note.beat, note.length, note.midi]) ?? []);
        return { canvas, ui, staff, t, play, goBack, songUrl, siteLinkTarget, notes, start: () => start, course: () => course, toSong: () => count('kite_song') };
    },
    template: `
        <div v-if="staff" class="fixed inset-0 select-none overflow-hidden" style="background: linear-gradient(#1c1633 0%, #4a2f5c 45%, #c46a5a 80%, #f2a86b 100%); color: #fff4e6; z-index: 40;"
            :data-kite="ui.phase" :data-kite-start="start()" :data-kite-spb="course()?.secondsPerBeat" :data-kite-notes="notes()" :data-kite-y="ui.y" :data-kite-through="ui.through" :data-kite-rings="course()?.notes.length" :data-kite-error="ui.error" :data-kite-ring-states="ui.rings">
            <canvas ref="canvas" class="absolute inset-0 h-full w-full" style="display: block;"></canvas>
            <div class="absolute inset-x-0 top-0 flex items-center justify-between gap-2 px-4" style="padding-top: max(12px, env(safe-area-inset-top));">
                <button type="button" class="icon-btn" :aria-label="t('common.back')" @click="goBack('/')" style="color: #fff4e6;"><Icon name="back" :size="20" /></button>
                <div v-if="ui.phase === 'flying' || ui.phase === 'done'" class="text-right tabular-nums" aria-live="off">
                    <span class="block text-lg font-bold" data-kite-score>{{ t('kite.score', { score: ui.score }) }}</span>
                    <span v-if="ui.combo > 1" class="block text-sm" :style="{ color: ui.glow ? '#ffe48a' : '#fff4e6' }" data-kite-combo>{{ t('kite.combo', { count: ui.combo }) }}</span>
                </div>
            </div>
            <div v-if="ui.count" class="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl font-bold tabular-nums" data-kite-count>{{ ui.count }}</div>
            <p v-if="ui.words.length" class="pointer-events-none absolute inset-x-0 px-4 text-center text-xl font-semibold leading-tight" style="bottom: max(28px, env(safe-area-inset-bottom)); text-shadow: 0 1px 6px rgba(20, 10, 30, 0.8);" translate="no" data-kite-words>
                <template v-for="(word, i) in ui.words" :key="i"><span :style="{ color: word.now ? '#ffe48a' : 'rgba(255, 244, 230, 0.75)' }">{{ word.text }}</span>{{ ' ' }}</template>
            </p>
            <div v-if="ui.phase === 'ready' || ui.phase === 'starting' || ui.phase === 'refused' || ui.phase === 'noDrawing'" class="absolute inset-0 flex items-center justify-center px-4">
                <div class="w-full max-w-sm rounded-2xl p-6 text-center" style="background: rgba(24, 16, 40, 0.78);" data-kite-intro>
                    <h1 class="text-2xl font-bold">{{ t('kite.title') }}</h1>
                    <p class="mt-3 text-base">{{ t('kite.intro', { song: ui.title }) }}</p>
                    <p class="mt-2 text-sm opacity-80">{{ t('kite.how') }}</p>
                    <p class="mt-2 text-sm opacity-80">{{ t('kite.headphones') }}</p>
                    <p v-if="ui.phase === 'refused'" class="mt-3 text-sm font-semibold" role="alert" data-kite-refused>{{ t('kite.refused') }}</p>
                    <p v-if="ui.phase === 'noDrawing'" class="mt-3 text-sm font-semibold" role="alert" data-kite-no-drawing>{{ t('kite.noDrawing') }}</p>
                    <button v-else type="button" class="btn-primary mt-6 w-full" :disabled="ui.phase === 'starting'" data-kite-start-button @click="play">{{ t('kite.start') }}</button>
                </div>
            </div>
            <div v-if="ui.phase === 'done' && ui.result" class="absolute inset-x-0 flex justify-center px-4" style="bottom: max(20px, env(safe-area-inset-bottom));">
                <div class="w-full max-w-sm rounded-2xl p-6 text-center" style="background: rgba(24, 16, 40, 0.82);" data-kite-end>
                    <p class="text-xl font-bold">{{ t('kite.end.sang', { song: ui.title }) }}</p>
                    <p class="mt-2 text-sm tabular-nums opacity-80" data-kite-result>{{ t('kite.end.result', { through: ui.result.through, rings: ui.result.rings, score: ui.result.score, best: ui.result.best }) }}</p>
                    <p class="mt-4 text-base">{{ t('kite.end.ask') }}</p>
                    <div class="mt-4 flex flex-col gap-2">
                        <a class="btn-primary w-full" :href="songUrl()" :target="siteLinkTarget()" data-kite-song @click="toSong">{{ t('kite.end.learn') }}</a>
                        <button type="button" class="btn-secondary w-full" style="color: #fff4e6; border-color: rgba(255, 244, 230, 0.5);" data-kite-again @click="play">{{ t('kite.end.again') }}</button>
                    </div>
                </div>
            </div>
        </div>`,
};

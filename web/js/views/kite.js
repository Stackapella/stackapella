// Fly the Song (docs/kite-game-plan.md; first "Evening Kite", Hillel's "yes build the kite prototype with amazing grace",
// then "change from a kite to a paper airplane", 2026-12-21): a folded paper airplane flown by the singer's pitch through
// Amazing Grace, from an afternoon into the night, in watercolor. A prototype at /fly-the-song, for staff only (anyone else
// goes Home) and noindex; linked from nowhere yet. It starts from the singer's own note, the way Your choir does: the plane
// waits on the grass, any voice lifts it, and the held note sets the song's key. The rules are kite-game.js's, the drawing
// kite-watercolor.js's; the mic is the site's live reader (public/live-mic.js, the app's own tracker in a worker) with the
// browser's echo cancellation on, and the held note is found by listen.js, as the course's Find your note finds it.
// Everything that sounds is on the AudioContext clock. Counted: kite_start, kite_end, kite_song, kite_share, kite_harmony.
// Kept on this device only: the best per wind, the stars flown in all, and the paper chosen.

import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { Icon } from '../components/icon.js';
import { droneNotes } from '../drone.js';
import { siteLinkTarget, sitePageUrl } from '../hosts.js';
import { locale, t, tk } from '../i18n.js';
import { chimePitch, courseFrom, flight, freshMidi, keyFromNote, keyFromRange, result, step, WINDS, wordsAt } from '../kite-game.js';
import { listener, hear } from '../listen.js';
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
const CHIME_LEVEL = 0.045; // a catch's chime, at about the pad's level
const PULL_BACK_SECONDS = 3.6; // after the end, frames are drawn this long for the stars, then stop
const NOTE_SECONDS = 0.8; // a held note this steady this long sets the key
const HUM_AFTER = 4; // no clear note this long: the hint that humming close to the phone works
const START_ANYWAY = 8; // still none: fly in the saved range's key, or the song's own
const STORE = 'stackapella.flight';
const FIGTREE = "'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, -apple-system, sans-serif"; // i18n-ignore: the face
const WIND_WORDS = { breezy: tk('kite.wind.breezy'), steady: tk('kite.wind.steady'), still: tk('kite.wind.still') };
const PAPER_WORDS = { cream: tk('kite.paper.cream'), sky: tk('kite.paper.sky'), rose: tk('kite.paper.rose'), meadow: tk('kite.paper.meadow'), night: tk('kite.paper.night') };
const PART_WORDS = { alto: tk('parts.alto'), tenor: tk('parts.tenor') };
// Papers for the plane and its streamer, opened by the stars flown in all (cosmetic only).
const PAPERS = [
    { id: 'cream', paper: 0xf6ead3, accent: 0xd9583b, needs: 0 },
    { id: 'sky', paper: 0xe6eef7, accent: 0x3f7fbf, needs: 20 },
    { id: 'rose', paper: 0xf8e6ea, accent: 0xc8506e, needs: 60 },
    { id: 'meadow', paper: 0xeef3e2, accent: 0x5c9a4e, needs: 110 },
    { id: 'night', paper: 0x2f355e, accent: 0xe8c15a, needs: 180 },
];
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
// The paper card: the page's own look in both skins (Hillel, 2026-12-21: "lets use one look for both and make it great",
// "eitehr way its a game afterall"; docs/design-rules.md's exception to "arcade where people play").
const DRESS = { hud: '#fffaf0', hudShadow: '0 1px 8px rgba(40, 30, 60, 0.7)', card: { background: 'rgba(247, 240, 225, 0.95)', color: '#3b2c2a', borderRadius: '18px', boxShadow: '0 8px 30px rgba(60, 40, 50, 0.28)', fontFamily: FIGTREE }, words: '#3b2c2a', now: '#b4472e', wordsShadow: '0 0 10px rgba(255, 248, 235, 0.95), 0 0 3px rgba(255, 248, 235, 0.9)', line: 'rgba(59, 44, 42, 0.45)', font: FIGTREE };
const PRIMARY = { fontFamily: FIGTREE, background: DRESS.card.color, color: '#f7f0e1', borderRadius: '999px', minHeight: '48px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', border: 'none', textTransform: 'none', letterSpacing: '0', boxShadow: 'none', textDecoration: 'none' };
const SECONDARY = { ...PRIMARY, background: 'transparent', color: DRESS.card.color, border: `1.5px solid ${DRESS.line}` };

/** What this device keeps: the best per song and wind, the stars flown in all, flights finished, the wind and paper last chosen. */
function kept() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null');
        return { best: {}, stars: 0, finished: 0, wind: 'breezy', paper: 'cream', harmony: false, ...(raw && typeof raw === 'object' ? raw : {}) };
    } catch (error) {
        console.warn('The flight record could not be read', error);
        return { best: {}, stars: 0, finished: 0, wind: 'breezy', paper: 'cream', harmony: false };
    }
}
function keep(record) {
    try {
        localStorage.setItem(STORE, JSON.stringify(record));
    } catch (error) {
        console.warn('The flight record could not be kept', error);
    }
}

export const KiteView = {
    components: { Icon },
    setup() {
        const canvas = ref(null);
        const record = reactive(kept());
        const ui = reactive({ phase: 'loading', count: null, words: [], result: null, title: '', y: null, through: 0, rings: '', error: null, hint: null, tone: 0, hum: false, newBest: false, shared: false, forks: 0, boost: null });
        const staff = computed(() => !!account.me?.staff);
        const asked = new URLSearchParams(location.search);
        const wind = computed(() => (record.finished ? record.wind : 'breezy'));
        const paper = computed(() => PAPERS.find((p) => p.id === record.paper && record.stars >= p.needs) ?? PAPERS[0]);
        let template = null;
        let course = null;
        let scene = null;
        let state = null;
        let mic = null;
        let voices = null;
        let sounds = [];
        let reading = null;
        let raf = 0;
        let start = 0;
        let last = 0;
        let endedAt = null;
        let toneState = null;
        let toneSince = 0;
        let stars = [];
        let noise = null;
        const robots = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' });

        watch(() => [account.loaded, staff.value], ([loaded, on]) => {
            if (loaded && !on) navigate('/', { replace: true });
        }, { immediate: true });

        const range = () => learning.progress?.range ?? savedRange();
        const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
        const harmonyOn = () => record.finished > 0;

        function newCourse(shift) {
            return courseFrom(template, { shift, tolerance: WINDS[wind.value], harmony: harmonyOn(), range: range() });
        }

        async function makeScene() {
            const options = { phone: Math.min(window.innerWidth, window.innerHeight) < 700, still: still(), lite: asked.has('lite'), paper: paper.value.paper, accent: paper.value.accent };
            return (await import('../kite-watercolor.js')).watercolorScene(canvas.value, course, options);
        }

        async function prepare() {
            template = await loadTemplate(SONG);
            await loadLearning().catch((error) => console.warn('The range could not be read', error));
            course = newCourse(keyFromRange(template, range()));
            ui.title = songTitle(template) || template.title;
            try {
                scene = await makeScene();
            } catch (error) {
                console.warn('The plane could not be drawn', error);
                ui.error = String(error?.message ?? error);
                ui.phase = 'noDrawing';
                return;
            }
            state = flight(course);
            scene.rest(0, {});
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
            for (const note of droneNotes(template, 'chord', { around: course.low - course.shift + 3 })) {
                const at = start + note.beat * beat;
                const pad = voice(hz(note.pitch + course.shift), { timbre: 'oo', level: PAD_LEVEL, at, attack: 0.25, release: 0.35 });
                pad.stop(start + (note.beat + note.length) * beat - now);
                sounds.push(pad);
            }
        }

        /** A catch's chime: one short soft tone of the chord, never the note being sung or the next. */
        function chime(beat) {
            const pitch = chimePitch(course, beat, state.streamers);
            if (pitch === null) return;
            const c = voices.audio();
            const at = c.currentTime + 0.01;
            const tone = voices.voice(voices.hz(pitch), { timbre: 'sine', level: CHIME_LEVEL, at, attack: 0.004, release: 0.05 });
            tone.stop(0.16);
            if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(8); // Android; never before a real tap (Chrome refuses it)
        }

        function noiseBuffer(c) {
            if (!noise) {
                noise = c.createBuffer(1, Math.round(c.sampleRate * 0.5), c.sampleRate);
                const data = noise.getChannelData(0);
                for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
            }
            return noise;
        }

        /**
         * The boost's wind: filtered noise at 3 to 6 kHz, at or under the pad's level (unpitched, so the tracker never reads
         * it), in over 0.4 s and away over 0.8 s; a soft low whump of air as the full boost kicks in.
         */
        let windSound = null;
        function windTo(tier) {
            const c = voices.audio();
            const now = c.currentTime;
            if (tier && !windSound) {
                const source = Object.assign(c.createBufferSource(), { buffer: noiseBuffer(c), loop: true });
                const band = Object.assign(c.createBiquadFilter(), { type: 'bandpass' });
                band.frequency.value = 4500;
                band.Q.value = 0.9;
                const gain = c.createGain();
                gain.gain.setValueAtTime(0, now);
                source.connect(band).connect(gain).connect(c.destination);
                source.start(now);
                windSound = { source, gain, tier: null };
            }
            if (!windSound) return;
            if (tier !== windSound.tier) {
                windSound.gain.gain.cancelScheduledValues(now);
                windSound.gain.gain.setValueAtTime(windSound.gain.gain.value, now);
                windSound.gain.gain.linearRampToValueAtTime(tier === 'full' ? PAD_LEVEL : tier ? PAD_LEVEL * 0.45 : 0, now + (tier ? 0.4 : 0.8));
                if (tier === 'full') {
                    const whump = Object.assign(c.createBufferSource(), { buffer: noiseBuffer(c) });
                    const low = Object.assign(c.createBiquadFilter(), { type: 'lowpass' });
                    low.frequency.value = 220;
                    const g = c.createGain();
                    g.gain.setValueAtTime(0, now);
                    g.gain.linearRampToValueAtTime(PAD_LEVEL * 1.2, now + 0.04);
                    g.gain.linearRampToValueAtTime(0, now + 0.3);
                    whump.connect(low).connect(g).connect(c.destination);
                    whump.start(now);
                    whump.stop(now + 0.32);
                }
                windSound.tier = tier;
            }
            if (!tier && windSound.gain.gain.value < 0.0005) {
                windSound.source.stop(now + 0.05);
                windSound = null;
            }
        }

        /** A near miss: a soft brush of wind (filtered noise), on the audio clock. */
        function whoosh() {
            const c = voices.audio();
            noiseBuffer(c);
            const source = c.createBufferSource();
            source.buffer = noise;
            const band = Object.assign(c.createBiquadFilter(), { type: 'bandpass' });
            band.frequency.value = 700;
            band.Q.value = 0.8;
            const gain = c.createGain();
            const at = c.currentTime + 0.01;
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(0.03, at + 0.12);
            gain.gain.linearRampToValueAtTime(0, at + 0.42);
            source.connect(band).connect(gain).connect(c.destination);
            source.start(at);
            source.stop(at + 0.45);
        }

        async function play() {
            if (!['ready', 'done', 'refused'].includes(ui.phase)) return;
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
            if (state?.done || state?.trail.length || scene === null) {
                scene?.dispose();
                course = newCourse(keyFromRange(template, range()));
                scene = await makeScene();
            }
            count('kite_start');
            ui.result = null;
            ui.newBest = false;
            ui.shared = false;
            reading = null;
            endedAt = null;
            // The first moment: the plane on the grass, waiting for the singer's own note.
            toneState = listener();
            toneSince = c.currentTime;
            ui.tone = 0;
            ui.hum = false;
            ui.phase = 'tone';
            last = performance.now();
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame);
        }

        /** The note is found (or the wait is over): the song moves to its key, the pad comes in, then the count-in. */
        function liftoff(sung) {
            const c = voices.audio();
            const shift = sung === null ? keyFromRange(template, range()) : keyFromNote(template, sung, { range: range() });
            Object.assign(course, newCourse(shift)); // heights are relative to the course: the world doesn't move
            state = flight(course);
            ui.forks = course.forks.length;
            start = c.currentTime + 0.6 + course.beatsPerBar * course.secondsPerBeat;
            schedule(c);
            ui.phase = 'flying';
        }

        function frame(time) {
            raf = requestAnimationFrame(frame);
            const c = voices.audio();
            const dt = Math.min(0.1, (time - last) / 1000);
            last = time;
            if (ui.phase === 'tone') {
                const now = reading && c.currentTime - reading.at <= 0.15 ? reading : null;
                toneState = hear(toneState, { hz: now?.hz ?? 0, loudness: now?.loudness ?? -100 }, dt);
                ui.tone = Math.min(1, toneState.held / NOTE_SECONDS);
                const waited = c.currentTime - toneSince;
                ui.hum = waited > HUM_AFTER && ui.tone < 0.3;
                scene.rest(dt, { progress: ui.tone, voiced: !!now?.midi });
                if (toneState.held >= NOTE_SECONDS && toneState.note !== null) liftoff(toneState.note);
                else if (waited > START_ANYWAY) liftoff(null);
                scene.render();
                return;
            }
            const beat = (c.currentTime - start) / course.secondsPerBeat;
            if (ui.phase === 'flying') {
                step(state, course, { beat, midi: freshMidi(reading, c.currentTime), dt });
                for (const event of state.events) {
                    if (event.type === 'catch') chime(beat);
                    else if (event.type === 'near') whoosh();
                }
                windTo(state.boost);
                ui.boost = state.boost;
                ui.count = beat < 0 ? Math.ceil(-beat) : null;
                ui.words = wordsAt(course, beat);
                ui.hint = state.hint;
                ui.y = Math.round(state.y * 10) / 10;
                ui.through = result(state).stars;
                ui.rings = state.rings.map((ring) => ring.state[0]).join('');
                scene.update(state, Math.min(beat, course.beats + 1), dt);
                if (state.done) land();
            } else {
                scene.update(state, course.beats + 1, dt);
                if (endedAt !== null && time - endedAt > PULL_BACK_SECONDS * 1000) cancelAnimationFrame(raf);
            }
            scene.render();
        }

        function land() {
            mic?.stop();
            mic = null;
            windTo(null);
            stars = scene.finish(state);
            const done = result(state);
            const key = `${SONG}:${wind.value}`;
            const before = record.best[key];
            ui.newBest = !before || done.stars > before.stars || (done.stars === before.stars && done.score > before.score);
            if (ui.newBest) record.best = { ...record.best, [key]: { stars: done.stars, score: done.score } };
            record.stars += done.stars;
            const firstFinish = record.finished === 0;
            record.finished += 1;
            keep({ ...record });
            ui.result = { ...done, best: record.best[key], firstFinish, part: course.part };
            ui.words = [];
            ui.hint = null;
            ui.phase = 'done';
            endedAt = performance.now();
            count('kite_end');
            if (done.harmony) count('kite_harmony');
        }

        function stopAll() {
            cancelAnimationFrame(raf);
            windSound?.source.stop();
            windSound = null;
            mic?.stop();
            mic = null;
            sounds.forEach((sound) => sound.stop());
            sounds = [];
        }

        function hidden() {
            if (!document.hidden || !['flying', 'tone'].includes(ui.phase)) return;
            stopAll();
            state = flight(course);
            ui.phase = 'ready';
            ui.count = null;
            ui.words = [];
        }

        const resize = () => {
            scene?.resize();
            if (!['flying', 'tone'].includes(ui.phase) && scene && state) scene.render();
        };

        /** The share card: your stars over the night hills, "I sang Amazing Grace: 28 of 32 stars", and where to play. */
        async function share() {
            const W = 1080;
            const H = 1350;
            const card = Object.assign(document.createElement('canvas'), { width: W, height: H });
            const g = card.getContext('2d');
            const sky = g.createLinearGradient(0, 0, 0, H);
            sky.addColorStop(0, '#0b1032');
            sky.addColorStop(0.6, '#1d2658');
            sky.addColorStop(1, '#3a3f72');
            g.fillStyle = sky;
            g.fillRect(0, 0, W, H);
            for (let i = 0; i < 140; i++) {
                const s = Math.sin(i * 91.7) * 43758.5453;
                const r = s - Math.floor(s);
                g.fillStyle = `rgba(255, 248, 230, ${0.25 + r * 0.5})`;
                g.fillRect((Math.sin(i * 12.3) * 0.5 + 0.5) * W, (Math.cos(i * 7.1) * 0.5 + 0.5) * H * 0.7, 2 + r * 2, 2 + r * 2);
            }
            g.fillStyle = '#121838';
            g.beginPath();
            g.moveTo(0, H);
            for (let x = 0; x <= W; x += 40) g.lineTo(x, H * 0.8 - Math.sin(x * 0.006) * 60 - Math.sin(x * 0.017) * 25);
            g.lineTo(W, H);
            g.fill();
            const place = (s) => [120 + s.u * (W - 240), H * 0.62 - s.v * H * 0.36];
            if (stars.length > 1) {
                g.strokeStyle = 'rgba(255, 230, 160, 0.75)';
                g.lineWidth = 5;
                g.lineCap = 'round';
                g.beginPath();
                stars.forEach((s, i) => (i ? g.lineTo(...place(s)) : g.moveTo(...place(s))));
                g.stroke();
            }
            for (const s of stars) {
                const [x, y] = place(s);
                const glow = g.createRadialGradient(x, y, 0, x, y, 26);
                glow.addColorStop(0, s.harmony ? 'rgba(150, 245, 225, 1)' : 'rgba(255, 240, 190, 1)');
                glow.addColorStop(1, 'rgba(255, 240, 190, 0)');
                g.fillStyle = glow;
                g.beginPath();
                g.arc(x, y, 26, 0, Math.PI * 2);
                g.fill();
            }
            g.fillStyle = '#fff6e6';
            g.textAlign = 'center';
            g.font = `700 64px ${FIGTREE}`;
            g.fillText(t('kite.share.title', { song: ui.title }), W / 2, 150);
            g.font = `500 44px ${FIGTREE}`;
            g.fillText(t('kite.end.stars', { stars: ui.result.stars, rings: ui.result.rings }), W / 2, 225);
            g.font = `600 36px ${FIGTREE}`;
            g.fillText(t('kite.title'), W / 2, H - 70);
            const blob = await new Promise((resolve) => card.toBlob(resolve, 'image/png'));
            const file = new File([blob], 'flight.png', { type: 'image/png' });
            const text = t('kite.share.text', { song: ui.title, stars: ui.result.stars, rings: ui.result.rings });
            const url = `${location.origin}/fly-the-song`;
            count('kite_share');
            try {
                if (navigator.canShare?.({ files: [file] })) {
                    await navigator.share({ files: [file], text, url });
                    ui.shared = true;
                    return;
                }
            } catch (error) {
                if (error?.name === 'AbortError') return;
                console.warn('The card could not be shared', error);
            }
            const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'flight.png' });
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 10000); // a timer for a download link, never audio
            ui.shared = true;
        }

        function choosePaper(id) {
            record.paper = id;
            keep({ ...record });
            if (scene && ui.phase === 'ready') {
                scene.dispose();
                makeScene().then((made) => {
                    scene = made;
                    scene.rest(0, {});
                    scene.render();
                });
            }
        }
        function chooseWind(id) {
            record.wind = id;
            keep({ ...record });
            course = newCourse(course.shift);
            state = flight(course);
            if (scene && ui.phase !== 'flying') {
                scene.dispose();
                makeScene().then((made) => {
                    scene = made;
                    scene.rest(0, {});
                    scene.render();
                });
            }
        }

        onMounted(() => {
            document.head.append(robots);
            Object.assign(document.documentElement.style, { scrollbarGutter: 'auto', overflow: 'hidden' });
            document.addEventListener('visibilitychange', hidden);
            window.addEventListener('resize', resize);
            const stop = watch(staff, async (on) => {
                if (!on) return;
                queueMicrotask(() => stop());
                await nextTick();
                prepare().catch((error) => {
                    console.error('The flight could not start', error);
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
        const partUrl = () => sitePageUrl(`/songs/${SONG}/${ui.result?.part ?? 'alto'}`, locale.lang);
        const notes = () => JSON.stringify(course?.notes.map((note) => [note.beat, note.length, note.midi]) ?? []);
        const papers = computed(() => PAPERS.map((p) => ({ ...p, open: record.stars >= p.needs, swatch: css(p.accent), ground: css(p.paper) })));
        return {
            canvas, ui, record, staff, t, WIND_WORDS, PAPER_WORDS, PART_WORDS, dress: DRESS, primary: PRIMARY, secondary: SECONDARY, wind, paper, papers, winds: Object.keys(WINDS), look: 'watercolor',
            play, share, choosePaper, chooseWind, goBack, songUrl, partUrl, siteLinkTarget, notes,
            start: () => start, course: () => course, toSong: () => count('kite_song'),
        };
    },
    template: `
        <div v-if="staff" class="fixed inset-0 select-none overflow-hidden" style="background: #f3eee2; color: #3b2c2a; z-index: 40;" :style="{ fontFamily: dress.font }"
            :data-kite="ui.phase" :data-kite-look="look" :data-kite-start="start()" :data-kite-spb="course()?.secondsPerBeat" :data-kite-notes="notes()" :data-kite-y="ui.y" :data-kite-through="ui.through" :data-kite-rings="course()?.notes.length" :data-kite-error="ui.error" :data-kite-ring-states="ui.rings" :data-kite-forks="ui.forks" :data-kite-boost="ui.boost">
            <canvas ref="canvas" class="absolute inset-0 h-full w-full" style="display: block;"></canvas>
            <div class="absolute inset-x-0 top-0 flex items-center justify-between gap-2 px-4" style="padding-top: max(12px, env(safe-area-inset-top));">
                <button type="button" class="grid size-11 place-items-center rounded-full" :aria-label="t('common.back')" @click="goBack('/')" :style="{ color: dress.hud, background: 'rgba(20, 16, 30, 0.28)' }" data-kite-back><Icon name="back" :size="20" /></button>
            </div>
            <div v-if="ui.count" class="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl font-bold tabular-nums" :style="{ color: dress.hud, textShadow: dress.hudShadow, fontFamily: dress.font }" data-kite-count>{{ ui.count }}</div>
            <!-- The first moment: the plane on the grass, the singer's own note. -->
            <div v-if="ui.phase === 'tone'" class="pointer-events-none absolute inset-x-0 px-4 text-center" style="top: 22%;" data-kite-tone>
                <p class="text-2xl font-bold" :style="{ color: dress.hud, textShadow: dress.hudShadow, fontFamily: dress.font }">{{ t('kite.tone.ask') }}</p>
                <p v-if="ui.hum" class="mt-2 text-base" :style="{ color: dress.hud, textShadow: dress.hudShadow, fontFamily: dress.font }" data-kite-hum>{{ t('kite.tone.hum') }}</p>
            </div>
            <p v-if="ui.hint" class="pointer-events-none absolute inset-x-0 text-center text-base font-semibold" style="top: 62%;" :style="{ color: dress.words, textShadow: dress.wordsShadow, fontFamily: dress.font }" aria-live="polite" data-kite-hint>{{ t(ui.hint === 'high' ? 'ownChoir.take.high' : 'ownChoir.take.low') }}</p>
            <p v-if="ui.words.length" class="pointer-events-none absolute inset-x-0 px-4 text-center text-xl font-semibold leading-tight" :style="{ fontFamily: dress.font, bottom: 'max(28px, env(safe-area-inset-bottom))', textShadow: dress.wordsShadow }" translate="no" data-kite-words>
                <template v-for="(word, i) in ui.words" :key="i"><span :style="{ color: word.now ? dress.now : dress.words, opacity: word.now ? 1 : 0.8 }">{{ word.text }}</span>{{ ' ' }}</template>
            </p>
            <div v-if="['ready', 'starting', 'refused', 'noDrawing'].includes(ui.phase)" class="absolute inset-0 flex items-center justify-center px-4">
                <div class="w-full max-w-sm p-6 text-center" :style="dress.card" data-kite-intro>
                    <h1 class="text-2xl font-bold" :style="{ fontFamily: dress.font, letterSpacing: '-0.01em', textTransform: 'none', textShadow: 'none' }">{{ t('kite.title') }}</h1>
                    <p class="mt-3 text-base" :style="{ fontFamily: dress.font }">{{ t('kite.intro', { song: ui.title }) }}</p>
                    <p class="mt-2 text-sm opacity-80" :style="{ fontFamily: dress.font }">{{ t('kite.how') }}</p>
                    <div v-if="record.finished" class="mt-4" data-kite-winds>
                        <p class="text-xs font-semibold uppercase opacity-70" :style="{ fontFamily: dress.font, letterSpacing: '0.08em' }">{{ t('kite.wind.label') }}</p>
                        <div class="mt-2 flex justify-center gap-2" role="radiogroup" :aria-label="t('kite.wind.label')">
                            <button v-for="w in winds" :key="w" type="button" role="radio" :aria-checked="wind === w" class="rounded-full px-3 text-sm font-semibold" style="min-height: 44px;" :style="{ fontFamily: dress.font, border: '1.5px solid ' + dress.line, background: wind === w ? dress.card.color : 'transparent', color: wind === w ? '#f7f0e1' : dress.card.color }" :data-kite-wind="w" @click="chooseWind(w)">{{ t(WIND_WORDS[w]) }}</button>
                        </div>
                    </div>
                    <div class="mt-4" data-kite-papers>
                        <p class="text-xs font-semibold uppercase opacity-70" :style="{ fontFamily: dress.font, letterSpacing: '0.08em' }">{{ t('kite.paper.label') }}</p>
                        <div class="mt-2 flex justify-center gap-2">
                            <button v-for="p in papers" :key="p.id" type="button" class="grid size-11 place-items-center rounded-full" :disabled="!p.open" :aria-pressed="paper.id === p.id" :aria-label="p.open ? t(PAPER_WORDS[p.id]) : t('kite.paper.locked', { name: t(PAPER_WORDS[p.id]), stars: p.needs })" :title="p.open ? t(PAPER_WORDS[p.id]) : t('kite.paper.locked', { name: t(PAPER_WORDS[p.id]), stars: p.needs })"
                                :style="{ background: p.ground, border: paper.id === p.id ? '3px solid ' + dress.card.color : '1.5px solid ' + dress.line, opacity: p.open ? 1 : 0.45 }" :data-kite-paper="p.id" @click="choosePaper(p.id)">
                                <span class="block size-4 rounded-full" :style="{ background: p.swatch }"></span>
                            </button>
                        </div>
                    </div>
                    <p v-if="ui.phase === 'refused'" class="mt-3 text-sm font-semibold" :style="{ fontFamily: dress.font }" role="alert" data-kite-refused>{{ t('kite.refused') }}</p>
                    <p v-if="ui.phase === 'noDrawing'" class="mt-3 text-sm font-semibold" :style="{ fontFamily: dress.font }" role="alert" data-kite-no-drawing>{{ t('kite.noDrawing') }}</p>
                    <button v-else type="button" class="mt-6" :style="primary" :disabled="ui.phase === 'starting'" data-kite-start-button @click="play">{{ t('kite.start') }}</button>
                </div>
            </div>
            <div v-if="ui.phase === 'done' && ui.result" class="absolute inset-x-0 flex justify-center px-4" style="bottom: max(20px, env(safe-area-inset-bottom));">
                <div class="w-full max-w-sm p-6 text-center" :style="dress.card" data-kite-end>
                    <p class="text-xl font-bold" :style="{ fontFamily: dress.font }">{{ t('kite.end.sang', { song: ui.title }) }}</p>
                    <p class="mt-2 text-base font-semibold tabular-nums" :style="{ fontFamily: dress.font }" data-kite-result>{{ t('kite.end.stars', { stars: ui.result.stars, rings: ui.result.rings }) }}</p>
                    <p class="mt-1 text-sm tabular-nums opacity-80" :style="{ fontFamily: dress.font }" data-kite-score>{{ t('kite.end.score', { score: ui.result.score.toLocaleString() }) }}<template v-if="ui.newBest"> · <span data-kite-new-best>{{ t('kite.end.newBest') }}</span></template></p>
                    <p class="mt-4 text-base" :style="{ fontFamily: dress.font }">{{ ui.result.harmony ? t('kite.end.harmonyAsk', { part: t(PART_WORDS[ui.result.part] ?? PART_WORDS.alto) }) : t('kite.end.ask') }}</p>
                    <div class="mt-4 flex flex-col gap-2">
                        <a :style="primary" :href="ui.result.harmony ? partUrl() : songUrl()" :target="siteLinkTarget()" data-kite-song @click="toSong">{{ ui.result.harmony ? t('kite.end.harmonyLearn', { part: t(PART_WORDS[ui.result.part] ?? PART_WORDS.alto) }) : t('kite.end.learn') }}</a>
                        <button type="button" :style="secondary" data-kite-share @click="share">{{ ui.shared ? t('kite.end.shared') : t('kite.end.share') }}</button>
                        <button type="button" :style="secondary" data-kite-again @click="play">{{ ui.result.firstFinish ? t('kite.end.harmonyTry') : t('kite.end.again') }}</button>
                    </div>
                </div>
            </div>
        </div>`,
};

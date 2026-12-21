// Fly the Song (docs/kite-game-plan.md; first "Evening Kite", Hillel's "yes build the kite prototype with amazing grace",
// then "change from a kite to a paper airplane", 2026-12-21): a folded paper airplane flown by the singer's pitch through
// Amazing Grace, from an afternoon into the night, in watercolor. A prototype at /fly-the-song, for staff only (anyone else
// goes Home) and noindex; linked from nowhere yet. It starts from the singer's own note, the way Your choir does: the plane
// waits on the grass, any voice lifts it, and the held note sets the song's key. The rules are kite-game.js's, the drawing
// kite-watercolor.js's. A flight is a take (flight-take.js): the app's mic and engine, the song's project and its part's
// slot, Sing's own startRecording and finishRecording, the live pitch Sing reads; the held note is found by listen.js, as
// the course's Find your note finds it. On a speaker it's silent while they sing (Sing's rule). Everything that sounds is
// on the AudioContext clock. Counted: kite_start, kite_end, kite_song, kite_share, kite_harmony.
// Kept on this device only: the best per wind, the stars flown in all, and the paper chosen.

import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { Icon } from '../components/icon.js';
import { droneNotes } from '../drone.js';
import { siteLinkTarget, sitePageUrl } from '../hosts.js';
import { locale, t, tk } from '../i18n.js';
import { audio, chooseMic, chooseRoute, currentMicId, engine, micChoices } from '../audio.js';
import { endFlight, flightPosition, inputLatency, leaveFlight, liveReading, onSpeaker, openFlight, openFlightMic, scoreFlight, startFlight } from '../flight-take.js';
import { chimePitch, courseFrom, flight, keyFromNote, keyFromRange, result, step, WINDS, wordsAt } from '../kite-game.js';
import { listener, hear } from '../listen.js';
import { meterLevel, micDb, VOICE_LINE } from '../mic-check.js';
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
// Why a flight's take didn't count on the board: the boards' own words (components/boards.js), and a forked flight's.
const WHY_WORDS = { mode: tk('boards.why.mode'), key: tk('boards.why.key'), speed: tk('boards.why.speed'), guide: tk('boards.why.guide'), timing: tk('boards.why.timing'), bluetooth: tk('boards.why.bluetooth'), take: tk('boards.why.take'), paths: tk('boards.why.paths'), other: tk('boards.why.other') };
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
        const ui = reactive({ phase: 'loading', count: null, words: [], result: null, title: '', y: null, through: 0, rings: '', error: null, hint: null, tone: 0, hum: false, newBest: false, shared: false, forks: 0, boost: null, take: null, project: null, level: 0, switching: false, micFailed: false });
        const staff = computed(() => !!account.me?.staff);
        const asked = new URLSearchParams(location.search);
        const wind = computed(() => (record.finished ? record.wind : 'breezy'));
        const paper = computed(() => PAPERS.find((p) => p.id === record.paper && record.stars >= p.needs) ?? PAPERS[0]);
        let template = null;
        let partKey = null; // the part flown: the tune (a deep link's part, later)
        let course = null;
        let scene = null;
        let state = null;
        let speaker = false;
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
            partKey = (template.parts.find((p) => p.melody) ?? template.parts[0]).key;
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

        /** A catch's chime: one short soft tone of the chord, never the note being sung or the next. Never on a speaker. */
        function chime(beat) {
            const pitch = chimePitch(course, beat, state.streamers);
            if (pitch === null || speaker) return;
            const c = engine.ctx;
            const at = c.currentTime + 0.01;
            const osc = Object.assign(c.createOscillator(), { type: 'sine' });
            osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
            const gain = c.createGain();
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(CHIME_LEVEL, at + 0.005);
            gain.gain.setTargetAtTime(0, at + 0.1, 0.03);
            osc.connect(gain).connect(c.destination);
            osc.start(at);
            osc.stop(at + 0.3);
            if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(8); // Android; never before a real tap (Chrome refuses it)
        }

        function noiseBuffer(c) {
            if (noise && noise.sampleRate !== c.sampleRate) noise = null;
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
            if (speaker && !windSound) return; // never on a speaker: the mic would hear it
            const c = engine.ctx;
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
            if (speaker) return;
            const c = engine.ctx;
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
            // Headphones or a speaker, as Sing asks: on a speaker the flight is silent while they sing (docs/kite-game-plan.md 1b).
            if (onSpeaker() === null) {
                ui.phase = 'route';
                return;
            }
            ui.phase = 'starting';
            if (!(await openFlightMic())) {
                ui.phase = 'refused';
                return;
            }
            speaker = onSpeaker();
            if (state?.done || state?.trail.length || scene === null) {
                scene?.dispose();
                course = newCourse(keyFromRange(template, range()));
                scene = await makeScene();
            }
            count('kite_start');
            ui.result = null;
            ui.newBest = false;
            ui.shared = false;
            ui.take = null;
            endedAt = null;
            start = 0;
            // The first moment: the plane on the grass, waiting for the singer's own note.
            toneState = listener();
            toneSince = performance.now();
            ui.tone = 0;
            ui.hum = false;
            ui.phase = 'tone';
            last = performance.now();
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame);
        }

        /**
         * Which mic (Hillel, 2026-12-21: "if there's more than one mic i need to be able to choose"): the app's own choice, kept
         * for every screen, with its live level. From the start, the end, or the first note, where a wrong mic shows. Browsers
         * name the mics only once one is open, so it's opened first.
         */
        let micFrom = 'ready';
        let meter = 0;
        async function pickMic() {
            if (!['ready', 'done', 'refused', 'tone'].includes(ui.phase)) return;
            cancelAnimationFrame(raf);
            micFrom = ui.phase === 'done' ? 'done' : 'ready';
            ui.phase = 'starting';
            const opened = await openFlightMic();
            if (ui.phase !== 'starting') return; // left meanwhile
            if (!opened) {
                ui.phase = 'refused';
                return;
            }
            ui.micFailed = false;
            ui.phase = 'mic';
            const read = () => {
                ui.level = Math.round(meterLevel(micDb()) * 100);
                meter = requestAnimationFrame(read);
            };
            read();
        }
        async function useMic(deviceId) {
            ui.switching = true;
            ui.micFailed = false;
            try {
                await chooseMic(deviceId);
            } catch (error) {
                console.warn('The mic could not be changed', error);
                ui.micFailed = true;
            } finally {
                ui.switching = false;
            }
        }
        function micDone() {
            cancelAnimationFrame(meter);
            ui.phase = micFrom;
        }

        /** Headphones or a speaker (Sing's own choice, kept): then the flight starts. */
        function chooseListening(route) {
            chooseRoute(route);
            ui.phase = 'ready';
            play();
        }

        /**
         * The note is found (or the wait is over): the song's project opens on its part in that key (its own key once it has a
         * take), and the take starts from the song's start with a bar's count-in.
         */
        async function liftoff(sung) {
            ui.phase = 'settling';
            const wanted = sung === null ? keyFromRange(template, range()) : keyFromNote(template, sung, { range: range() });
            try {
                const opened = await openFlight(template, partKey, wanted);
                if (!opened.slot) throw new Error(`no ${partKey} part to fly`);
                Object.assign(course, newCourse(opened.shift)); // heights are relative to the course: the world doesn't move
                state = flight(course);
                ui.forks = course.forks.length;
                ui.project = opened.project.id;
                await startFlight(opened.slot, { speaker });
                ui.phase = 'flying';
            } catch (error) {
                console.error('The flight could not start', error);
                ui.error = String(error?.message ?? error);
                ui.phase = 'ready';
            }
        }

        function frame(time) {
            raf = requestAnimationFrame(frame);
            const dt = Math.min(0.1, (time - last) / 1000);
            last = time;
            if (ui.phase === 'tone') {
                const now = liveReading();
                toneState = hear(toneState, { hz: now?.hz ?? 0, loudness: now?.loudness ?? -100 }, dt);
                ui.tone = Math.min(1, toneState.held / NOTE_SECONDS);
                const waited = (time - toneSince) / 1000;
                ui.hum = waited > HUM_AFTER && ui.tone < 0.3;
                scene.rest(dt, { progress: ui.tone, voiced: !!now?.midi });
                if (toneState.held >= NOTE_SECONDS && toneState.note !== null) liftoff(toneState.note);
                else if (waited > START_ANYWAY) liftoff(null);
                scene.render();
                return;
            }
            if (ui.phase === 'settling') {
                scene.rest(dt, { progress: 1, voiced: true });
                scene.render();
                return;
            }
            if (ui.phase === 'flying') {
                const position = flightPosition();
                if (position === null) {
                    scene.render();
                    return;
                }
                // Beat 0 on the engine's clock, for the flows' fake singer (data-kite-start).
                if (!start) start = engine.ctx.currentTime - position;
                const beat = position / course.secondsPerBeat; // what's heard now
                const sungAt = (position - inputLatency()) / course.secondsPerBeat; // what the reading is of
                step(state, course, { beat: sungAt, midi: liveReading()?.midi ?? null, dt });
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
            // The take, kept as Sing keeps one (scored by report.js, synced, counted).
            endFlight()
                .then(async (kept) => {
                    if (kept?.kind !== 'slot') return;
                    ui.take = { project: ui.project, percent: null, board: null };
                    // Scored as Sing scores a take, and on the part's board on Sing's terms (the ring score never goes there).
                    const scored = await scoreFlight(kept.part, { forked: done.harmony > 0 });
                    ui.take = { project: ui.project, ...scored };
                })
                .catch((error) => console.warn('The flight\'s take was not kept', error));
        }

        function stopAll() {
            cancelAnimationFrame(raf);
            cancelAnimationFrame(meter);
            windSound?.source.stop();
            windSound = null;
        }

        // Hidden mid-flight (a call, another app): the take ends there and is kept, as Sing keeps an interrupted one.
        function hidden() {
            if (!document.hidden || !['flying', 'tone', 'settling'].includes(ui.phase)) return;
            const flying = ui.phase === 'flying';
            stopAll();
            if (flying) endFlight({ interrupted: true }).catch((error) => console.warn('The interrupted take was not kept', error));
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
            leaveFlight().catch((error) => console.warn('The flight\'s song did not close', error));
            scene?.dispose();
        });

        const songUrl = () => sitePageUrl(`/songs/${SONG}`, locale.lang);
        const partUrl = () => sitePageUrl(`/songs/${SONG}/${ui.result?.part ?? 'alto'}`, locale.lang);
        const notes = () => JSON.stringify(course?.notes.map((note) => [note.beat, note.length, note.midi]) ?? []);
        const papers = computed(() => PAPERS.map((p) => ({ ...p, open: record.stars >= p.needs, swatch: css(p.accent), ground: css(p.paper) })));
        return {
            canvas, ui, record, staff, t, WIND_WORDS, PAPER_WORDS, PART_WORDS, WHY_WORDS, dress: DRESS, primary: PRIMARY, secondary: SECONDARY, wind, paper, papers, winds: Object.keys(WINDS), look: 'watercolor',
            audio, micChoices, currentMicId, voiceLine: VOICE_LINE * 100, pickMic, useMic, micDone,
            play, chooseListening, hearTake: () => navigate(`/p/${encodeURIComponent(ui.take.project)}`), share, choosePaper, chooseWind, goBack, songUrl, partUrl, siteLinkTarget, notes,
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
                <button v-if="micChoices().length > 1" type="button" class="pointer-events-auto mt-4 inline-flex max-w-full items-center gap-2 px-4 text-sm font-semibold" style="min-height: 44px; border-radius: 999px; background: rgba(20, 16, 30, 0.45);" :style="{ color: dress.hud, fontFamily: dress.font }" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span class="truncate" translate="no">{{ audio.mic?.label }}</span><span class="shrink-0 underline">{{ t('capture.change') }}</span></button>
            </div>
            <p v-if="ui.hint" class="pointer-events-none absolute inset-x-0 text-center text-base font-semibold" style="top: 62%;" :style="{ color: dress.words, textShadow: dress.wordsShadow, fontFamily: dress.font }" aria-live="polite" data-kite-hint>{{ t(ui.hint === 'high' ? 'ownChoir.take.high' : 'ownChoir.take.low') }}</p>
            <p v-if="ui.words.length" class="pointer-events-none absolute inset-x-0 px-4 text-center text-xl font-semibold leading-tight" :style="{ fontFamily: dress.font, bottom: 'max(28px, env(safe-area-inset-bottom))', textShadow: dress.wordsShadow }" translate="no" data-kite-words>
                <template v-for="(word, i) in ui.words" :key="i"><span :style="{ color: word.now ? dress.now : dress.words, opacity: word.now ? 1 : 0.8 }">{{ word.text }}</span>{{ ' ' }}</template>
            </p>
            <div v-if="ui.phase === 'route'" class="absolute inset-0 flex items-center justify-center px-4">
                <div class="w-full max-w-sm p-6 text-center" :style="dress.card" data-kite-route>
                    <p class="text-xl font-bold" :style="{ fontFamily: dress.font }">{{ t('timing.routeQuestion') }}</p>
                    <div class="mt-4 flex flex-col gap-2">
                        <button type="button" :style="primary" data-kite-route-choice="wired" @click="chooseListening('wired')">{{ t('timing.route.wired') }}</button>
                        <button type="button" :style="secondary" data-kite-route-choice="bluetooth" @click="chooseListening('bluetooth')">{{ t('timing.route.bluetooth') }}</button>
                        <button type="button" :style="secondary" data-kite-route-choice="speakers" @click="chooseListening('speakers')">{{ t('timing.route.speakers') }}</button>
                    </div>
                </div>
            </div>
            <div v-if="ui.phase === 'mic'" class="absolute inset-0 flex items-center justify-center px-4">
                <div class="w-full max-w-sm p-6 text-center" :style="dress.card" data-kite-mic>
                    <p id="kite-mic" class="text-xl font-bold" :style="{ fontFamily: dress.font }">{{ t('studio.chooseMic') }}</p>
                    <div class="mt-4 flex flex-col gap-2 overflow-y-auto" style="max-height: 40vh;" role="radiogroup" aria-labelledby="kite-mic" data-kite-mics>
                        <button v-for="m in micChoices()" :key="m.deviceId" type="button" role="radio" :aria-checked="currentMicId() === m.deviceId" :disabled="ui.switching" class="flex w-full shrink-0 items-center gap-3 px-4 py-2 text-start text-base font-semibold" style="min-height: 48px; border-radius: 14px;" :style="{ fontFamily: dress.font, border: '1.5px solid ' + dress.line, background: currentMicId() === m.deviceId ? dress.card.color : 'transparent', color: currentMicId() === m.deviceId ? '#f7f0e1' : dress.card.color }" :data-kite-mic-pick="m.deviceId" @click="useMic(m.deviceId)">
                            <span class="min-w-0 flex-1 break-words" translate="no">{{ m.systemDefault ? t('mic.systemDefaultNamed', { name: m.label }) : m.label }}</span>
                            <Icon v-if="currentMicId() === m.deviceId" name="check" :size="18" class="shrink-0" />
                        </button>
                    </div>
                    <div class="relative mt-5 h-3 rounded-full" style="background: rgba(59, 44, 42, 0.18);" role="meter" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="ui.level" :aria-label="t('mic.level')" data-kite-mic-level>
                        <div class="h-full rounded-full" :style="{ width: ui.level + '%', background: ui.level >= voiceLine ? dress.now : dress.line }"></div>
                    </div>
                    <p class="mt-2 text-sm" :style="{ fontFamily: dress.font }" aria-hidden="true">{{ t(ui.level >= voiceLine ? 'meter.hearing' : 'meter.listening') }}</p>
                    <p v-if="ui.micFailed" class="mt-2 text-sm font-semibold" :style="{ fontFamily: dress.font }" role="alert">{{ t('kite.refused') }}</p>
                    <button type="button" class="mt-5" :style="primary" :disabled="ui.switching" data-kite-mic-done @click="micDone">{{ t('common.done') }}</button>
                </div>
            </div>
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
                    <button v-if="ui.phase !== 'noDrawing' && (!audio.mic || micChoices().length > 1)" type="button" class="mt-3 inline-flex max-w-full items-center justify-center gap-2 text-sm" style="min-height: 44px;" :style="{ fontFamily: dress.font }" :disabled="ui.phase === 'starting'" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span v-if="audio.mic" class="truncate" translate="no">{{ audio.mic.label }}</span><span class="shrink-0 font-semibold underline">{{ t(audio.mic ? 'capture.change' : 'studio.chooseMic') }}</span></button>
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
                        <p v-if="ui.take?.percent !== null && ui.take?.percent !== undefined" class="text-sm tabular-nums" :style="{ fontFamily: dress.font }" data-kite-take-score>{{ t('studio.takes.onPitch', { percent: ui.take.percent }) }}<template v-if="ui.take.board"> · <span data-kite-board :data-counted="ui.take.board.counted ? '' : null">{{ ui.take.board.counted ? t('boards.best', { score: ui.take.board.best }) : t(WHY_WORDS[ui.take.board.why] ?? WHY_WORDS.other) }}</span></template></p>
                        <button v-if="ui.take" type="button" :style="secondary" data-kite-hear-take @click="hearTake">{{ t('kite.end.hearTake') }}</button>
                        <button type="button" :style="secondary" data-kite-share @click="share">{{ ui.shared ? t('kite.end.shared') : t('kite.end.share') }}</button>
                        <button type="button" :style="secondary" data-kite-again @click="play">{{ ui.result.firstFinish ? t('kite.end.harmonyTry') : t('kite.end.again') }}</button>
                    </div>
                    <button v-if="!audio.mic || micChoices().length > 1" type="button" class="mt-3 inline-flex max-w-full items-center justify-center gap-2 text-sm" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span v-if="audio.mic" class="truncate" translate="no">{{ audio.mic.label }}</span><span class="shrink-0 font-semibold underline">{{ t(audio.mic ? 'capture.change' : 'studio.chooseMic') }}</span></button>
                </div>
            </div>
        </div>`,
};

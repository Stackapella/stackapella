// Fly the Song (docs/kite-game-plan.md; first "Evening Kite", Hillel's "yes build the kite prototype with amazing grace",
// then "change from a kite to a paper airplane", 2026-12-21): a folded paper airplane flown by the singer's pitch through
// a song's tune, or one of its parts, from an afternoon into the night, in watercolor. Any open library song flies
// (flight-songs.js; Amazing Grace first), chosen on the start card or by a link, /fly-the-song?song=<slug>&part=<key>. A prototype at /fly-the-song, for staff only (anyone else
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
import { audio, chooseMic, currentMicId, engine, micChoices } from '../audio.js';
import { pacer, STEP } from '../flight-ears.js';
import { screenFrame } from '../flight-pace.js';
import { endFlight, flightPosition, hearing, leaveFlight, onSpeaker, openFlight, openFlightMic, sayListening, scoreFlight, startFlight, sungPosition } from '../flight-take.js';
import { FlightPicker, FlightSong } from '../components/flight-picker.js';
import { FlightHeight } from '../components/flight-height.js';
import { FIRST_SONG, flightAsk, flightPath, loadSongsToFly, openSong, partFor, songNamed } from '../flight-songs.js';
import { chimePitch, courseFrom, flight, keyFromNote, keyFromRange, octaveFor, result, step, WINDS, wordsAt } from '../kite-game.js';
import { listener, hear } from '../listen.js';
import { meterLevel, micDb, VOICE_LINE } from '../mic-check.js';
import { savedRange } from '../public/saved-range.js';
import { goBack, navigate } from '../router.js';
import { account } from '../stores/account.js';
import { learning, loadLearning } from '../stores/learning.js';
import { songTitle } from '../song-titles.js';
import { startingVersion } from '../song-versions.js';
import { templatePartName } from '../templates.js';
import { count } from '../usage.js';

const PAD_LEVEL = 0.035; // the chord pad, well under a voice: heard, but never the tune at full volume
const CLICK_LEVEL = 0.1;
const CHIME_LEVEL = 0.045; // a catch's chime, at about the pad's level
const PULL_BACK_SECONDS = 15; // after the end, frames are drawn this long, for the stars and then the sunrise, and stop
const NOTE_SECONDS = 0.8; // a held note this steady this long sets the key
const HUM_AFTER = 4; // no clear note this long: the hint that humming close to the phone works
const START_ANYWAY = 8; // still none: fly in the saved range's key, or the song's own
const LOST_SECONDS = 1.5; // a picture the phone took away and hasn't given back in this long is begun again on a new canvas
const STORE = 'stackapella.flight';
const FIGTREE = "'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, -apple-system, sans-serif"; // i18n-ignore: the face
const WIND_WORDS = { breezy: tk('kite.wind.breezy'), steady: tk('kite.wind.steady'), still: tk('kite.wind.still') };
const PAPER_WORDS = { cream: tk('kite.paper.cream'), sky: tk('kite.paper.sky'), rose: tk('kite.paper.rose'), meadow: tk('kite.paper.meadow'), night: tk('kite.paper.night') };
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
const DRESS = { hud: '#fffaf0', hudShadow: '0 1px 8px rgba(40, 30, 60, 0.7)', card: { background: 'rgba(247, 240, 225, 0.95)', color: '#3b2c2a', borderRadius: '18px', boxShadow: '0 8px 30px rgba(60, 40, 50, 0.28)', fontFamily: FIGTREE }, words: '#3b2c2a', now: '#b4472e', line: 'rgba(59, 44, 42, 0.45)', font: FIGTREE };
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

/**
 * The picture's code: kite-watercolor.js, with three.js and the world's modules asked for beside it, not one after another. Sent for
 * with this file, while the app is still finding out who's here (on a slow line that's two seconds), and again if that failed.
 */
const fetchBrushes = async () => (await Promise.all([import('../kite-watercolor.js'), import('../flight-world/index.js'), import('../flight-world/life/life.js'), import('three')]))[0];
fetchBrushes().catch((error) => console.info('The picture did not load yet', error?.message ?? error));

export const KiteView = {
    components: { FlightHeight, FlightPicker, FlightSong, Icon },
    setup() {
        const canvas = ref(null);
        const height = ref(null); // the side view, while flying
        const record = reactive(kept());
        // `painting`: a world is being made behind the card; `drawn`: there's a picture on the canvas; `lost`: the phone took it away;
        // `kept`: a flight cut short, its take kept; `stumbled`: one that couldn't start; `why`: what stopped the drawing.
        const ui = reactive({ painting: false, drawn: false, lost: false, kept: false, stumbled: false, why: null, canvas: 0, pace: null, phase: 'loading', count: null, words: [], result: null, title: '', y: null, through: 0, rings: '', error: null, tone: 0, hum: false, newBest: false, shared: false, forks: 0, boost: null, take: null, project: null, level: 0, switching: false, micFailed: false, more: false });
        // The song flown, its parts that fly, and the list to choose from (`open`; `busy`: the song on its way).
        const song = reactive({ id: null, parts: [], part: null });
        const picker = reactive({ songs: [], open: false, busy: null, failed: false });
        let withheld = new Set();
        const staff = computed(() => !!account.me?.staff);
        const asked = new URLSearchParams(location.search);
        const wind = computed(() => (record.finished ? record.wind : 'breezy'));
        const paper = computed(() => PAPERS.find((p) => p.id === record.paper && record.stars >= p.needs) ?? PAPERS[0]);
        let template = null;
        let course = null;
        let scene = null; // the picture, once it's whole
        let picture = Promise.resolve(); // the newest one being made
        let making = null; // what stops it
        let brushes = null; // kite-watercolor.js, once it's here
        let tier = 0; // how much this phone could draw, for the next picture
        let screen = 1 / 60; // the screen's own frame (flight-pace.js)
        let spent = false; // this picture has been flown through
        let left = false; // the game is closed
        let gone = null; // while the phone has taken the picture away: resolves once there's a canvas to paint on again
        let found = () => {};
        let lostFor = 0;
        let steps = pacer(); // the rules' own pace, on the audio clock
        let voiced = false;
        const timing = asked.has('pace') ? { frames: 0, seconds: 0, late: 0, worst: 0, was: '' } : null; // ?pace: what a phone made of it, on the screen
        let state = null;
        let speaker = false;
        let flights = 0; // which flight this is, so an earlier one's late score never shows on another's end card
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
            return courseFrom(template, { shift, tolerance: WINDS[wind.value], harmony: harmonyOn(), range: range(), line: song.part });
        }
        const partName = (key) => templatePartName(template?.parts.find((p) => p.key === key));
        /** The part flown when it isn't the tune (the tune is the song itself), or null. */
        const harmonyFlown = () => (song.parts.find((p) => p.key === song.part)?.tune ? null : song.part);

        /**
         * The world for the course now chosen, made behind whatever is on the screen (a slice at a time, everything compiled and
         * sent before it's shown: watercolorSceneSoon). A newer one takes over from an older; `painted()` waits for the newest.
         */
        function repaint() {
            making?.abort();
            const stop = (making = new AbortController());
            cancelAnimationFrame(raf); // no frame while there's no scene
            if (scene) {
                tier = scene.drawn().tier;
                scene.dispose();
                scene = null;
            }
            spent = ui.phase === 'flying'; // this one is flown from here on
            ui.painting = true;
            picture = paint(stop)
                .catch((error) => {
                    if (error?.name === 'AbortError' || stop.signal.aborted) return;
                    cantDraw(error);
                })
                .finally(() => {
                    if (making !== stop) return;
                    making = null;
                    ui.painting = false;
                });
            if (['tone', 'settling', 'flying'].includes(ui.phase)) raf = requestAnimationFrame(frame); // the song goes on without it
            return picture;
        }
        async function paint(stop) {
            try {
                brushes ??= await fetchBrushes();
            } catch (error) {
                ui.why = 'load';
                throw error;
            }
            await gone;
            stop.signal.throwIfAborted();
            const small = Math.min(window.innerWidth, window.innerHeight) < 700;
            const touch = small || matchMedia('(pointer: coarse)').matches;
            const options = { phone: small, touch, still: still(), lite: asked.has('lite'), sunrise: true, tier, screen: () => screen, paper: paper.value.paper, accent: paper.value.accent };
            const made = await brushes.watercolorSceneSoon(canvas.value, course, options, { signal: stop.signal });
            if (stop.signal.aborted) return made.dispose();
            made.dress(paper.value); // chosen while it was being made
            if (ui.phase === 'flying') {
                made.join(state);
                last = performance.now();
                cancelAnimationFrame(raf);
                raf = requestAnimationFrame(frame);
            } else {
                made.rest(0, {});
                made.render();
            }
            scene = made;
            Object.assign(ui, { drawn: true, lost: false });
        }
        /** Resolves to whether there's a picture to fly in, once the newest is done. */
        async function painted() {
            for (let was = null; was !== picture; ) {
                was = picture;
                await was;
            }
            return !!scene;
        }
        function cantDraw(error) {
            console.warn('The plane could not be drawn', error);
            ui.why ??= 'draw';
            ui.error = String(error?.message ?? error);
            if (['flying', 'settling', 'done'].includes(ui.phase)) return; // the take, the side view and the words go on without it
            picker.open = false;
            ui.phase = 'noDrawing';
        }

        /**
         * The phone took the picture away (it needed the memory, or the page was away a while). A flight goes on: the take is
         * recording, the rules are heard, the side view shows the notes. When the picture is given back it's painted again with a
         * little less in it; when it isn't, on a new canvas.
         */
        function pictureLost(event) {
            event.preventDefault();
            if (left || event.target !== canvas.value) return;
            making?.abort();
            if (scene) tier = Math.min(2, scene.drawn().tier + 1);
            scene?.dispose();
            scene = null;
            Object.assign(ui, { drawn: false, lost: true });
            gone = new Promise((resolve) => (found = resolve));
            clearTimeout(lostFor);
            lostFor = setTimeout(async () => {
                brushes?.putAway(canvas.value);
                ui.canvas += 1;
                await nextTick();
                if (left) return;
                watchSize();
                found();
            }, LOST_SECONDS * 1000); // for the picture, never audio
            if (course && !document.hidden && !['done', 'noDrawing'].includes(ui.phase)) repaint();
        }
        function pictureBack(event) {
            if (left || event.target !== canvas.value) return;
            clearTimeout(lostFor);
            lostFor = setTimeout(found, 0); // after three.js has heard it too
        }

        /** Takes the song a link or a tap names, on `part` when it flies, else its tune. False when it can't be flown here. */
        async function takeSong(id, part = null) {
            const entry = songNamed(picker.songs, id, { withheld });
            if (!entry) return false;
            try {
                const opened = await openSong(entry.id);
                if (!opened) return false;
                template = opened.template;
                Object.assign(song, { id: entry.id, parts: opened.parts, part: partFor(opened.parts, part).key });
                ui.title = songTitle({ ...template, titles: entry.titles ?? template.titles });
                return true;
            } catch (error) {
                console.info('That song did not open to fly', error?.message ?? error);
                return false;
            }
        }

        /** The world drawn again for the song and part now chosen, the plane on its grass: behind the card, which has them at once. */
        function redraw() {
            course = newCourse(keyFromRange(template, range(), song.part));
            state = flight(course);
            ui.kept = false;
            repaint();
            // The address names what's flown, so a reload or a shared address opens it again.
            history.replaceState(history.state, '', flightPath(song.id, harmonyFlown(), location.search));
        }

        /** One choice at a time (a song's notes on their way). */
        async function choose(id, work) {
            if (picker.busy) return;
            picker.busy = id;
            picker.failed = false;
            try {
                await work();
            } finally {
                picker.busy = null;
            }
        }
        /** The list closed, the start card's song in focus again. */
        function closePicker() {
            Object.assign(picker, { open: false, failed: false });
            nextTick(() => document.querySelector('[data-flight-choose]')?.focus());
        }
        const pickSong = (id) => choose(id, async () => {
            if (id !== song.id && !(await takeSong(startingVersion(picker.songs.find((s) => s.id === id) ?? { id })))) {
                picker.failed = true;
                return;
            }
            redraw();
            closePicker();
        });
        const pickPart = (key) => choose(song.id, async () => {
            song.part = key;
            redraw();
        });
        /** The list opened: from the start card (also after a refused mic), or after a flight. */
        function anotherSong() {
            cancelAnimationFrame(raf);
            ui.phase = 'ready';
            picker.open = true;
        }
        /** After a flight that took the harmony's paths: that part all the way, a take of it. */
        async function flyPart(key) {
            await pickPart(key);
            if (ui.phase === 'done') await play();
        }

        async function prepare() {
            const ask = flightAsk(location.search);
            screenFrame().then((each) => (screen = each));
            const [found] = await Promise.all([loadSongsToFly(), loadLearning().catch((error) => console.warn('The range could not be read', error))]);
            picker.songs = found.songs;
            withheld = found.withheld;
            // A link's song, else the game's first, else any that opens. A link to one that's withheld here, unknown or not
            // open yet starts on the picker, with nothing said.
            const linked = await takeSong(ask.song, ask.part);
            if (!linked && !(await takeSong(FIRST_SONG))) {
                for (const other of picker.songs) if (await takeSong(startingVersion(other))) break;
            }
            if (!template) throw new Error('no song to fly');
            picker.open = ask.linked && !linked;
            course = newCourse(keyFromRange(template, range(), song.part));
            state = flight(course);
            repaint(); // behind the card, which is ready now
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
            if (!['ready', 'done', 'refused'].includes(ui.phase) || picker.busy) return;
            // Headphones or a speaker, as Sing asks: on a speaker the flight is silent while they sing (docs/kite-game-plan.md 1b).
            if (onSpeaker() === null) {
                ui.phase = 'route';
                return;
            }
            Object.assign(ui, { phase: 'starting', kept: false, stumbled: false });
            const opening = openFlightMic(); // first, inside the tap
            if (spent || (!scene && !making)) {
                course = newCourse(keyFromRange(template, range(), song.part));
                state = flight(course);
                repaint();
            }
            const opened = await opening;
            if (left || ui.phase !== 'starting') return;
            if (!opened) {
                ui.phase = 'refused';
                return;
            }
            speaker = onSpeaker();
            const ready = await painted();
            if (!ready || left || ui.phase !== 'starting') return; // it couldn't be drawn, which is said; or left meanwhile
            count('kite_start');
            flights += 1;
            ui.result = null;
            ui.newBest = false;
            ui.shared = false;
            ui.more = false;
            ui.take = null;
            endedAt = null;
            start = 0;
            // The first moment: the plane on the grass, waiting for the singer's own note.
            toneState = listener();
            steps = pacer();
            voiced = false;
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
            sayListening(route);
            ui.phase = 'ready';
            play();
        }

        /**
         * The note is found (or the wait is over): the song's project opens on its part in that key (its own key once it has a
         * take), and the take starts from the song's start with a bar's count-in.
         */
        async function liftoff(sung) {
            ui.phase = 'settling';
            const wanted = sung === null ? keyFromRange(template, range(), song.part) : keyFromNote(template, sung, { range: range(), part: song.part });
            try {
                const opened = await openFlight(template, song.part, wanted);
                if (left || ui.phase !== 'settling') return; // the page was hidden, or left, meanwhile
                if (!opened.slot) throw new Error(`no ${song.part} part to fly`);
                Object.assign(course, newCourse(opened.shift)); // heights are relative to the course: the world doesn't move
                state = flight(course, { octave: octaveFor(wanted, opened.shift) }); // a project's key stays; their note sets the octave
                ui.forks = course.forks.length;
                ui.project = opened.project.id;
                await startFlight(opened.slot, { speaker });
                if (left) return;
                if (ui.phase !== 'settling') {
                    await endFlight({ interrupted: true }); // it had only just begun
                    return;
                }
                steps = pacer();
                if (timing) Object.assign(timing, { frames: 0, seconds: 0, late: 0, worst: 0, was: '' });
                spent = true;
                ui.phase = 'flying';
            } catch (error) {
                console.error('The flight could not start', error);
                if (left) return;
                ui.error = String(error?.message ?? error);
                stopAll();
                Object.assign(ui, { phase: 'ready', stumbled: true });
            }
        }

        function frame(time) {
            raf = requestAnimationFrame(frame);
            const gap = (time - last) / 1000;
            const dt = Math.min(0.1, gap);
            last = time;
            if (timing && ui.phase === 'flying') clock(gap);
            if (ui.phase === 'tone') {
                hearing.listen();
                const now = engine.ctx.currentTime;
                for (const at of steps.due(now)) {
                    const heard = hearing.reading(now - at);
                    voiced = !!heard?.midi;
                    toneState = hear(toneState, { hz: heard?.hz ?? 0, loudness: heard?.loudness ?? -100 }, STEP);
                }
                ui.tone = Math.min(1, toneState.held / NOTE_SECONDS);
                const waited = (time - toneSince) / 1000;
                ui.hum = waited > HUM_AFTER && ui.tone < 0.3;
                scene?.rest(dt, { progress: ui.tone, voiced });
                if (toneState.held >= NOTE_SECONDS && toneState.note !== null) liftoff(toneState.note);
                else if (waited > START_ANYWAY) liftoff(null);
                scene?.render();
                return;
            }
            if (ui.phase === 'settling') {
                scene?.rest(dt, { progress: 1, voiced: true });
                scene?.render();
                return;
            }
            if (ui.phase === 'flying') {
                const position = flightPosition();
                const sung = sungPosition();
                if (position === null || sung === null) {
                    scene?.render();
                    return;
                }
                // Beat 0 on the engine's clock, for the flows' fake singer (data-kite-start).
                if (!start) start = engine.ctx.currentTime - position;
                const beat = position / course.secondsPerBeat; // what's heard now
                // The rules, a 60th of a second at a time with what was sung in each, however late this frame is (flight-ears.js).
                hearing.listen();
                for (const at of steps.due(sung)) step(state, course, { beat: at / course.secondsPerBeat, midi: hearing.reading(sung - at)?.midi ?? null, dt: STEP });
                for (const event of state.events) {
                    if (event.type === 'catch') chime(beat);
                    else if (event.type === 'near') whoosh();
                }
                windTo(state.boost);
                show(beat, time);
                scene?.update(state, Math.min(beat, course.beats + 1), dt);
                state.events.length = 0;
                height.value?.draw({ course, state, scene, position: beat });
                if (state.done) land();
            } else {
                scene?.update(state, course.beats + 1, dt);
                if (!scene || (endedAt !== null && time - endedAt > PULL_BACK_SECONDS * 1000)) cancelAnimationFrame(raf);
            }
            scene?.render();
        }

        /** ?pace, for trying a phone: the tier now (and each it stepped through), the first view's cost, frames a second, how many came late and the worst. */
        function clock(gap) {
            timing.frames += 1;
            timing.seconds += gap;
            timing.worst = Math.max(timing.worst, gap);
            if (gap > Math.max(screen, 1 / 60) * 1.5) timing.late += 1;
            if (timing.frames % 30) return;
            const now = scene?.drawn();
            const at = String(now?.tier ?? '-');
            if (!timing.was.endsWith(at)) timing.was += (timing.was && '>') + at;
            ui.pace = `T${timing.was} ${now ? (now.cost * 1000).toFixed(1) : '-'}ms ${(timing.frames / timing.seconds).toFixed(1)}/${Math.round(1 / screen)}fps ${timing.late}/${timing.frames} ${Math.round(timing.worst * 1000)}ms`;
        }

        /** What the page itself says of the flight, only as it changes: the page is made again for each change, the picture isn't. */
        let shownAt = 0;
        function show(beat, time) {
            ui.boost = state.boost;
            ui.count = beat < 0 ? Math.ceil(-beat) : null;
            const words = wordsAt(course, beat);
            if (words.length !== ui.words.length || words.some((word, i) => word.now !== ui.words[i].now || word.text !== ui.words[i].text)) ui.words = words;
            ui.through = result(state).stars;
            ui.rings = state.rings.map((ring) => ring.state[0]).join('');
            if (time - shownAt < 200) return;
            shownAt = time;
            ui.y = Math.round(state.y * 10) / 10;
        }

        function land() {
            windTo(null);
            stars = scene?.finish(state) ?? [];
            const done = result(state);
            const part = harmonyFlown();
            const key = `${song.id}${part ? `/${part}` : ''}:${wind.value}`;
            const before = record.best[key];
            ui.newBest = !before || done.stars > before.stars || (done.stars === before.stars && done.score > before.score);
            if (ui.newBest) record.best = { ...record.best, [key]: { stars: done.stars, score: done.score } };
            record.stars += done.stars;
            const firstFinish = record.finished === 0;
            record.finished += 1;
            keep({ ...record });
            // `learn`: the part the end card offers to learn, the harmony met on the way or the part flown; `paths`: harmony paths
            // open next time (the tune only, and only where the song has some).
            ui.result = { ...done, best: record.best[key], part, learn: done.harmony ? course.part : part, paths: firstFinish && newCourse(course.shift).forks.length > 0 };
            ui.words = [];
            ui.phase = 'done';
            endedAt = performance.now();
            count('kite_end');
            if (done.harmony) count('kite_harmony');
            // The take, kept as Sing keeps one (scored by report.js, synced, counted).
            const flown = flights;
            const project = ui.project;
            endFlight()
                .then(async (kept) => {
                    if (kept?.kind !== 'slot') return;
                    if (flown === flights) ui.take = { project, percent: null, board: null };
                    // Scored as Sing scores a take, and on the part's board on Sing's terms (the ring score never goes there).
                    const scored = await scoreFlight(kept.part, { forked: done.harmony > 0 });
                    if (flown === flights) ui.take = { project, ...scored };
                })
                .catch((error) => console.warn('The flight\'s take was not kept', error));
        }

        function stopAll() {
            cancelAnimationFrame(raf);
            cancelAnimationFrame(meter);
            windSound?.source.stop();
            windSound = null;
        }

        /**
         * A flight that ends before its song: the page hidden, a call, the mic taken by another app or pulled out. The take ends
         * there and is kept, as Sing keeps an interrupted one, and the start card says so.
         */
        function cutShort() {
            if (!['flying', 'tone', 'settling'].includes(ui.phase)) return;
            const flying = ui.phase === 'flying';
            stopAll();
            state = flight(course);
            Object.assign(ui, { phase: 'ready', count: null, words: [], boost: null });
            if (flying) {
                endFlight({ interrupted: true })
                    .then(async (kept) => {
                        if (kept?.kind !== 'slot') return;
                        ui.kept = ui.phase === 'ready';
                        await scoreFlight(kept.part, { whole: false });
                    })
                    .catch((error) => console.warn('The interrupted take was not kept', error));
            }
            if (!document.hidden && spent) repaint();
        }
        function hidden() {
            if (document.hidden) cutShort();
            else if (ui.phase === 'ready' && (spent || (!scene && !making))) repaint(); // a fresh world while they read the card
        }
        const interrupted = () => cutShort();

        // Turned, or the browser's own bars in or out: the canvas's size changed, so it's drawn again before it's next seen.
        const resize = () => {
            if (!scene || !state) return;
            scene.resize();
            scene.render();
        };
        let sizes = null;
        function watchSize() {
            sizes?.disconnect();
            sizes = new ResizeObserver(resize);
            sizes.observe(canvas.value);
        }

        /** The share card: your stars over the night hills, "I sang Amazing Grace: 28 of 35 stars", and where to play. */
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
            const url = `${location.origin}${flightPath(song.id, harmonyFlown())}`;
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
            if (!scene) return;
            scene.dress(paper.value);
            scene.render();
        }
        function chooseWind(id) {
            record.wind = id;
            keep({ ...record });
            course = newCourse(course.shift);
            state = flight(course);
            repaint();
        }

        onMounted(() => {
            document.head.append(robots);
            Object.assign(document.documentElement.style, { scrollbarGutter: 'auto', overflow: 'hidden' });
            document.addEventListener('visibilitychange', hidden);
            engine.onInterrupt = interrupted;
            const stop = watch(staff, async (on) => {
                if (!on) return;
                queueMicrotask(() => stop());
                await nextTick();
                watchSize();
                prepare().catch((error) => {
                    console.error('The flight could not start', error);
                    ui.error = String(error?.message ?? error);
                    ui.why = 'load';
                    ui.phase = 'noDrawing';
                });
            }, { immediate: true });
        });
        onBeforeUnmount(() => {
            left = true;
            robots.remove();
            Object.assign(document.documentElement.style, { scrollbarGutter: '', overflow: '' });
            document.removeEventListener('visibilitychange', hidden);
            sizes?.disconnect();
            clearTimeout(lostFor);
            if (engine.onInterrupt === interrupted) engine.onInterrupt = null;
            stopAll();
            making?.abort();
            leaveFlight().catch((error) => console.warn('The flight\'s song did not close', error));
            scene?.dispose();
            brushes?.putAway(canvas.value);
        });

        const songUrl = () => sitePageUrl(`/songs/${song.id}`, locale.lang);
        const partUrl = () => sitePageUrl(`/songs/${song.id}/${ui.result.learn}`, locale.lang);
        const notes = () => JSON.stringify(course?.notes.map((note) => [note.beat, note.length, note.midi]) ?? []);
        const papers = computed(() => PAPERS.map((p) => ({ ...p, open: record.stars >= p.needs, swatch: css(p.accent), ground: css(p.paper) })));
        return {
            canvas, height, ui, record, staff, t, WIND_WORDS, PAPER_WORDS, WHY_WORDS, dress: DRESS, primary: PRIMARY, secondary: SECONDARY, wind, paper, papers, winds: Object.keys(WINDS), look: 'watercolor',
            audio, micChoices, currentMicId, voiceLine: VOICE_LINE * 100, pickMic, useMic, micDone,
            song, picker, closePicker, pickSong, pickPart, anotherSong, flyPart, partName,
            play, chooseListening, pictureLost, pictureBack, reload: () => location.reload(), calm: still(), hearTake: () => navigate(`/p/${encodeURIComponent(ui.take.project)}`), share, choosePaper, chooseWind, goBack, songUrl, partUrl, siteLinkTarget, notes,
            start: () => start, course: () => course, toSong: () => count('kite_song'),
        };
    },
    template: `
        <div v-if="staff" class="fixed inset-0 select-none overflow-hidden" style="background: #f3eee2; color: #3b2c2a; z-index: 40;" :style="{ fontFamily: dress.font }"
            :data-kite="ui.phase" :data-kite-song-id="song.id" :data-kite-part="song.part" :data-kite-look="look" :data-kite-start="start()" :data-kite-spb="course()?.secondsPerBeat" :data-kite-notes="notes()" :data-kite-y="ui.y" :data-kite-through="ui.through" :data-kite-rings="course()?.notes.length" :data-kite-error="ui.error" :data-kite-ring-states="ui.rings" :data-kite-forks="ui.forks" :data-kite-boost="ui.boost" :data-kite-drawn="ui.drawn && !ui.painting ? '' : null">
            <canvas ref="canvas" :key="ui.canvas" class="absolute inset-0 h-full w-full" style="display: block;" :style="{ opacity: ui.drawn ? 1 : 0, transition: calm || !ui.drawn ? 'none' : 'opacity 0.7s ease' }" @webglcontextlost="pictureLost" @webglcontextrestored="pictureBack"></canvas>
            <div class="absolute inset-x-0 top-0 flex items-center justify-between gap-2" style="padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));">
                <button type="button" class="grid size-11 place-items-center rounded-full" :aria-label="t('common.back')" @click="goBack('/')" :style="{ color: dress.hud, background: 'rgba(20, 16, 30, 0.28)' }" data-kite-back><Icon name="back" :size="20" /></button>
            </div>
            <div v-if="ui.count" class="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl font-bold tabular-nums" :style="{ color: dress.hud, textShadow: dress.hudShadow, fontFamily: dress.font }" data-kite-count>{{ ui.count }}</div>
            <p v-if="ui.pace" class="pointer-events-none absolute left-0 px-2 text-xs tabular-nums" style="bottom: env(safe-area-inset-bottom); z-index: 1; color: #fff; background: rgba(20, 16, 30, 0.6);" translate="no" data-kite-pace>{{ ui.pace }}</p>
            <!-- The first moment: the plane on the grass, the singer's own note. -->
            <div v-if="ui.phase === 'tone'" class="pointer-events-none absolute inset-x-0 px-4 text-center" style="top: 22%;" data-kite-tone>
                <p><span class="inline-block px-5 py-3 text-2xl font-bold" :style="{ ...dress.card, borderRadius: '18px' }">{{ t('kite.tone.ask') }}</span></p>
                <p v-if="ui.hum" class="mt-2"><span class="inline-block px-4 py-2 text-base font-semibold" :style="{ ...dress.card, borderRadius: '14px' }" data-kite-hum>{{ t('kite.tone.hum') }}</span></p>
                <button v-if="micChoices().length > 1" type="button" class="pointer-events-auto mt-4 inline-flex max-w-full items-center gap-2 px-4 text-sm font-semibold" style="min-height: 44px; border-radius: 999px; background: rgba(20, 16, 30, 0.45);" :style="{ color: dress.hud, fontFamily: dress.font }" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span class="truncate" translate="no">{{ audio.mic?.label }}</span><span class="shrink-0 underline">{{ t('capture.change') }}</span></button>
            </div>
            <!-- The flight from the side: the notes ahead at their heights, and which way when off one. -->
            <FlightHeight v-if="ui.phase === 'flying'" ref="height" :dress="dress" />
            <div v-if="ui.lost && ui.phase === 'flying'" class="pointer-events-none absolute inset-x-0 flex justify-center px-4" style="top: 45%;" role="status" data-kite-lost>
                <p class="px-5 py-3 text-center text-lg font-semibold" :style="dress.card">{{ t('kite.lost') }}</p>
            </div>
            <!-- The words on the side view's paper, so they read over night, snow and a red sky alike. -->
            <div v-if="ui.words.length" class="pointer-events-none absolute inset-x-0 flex justify-center px-4" style="bottom: max(20px, env(safe-area-inset-bottom));">
                <p class="px-4 py-2 text-center text-xl font-semibold leading-tight" :style="{ fontFamily: dress.font, background: dress.card.background, borderRadius: '14px' }" translate="no" data-kite-words>
                    <template v-for="(word, i) in ui.words" :key="i"><span :style="{ color: word.now ? dress.now : dress.words }">{{ word.text }}</span>{{ ' ' }}</template>
                </p>
            </div>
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
            <FlightPicker v-if="picker.open && ui.phase === 'ready'" :songs="picker.songs" :current="song.id" :busy="picker.busy" :failed="picker.failed" :dress="dress" @pick="pickSong" @close="closePicker" />
            <div v-if="['loading', 'ready', 'starting', 'refused', 'noDrawing'].includes(ui.phase) && !picker.open" class="absolute inset-0 flex items-center justify-center px-4">
                <div class="w-full max-w-sm overflow-y-auto p-6 text-center" style="max-height: calc(100dvh - 140px);" :style="dress.card" data-kite-intro>
                    <h1 class="text-2xl font-bold" :style="{ fontFamily: dress.font, fontWeight: 700, letterSpacing: '-0.01em', textTransform: 'none', textShadow: 'none' }">{{ t('kite.title') }}</h1>
                    <p v-if="ui.kept" class="mt-3 text-base font-semibold" :style="{ fontFamily: dress.font }" role="status" data-kite-kept>{{ t('kite.kept') }}</p>
                    <p class="mt-3 text-base" :style="{ fontFamily: dress.font, minHeight: '72px' }"><template v-if="ui.title">{{ t('kite.intro', { song: ui.title }) }}</template></p>
                    <p class="mt-2 text-sm opacity-80" :style="{ fontFamily: dress.font }">{{ t('kite.how') }}</p>
                    <FlightSong v-if="song.id && ui.phase !== 'noDrawing'" :title="ui.title" :parts="song.parts" :part="song.part" :busy="!!picker.busy || ui.phase === 'starting'" :dress="dress" @choose="anotherSong" @part="pickPart" />
                    <div v-else-if="ui.phase === 'loading'" class="mt-4" style="height: 152px;" aria-hidden="true"></div>
                    <div v-if="record.finished" class="mt-4" data-kite-winds>
                        <p class="text-xs font-semibold uppercase opacity-70" :style="{ fontFamily: dress.font, letterSpacing: '0.08em' }">{{ t('kite.wind.label') }}</p>
                        <div class="mt-2 flex justify-center gap-2" role="radiogroup" :aria-label="t('kite.wind.label')">
                            <button v-for="w in winds" :key="w" type="button" role="radio" :aria-checked="wind === w" class="px-3 text-sm font-semibold" style="min-height: 44px; border-radius: 999px;" :style="{ fontFamily: dress.font, border: '1.5px solid ' + dress.line, background: wind === w ? dress.card.color : 'transparent', color: wind === w ? '#f7f0e1' : dress.card.color }" :data-kite-wind="w" @click="chooseWind(w)">{{ t(WIND_WORDS[w]) }}</button>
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
                    <p v-if="ui.stumbled && ui.phase === 'ready'" class="mt-3 text-sm font-semibold" :style="{ fontFamily: dress.font }" role="alert" data-kite-stumbled>{{ t('common.didntWork') }}</p>
                    <p v-if="ui.phase === 'refused'" class="mt-3 text-sm font-semibold" :style="{ fontFamily: dress.font }" role="alert" data-kite-refused>{{ t('kite.refused') }}</p>
                    <p v-if="ui.phase === 'noDrawing'" class="mt-3 text-sm font-semibold" :style="{ fontFamily: dress.font }" role="alert" data-kite-no-drawing>{{ ui.why === 'load' ? t('common.loadFailed') : t('kite.noDrawing') }}</p>
                    <button v-if="ui.phase === 'noDrawing'" type="button" class="mt-5" :style="primary" data-kite-reload @click="reload">{{ t('common.tryAgain') }}</button>
                    <!-- Sung before the world is painted: the button waits for it, and says so. -->
                    <button v-else type="button" class="mt-6" :style="{ ...primary, opacity: ui.phase === 'loading' ? 0.55 : 1 }" :disabled="ui.phase === 'starting' || ui.phase === 'loading' || !!picker.busy" :aria-busy="ui.phase === 'starting' || ui.phase === 'loading'" data-kite-start-button @click="play">{{ ui.phase === 'loading' ? t('common.loading') : ui.phase === 'starting' && ui.painting ? t('kite.painting') : t('kite.start') }}</button>
                    <button v-if="!['noDrawing', 'loading'].includes(ui.phase) && (!audio.mic || micChoices().length > 1)" type="button" class="mt-3 inline-flex max-w-full items-center justify-center gap-2 text-sm" style="min-height: 44px;" :style="{ fontFamily: dress.font }" :disabled="ui.phase === 'starting'" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span v-if="audio.mic" class="truncate" translate="no">{{ audio.mic.label }}</span><span class="shrink-0 font-semibold underline">{{ t(audio.mic ? 'capture.change' : 'studio.chooseMic') }}</span></button>
                </div>
            </div>
            <div v-if="ui.phase === 'done' && ui.result" class="absolute inset-x-0 flex justify-center px-4" style="bottom: max(20px, env(safe-area-inset-bottom));">
                <div class="w-full max-w-sm overflow-y-auto p-5 text-center" style="max-height: calc(100dvh - 96px);" :style="dress.card" data-kite-end>
                    <p class="text-xl font-bold" :style="{ fontFamily: dress.font }">{{ ui.result.part ? t('kite.end.sangPart', { part: partName(ui.result.part), song: ui.title }) : t('kite.end.sang', { song: ui.title }) }}</p>
                    <p class="mt-2 text-base font-semibold tabular-nums" :style="{ fontFamily: dress.font }" data-kite-result>{{ t('kite.end.stars', { stars: ui.result.stars, rings: ui.result.rings }) }}</p>
                    <p class="mt-1 text-sm tabular-nums opacity-80" :style="{ fontFamily: dress.font }" data-kite-score>{{ t('kite.end.score', { score: ui.result.score.toLocaleString() }) }}<template v-if="ui.newBest"> · <span data-kite-new-best>{{ t('kite.end.newBest') }}</span></template></p>
                    <p v-if="!ui.result.part" v-show="ui.more" class="mt-4 text-base" :style="{ fontFamily: dress.font }">{{ ui.result.harmony ? t('kite.end.harmonyAsk', { part: partName(ui.result.learn) }) : t('kite.end.ask') }}</p>
                    <div class="mt-4 flex flex-col gap-2">
                        <a :style="primary" :href="ui.result.learn ? partUrl() : songUrl()" :target="siteLinkTarget()" data-kite-song @click="toSong">{{ ui.result.learn ? t('kite.end.harmonyLearn', { part: partName(ui.result.learn) }) : t('kite.end.learn') }}</a>
                        <button v-if="ui.result.harmony && song.parts.some((p) => p.key === ui.result.learn)" type="button" :style="secondary" :disabled="!!picker.busy" data-kite-fly-part @click="flyPart(ui.result.learn)">{{ t('kite.end.flyPart', { part: partName(ui.result.learn) }) }}</button>
                        <button v-else type="button" :style="secondary" data-kite-again @click="play">{{ ui.result.paths ? t('kite.end.harmonyTry') : t('kite.end.again') }}</button>
                        <!-- The stars and the sunrise are the end: the rest waits behind More, so the card leaves them the sky. -->
                        <button v-if="!ui.more" type="button" class="text-sm font-semibold underline" style="min-height: 44px;" :style="{ fontFamily: dress.font }" aria-expanded="false" data-kite-more @click="ui.more = true">{{ t('common.more') }}</button>
                        <p v-if="ui.take?.percent !== null && ui.take?.percent !== undefined" v-show="ui.more" class="text-sm tabular-nums" :style="{ fontFamily: dress.font }" data-kite-take-score>{{ t('studio.takes.onPitch', { percent: ui.take.percent }) }}<template v-if="ui.take.board"> · <span data-kite-board :data-counted="ui.take.board.counted ? '' : null">{{ ui.take.board.counted ? t('boards.best', { score: ui.take.board.best }) : t(WHY_WORDS[ui.take.board.why] ?? WHY_WORDS.other) }}</span></template></p>
                        <button v-if="ui.take" v-show="ui.more" type="button" :style="secondary" data-kite-hear-take @click="hearTake">{{ t('kite.end.hearTake') }}</button>
                        <button v-show="ui.more" type="button" :style="secondary" data-kite-share @click="share">{{ ui.shared ? t('kite.end.shared') : t('kite.end.share') }}</button>
                        <button v-show="ui.more" type="button" class="text-sm font-semibold underline" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-kite-another @click="anotherSong">{{ t('kite.end.another') }}</button>
                    </div>
                    <button v-if="!audio.mic || micChoices().length > 1" v-show="ui.more" type="button" class="mt-3 inline-flex max-w-full items-center justify-center gap-2 text-sm" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span v-if="audio.mic" class="truncate" translate="no">{{ audio.mic.label }}</span><span class="shrink-0 font-semibold underline">{{ t(audio.mic ? 'capture.change' : 'studio.chooseMic') }}</span></button>
                </div>
            </div>
        </div>`,
};

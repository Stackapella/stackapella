// Fly the Song (docs/kite-game-plan.md; first "Evening Kite", Hillel's "yes build the kite prototype with amazing grace",
// then "change from a kite to a paper airplane", 2026-12-21): a folded paper airplane flown by the singer's pitch through
// a song's tune, or one of its parts, from an afternoon into the night, in watercolor. Any open library song flies
// (flight-songs.js; Amazing Grace first), chosen on the start or by a link, /fly-the-song?song=<slug>&part=<key>. A prototype at /fly-the-song, for staff only (anyone else
// goes Home) and noindex; linked from nowhere yet. It starts from the singer's own note, the way Your choir does: the plane
// waits on the grass, any voice lifts it, and the held note sets the song's key. The rules are kite-game.js's, the drawing
// kite-watercolor.js's. A flight is a take (flight-take.js): the app's mic and engine, the song's project and its part's
// slot, Sing's own startRecording and finishRecording, the live pitch Sing reads; the held note is found by listen.js, as
// the course's Find your note finds it. On a speaker it's silent while they sing (Sing's rule). Everything that sounds is
// on the AudioContext clock. Counted: kite_start, kite_end, kite_song, kite_share, kite_harmony.
// Kept on this device only: the best per song and part, the rings flown in all, and how many flights were finished.

import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { Icon } from '../components/icon.js';
import { droneNotes } from '../drone.js';
import { siteLinkTarget, sitePageUrl } from '../hosts.js';
import { countInText } from '../components/count-in.js';
import { locale, t, tk } from '../i18n.js';
import { audio, chooseMic, closeMic, currentMicId, engine, micChoices, unlock } from '../audio.js';
import { pacer, STEP } from '../flight-ears.js';
import { screenFrame } from '../flight-pace.js';
import { flightLine, fly, LEAD, ringLetters, RUN_UP } from '../flight-line.js';
import { chordsFor, SOON, soundtrack } from '../flight-replay.js';
import { flightData, flightMix, flownFrom } from '../flight-share.js';
import { filmFlight, filmSeconds, filmWorks } from '../flight-film.js';
import { meetFlight, TINT } from '../flight-friend.js';
import { drawnLine, flyFree, freeFlight, soar } from '../flight-together.js';
import { endFlight, flightPosition, hearing, keepFlight, keepFree, leaveFlight, onSpeaker, openFlight, openFlightMic, openFreeFlight, openKeptFlight, sayListening, scoreFlight, songStart, startFlight, sungPosition } from '../flight-take.js';
import { FlightPicker } from '../components/flight-picker.js';
import { FlightHeight } from '../components/flight-height.js';
import { FlightWatch } from '../components/flight-watch.js';
import { aiMark } from '../ai-mark.js';
import { loadOwnChoir, ownChoir, ownChoirOn } from '../own-choir-state.js';
import { bellsFor, playVictory, victoryOf } from '../flight-victory.js';
import { burstOn, farewellFor } from '../flight-world/wonders/farewell.js';
import { FIRST_SONG, flightAsk, flightPath, landFor, loadSongsToFly, openSong, partFor, songNamed } from '../flight-songs.js';
import { chimePitch, countNow, courseFrom, everyNote, flight, harmonyPart, keyFromNote, keyFromRange, octaveFor, result, step, wordsAt } from '../kite-game.js';
import { listener, hear } from '../listen.js';
import { nameNote } from '../note-names.js';
import { meterLevel, micDb, VOICE_LINE } from '../mic-check.js';
import { micPermission } from '../mic-help.js';
import { savedRange } from '../public/saved-range.js';
import { goBack, navigate } from '../router.js';
import { local } from '../storage.js';
import { account } from '../stores/account.js';
import { learning, loadLearning } from '../stores/learning.js';
import { songTitle } from '../song-titles.js';
import { takeOf } from '../stores/session.js';
import { startingVersion } from '../song-versions.js';
import { templatePartName } from '../templates.js';
import { count } from '../usage.js';

const PAD_LEVEL = 0.035; // the chord pad, well under a voice: heard, but never the tune at full volume
const CLICK_LEVEL = 0.1;
const CHIME_LEVEL = 0.045; // a catch's chime, at about the pad's level
const PULL_BACK_SECONDS = 15; // after the end, frames are drawn this long, for the fireworks and then the sunrise, and stop
const NOTE_SECONDS = 0.8; // a held note this steady this long sets the key
const HUM_AFTER = 4; // no clear note this long: the hint that humming close to the phone works
const START_ANYWAY = 8; // still none: fly in the saved range's key, or the song's own
const LOST_SECONDS = 1.5; // a picture the phone took away and hasn't given back in this long is begun again on a new canvas
const STORE = 'stackapella.flight';
const FIGTREE = "'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, -apple-system, sans-serif"; // i18n-ignore: the face
// The paper card: the page's own look in both skins (Hillel, 2026-12-21: "lets use one look for both and make it great",
// "eitehr way its a game afterall"; docs/design-rules.md's exception to "arcade where people play").
const DRESS = { hud: '#fffaf0', hudShadow: '0 1px 8px rgba(40, 30, 60, 0.7)', card: { background: 'rgba(247, 240, 225, 0.95)', color: '#3b2c2a', borderRadius: '18px', boxShadow: '0 8px 30px rgba(60, 40, 50, 0.28)', fontFamily: FIGTREE }, words: '#3b2c2a', now: '#b4472e', line: 'rgba(59, 44, 42, 0.45)', font: FIGTREE };
const SKY = 'calc(max(12px, env(safe-area-inset-top)) + 56px)'; // under Back: where a card opens, clear of the plane
const PRIMARY = { fontFamily: FIGTREE, background: DRESS.card.color, color: '#f7f0e1', borderRadius: '999px', minHeight: '48px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', border: 'none', textTransform: 'none', letterSpacing: '0', boxShadow: 'none', textDecoration: 'none' };
const TILE = { ...PRIMARY, minHeight: '64px', borderRadius: '18px', fontSize: '15px' }; // the end's two main buttons, side by side
const QUIET = 'inline-flex items-center text-sm font-semibold underline'; // i18n-ignore: classes
const SECONDARY = { ...PRIMARY, background: 'transparent', color: DRESS.card.color, border: `1.5px solid ${DRESS.line}` };

/** What this device keeps: the best per song and part, the rings flown in all (`stars`) and flights finished. */
function kept() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null');
        return { best: {}, stars: 0, finished: 0, ...(raw && typeof raw === 'object' ? { best: raw.best ?? {}, stars: raw.stars ?? 0, finished: raw.finished ?? 0 } : {}) };
    } catch (error) {
        console.warn('The flight record could not be read', error);
        return { best: {}, stars: 0, finished: 0 };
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
    components: { FlightChoir: defineAsyncComponent(() => import('../components/flight-choir.js').then((m) => m.FlightChoir)), FlightHeight, FlightPicker, FlightWatch, Icon, ShareSheet: defineAsyncComponent(() => import('../components/share.js').then((m) => m.ShareSheet)) },
    setup() {
        const canvas = ref(null);
        const height = ref(null); // the way to the note, while flying
        const record = reactive(kept());
        // `painting`: a world is being made behind the card; `drawn`: there's a picture on the canvas; `lost`: the phone took it away;
        // `take`: the flight's take (null while it's being kept, false when it couldn't be); `kept`: a flight cut short, its take kept; `stumbled`: one that couldn't start; `why`: what stopped the drawing.
        const ui = reactive({ painting: false, asking: false, drawn: false, lost: false, kept: false, stumbled: false, why: null, canvas: 0, pace: null, land: null, phase: 'loading', count: null, words: [], result: null, title: '', y: null, through: 0, rings: '', error: null, tone: 0, hum: false, newBest: false, shared: false, forks: 0, boost: null, take: null, project: null, level: 0, switching: false, micFailed: false, canWatch: false, watch: null, sharing: null, friend: null, gone: false, note: null });
        // `friend`: the shared flight being sung with ({ name }, null when they can't be named); `gone`: a link to one that isn't there any more; `note`: what's
        // being sung, by name, at the left edge ({ name, top }).
        // `sharing`: the share sheet open on the flight just sung.
        // `canWatch`: the flight just sung can be watched again (watchFlight); `watch`, while it is: 'opening', 'playing' or 'paused'.
        // The song flown, its parts that fly, and the list to choose from (`open`; `busy`: the song on its way).
        const song = reactive({ id: null, parts: [], part: null });
        const picker = reactive({ songs: [], open: false, busy: null, failed: false });
        let withheld = new Set();
        const staff = computed(() => !!account.me?.staff);
        const asked = new URLSearchParams(location.search);
        let template = null;
        let course = null;
        let scene = null; // the picture, once it's whole
        let picture = Promise.resolve(); // the newest one being made
        let making = null; // what stops it
        let brushes = null; // kite-watercolor.js, once it's here
        let tier = 0; // how much this phone could draw, for the next picture
        let screen = 1 / 60; // the screen's own frame (flight-pace.js)
        let spent = false; // this picture has been flown through
        let country = landFor(location.search); // this flight's own country
        let left = false; // the game is closed
        let gone = null; // while the phone has taken the picture away: resolves once there's a canvas to paint on again
        let found = () => {};
        let lostFor = 0;
        let steps = pacer(); // the rules' own pace, on the audio clock
        let voiced = false;
        const timing = asked.has('pace') ? { frames: 0, seconds: 0, late: 0, worst: 0, was: '' } : null; // ?pace: what a phone made of it, on the screen
        let state = null;
        let ear = flightLine(); // what the rules hear, kept so the flight can be watched again
        let flown = null; // the flight just sung: { course, octave, line, country, part, rings, forks, slot, chords, take }
        let friend = null; // the shared flight being sung with (flight-friend.js)
        let beside = null; // and its plane, in the flight now in the air or watched
        let company = null; // and its sound, while it's sung with on headphones
        let film = null; // it playing again: { sound, flight }
        let viewing = 0; // which time it's watched, so a slow opening never starts over a newer one's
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
        // One line of rings to sing: the harmony's beside it only when asked for (?paths; Hillel, 2026-12-22: "turn the green rings off by default").
        const harmonyOn = () => asked.has('paths');
        const inTheAir = () => ui.phase === 'flying' || (ui.phase === 'watching' && ui.watch !== 'opening');

        function newCourse(shift) {
            return courseFrom(template, { shift, harmony: harmonyOn(), range: range(), line: song.part });
        }
        /** The plane back on its grass, for the song and part now chosen, or the flight to sing with. */
        function onTheGrass() {
            course = friend?.course ?? newCourse(keyFromRange(template, range(), song.part));
            state = friend ? freeFlight(course) : flight(course);
            beside = null;
        }
        const partName = (key) => templatePartName(template?.parts.find((p) => p.key === key));
        /** The part flown when it isn't the tune (the tune is the song itself), or null. */
        const harmonyFlown = () => (song.parts.find((p) => p.key === song.part)?.tune ? null : song.part);
        /** The harmony that suits this voice, in the key just flown, when it's long enough to fly; or null. */
        const harmonyToFly = () => {
            const key = harmonyPart(template, course.shift, range())?.key;
            return song.parts.some((p) => p.key === key) ? key : null;
        };

        /**
         * The world for the course now chosen, made behind whatever is on the screen (a slice at a time, everything compiled and
         * sent before it's shown: watercolorSceneSoon). A newer one takes over from an older; `painted()` waits for the newest. `land`: a country
         * flown before, to watch that flight again.
         */
        function repaint(land = null) {
            making?.abort();
            const stop = (making = new AbortController());
            cancelAnimationFrame(raf); // no frame while there's no scene
            if (scene) {
                tier = scene.drawn().tier;
                scene.dispose();
                scene = null;
            }
            // Another flight, another country; the same one when a picture the phone took away comes back mid-song.
            if (land !== null) country = land;
            else if (friend) country = friend.country;
            else if (spent && !['flying', 'watching'].includes(ui.phase)) country = landFor(location.search);
            ui.land = country;
            spent = land !== null || inTheAir(); // this one is flown from here on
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
            if (['tone', 'settling'].includes(ui.phase) || inTheAir()) raf = requestAnimationFrame(frame); // the song goes on without it
            return picture;
        }
        /** What the notes at the picture's left edge keep clear of: the notch, and Back with a gap under it. */
        function room() {
            const back = document.querySelector('[data-kite-back]')?.getBoundingClientRect();
            return back ? { left: Math.max(0, back.left - 16), top: back.bottom + 20 } : {};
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
            const options = { phone: small, touch, still: still(), lite: asked.has('lite'), sunrise: true, flight: country, tier, screen: () => screen, room, friends: friend ? [{ tint: TINT, side: 1 }] : [] };
            const made = await brushes.watercolorSceneSoon(canvas.value, course, options, { signal: stop.signal });
            if (stop.signal.aborted) return made.dispose();
            if (inTheAir()) {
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
            if (['flying', 'watching', 'settling', 'done'].includes(ui.phase)) return; // the take, the side view and the words go on without it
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
            leaveFriend();
            onTheGrass();
            ui.kept = false;
            repaint();
            // The address names what's flown, so a reload or a shared address opens it again.
            history.replaceState(history.state, '', flightPath(song.id, harmonyFlown(), location.search));
        }

        function leaveFriend() {
            friend = null;
            Object.assign(ui, { friend: null, gone: false, note: null });
        }
        /** The same song without them, by its rings. */
        function flyAlone() {
            silence();
            cancelAnimationFrame(raf);
            ui.phase = 'ready';
            redraw();
            focusOn('[data-kite-start-button]');
        }
        /** A friend's link (?with=<a shared flight's id>): their song, key and country. False when it isn't there any more, or its song isn't open here. */
        async function meet(id) {
            try {
                const met = await meetFlight(id);
                if (!(await takeSong(met.song, met.part)) || template.tempo !== met.tempo) throw new Error('its song is not open here');
                friend = met;
                ui.friend = { name: met.name };
            } catch (error) {
                console.info('That flight did not open to sing with', error?.message ?? error);
                ui.gone = true;
                return false;
            }
            onTheGrass();
            repaint();
            ui.phase = 'ready';
            return true;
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
        /** Focus goes with what opens and comes back with what closes. */
        const focusOn = (...selectors) => nextTick(() => selectors.map((selector) => document.querySelector(selector)).find(Boolean)?.focus());
        /** The list closed: Start is next once a song was picked, else back on the song's name. */
        function closePicker(picked = false) {
            Object.assign(picker, { open: false, failed: false });
            focusOn(picked ? '[data-kite-start-button]' : '[data-flight-choose]');
        }
        /** A song from the list flies its tune, whichever part was flown before. */
        async function pickSong(id) {
            if (picker.busy) return;
            await choose(id, async () => {
                picker.failed = !(await takeSong(id === song.id ? id : startingVersion(picker.songs.find((s) => s.id === id) ?? { id })));
                if (!picker.failed) redraw();
            });
            if (!picker.failed) closePicker(true);
        }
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
        /** The harmony offered at the end, flown all the way: its rings are the ones to sing, and the take is that part's. */
        async function flyPart(key) {
            await pickPart(key);
            if (ui.phase === 'done') await play();
        }

        /** The mics' names, where the browser already gives them (it was allowed one before), without opening any. */
        async function knowMics() {
            if (!audio.mic && (await micPermission()) === 'granted') audio.mics = await engine.listMics();
        }

        async function prepare() {
            const ask = flightAsk(location.search);
            screenFrame().then((each) => (screen = each));
            knowMics().catch((error) => console.info('The mics are not known yet', error?.message ?? error));
            const [found] = await Promise.all([loadSongsToFly(), loadLearning().catch((error) => console.warn('The range could not be read', error))]);
            picker.songs = found.songs;
            withheld = found.withheld;
            // `choir`: back to hear the choir made for it, by its song, whose own page plays it when the flight is gone.
            if (asked.has('flown') && (await reopen(asked.get('flown'), { choir: asked.has('choir') }))) return;
            if (asked.has('flown') && asked.has('choir')) return navigate(`/t/${encodeURIComponent(asked.get('choir'))}/choir`, { replace: true });
            if (asked.has('with') && (await meet(asked.get('with')))) return;
            // A link's song, else the game's first, else any that opens. A link to one that's withheld here, unknown or not
            // open yet starts on the picker, with nothing said.
            const linked = await takeSong(ask.song, ask.part);
            if (!linked && !(await takeSong(FIRST_SONG))) {
                for (const other of picker.songs) if (await takeSong(startingVersion(other))) break;
            }
            if (!template) throw new Error('no song to fly');
            picker.open = ask.linked && !linked;
            onTheGrass();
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

        /** The end: the rings caught ring the tune as their fireworks open, and it comes home. The singing's over, so on a speaker too. */
        const quiet = () => farewellFor(course.song) === 'stars';
        let bells = null; // made while the song is flown
        let hush = null;
        function won() {
            const score = victoryOf(course, beside?.state ?? state, { placed: stars.filter((star) => !star.met), quiet: quiet(), still: still() });
            hush = score.length ? playVictory(engine.ctx, score, engine.ctx.currentTime + 0.02, bells) : null;
        }
        /** The end's sound, stopped: flying again, or the page left or hidden. */
        function silence() {
            hush?.();
            hush = null;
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
                focusOn('[data-kite-route-choice]');
                return;
            }
            Object.assign(ui, { phase: 'starting', kept: false, stumbled: false });
            silence();
            const opening = openFlightMic(); // first, inside the tap
            if (spent || (!scene && !making)) {
                onTheGrass();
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
            ui.take = null;
            Object.assign(ui, { canWatch: false, watch: null });
            flown = null;
            endedAt = null;
            start = 0;
            if (friend) {
                last = performance.now();
                cancelAnimationFrame(raf);
                raf = requestAnimationFrame(frame);
                return liftoffTogether();
            }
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
                focusOn('[data-kite-start-button]');
                return;
            }
            ui.micFailed = false;
            ui.phase = 'mic';
            focusOn('[data-kite-mic-pick][aria-checked=true]', '[data-kite-mic-done]');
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
            focusOn('[data-kite-mic-change]', '[data-kite-start-button]');
        }

        /** Headphones or a speaker (Sing's own choice, kept): then the flight starts. */
        function chooseListening(route) {
            sayListening(route);
            ui.phase = 'ready';
            play();
        }
        /** Not yet: back to the start. */
        function leaveRoute() {
            ui.phase = 'ready';
            focusOn('[data-kite-start-button]');
        }

        /**
         * The note is found (or the wait is over): the song's project opens on its part in that key (its own key once it has a
         * take), and the take starts from the song's start with a bar's count-in.
         */
        const liftoff = (sung) => setOff(async (stopped) => {
                const wanted = sung === null ? keyFromRange(template, range(), song.part) : keyFromNote(template, sung, { range: range(), part: song.part });
                const opened = await openFlight(template, song.part, wanted);
                if (stopped()) return;
                if (!opened.slot) throw new Error(`no ${song.part} part to fly`);
                Object.assign(course, newCourse(opened.shift)); // heights are relative to the course: the world doesn't move
                const octave = octaveFor(wanted, opened.shift); // a project's key stays; their note sets the octave
                state = flight(course, { octave });
                ear = flightLine();
                flown = { course, octave, line: ear.line, country, part: song.part, rings: '', forks: '', speaker: !!speaker, slot: null, chords: null, take: null };
                ui.forks = course.forks.length;
                ui.project = opened.project.id;
                await startFlight(opened.slot, { speaker });
        });
        /**
         * With a friend's flight there's no note to find: its key and tempo are set, and it starts with the count-in. On headphones their voice is
         * heard, begun on the take's own clock; on a speaker it would be sung back into the mic, so it's their plane and the words that lead.
         */
        const liftoffTogether = () => setOff(async (stopped) => {
            const voice = await friend.sound(engine.ctx);
            const project = await openFreeFlight(template, { partKey: friend.part, shift: course.shift });
            if (stopped()) return;
            state = freeFlight(course);
            beside = friend.setOut();
            ear = flightLine();
            flown = { course, line: ear.line, country, part: null, friend, slot: null, chords: null, take: null };
            Object.assign(ui, { forks: 0, project: project.id });
            await startFlight(null, { speaker, chords: false });
            if (speaker || stopped()) return;
            const zero = songStart();
            const from = Math.max(voice.at, engine.ctx.currentTime + SOON - zero);
            company = soundtrack(engine.ctx, [voice]);
            company.play(from, zero + from);
        });
        /** The take begun by `begin(stopped)`, and the plane with it; `stopped()` when the page was hidden, or left, meanwhile. */
        async function setOff(begin) {
            ui.phase = 'settling';
            try {
                await begin(() => left || ui.phase !== 'settling');
                if (left) return;
                if (ui.phase !== 'settling') {
                    company?.stop();
                    company = null;
                    if (engine.playing) await endFlight({ interrupted: true }); // it had only just begun
                    return;
                }
                steps = pacer();
                if (timing) Object.assign(timing, { frames: 0, seconds: 0, late: 0, worst: 0, was: '' });
                spent = true;
                bells = bellsFor(engine.ctx, course, { quiet: quiet() });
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
                const now = sungPosition();
                if (position === null || now === null) {
                    scene?.render();
                    return;
                }
                // Beat 0 on the engine's clock, for the flows' fake singer (data-kite-start).
                if (!start) start = engine.ctx.currentTime - position;
                const beat = position / course.secondsPerBeat; // what's heard now
                // The rules, a 60th of a second at a time with what was sung in each, however late this frame is (flight-ears.js).
                hearing.listen();
                for (const at of steps.due(now)) {
                    const midi = ear.hear(at, hearing.reading(now - at)?.midi ?? null);
                    if (friend) soar(state, course, { seconds: at, midi, dt: STEP, theirs: friend.sungBy });
                    else step(state, course, { beat: at / course.secondsPerBeat, midi, dt: STEP });
                }
                beside?.until(position + LEAD);
                inFlight(beat, dt, time);
                if (state.done) land();
            } else if (ui.phase === 'watching') {
                if (!film) return;
                const position = film.sound.position();
                film.flight.until(position + LEAD);
                beside?.until(position + LEAD);
                inFlight(position / course.secondsPerBeat, dt, time);
                if (state.done) watched();
            } else {
                scene?.update(state, course.beats + 1, dt, beside ? [beside.state] : []);
                if (!scene || (endedAt !== null && time - endedAt > PULL_BACK_SECONDS * 1000)) cancelAnimationFrame(raf);
            }
            scene?.render();
        }

        /** What the rules said this frame, heard and drawn: a flight being sung and one being watched alike. */
        function inFlight(beat, dt, time) {
            for (const event of state.events) {
                if (event.type === 'catch' || event.type === 'harmony') chime(beat);
                else if (event.type === 'near') whoosh();
            }
            windTo(state.boost);
            show(beat, time);
            scene?.update(state, Math.min(beat, course.beats + 1), dt, beside ? [beside.state] : []);
            state.events.length = 0;
            bells?.more();
            height.value?.draw({ course, state, scene, position: beat });
            if (friend && ui.phase === 'flying') nameIt(beat);
        }
        /** The note being sung, by name with no octave, at the left edge and as high as the plane. */
        function nameIt(beat) {
            const sung = state.heard === null ? null : nameNote(state.heard).replace(/-?\d+$/, '');
            if (sung === null) ui.note = null;
            else ui.note = { name: sung, top: Math.round(Math.max(0.12, Math.min(0.8, scene?.project(Math.max(0, beat), state.y).y ?? 0.5)) * 100) };
        }
        /** The ending drawn: with a friend, their rings, the line sung beside them and where the two met. */
        function starsOut() {
            beside?.until(Infinity);
            return (beside ? scene?.finish(beside.state, { sung: { stars: state.sky.stars, line: drawnLine(state.sky) } }) : scene?.finish(state)) ?? null;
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
            ui.count = ui.phase === 'flying' ? countNow(course, beat) : null;
            const words = wordsAt(course, beat);
            if (words.length !== ui.words.length || words.some((word, i) => word.now !== ui.words[i].now || word.text !== ui.words[i].text)) ui.words = words;
            ui.through = result(state).stars;
            ui.rings = state.rings.map((ring) => ring.state[0]).join('');
            if (time - shownAt < 200) return;
            shownAt = time;
            ui.y = Math.round(state.y * 10) / 10;
        }

        /**
         * The end of a flight sung with a friend's: no score and no record. As soon as the take is kept both voices play, with both planes, no tap
         * asked (that's what it was for), to both their fireworks.
         */
        function landTogether() {
            Object.assign(ui, { result: { stars: state.sky.stars.length, rings: 0, part: null, learn: null, together: true, waits: true }, words: [], note: null, phase: 'done' });
            count('kite_end');
            const nth = flights;
            const again = flown;
            const project = ui.project;
            const onlyStars = (error = null) => {
                if (error) console.warn('The flight\'s take was not kept', error);
                if (nth !== flights || ui.phase !== 'done') return;
                stars = starsOut() ?? [];
                won();
                endedAt = performance.now();
                if (!ui.take) ui.take = false;
                ui.result.waits = false;
            };
            endFlight()
                .then((kept) => {
                    if (kept?.kind === 'new') keepFree(kept.part, t('kite.with.part'));
                    if (nth !== flights || ui.phase !== 'done') return;
                    if (kept?.kind !== 'new') return onlyStars();
                    ui.take = { project, percent: null, board: null };
                    keepToWatch(again, kept.part);
                    watchFlight();
                    ui.result.waits = false;
                })
                .catch(onlyStars);
        }

        function land() {
            windTo(null);
            if (friend) return landTogether();
            stars = starsOut() ?? [];
            const done = result(state);
            won();
            const part = harmonyFlown();
            const key = `${song.id}${part ? `/${part}` : ''}`;
            const before = record.best[key];
            ui.newBest = !before || done.stars > before.stars || (done.stars === before.stars && done.score > before.score);
            if (ui.newBest) record.best = { ...record.best, [key]: { stars: done.stars, score: done.score } };
            record.stars += done.stars;
            record.finished += 1;
            keep({ ...record });
            // `fly`: after the tune, the harmony the end card offers to fly; `learn`: after a part, that part's page.
            ui.result = { ...done, best: record.best[key], part, learn: part, fly: part ? null : harmonyToFly() };
            ui.words = [];
            ui.phase = 'done';
            endedAt = performance.now();
            count('kite_end');
            if (done.harmony) count('kite_harmony');
            // The take, kept as Sing keeps one (scored by report.js, synced, counted).
            const nth = flights;
            const again = Object.assign(flown, { rings: ringLetters(state.rings), forks: ringLetters(state.forks) });
            const project = ui.project;
            endFlight()
                .then(async (kept) => {
                    if (kept?.kind !== 'slot') {
                        if (nth === flights) ui.take = false;
                        return;
                    }
                    if (nth === flights) {
                        ui.take = { project, percent: null, board: null };
                        keepToWatch(again, kept.part);
                        keepFlight(kept.part, { ...flightData(again), speaker: again.speaker });
                    }
                    // Scored as Sing scores a take, and on the part's board on Sing's terms (the ring score never goes there).
                    const scored = await scoreFlight(kept.part, { forked: done.harmony > 0 });
                    if (nth === flights) ui.take = { project, ...scored };
                })
                .catch((error) => {
                    console.warn('The flight\'s take was not kept', error);
                    if (nth === flights && !ui.take) ui.take = false;
                });
        }

        /** The recording the flight is watched with, and the chords, made while the fireworks are out so the tap is quick. */
        function keepToWatch(again, part) {
            const samples = takeOf(part);
            if (!again || !samples) return;
            const sampleRate = engine.ctx?.sampleRate ?? 48000;
            again.slot = part;
            again.take = { samples, sampleRate: part.sampleRate, at: part.offsetSeconds };
            again.chords = again.friend ? null : Promise.resolve(chordsFor(template, again.course, sampleRate)).then((made) => made && { samples: made, sampleRate, under: true });
            again.chords?.catch((error) => console.warn('The chords could not be made', error));
            ui.canWatch = true;
            if (!again.friend && ownChoirOn() && account.me && !ownChoir.data) loadOwnChoir().catch((error) => console.info('Their choirs were not loaded', error?.message ?? error));
        }
        /** What's heard of a flight, watched or shared: the singer, and behind them the chords, or their AI choir, or the friend they sang with (whose sound has the chords). */
        async function voicesOf(again) {
            if (again.friend) return [again.take, await again.friend.sound(engine.ctx)];
            if (again.choir) return [again.take, ...again.choir.voices];
            const chords = await again.chords?.catch(() => null);
            return [again.take, ...(chords ? [chords] : [])];
        }

        /**
         * A flight kept with its take, opened at its end card as it was left: back from signing in to share it (?flown=<its part's id>).
         * False when it's gone.
         */
        async function reopen(partId, { choir = false } = {}) {
            const kept = await openKeptFlight(partId).catch((error) => console.warn('The kept flight did not open', error));
            if (!kept || !(await takeSong(kept.project.template?.id, kept.flight.part))) return false;
            flown = { ...flownFrom(kept.flight), speaker: !!kept.flight.speaker, choirFirst: choir, slot: null, chords: null, take: null };
            course = flown.course = courseFrom(template, { shift: kept.flight.shift, harmony: kept.flight.fork ?? false, line: flown.part });
            state = flight(course, { octave: flown.octave });
            fly(state, course, flown.line).until(Infinity);
            state.events.length = 0;
            const done = result(state);
            const part = harmonyFlown();
            const best = record.best[`${song.id}${part ? `/${part}` : ''}`] ?? { stars: done.stars, score: done.score };
            ui.result = { ...done, best, part, learn: part, fly: part ? null : harmonyToFly() };
            ui.take = { project: kept.project.id, percent: null, board: null };
            ui.project = kept.project.id;
            keepToWatch(flown, kept.slot);
            ui.phase = 'done';
            history.replaceState(history.state, '', flightPath(song.id, part));
            await repaint(flown.country);
            if (left || ui.phase !== 'done' || !scene) return true;
            scene.join(state);
            stars = scene.finish(state);
            endedAt = last = performance.now();
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame);
            return true;
        }

        /**
         * The flight just sung, watched: the same country, the plane flown by the pitch it was flown by, the singer's own recording and the
         * chords, to its fireworks and back to the end card. A tap's work, from the end card or to start over; the mic is closed for it.
         */
        async function watchFlight() {
            if (!flown?.take || !['done', 'watching'].includes(ui.phase)) return;
            stopAll();
            closeMic(); // nothing listens
            soundFor('playback');
            Object.assign(ui, { phase: 'watching', watch: 'opening', words: [], boost: null });
            focusOn('[data-flight-watch]');
            const sounding = unlock(); // first, inside the tap
            speaker = false; // no mic to hear the chimes
            endedAt = null;
            course = flown.course;
            state = flown.friend ? freeFlight(course) : flight(course, { octave: flown.octave });
            beside = flown.friend?.setOut() ?? null;
            const turn = ++viewing;
            repaint(flown.country);
            await sounding.catch((error) => console.warn('The sound could not start', error));
            const [voices] = await Promise.all([voicesOf(flown), painted()]);
            if (left || ui.watch !== 'opening' || turn !== viewing) return; // closed, or started over, meanwhile
            if (!scene) ui.drawn = false; // heard all the same, with the side view
            film = {
                sound: soundtrack(engine.ctx, voices),
                flight: flown.friend ? flyFree(state, course, flown.line, flown.friend.line) : fly(state, course, flown.line),
            };
            film.sound.play(-RUN_UP);
            goOn();
            if (document.hidden) holdWatch();
        }
        /** iPhone: sound with the mic closed plays from the loud speaker, whatever the silent switch says; asking for the mic needs the other. */
        function soundFor(type) {
            if (!navigator.audioSession) return;
            try {
                navigator.audioSession.type = type;
            } catch (error) {
                console.warn('audioSession.type could not be set', error);
            }
        }
        function goOn() {
            ui.watch = 'playing';
            last = performance.now();
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame);
        }
        function holdWatch() {
            if (ui.watch !== 'playing') return;
            film.sound.pause();
            windTo(null);
            cancelAnimationFrame(raf);
            ui.watch = 'paused';
        }
        async function goOnWatching() {
            if (ui.watch !== 'paused') return;
            await unlock();
            if (ui.watch !== 'paused') return;
            film.sound.play();
            goOn();
        }
        /** The AI choir's switch (components/flight-choir.js): its voices behind the singer as they play, or null for the chords. Share sends what was last heard. */
        async function choirBehind(choir) {
            const again = flown;
            again.choir = choir;
            const [, ...behind] = await voicesOf(again);
            if (film && flown === again && again.choir === choir) await film.sound.behind(behind);
        }
        const toggleWatch = () => (ui.watch === 'playing' ? holdWatch() : goOnWatching());
        /** Closed before its end: back to the end card, over the picture as it stood. */
        function closeWatch() {
            if (ui.phase !== 'watching') return;
            stopAll();
            Object.assign(ui, { phase: 'done', watch: null, words: [], boost: null });
            focusOn('[data-kite-watch]');
        }
        /** Its last note: the fireworks again, and the end card with them, as when it was sung. */
        function watched() {
            windTo(null);
            stars = starsOut() ?? stars;
            won();
            soundFor('play-and-record');
            Object.assign(ui, { phase: 'done', watch: null, words: [], boost: null });
            endedAt = performance.now();
            focusOn('[data-kite-watch]');
        }

        function stopAll() {
            cancelAnimationFrame(raf);
            cancelAnimationFrame(meter);
            windSound?.source.stop();
            windSound = null;
            silence();
            film?.sound.stop();
            film = null;
            company?.stop();
            company = null;
            if (ui.watch) soundFor('play-and-record');
        }

        /**
         * A flight that ends before its song: the page hidden, a call, the mic taken by another app or pulled out. The take ends
         * there and is kept, as Sing keeps an interrupted one, and the start card says so.
         */
        function cutShort() {
            if (ui.phase === 'watching') return holdWatch();
            if (!['flying', 'tone', 'settling'].includes(ui.phase)) return;
            const flying = ui.phase === 'flying';
            stopAll();
            state = friend ? freeFlight(course) : flight(course);
            beside = null;
            Object.assign(ui, { phase: 'ready', count: null, words: [], boost: null, note: null });
            if (flying) {
                endFlight({ interrupted: true })
                    .then(async (kept) => {
                        if (kept?.kind === 'new') keepFree(kept.part, t('kite.with.part'));
                        ui.kept = ['slot', 'new'].includes(kept?.kind) && ui.phase === 'ready';
                        if (kept?.kind !== 'slot') return;
                        await scoreFlight(kept.part, { whole: false });
                    })
                    .catch((error) => console.warn('The interrupted take was not kept', error));
            }
            if (!document.hidden && spent) repaint();
        }
        function hidden() {
            if (document.hidden) {
                silence();
                cutShort();
            } else if (ui.phase === 'ready' && (spent || (!scene && !making))) repaint(); // a fresh world while they read the card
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

        /**
         * Share, on the end card: a link that plays this flight (the share sheet every song has), while this account may make one; else
         * the picture of its fireworks.
         */
        function shareFlight() {
            if (!account.config?.flightShares || !flown?.take) return share();
            const { slot, line, take } = flown;
            const again = flown;
            ui.sharing = {
                parts: [{ id: slot.id, name: slot.name || partName(song.part), color: slot.color }],
                flight: {
                    data: flightData(flown), stars: ui.result.stars, rings: ui.result.rings, seconds: take.at + take.samples.length / take.sampleRate,
                    back: `/fly-the-song?flown=${encodeURIComponent(slot.id)}`,
                    mix: async () => flightMix({ voices: await voicesOf(again), part: slot, line, sampleRate: engine.ctx?.sampleRate ?? 48000, choirParts: again.choir?.parts }),
                    choir: !!again.choir,
                    film: null, filmSeconds: filmSeconds(again.course),
                },
            };
            // Offered once this browser has shown it can (asked here, in the tap).
            const opened = ui.sharing;
            filmWorks().then((works) => works && ui.sharing === opened && (opened.flight.film = filmOf));
            count('kite_share');
            /** The same flight as a video file, made from a tap (flight-film.js). */
            function filmOf({ words, title, onProgress }) {
                return filmFlight({
                    course: again.course, octave: again.octave, line, country: again.country, voices: voicesOf(again), words, onProgress,
                    title, game: t('kite.title'), credit: t('kite.end.stars', { stars: result(state).stars, rings: again.rings.length }), quiet: quiet(),
                    label: again.choir ? t('kite.choir.name') : '', mark: again.choir ? aiMark() : null,
                });
            }
        }
        function closeShare() {
            ui.sharing = null;
            focusOn('[data-kite-share]');
        }

        /** The share card: a firework for each ring over the night hills, "I sang Amazing Grace: 28 of 35 rings", and where to play. */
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
            for (const [i, { x, y, size, paints }] of stars.entries()) if (paints) burstOn(g, W / 2 + x * (W / 2 - 150), H * 0.64 - y * H * 0.38, 118 * size, paints, i);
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

        const friendName = () => ui.friend?.name ?? t('kite.with.friend');
        const songUrl = () => sitePageUrl(`/songs/${song.id}`, locale.lang);
        const partUrl = () => sitePageUrl(`/songs/${song.id}/${ui.result.learn}`, locale.lang);
        const notes = () => JSON.stringify((course?.notes ?? []).flatMap((ring, i) => everyNote([ring]).map((note) => [note.beat, note.length, note.midi, i])));
        // The mics are named only once the singer has allowed one: until then the start offers to choose, and then only when there's a choice.
        const micChoice = computed(() => {
            const all = micChoices();
            if (!all.length) return { label: null };
            const now = audio.mic ?? all.find((m) => m.deviceId === local.get('stackapella.mic')) ?? all.find((m) => m.systemDefault) ?? all[0];
            return all.length > 1 ? { label: now.label } : null;
        });
        return {
            countInText,
            canvas, height, ui, record, staff, t, dress: DRESS, sky: SKY, primary: PRIMARY, secondary: SECONDARY, tile: TILE, quiet: QUIET, micChoice, harmonyFlown, look: 'watercolor',
            audio, micChoices, currentMicId, voiceLine: VOICE_LINE * 100, pickMic, useMic, micDone,
            song, picker, closePicker, leaveRoute, pickSong, anotherSong, flyPart, partName,
            play, chooseListening, pictureLost, pictureBack, reload: () => location.reload(), calm: still(), watchFlight, friendName, flyAlone, toggleWatch, holdWatch, goOnWatching, choirBehind, closeWatch, shareFlight, closeShare, goBack, songUrl, partUrl, siteLinkTarget, notes,
            flown: () => flown, template: () => template, choirShown: () => ownChoirOn() && !!account.me && !!ownChoir.data && !!flown?.slot && !flown.friend && !!template?.parts?.length && template.parts.length > 1,
            start: () => start, course: () => course, measure: () => ({ position: film?.sound.position() ?? null, song: film?.sound.position() ?? flightPosition(), picture: scene?.drawn() ?? null, sky: state?.sky ?? null }), toSong: () => count('kite_song'),
        };
    },
    template: `
        <div v-if="staff" class="fixed inset-0 select-none overflow-hidden" style="background: #f3eee2; color: #3b2c2a; z-index: 40;" :style="{ fontFamily: dress.font }"
            :data-kite="ui.phase" :data-kite-song-id="song.id" :data-kite-part="song.part" :data-kite-look="look" :data-kite-start="start()" :data-kite-spb="course()?.secondsPerBeat" :data-kite-notes="notes()" :data-kite-y="ui.y" :data-kite-land="ui.land" :data-kite-through="ui.through" :data-kite-rings="course()?.notes.length" :data-kite-error="ui.error" :data-kite-ring-states="ui.rings" :data-kite-forks="ui.forks" :data-kite-boost="ui.boost" :data-kite-watching="ui.watch" :data-kite-drawn="ui.drawn && !ui.painting ? '' : null">
            <canvas ref="canvas" :key="ui.canvas" class="absolute inset-0 h-full w-full" style="display: block;" :style="{ opacity: ui.drawn ? 1 : 0, transition: calm || !ui.drawn ? 'none' : 'opacity 0.7s ease' }" @webglcontextlost="pictureLost" @webglcontextrestored="pictureBack"></canvas>
            <FlightWatch v-if="ui.phase === 'watching'" :state="ui.watch" :dress="dress" @toggle="toggleWatch" @again="watchFlight" @close="closeWatch">
                <FlightChoir v-if="choirShown()" :flown="flown()" :template="template()" :state="ui.watch" :dress="dress" :first="!!flown().choirFirst" @hold="holdWatch" @go-on="goOnWatching" @behind="choirBehind" @card="ui.asking = $event" />
            </FlightWatch>
            <div v-else class="absolute inset-x-0 top-0 flex items-center justify-between gap-2" style="padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));">
                <button type="button" class="grid size-11 place-items-center rounded-full" :aria-label="t('common.back')" @click="goBack('/')" :style="{ color: dress.hud, background: 'rgba(20, 16, 30, 0.28)' }" data-kite-back><Icon name="back" :size="20" /></button>
            </div>
            <div v-if="ui.count" class="pointer-events-none absolute inset-x-0 flex justify-center" style="top: 17%;" :data-kite-count="ui.count"><span class="grid size-20 place-items-center rounded-full text-5xl font-bold tabular-nums" :style="{ ...dress.card, fontFamily: dress.font }" aria-hidden="true">{{ countInText(ui.count) }}</span><span class="sr-only">{{ t('countIn.label') }}</span></div>
            <p v-if="ui.pace" class="pointer-events-none absolute left-0 px-2 text-xs tabular-nums" style="bottom: env(safe-area-inset-bottom); z-index: 1; color: #fff; background: rgba(20, 16, 30, 0.6);" translate="no" data-kite-pace>{{ ui.pace }}</p>
            <!-- The first moment: the plane on the grass, the singer's own note. -->
            <div v-if="ui.phase === 'tone'" class="pointer-events-none absolute inset-x-0 px-4 text-center" style="top: 22%;" data-kite-tone>
                <p><span class="inline-block px-5 py-3 text-2xl font-bold" :style="{ ...dress.card, borderRadius: '18px' }">{{ t('kite.tone.ask') }}</span></p>
                <p v-if="ui.hum || !record.finished" class="mt-2"><span class="inline-block px-4 py-2 text-base font-semibold" :style="{ ...dress.card, borderRadius: '14px' }" :data-kite-hum="ui.hum ? '' : null">{{ ui.hum ? t('kite.tone.hum') : t('kite.tone.how') }}</span></p>
                <button v-if="micChoices().length > 1" type="button" class="pointer-events-auto mt-4 inline-flex max-w-full items-center gap-2 px-4 text-sm font-semibold" style="min-height: 44px; border-radius: 999px;" :style="{ background: dress.card.background, color: dress.card.color, fontFamily: dress.font }" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span class="truncate" translate="no">{{ audio.mic?.label }}</span><span class="shrink-0 underline">{{ t('capture.change') }}</span></button>
            </div>
            <!-- The flight from the side: the notes ahead at their heights, and which way when off one. -->
            <FlightHeight v-if="ui.phase === 'flying' || (ui.phase === 'watching' && ui.watch !== 'opening' && (!ui.drawn || ui.lost))" ref="height" :dress="dress" :strip="!ui.drawn || ui.lost" :told="ui.phase === 'flying'" />
            <div v-if="ui.lost && ui.phase === 'flying'" class="pointer-events-none absolute inset-x-0 flex justify-center px-4" style="top: 45%;" role="status" data-kite-lost>
                <p class="px-5 py-3 text-center text-lg font-semibold" :style="dress.card">{{ t('kite.lost') }}</p>
            </div>
            <p v-if="ui.note" class="pointer-events-none absolute" style="left: max(12px, env(safe-area-inset-left)); transform: translateY(-50%);" :style="{ top: ui.note.top + '%' }" aria-hidden="true" translate="no" data-kite-note><span class="inline-block px-3 py-1 text-lg font-bold" :style="{ ...dress.card, borderRadius: '999px' }">{{ ui.note.name }}</span></p>
            <!-- The words on the side view's paper, so they read over night, snow and a red sky alike. -->
            <div v-if="ui.words.length && !ui.asking" class="pointer-events-none absolute inset-x-0 flex justify-center px-4" style="bottom: max(20px, env(safe-area-inset-bottom));">
                <p class="px-4 py-2 text-center text-xl font-semibold leading-tight" :style="{ fontFamily: dress.font, background: dress.card.background, borderRadius: '14px' }" translate="no" data-kite-words>
                    <template v-for="(word, i) in ui.words" :key="i"><span :style="{ color: word.now ? dress.now : dress.words }">{{ word.text }}</span>{{ ' ' }}</template>
                </p>
            </div>
            <!-- What's asked or chosen opens over the sky, as the options do, so the plane stays in sight. -->
            <div v-if="ui.phase === 'route'" class="absolute inset-0 flex items-start justify-center px-4" :style="{ paddingTop: sky }" @keydown.esc="leaveRoute">
                <div class="w-full max-w-sm overflow-y-auto p-5 text-center" style="max-height: calc(100dvh - 96px);" :style="dress.card" role="dialog" aria-labelledby="kite-route" aria-describedby="kite-route-why" data-kite-route>
                    <p id="kite-route" class="text-xl font-bold" :style="{ fontFamily: dress.font }">{{ t('kite.route.ask') }}</p>
                    <p id="kite-route-why" class="mt-1 text-sm" :style="{ fontFamily: dress.font }">{{ ui.friend ? t('kite.with.listen', { name: friendName() }) : t('kite.route.why') }}</p>
                    <div class="mt-4 flex flex-col gap-2">
                        <button type="button" :style="primary" data-kite-route-choice="wired" @click="chooseListening('wired')">{{ t('timing.route.wired') }}</button>
                        <button type="button" :style="secondary" data-kite-route-choice="bluetooth" @click="chooseListening('bluetooth')">{{ t('timing.route.bluetooth') }}</button>
                        <button type="button" :style="secondary" data-kite-route-choice="speakers" @click="chooseListening('speakers')">{{ t('timing.route.speakers') }}</button>
                    </div>
                </div>
            </div>
            <div v-if="ui.phase === 'mic'" class="absolute inset-0 flex items-start justify-center px-4" :style="{ paddingTop: sky }" @keydown.esc="micDone">
                <div class="w-full max-w-sm overflow-y-auto p-5 text-center" style="max-height: calc(100dvh - 96px);" :style="dress.card" role="dialog" aria-labelledby="kite-mic" data-kite-mic>
                    <p id="kite-mic" class="text-xl font-bold" :style="{ fontFamily: dress.font }">{{ t('studio.chooseMic') }}</p>
                    <div class="mt-3 flex flex-col gap-2 overflow-y-auto" style="max-height: 40vh; padding: 5px;" role="radiogroup" aria-labelledby="kite-mic" data-kite-mics>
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
            <!-- The start: the song in the sky, its name the way to another; Start and the mic at the foot; the painting and the plane between. -->
            <div v-if="['loading', 'ready', 'starting', 'refused', 'noDrawing'].includes(ui.phase) && !picker.open" class="pointer-events-none absolute inset-0 flex flex-col items-center justify-between gap-3 px-4" :style="{ paddingTop: sky, paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }" data-kite-intro>
                <div class="pointer-events-auto max-w-sm px-5 py-3 text-center" style="margin-top: 4vh;" :style="dress.card" data-kite-name>
                    <h1 class="text-sm font-semibold" :style="{ fontFamily: dress.font, fontWeight: 700, letterSpacing: '0', textTransform: 'none', textShadow: 'none' }">{{ t('kite.title') }}</h1>
                    <p v-if="ui.friend" class="text-2xl font-bold leading-tight" style="text-wrap: balance;" :style="{ fontFamily: dress.font }" translate="no" data-kite-song-name>{{ ui.title }}</p>
                    <button v-else-if="ui.title" type="button" class="mx-auto block max-w-full text-2xl font-bold leading-tight" style="min-height: 44px; text-wrap: balance;" :style="{ fontFamily: dress.font }" aria-haspopup="dialog" :disabled="ui.phase === 'starting'" data-flight-choose @click="anotherSong"><span translate="no" data-kite-song-name>{{ ui.title + '\u00a0' }}</span><Icon name="chevron" :size="20" style="display: inline-block; vertical-align: -2px;" /><span class="sr-only">{{ t('kite.songs.change') }}</span></button>
                    <template v-if="ui.friend">
                        <p class="text-base font-semibold" :style="{ fontFamily: dress.font }" data-kite-with>{{ t('kite.with.who', { name: friendName() }) }}</p>
                        <p class="mt-1 text-sm" :style="{ fontFamily: dress.font }">{{ t('kite.with.how') }}</p>
                    </template>
                    <p v-if="ui.gone" class="mt-2 text-base font-semibold" :style="{ fontFamily: dress.font }" role="status" data-kite-gone>{{ t('kite.with.gone') }}</p>
                    <p v-if="harmonyFlown() && !ui.friend" class="text-base font-semibold" :style="{ fontFamily: dress.font }" data-kite-part-name>{{ partName(song.part) }}</p>
                    <p v-if="ui.kept" class="mt-2 text-base font-semibold" :style="{ fontFamily: dress.font }" role="status" data-kite-kept>{{ t('kite.kept') }}</p>
                    <p v-if="ui.stumbled && ui.phase === 'ready'" class="mt-2 text-base font-semibold" :style="{ fontFamily: dress.font }" role="alert" data-kite-stumbled>{{ t('common.didntWork') }}</p>
                    <p v-if="ui.phase === 'refused'" class="mt-2 text-base font-semibold" :style="{ fontFamily: dress.font }" role="alert" data-kite-refused>{{ t('kite.refused') }}</p>
                    <p v-if="ui.phase === 'noDrawing'" class="mt-2 text-base font-semibold" :style="{ fontFamily: dress.font }" role="alert" data-kite-no-drawing>{{ ui.why === 'load' ? t('common.loadFailed') : t('kite.noDrawing') }}</p>
                </div>
                <div class="pointer-events-auto flex w-full max-w-sm shrink-0 flex-col gap-2" data-kite-foot>
                    <button v-if="ui.phase === 'noDrawing'" type="button" :style="primary" data-kite-reload @click="reload">{{ t('common.tryAgain') }}</button>
                    <template v-else>
                        <!-- Sung before the world is painted: the button waits for it, and says so. -->
                        <button type="button" :style="primary" :disabled="ui.phase === 'starting' || ui.phase === 'loading' || !!picker.busy" :aria-busy="ui.phase === 'starting' || ui.phase === 'loading'" data-kite-start-button @click="play">{{ ui.phase === 'loading' ? t('common.loading') : ui.phase === 'starting' && ui.painting ? t('kite.painting') : ui.friend ? t('kite.with.start', { name: friendName() }) : t('kite.start') }}</button>
                        <button v-if="ui.friend && ui.phase === 'ready'" type="button" class="self-center px-4 text-sm font-semibold underline" style="min-height: 44px; border-radius: 999px;" :style="{ fontFamily: dress.font, background: dress.card.background, color: dress.card.color }" data-kite-alone @click="flyAlone">{{ t('kite.with.alone') }}</button>
                        <button v-if="micChoice" type="button" class="flex max-w-full items-center gap-2 self-center px-4 text-sm" style="min-height: 44px; border-radius: 999px;" :style="{ fontFamily: dress.font, background: dress.card.background, color: dress.card.color, visibility: ui.phase === 'loading' ? 'hidden' : 'visible' }" aria-haspopup="dialog" :disabled="ui.phase === 'starting'" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span v-if="micChoice.label" class="min-w-0 truncate" translate="no">{{ micChoice.label }}</span><span class="shrink-0 font-semibold" :class="micChoice.label ? 'underline' : ''">{{ t(micChoice.label ? 'capture.change' : 'studio.chooseMic') }}</span></button>
                    </template>
                </div>
            </div>
            <div v-if="ui.phase === 'done' && ui.result?.together && !ui.result.waits" class="absolute inset-x-0 flex justify-center px-4" style="bottom: max(20px, env(safe-area-inset-bottom));">
                <div class="w-full max-w-sm overflow-y-auto p-5 text-center" style="max-height: calc(100dvh - 96px); padding-bottom: 8px;" :style="dress.card" data-kite-end data-kite-together>
                    <p class="text-xl font-bold leading-tight" :style="{ fontFamily: dress.font }">{{ t('kite.with.end', { song: ui.title, name: friendName() }) }}</p>
                    <p v-if="ui.result.stars" class="mt-1 text-base font-semibold tabular-nums" :style="{ fontFamily: dress.font }" data-kite-result>{{ t('kite.with.stars', { count: ui.result.stars }) }}</p>
                    <button v-if="ui.canWatch || ui.take === null" type="button" class="mt-4 gap-2" :style="{ ...primary, opacity: ui.canWatch ? 1 : 0.55 }" :disabled="!ui.canWatch" :aria-busy="!ui.canWatch" data-kite-watch @click="watchFlight"><Icon name="play" :size="20" />{{ t('kite.with.hear') }}</button>
                    <p v-if="ui.take" class="mt-2 text-sm" style="text-wrap: balance;" :style="{ fontFamily: dress.font }" data-kite-stays>{{ t('kite.with.stays', { name: friendName() }) }}</p>
                    <div class="mt-1 flex flex-wrap items-center justify-center" style="column-gap: 14px;">
                        <button type="button" :class="quiet" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-kite-again @click="play">{{ t('kite.end.again') }}</button>
                        <button type="button" :class="quiet" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-kite-alone @click="flyAlone">{{ t('kite.with.alone') }}</button>
                    </div>
                </div>
            </div>
            <div v-else-if="ui.phase === 'done' && ui.result && !ui.result.together" class="absolute inset-x-0 flex justify-center px-4" style="bottom: max(20px, env(safe-area-inset-bottom));">
                <div class="w-full max-w-sm overflow-y-auto p-5 text-center" style="max-height: calc(100dvh - 96px); padding-bottom: 8px;" :style="dress.card" :data-kite-take-score="ui.take?.percent ?? null" data-kite-end>
                    <p class="text-xl font-bold leading-tight" :style="{ fontFamily: dress.font }">{{ ui.result.part ? t('kite.end.sangPart', { part: partName(ui.result.part), song: ui.title }) : t('kite.end.sang', { song: ui.title }) }}</p>
                    <p class="mt-1 text-base font-semibold tabular-nums" :style="{ fontFamily: dress.font }"><span data-kite-result>{{ t('kite.end.stars', { stars: ui.result.stars, rings: ui.result.rings }) }}</span><template v-if="ui.newBest"> · <span data-kite-new-best>{{ t('kite.end.newBest') }}</span></template></p>
                    <!-- The flight just flown, watched and heard or sent to someone: what more there is to choose (a choir behind it, a video) opens from these two. -->
                    <div class="mt-4 grid gap-2" :style="{ gridTemplateColumns: ui.canWatch || ui.take === null ? '1fr 1fr' : '1fr' }">
                        <button v-if="ui.canWatch || ui.take === null" type="button" class="flex-col gap-1 px-2 leading-tight" :style="{ ...tile, opacity: ui.canWatch ? 1 : 0.55 }" :disabled="!ui.canWatch" :aria-busy="!ui.canWatch" data-kite-watch @click="watchFlight"><Icon name="play" :size="22" />{{ t('kite.end.watch') }}</button>
                        <button type="button" class="flex-col gap-1 px-2 leading-tight" :style="tile" data-kite-share @click="shareFlight"><Icon name="share" :size="22" />{{ ui.shared ? t('kite.end.shared') : t('kite.end.share') }}</button>
                    </div>
                    <!-- Three quiet ways on, never more: again, another song, and the harmony (after the tune, the part that suits the voice to fly; after a part, its page). -->
                    <div class="mt-1 flex flex-wrap items-center justify-center" style="column-gap: 14px;">
                        <button type="button" :class="quiet" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-kite-again @click="play">{{ t('kite.end.again') }}</button>
                        <button type="button" :class="quiet" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-kite-another @click="anotherSong">{{ t('kite.end.another') }}</button>
                        <button v-if="ui.result.fly" type="button" :class="quiet" style="min-height: 44px;" :style="{ fontFamily: dress.font }" :disabled="!!picker.busy" data-kite-fly-part @click="flyPart(ui.result.fly)">{{ t('kite.end.flyPart', { part: partName(ui.result.fly) }) }}</button>
                        <a v-else :class="quiet" style="min-height: 44px;" :style="{ fontFamily: dress.font }" :href="ui.result.learn ? partUrl() : songUrl()" :target="siteLinkTarget()" data-kite-song @click="toSong">{{ ui.result.learn ? t('kite.end.harmonyLearn', { part: partName(ui.result.learn) }) : t('kite.end.learn') }}</a>
                    </div>
                </div>
            </div>
            <ShareSheet v-if="ui.sharing" :title="ui.title" :parts="ui.sharing.parts" :flight="ui.sharing.flight" @close="closeShare" />
        </div>`,
};

// Fly the Song (docs/kite-game-plan.md; first "Evening Kite", Hillel's "yes build the kite prototype with amazing grace",
// then "change from a kite to a paper airplane", 2026-12-21): a folded paper airplane flown by the singer's pitch through
// a song's tune, or one of its parts, from an afternoon into the night, in watercolor. Any open library song flies
// (flight-songs.js; an easy one first, then Amazing Grace), chosen on the start or by a link, /fly-the-song?song=<slug>&part=<key>. For staff only (anyone else
// goes Home) until the fly_song switch is on (fly-song.js), then for guests too; noindex. It starts from the singer's own note, the way Your choir does: the plane
// waits on the grass, any voice lifts it, and the held note sets the song's key. The rules are kite-game.js's, the drawing
// kite-watercolor.js's. A flight is a take (flight-take.js): the app's mic and engine, the song's project and its part's
// slot, Sing's own startRecording and finishRecording, the live pitch Sing reads; the held note is found by listen.js, as
// the course's Find your note finds it. On a speaker it's silent while they sing (Sing's rule). Everything that sounds is
// on the AudioContext clock. Counted: kite_start, kite_end, kite_song, kite_share, kite_harmony.
// Kept on this device only: the best per song and part, the rings flown in all, and how many flights were finished.

import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { aTurn } from '../../engine/engine.js';
import { Icon } from '../components/icon.js';
import { droneNotes } from '../drone.js';
import { siteLinkTarget, sitePageUrl } from '../hosts.js';
import { formatNumber, locale, t, tk } from '../i18n.js';
import { audio, chooseMic, closeMic, currentMicId, engine, isAppleMobile, micChoices, unlock } from '../audio.js';
import { pacer, STEP } from '../flight-ears.js';
import { tried } from '../flight-trials.js';
import { waiter } from '../flight-waits.js';
import { screenFrame } from '../flight-pace.js';
import { harmonyKeys } from '../flight-harmony.js';
import { flightLine, fly, heardAgain, LEAD, movesIn, ringLetters, RUN_UP } from '../flight-line.js';
import { asSung, BY_KEY, keyAt, landedIn, mayFollow } from '../flight-key.js';
import { behind, centsOf, harmonyBehind, harmonyOf, hearLater, letGo, musicUnder, roundBehind, roundOf, tuneUp, underOwn, voicesOf, voicesToJoin } from '../flight-music.js';
import { asFlown, comesIn, onceThrough, opensOnce, ROUNDS, wholeOf } from '../flight-round.js';
import { inSeconds, lineAt, listensFrom, wayBack } from '../flight-pause.js';
import { fadesFrom, SOON, soundtrack } from '../flight-replay.js';
import { tasteOf } from '../flight-both.js';
import { leaning, linesTold, WORD_SECONDS } from '../flight-said.js';
import { linesUnheard, wasHeard, whenSilent } from '../flight-unheard.js';
import { flightBeside, flightData, flightMix, flownFrom } from '../flight-share.js';
import { CARD_MS, comes, endCard, goes, settles, STILL_FIRST, STIRS } from '../flight-cards.js';
import { countLeft } from '../flight-count.js';
import { halfCard, halfOf } from '../flight-half-card.js';
import { onePaper } from '../flight-one-paper.js';
import { besideBest, dropTune, keepTune } from '../flight-better.js';
import { astray, heardMusic, mayHarmonize, praiseFor, starsFor, toldOf, unheard, wavers } from '../flight-praise.js';
import { lifted, washed } from '../flight-wash.js';
import { birdsAgain, birdsong } from '../flight-birds.js';
import { DOWN, filmFlight, filmSeconds, filmWorks, shortOf, shortWorks } from '../flight-film.js';
import { planesFor } from '../flight-beside.js';
import { meetFlight } from '../flight-friend.js';
import { beforeIn, inOrder, lastStack, leaves, levelOf, linkedBy, middleOf, MOST, overOf, ownFlights, songOf, stackOf, takeBack } from '../flight-layers.js';
import { courseBeside, partToFollow } from '../flight-parts.js';
import { drawnLine, flyFree, freeFlight, soar } from '../flight-together.js';
import { deleteFlight, endFlight, everyVoice, flightPosition, hearing, keepFlight, keepFree, followTune, heardOn, holdFlight, kindUntold, leaveFlight, micMuted, micRefusal, micTaken, onAccount, onSpeaker, openFlight, openFlightMic, openFlightWith, openKeptFlight, readyFlight, restMic, sayListening, scoreFlight, slotFor, songStart, startFlight, sungPosition, voiceHeard } from '../flight-take.js';
import { notSavedWords } from '../components/not-saved.js';
import { barMoved, says, toast } from '../components/ui.js';
import { badgeHold, badgeNews } from '../game/badge-news.js';
import { roughAgain, wellAgain } from '../flight-advice.js';
import { firstGo, lineCourse, nextGo } from '../flight-again.js';
import { sayFilmGiven } from '../flight-given.js';
import { foundNote, isHum, mayCount, singsOn, spanOf, startAnyway, tip, waitOn } from '../flight-found.js';
import { guideFor, HEARD, leadFor, LED, MOVES, nearestKey, NEIGHBOR } from '../flight-guide.js';
import { isNamed, micsHere } from '../flight-mics.js';
import { openFor, openOf, stillWide } from '../flight-reach.js';
import { backWord, PaperOpening } from '../components/paper-opening.js';
import { markUsable } from '../first-screen.js';
import { FlightPicker } from '../components/flight-picker.js';
import { FlightToday } from '../components/flight-today.js';
import { FlightHeight, WAY_WORDS } from '../components/flight-height.js';
import { FlightLead } from '../components/flight-lead.js';
import { FlightKeepRow, keptForLater, laterNow } from '../components/flight-keep.js';
import { FlightEarned, FlightPraise, FlightStars, readyEnd, saidOf } from '../components/flight-stars.js';
import { FlightChoice, FlightNext, FlightSheet } from '../components/flight-look.js';
import { landOf, stillBox } from '../components/flight-ways.js';
import { FlightListen } from '../components/flight-listen.js';
import { FlightMic } from '../components/flight-mic.js';
import { FlightNote } from '../components/flight-note.js';
import { FlightWords } from '../components/flight-words.js';
import { overNote } from '../flight-words.js';
import { FlightBar, FlightBehind, FlightPaused, FlightStartTouch, FlightTouch, FlightWatch } from '../components/flight-watch.js';
import { aiMark } from '../ai-mark.js';
import { loadOwnChoir, ownChoir, ownChoirOn } from '../own-choir-state.js';
import { askedFrom, choirBehind as loadBehind, choirReady, choirRow, flightAskedFor } from '../flight-choir.js';
import { chimesOf } from '../flight-chimes.js';
import { soundsOf } from '../flight-moment-sounds.js';
import { hertz } from '../flight-bells.js';
import { bellsFor, LANDING, LIGHT, lightOf, playVictory, victoryOf } from '../flight-victory.js';
import { burstOn, farewellFor } from '../flight-world/wonders/farewell.js';
import { doneWithFlyNews } from '../fly-news.js';
import { flyKeyOn, flyWaitsOn, knowIfOpen, mayFly } from '../fly-song.js';
import { chooseLand, flownNow, landsSeen, landAsked, NEW, recordFrom } from '../flight-choice.js';
import { accountToFly, easierSong, FIRST_SONG, firstRound, flightAsk, flightDoor, flightPath, flownTitle, fourToFly, loadSongsToFly, NEXT_SONG, opensForGuests, openSong, partFor, songNamed, STAND_IN } from '../flight-songs.js';
import { dayOf, onDay, todayFrom, todaysSong } from '../flight-today.js';
import { countNow, courseFlown, courseFrom, everyNote, flight, isCaught, isNews, keyFromNote, keyFromRange, lastBeat, octaveFor, octaveFrom, reachFrom, result, startOf, startsAway, step, tuneOf } from '../kite-game.js';
import { listener, hear } from '../listen.js';
import { nameNote } from '../note-names.js';
import { CARD, flightFaces, flightFacesSoon, HEAD, HEADING, HEAD_WEIGHT, INK, PAPER, paperOn, RED, SECOND, titleOn, UI } from '../flight-paper.js';
import { meterLevel, micDb, VOICE_LINE } from '../mic-check.js';
import { adviceFor, boldParts, CAUSES } from '../mic-advice.js';
import { appBrowser, micPermission, placeHere } from '../mic-help.js';
import { savedRange } from '../public/saved-range.js';
import { goBack, navigate, route as page } from '../router.js';
import { local } from '../storage.js';
import { account, configForMe } from '../stores/account.js';
import { learning, loadLearning } from '../stores/learning.js';
import { prefs } from '../stores/prefs.js';
import { isPlus, layerLimitReached } from '../stores/plan.js';
import { readsStaff } from '../stores/projects.js';
import { allSaved, offerVoices, openSession, saveAgain, session, takeOf } from '../stores/session.js';
import { mayReload } from '../stores/session-live.js';
import { sharedFrom } from '../stores/sharing.js';
import { sharpStill, veilUnder } from '../flight-veil.js';
import { lightToStand, nearest, paintingToStand, standIn } from '../flight-stand-in.js';
import { startingVersion } from '../song-versions.js';
import { flight as firstFlight } from '../sw-update.js';
import { templatePartName } from '../templates.js';
import { formatTime } from '../theme.js';
import { count, countFor } from '../usage.js';

const PAD_LEVEL = 0.035; // the chord pad, well under a voice: heard, but never the tune at full volume
const CLICK_LEVEL = 0.1;
const CHIME_LEVEL = 0.04; // a catch's chime, struck: its first moment some 3 dB under the music's own loudness, and gone in a quarter of a second
const PULL_BACK_SECONDS = 15; // after the end, frames are drawn this long, for the fireworks and then the sunrise, and stop
const FLIES_ON = 10; // but no plane is left hanging in the air: they go on till it's down or away, this much longer at the most
const NOTE_SECONDS = 0.8; // a held note this steady this long sets the key
const CHOOSE_SECONDS = 4; // their part is named this long before the count, so another can still be chosen
const HUM_AFTER = 4; // no clear note this long: the hint to hum closer to the phone
const LOSSES = 4; // of one picture: a phone that takes it a fifth time hasn't the room, and the painting stays
const SOUND_BACK = 2000; // ms the sound has to run again by itself after the page was away; else it takes a tap
const LOST_SECONDS = 1.5; // a picture the phone took away and hasn't given back in this long is begun again on a new canvas
const BY_ITSELF = 'by itself'; // a flight with a friend plays at its end with no tap: not one watched again, for the counts
const JOINS = 1500; // and one of their own voices together, for a real singer to go under them: later, she's there the next time it's watched
const LEFT_WITH = 8000; // ms a flight opened again waits, past its own sound, for what it was left with behind it
const TELLS_BY = 2500; // ms after the last note a screen reader is told how it went, even with the take not scored yet
const SKY_FIRST = 5.5; // seconds the fireworks and the lights have the whole of a phone, before the end card covers them
const LAIN = 1.5; // and this long after the plane is down, or away, the rest of the card comes: it's seen where it lies first
const WHOLE_BY = 16; // seconds after the last note's fireworks the rest comes in any case, with the plane still in the air on a slow phone: Fly again isn't kept from anyone
const RECORDING = 300; // ms the end card waits for the flight's recording to be put together, at the most: both at once are a stop on a slow phone
const UNFOLDS = 0.5; // and its paper is this long open before the first of its stars has its bell
const STILL_AT = 3.8; // seconds into the fireworks a still is taken: every ring is up, and they're all open
const CALM_AT = 8.6; // and the calmer one, the last spark out
const PAGE = globalThis.stackapellaPaper?.color ?? '#fcf8ee'; // the page it opens with (js/fly-boot.js)
const CARD_AFTER = 600; // a first picture, light or live, has the page to itself this long (ms), then the card comes
const CARD_BY = 1500; // and with nothing painted yet, the card comes this long after it could work
const STORE = 'stackapella.flight';
// The paper card and the game's lettering (flight-paper.js): the page's own look in both skins (Hillel, 2026-12-21: "lets use one look for
// both and make it great", "eitehr way its a game afterall"; docs/design-rules.md's exception to "arcade where people play").
const PLAIN = { fontFamily: UI, letterSpacing: '0', textTransform: 'none', textShadow: 'none' };
const WELL = { high: tk('kite.next.wellHigh'), low: tk('kite.next.wellLow'), leaps: tk('kite.next.wellLeaps'), long: tk('kite.next.wellLong') }; // the same to somebody who did well: an invitation
const ADVICE = { high: tk('kite.next.lineHigh'), low: tk('kite.next.lineLow'), leaps: tk('kite.next.lineLeaps'), long: tk('kite.next.lineLong') }; // what to do, on the line offered again
const DRESS = { hud: '#fffaf0', hudShadow: '0 1px 8px rgba(40, 30, 60, 0.7)', card: CARD, pill: { ...PLAIN, background: PAPER, color: INK, borderRadius: '999px', boxShadow: '0 4px 9px rgba(50, 30, 40, 0.22)' }, heading: HEADING, second: SECOND, red: { ...SECOND, color: RED }, words: INK, now: RED, line: 'rgba(59, 44, 42, 0.45)', font: UI };
const PHONES_ASKED = 'stackapella.flight.phonesAsked'; // headphones were asked about once after a flight, on this device
const SKY = 'calc(max(12px, env(safe-area-inset-top)) + 56px)'; // under Back: where a card opens, clear of the plane
// A layer of its own, wherever it comes to rest: between two pixels a hair of the sky shows where the torn edge's pieces meet.
const END_SIDE = { top: '50%', translate: '0 calc(-50% + 20px)', willChange: 'transform' };
const END_FOOT = { bottom: 'max(8px, env(safe-area-inset-bottom))', willChange: 'transform' };
// The end card, as Hillel drew it (2026-12-24): a sheet of torn paper (css/input.css, `.fly-sheet` and `.fly-end`) at the foot of the sky, on a phone on its side at the left.
const END_CARD = { maxWidth: '27rem', maxHeight: 'calc(100dvh - 76px)' };
const WIDE_CARD = { maxWidth: '40rem', maxHeight: 'calc(100dvh - 76px)' };
const LOW_CARD = { maxWidth: '392px', maxHeight: 'calc(100dvh - 16px)', marginInlineStart: 'max(72px, calc(env(safe-area-inset-left) + 64px))' }; // clear of Back
const SIDE_WIDTH = 448;
/** On a computer it stands at the left, in the middle of the height: the sun, the mountain and the plane's way home are beside it (kite-watercolor.js, `card`). */
const sideAt = () => Math.round(Math.min(96, Math.max(24, innerWidth * 0.04)));
const SIDE_CARD = { width: `${SIDE_WIDTH}px`, maxWidth: `${SIDE_WIDTH}px`, maxHeight: 'calc(100dvh - 32px)', marginInlineStart: 'clamp(24px, 4vw, 96px)' };
// The stars stand on the end card's top edge, over it: the card leaves them room inside (`in`, px), and has that much less of the screen's height (`over`).
const starsOver = ({ inside, over, size, apart, air = 14 }, at = {}) => ({ size, apart, over, stars: { bottom: '100%', marginBottom: `-${inside}px`, zIndex: 4, ...at }, under: { paddingTop: `${inside + air}px`, maxHeight: `calc(100dvh - ${16 + over}px)` } });
const ON_CARD = starsOver({ inside: 36, over: 58, size: 66, apart: 8 });
const ON_WIDE = starsOver({ inside: 42, over: 66, size: 80, apart: 26 });
const ON_SHORT = starsOver({ inside: 30, over: 44, size: 52, apart: 2, air: 4 }); // a small phone: clear of Back
const ON_SIDE = starsOver({ inside: 42, over: 56, size: 74, apart: 18 }, { width: `${SIDE_WIDTH}px`, insetInlineEnd: 'auto', insetInlineStart: SIDE_CARD.marginInlineStart });
const ON_LOW = starsOver({ inside: 26, over: 34, size: 44, apart: 8, air: 2 }, { width: '392px', insetInlineEnd: 'auto', insetInlineStart: LOW_CARD.marginInlineStart });
const LAYER_WORDS = {
    2: { keep: tk('kite.layers.keepBoth'), back: tk('kite.layers.backToOne'), stops: tk('kite.layers.linkBoth') },
    3: { keep: tk('kite.layers.keepThree'), back: tk('kite.layers.backToTwo'), stops: tk('kite.layers.linkThree') },
    4: { keep: tk('kite.layers.keepFour'), back: tk('kite.layers.backToThree'), stops: tk('kite.layers.linkFour') },
};
// The start screen's own look, from Hillel's design of 2026-12-23. Its words stand on the picture where the painter left it nearly bare (flight-world/paper.js, uWords): never on a panel.
const START = {
    game: { fontFamily: HEAD, fontWeight: 800, fontSize: 'min(1.5rem, 6vw)', lineHeight: 1.15, color: '#8e2414', letterSpacing: '0', textTransform: 'none', textShadow: '0 0 20px rgba(248, 241, 227, 0.95), 0 0 6px rgba(248, 241, 227, 0.85)' },
    big: { fontSize: 'min(1.6875rem, 7.2vw)', lineHeight: 1.1, fontWeight: 700 },
    small: { fontSize: '0.9375rem', lineHeight: 1.3, fontWeight: 500, color: '#efe2cc' },
};
const TITLE_TOP = 'max(calc(max(12px, env(safe-area-inset-top)) + 58px), min(8.4vh, 90px))'; // clear of Back
/** The size of the bar over a flight in the air, px (css/input.css, `.fly-bar`): its height, the way out, how far it has come (the most of it), and pause. */
const barOf = (width, height) => (width >= 720 && height >= 500 ? { tall: 48, out: 105, far: 330, hold: 48 } : { tall: 48, out: 48, far: width >= 720 ? 290 : 190, hold: 48 });

/** What this device keeps: the best per song and part, the rings flown in all (`stars`), flights finished, how open the last one left the rings (`open`), the last few countries flown over (`skies`, flight-choice.js) and the song of the day (`today`, flight-today.js), which never leave it. */
function kept() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null');
        return { best: {}, stars: 0, finished: 0, deleted: 0, open: null, said: null, advised: null, owed: null, skies: NEW, today: null, ...(raw && typeof raw === 'object' ? { best: raw.best ?? {}, stars: raw.stars ?? 0, finished: raw.finished ?? 0, deleted: raw.deleted ?? 0, open: raw.open ?? null, said: raw.said ?? null, advised: raw.advised ?? null, owed: raw.owed ?? null, skies: recordFrom(raw.skies), today: todayFrom(raw.today) } : {}) };
    } catch (error) {
        console.warn('The flight record could not be read', error);
        return { best: {}, stars: 0, finished: 0, deleted: 0, open: null, said: null, advised: null, owed: null, skies: NEW, today: null };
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
const askForBrushes = async () => (await Promise.all([import('../kite-watercolor.js'), import('../flight-world/index.js'), import('../flight-world/life/life.js'), import('three')]))[0];
/** Asked for once more, quietly, before anyone reads that it didn't load: one lost answer on a phone's line is no reason to stop. */
const fetchBrushes = () => askForBrushes().catch(() => new Promise((again) => setTimeout(again, 1200)).then(askForBrushes));
fetchBrushes().catch((error) => console.info('The picture did not load yet', error?.message ?? error));
flightFaces(); // and the lettering: nothing waits for it

export const KiteView = {
    directives: { says },
    components: { ...Object.fromEntries(['FlightChoirAsk', 'FlightChoirRow'].map((name) => [name, defineAsyncComponent(() => import('../components/flight-choir.js').then((m) => m[name]))])), FlightEarned, FlightBar, FlightBehind, FlightChoice, FlightHeight, FlightKeepRow, FlightLead, FlightListen, FlightMic, FlightNext, FlightNote, FlightPaused, FlightPicker, FlightToday, FlightPraise, FlightSheet, FlightStars, FlightStartTouch, FlightTouch, FlightWatch, FlightWords, Icon, PaperOpening, FlightPlus: defineAsyncComponent(() => import('../components/flight-plus.js').then((m) => m.FlightPlus)), ShareSheet: defineAsyncComponent(() => import('../components/share.js').then((m) => m.ShareSheet)) },
    setup() {
        const canvas = ref(null);
        const height = ref(null); // the way to the note, while flying
        const words = ref(null); // the song's words, coming in along the staff
        const record = reactive(kept());
        // `painting`: a world is being made behind the card; `drawn`: there's a picture on the canvas; `lost`: the phone took it away;
        // `take`: the flight's take (null while it's being kept, false when it couldn't be); `kept`: a flight cut short, its take kept; `stumbled`: one that couldn't start; `why`: what stopped the drawing.
        // `known`: who sang this song's parts for real is known (knowKeys); `sheet`: the page's own paper is still under it (washIn); `fade`: how long the canvas takes to come; `settled`: the start card is coming, and `shown`, it's all there; `carded`: the end card may be there (cardSoon); `low`: a phone on its side.
        const ui = reactive({ done: 0, badges: [], held: null, quietLine: false, noSound: false, micHeld: false, hers: false, round: false, behind: 'band', behindBusy: false, tasting: null, bare: false, listening: false, sungInto: null, keepLater: keptForLater(), said: null, go: null, easier: null, phonesAsked: false, phonesEver: local.get(PHONES_ASKED) === '1', picking: false, heard: false, noMic: null, blocked: false, elsewhere: false, told: false, unheard: false, locked: null, known: false, sheet: !!globalThis.stackapellaPaper?.sheet(), fade: 0.7, settled: false, shown: false, carded: false, folded: false, opening: false, low: innerHeight < 500, short: innerHeight >= 500 && innerHeight < 640, wide: innerWidth >= 700 && innerHeight >= 500, tiny: innerHeight < 350, removing: null, deleted: false, linked: false, still: null, painting: false, asking: null, choir: false, drawn: false, lost: false, notBack: false, kept: false, stumbled: false, why: null, canvas: 0, pace: null, land: null, phase: 'loading', count: null, result: null, title: '', y: null, through: 0, rings: '', error: null, tone: 0, tip: null, found: null, newBest: false, shared: false, forks: 0, boost: null, take: null, project: null, level: 0, switching: false, micFailed: false, canWatch: false, watch: null, sharing: null, friend: null, gone: false, paused: null, note: null, written: false, way: null, mine: null, joining: false, line: null, layers: null, plusLayer: null, straight: false });
        // `straight`: on the way from an end card's button to that very flight, so the start card, there while it's painted, says it and asks nothing.
        // `friend`: the shared flight being sung with ({ name }, null when they can't be named); `gone`: a link to one that isn't there any more; `paused`: to one that's only to watch now ({ id, name, song, part }); `note`: what's
        // being sung, by name, at the right edge ({ name, top }).
        // `way`: how a friend's flight is sung with, 'rings' (a written part) or 'free', null before they've said; `mine`: that part ({ part, leans }); `joining`: its flight about to start.
        // `line`: the one just flown again for practice, on its own card ({ words, stars, rings }); `result.line` is the one offered.
        // `sharing`: the share sheet open on the flight just sung.
        // `held`: a flight stopped while it's sung ('held'), or on its way back to the start of its line ('back').
        // `canWatch`: the flight just sung can be watched again (watchFlight); `watch`, while it is: 'opening', 'playing' or 'paused'.
        // The song flown, its parts that fly, and the list to choose from (`open`; `busy`: the song on its way).
        const song = reactive({ id: null, parts: [], part: null });
        const picker = reactive({ songs: [], open: false, busy: null, failed: false, facts: {} });
        let withheld = new Set();
        let withAccount = []; // the songs a guest needs a free account for
        const allowed = computed(mayFly);
        const unreachable = ref(false); // the server couldn't be asked whether the game is open, after a few tries
        const asked = new URLSearchParams(location.search);
        let template = null;
        let course = null;
        let scene = null; // the picture, once it's whole
        let picture = Promise.resolve(); // the newest one being made
        let begun = false; // there has been one: the opening's paper is the page's own (js/fly-boot.js)
        let making = null; // what stops it
        let brushes = null; // kite-watercolor.js, once it's here
        let tier = 0; // how much this phone could draw, for the next picture
        let screen = 1 / 60; // the screen's own frame (flight-pace.js)
        let spent = false; // this picture has been flown through
        let country = null; // this flight's own country (flight-choice.js)
        let countryOf = null; // and the song it was chosen for
        let left = false; // the game is closed
        let gone = null; // while the phone has taken the picture away: resolves once there's a canvas to paint on again
        let found = () => {};
        let stand = null; // what's seen in its place meanwhile
        let standing = null; // what's here for that: { of, painting, light }
        let losses = 0; // of this picture
        let lostAtNight = 0; // how much of a night it was as it was taken, 0 to 1
        let films = 0; // being made on a canvas of their own, or not all let go yet
        let lostFor = 0;
        let absences = 0; // times the page has been away
        /** Nothing painted, and nothing on its way: one stopped a moment ago counts as gone, though it may not have heard yet. */
        const idle = () => !scene && (!making || making.signal.aborted);
        let waits = null; // on a speaker, for a new singer: the song stops where a line begins until they sing (flight-waits.js)
        tried('waits'); // the address says so once, and changes
        tried('key');
        const mayWait = () => tried('waits') ?? (flyWaitsOn() && !course.free && stillWide(course.open));
        const waitsFor = (line = null, patient = true) => (speaker && mayWait() ? waiter(course, { from: line ? line.sings * course.secondsPerBeat : 0, level: hummed, patient }) : null);
        let steps = pacer(); // the rules' own pace, on the audio clock
        let voiced = false;
        const timing = asked.has('pace') ? { frames: 0, seconds: 0, late: 0, worst: 0, was: '' } : null; // ?pace: what a phone made of it, on the screen
        let state = null;
        let ear = flightLine(course); // what the rules hear, kept so the flight can be watched again
        let flown = null; // the flight just sung: { course, octave, line, country, part, rings, forks, slot, chords, take }
        let asItIs = null; // the song chosen, as it is now: `template` is that, or as a flight from before was sung to it
        let friend = null; // the shared flight being sung with (flight-friend.js)
        let micAllowed = false; // since the page opened, so it's counted once an opening
        let mine = null; // the part flown with it by its rings (flight-parts.js): { part, octave, fits, leans, course, lift }
        let sungNote = null; // and the comfortable note it was found by
        let beside = null; // and its plane, in the flight now in the air or watched
        let company = null; // and its sound, while it's sung with on headphones
        let film = null; // it playing again: { sound, flight }
        let viewing = 0; // which time it's watched, so a slow opening never starts over a newer one's
        let speaker = false;
        let bestWas = { key: null, had: null }; // the best before the flight just flown, put back when it's deleted
        let started = 0; // the flights started since the game was opened
        let door = 'none'; // how it was opened (flight-songs.js)
        let flights = 0; // which flight this is, so an earlier one's late score never shows on another's end card
        let raf = 0;
        let start = 0;
        let last = 0;
        let endedAt = null;
        let voices = []; // the real voices that sang this tune, by their keys (flight-take.js), once known
        let led = false; // asked for on the end card: the next flight has a real singer's tune under it all the way (flight-guide.js, LED)
        let beyond = []; // and the keys one could sing with them in (flight-harmony.js)
        let toneState = null;
        let hummed = null; // how loud that note was, dBFS: what's far softer in the flight is somebody else (flight-waits.js)
        let toneSpan = 0; // how long the note being held has taken, breaks and all (flight-found.js)
        let toneSince = 0;
        let stars = [];
        let noise = null;
        const robots = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' });

        async function ask() {
            unreachable.value = false;
            unreachable.value = !(await knowIfOpen()) && !mayFly();
        }
        ask();
        // Home only when the server has said it's closed to them: a server that couldn't be asked is said, with Try again.
        watch(() => [account.loaded && !!account.config, allowed.value], ([known, on]) => {
            if (known && !on) navigate('/', { replace: true });
        }, { immediate: true });

        // Nothing is laid over the picture: a new badge comes with the end card, on it, and any other message shows under the controls. One there was no card for is said once they've left the game.
        badgeHold.on = true;
        watch(() => ui.phase, () => barMoved());
        // For the keyboard and a screen reader (docs/design-rules.md, "Told in words, for who can't see it"): the button they pressed is gone, so they stand by the note as it's asked for, then on
        // pause until the end. A flight with no note to hum is told when to sing here; with one, the note's own card has said it (flight-note.js).
        watch(() => [ui.phase, ui.held], ([phase, held], [was, stood]) => {
            if (phase !== was) ui.said = phase === 'flying' && !ui.found ? singAfter() : null;
            if (phase === 'tone' && was !== 'mic' && !document.activeElement?.closest('[data-kite-tone]')) focusOn('[data-kite-tone]'); // from the choice of mic they're back on Change (micDone)
            if (held === 'held') ui.said = null; // to be said again as it goes on
            if (phase !== 'flying' || held === 'held' || (was === phase && stood !== 'held')) return;
            focusOn('[data-flight-pause]');
            if (stood === 'held') ui.said = singAfter();
        });
        const singAfter = () => t('kite.tone.after', { count: course.countIn });
        // Between two of its moments (a button pressed that can't be pressed again, a card on its way out, the song over and no card yet) nothing there can be pressed: they stand on the picture,
        // never on the page's own beginning. Looked at for a moment after each change, since a card leaves a little later than its moment does.
        const BETWEEN = ['starting', 'part', 'settling', 'done'];
        let looking = 0;
        watch(() => [ui.phase, ui.joining], () => {
            cancelAnimationFrame(looking);
            const until = performance.now() + 1500;
            const stand = () => {
                if (left || !BETWEEN.includes(ui.phase)) return;
                if (document.activeElement === document.body) canvas.value?.focus({ preventScroll: true });
                if (performance.now() < until) looking = requestAnimationFrame(stand);
            };
            nextTick(stand);
        });
        watch(() => ui.phase === 'done' && (ui.carded || ui.opening) && !ui.low && !!ui.result && !notSaved() && badgeNews.ids.length, (some) => some && ui.badges.push(...badgeNews.ids.splice(0)));
        // A first visit's worker saves the whole app only once a flight is over and its end card is up (js/sw-update.js).
        watch(() => ui.phase === 'done' && ui.carded, (over) => (firstFlight.over = over), { flush: 'sync' });

        const range = () => learning.progress?.range ?? savedRange();
        const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
        // One line of rings to sing: the harmony's beside it only when asked for (?paths; Hillel, 2026-12-22: "turn the green rings off by default").
        const harmonyOn = () => asked.has('paths');
        const inTheAir = () => ui.phase === 'flying' || (ui.phase === 'watching' && ui.watch !== 'opening');

        function newCourse(shift, octave = 0) {
            const open = openNow();
            const follows = mayFollow({ speaker, open, alone: !friend, on: tried('key') ?? flyKeyOn() });
            return courseFrom(template, { shift, octave, harmony: harmonyOn(), range: range(), line: song.part, open, ...(follows ? { rules: BY_KEY } : {}) });
        }
        /** How open the rings start (flight-reach.js): what the last flight left, else by the lessons sung. Never said. */
        function openNow() {
            const lessons = Object.values(learning.progress?.lessons ?? {}).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).map((lesson) => lesson.bestPercent);
            return openFor({ kept: record.open, lessons });
        }
        /** How loud their part is under them as they set off: on headphones only, and nothing where it's sung freely. */
        const tuneUnder = () => (speaker || course.free ? 0 : led ? LED : guideFor(openNow(), !!friend));
        /** A flight of the course now chosen: by its rings, or freely. */
        const fresh = (more) => (course.free ? freeFlight(course) : flight(course, more));
        /** The course for the friend's flight, by how it's sung with: their own, with no rings, until there's a part to follow. */
        const courseWith = () => (ui.way === 'rings' && mine ? mine.course : friend.course);
        /** The plane back on its grass, for the song and part now chosen, or the flight to sing with. */
        function onTheGrass() {
            course = friend ? courseWith() : newCourse(keyFromRange(template, range(), song.part));
            state = fresh();
            beside = null;
            knowFacts();
        }
        /** The part of this song to follow beside the friend's: the one that suits `sungNote`, or `key`; null when they sang the only one. */
        const partBeside = (key = null) => partToFollow(template, {
            shift: friend.course.shift, sung: sungNote, range: range(),
            taken: template.parts.map((part) => part.key).filter((other) => (key ? other !== key : !partsBeside().includes(other))),
        });
        const partsBeside = () => (friend && !friend.moves?.length ? song.parts.map((part) => part.key).filter((key) => !friend.sang.includes(key)) : []);
        function follow(part) {
            takePart(part);
            onTheGrass();
            repaint();
        }
        function takePart(part) {
            const taken = (mine = { ...part, ...courseBeside(template, friend, part.part, part.octave, openNow()), voices: [] });
            everyVoice(wholeOf(template), [part.part]).then((found) => (taken.voices = found)); // who sang it, asked now and never waited for
            ui.mine = { part: part.part, leans: part.leans };
        }
        /** The note they held: the part that suits it is theirs, and off they go once its rings are painted. */
        function offerPart(sung) {
            sungNote = sung;
            birds.hush();
            cancelAnimationFrame(raf);
            follow(partBeside());
            offWithPart(sung !== null);
        }
        /**
         * Their part said by name, and the count comes by itself (nobody new to it knows which part to choose); the others, and flying free, are a tap away until then.
         * `heard`: they've just hummed for it, so the count waits until they've stopped.
         */
        async function offWithPart(heard) {
            const since = absences;
            const more = partsBeside().length > 1;
            steps = pacer();
            between = foundNote({ first: true, ...(more ? { read: CHOOSE_SECONDS } : {}) });
            Object.assign(ui, { phase: 'part', picking: false, heard });
            focusOn('[data-kite-other-parts]');
            const waiting = () => !left && ui.phase === 'part' && !ui.picking;
            const by = performance.now() + 9000;
            while (waiting() && !mayCount(between) && performance.now() < by) {
                await wait(30); // for the singer: the count itself is on the audio clock
                hearing.listen();
                const now = engine.ctx.currentTime;
                for (const at of steps.due(now)) waitOn(between, { voiced: !!hearing.reading(now - at)?.midi, dt: STEP });
            }
            if (waiting() && (await mayBegin(since)) && waiting()) await liftoffTogether();
        }
        /** The card with every part, their own chosen, and Start: nothing sets off by itself then. */
        function otherParts() {
            if (ui.phase !== 'part') return;
            ui.picking = true;
            focusOn('[data-kite-part-pick][aria-checked=true]', '[data-kite-part-start]');
        }
        function changePart(key) {
            if (!ui.joining && key !== mine.part) follow(partBeside(key));
        }
        /** The same inside a sentence or on a button: "Add the alto". */
        const partSaid = (key) => partName(key).replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLocaleLowerCase(locale.lang));
        const partName = (key) => templatePartName(template?.parts.find((p) => p.key === key));
        /** A part when it isn't the tune (the tune is the song itself), or null. */
        const harmony = (key) => (song.parts.find((part) => part.key === key)?.tune ? null : key);
        const harmonyFlown = () => harmony(song.part);
        /** The harmony that suits this voice as it was just heard, in the key just flown, when it's long enough to fly; or null. What singing it with themselves would choose (partBeside). */
        const harmonyToFly = () => nextOf([flown.part]) ?? partToFollow(template, {
            shift: course.shift, sung: middleOf(flown.line), range: range(),
            taken: template.parts.map(({ key }) => key).filter((key) => key === flown.part || !song.parts.some((part) => part.key === key)),
        })?.part ?? null;
        /**
         * What the end card of a flight of the tune leads to: `{ fly, alone }`. `fly` the harmony to sing over it (flight-praise.js, mayHarmonize); where two voices of theirs would be too far apart for that,
         * `alone` is that part to sing by itself with the band, and `apart` says so (in a round there's no other part to sing: `alone` is null).
         */
        function harmonyNext(done) {
            const part = !done.moved && starsFor(done) >= 2 && !wavers(done.tune) ? harmonyToFly() : null; // over a flight whose key moved no written part fits (flight-key.js)
            if (!part || mayHarmonize(done)) return { fly: part, alone: null, apart: false };
            return { fly: null, alone: nextOf([flown.part]) === part ? null : part, apart: true };
        }
        /** In a song that's a round, the part to come in next after those sung (flight-round.js); null in any other. */
        const nextOf = (sang) => {
            const next = comesIn(template, sang.map((key) => key ?? tuneOf(template).key));
            return song.parts.some((part) => part.key === next) ? next : null;
        };

        /**
         * The world for the course now chosen, made behind whatever is on the screen (a slice at a time, everything compiled and
         * sent before it's shown: watercolorSceneSoon). A newer one takes over from an older; `painted()` waits for the newest. `land`: a country
         * flown before, to watch that flight again. `there`: the picture that was lost, made again for where they are now.
         */
        function repaint(land = null, { there = false } = {}) {
            if (begun && !ui.lost && !inTheAir() && !['tone', 'settling'].includes(ui.phase)) toPaper();
            begun = true;
            losses = there ? losses : 0;
            making?.abort();
            if (stand && !there) standsIn(true); // another flight, and maybe another song's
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
            else if (country === null || countryOf !== song.id || (spent && !['flying', 'watching'].includes(ui.phase))) {
                country = landAsked(location.search, course, { staff: !!account.me?.staff, after: countryOf === song.id ? country : null }) ?? chooseLand(course, record.skies, { first: !Object.keys(record.best).some((key) => key.split('/')[0] === song.id) });
                countryOf = song.id;
            }
            ui.land = country;
            spent = land !== null || inTheAir(); // this one is flown from here on
            ui.painting = true;
            picture = paint(stop, there)
                .catch((error) => {
                    if (error?.name === 'AbortError' || stop.signal.aborted) return;
                    cantDraw(error);
                })
                .finally(() => {
                    if (making !== stop) return;
                    making = null;
                    ui.painting = false;
                });
            if (['tone', 'settling'].includes(ui.phase) || inTheAir() || (there && ui.phase === 'done')) raf = requestAnimationFrame(frame); // the song goes on without it, and the bells of its end
            return picture;
        }
        /** The picture goes, and there's the paper the game opens on, with the light painting of this song's land: every new land begins on it as the first did (`washIn`). */
        function toPaper() {
            const paper = globalThis.stackapellaPaper;
            if (!paper?.on()) return;
            paper.again(song.id);
            if (scene && ui.drawn && !scene.lost()) lifted(canvas.value, () => scene.render());
            Object.assign(ui, { sheet: true, drawn: false });
        }
        /** What the picture keeps clear of: Back with a gap under it, a notch at either side, and the corner of the button at the top left, for the key's signs beside it; the planes, of that and the buttons across from it (flight-watch.js). */
        function room() {
            const button = document.querySelector('[data-kite-back], [data-flight-watch-close]');
            if (!button) return {};
            const { paddingLeft, paddingRight } = getComputedStyle(button.parentElement);
            const [left, right] = [paddingLeft, paddingRight].map((px) => Math.max(0, parseFloat(px) - 16));
            const { left: from, top } = button.getBoundingClientRect();
            // The bar it has in the air (flight-watch.js), the same whether it's there yet or not, so nothing moves as it comes: the way out, how far it has come beside it, and pause.
            const { tall, out, far: said, hold } = barOf(window.innerWidth, window.innerHeight);
            const bottom = top + tall;
            const hear = document.querySelector('[data-flight-behind]')?.closest('.fly-hold, .fly-hear').getBoundingClientRect(); // on a line of its own under the buttons on a phone
            const corners = [{ left: 0, right: from + out + said, bottom }, { left: hear?.left ?? window.innerWidth - from - hold, right: window.innerWidth, bottom: Math.max(bottom, hear?.bottom ?? 0) }];
            // The highest note is far enough under all of it for its word to come in clear of the buttons.
            const under = Math.max(bottom, hear?.bottom ?? 0) + Math.max(20, overNote({ width: window.innerWidth, height: window.innerHeight }));
            return { left, right, back: { right: from + out, bottom }, edge: Math.max(0, top - 12), corners, top: under };
        }
        /** How much of the width, from the left, the end card will stand on: what the end shows is beside it. 0 where it stands at the foot. */
        const endShare = () => (ui.side ? (sideAt() + SIDE_WIDTH) / innerWidth : ui.low ? (Math.max(72, (room().left ?? 0) + 64) + 392) / innerWidth : 0);
        /** Where the plane and the first ring are on the start, once the painting is all there (flight-lead.js). */
        const leadSight = () => (scene && ui.drawn && !laying ? scene.inSight() : null);
        /** How far right the plane, and whoever flies beside it, is on the screen, px: a sheet over a held flight stands to the right of it (flight-look.js). 0 with no picture. */
        const planeTo = () => (scene && ui.drawn && !ui.lost ? Math.max(scene.framed().wing, scene.framed().row) : 0);
        /** And how high the plane is, px from the top: with no room beside it the sheet stands over or under it. */
        const planeAt = () => {
            const at = scene && ui.drawn && !ui.lost ? scene.inSight().plane : null;
            return at && { top: at.top * innerHeight, bottom: at.bottom * innerHeight };
        };
        /** Real notes on the staff for who has the Staff view in Sing; words alone for everyone else, and whenever that can't be known. */
        async function writingFor() {
            try {
                return (await readsStaff(song.id)) ? (await import('../flight-written.js')).flightWriting(template) : null;
            } catch (error) {
                console.warn('The staff has words alone', error);
                return null;
            }
        }
        let asMade = null; // how the picture was asked for, for a test to make the same one
        async function paint(stop, there) {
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
            // `canyon`, to look at it: the Red Canyon (flight-world/canyon.js) wherever this song has room for one, whatever its number; ?canyon=ledges with the notes' ledges, until Hillel has seen them.
            const options = { phone: small, touch, still: still(), lite: asked.has('lite'), canyon: asked.get('canyon'), sunrise: true, flight: country, tier, screen: () => screen, card: endShare, foot: footShare, room, friends: planesFor(flownBeside()?.planes ?? 0, flownBeside()?.order), written: await writingFor() };
            stop.signal.throwIfAborted();
            ui.written = !!options.written;
            asMade = options;
            const told = (k) => making === stop && globalThis.stackapellaPaper?.making(k); // the light painting fills in by it
            if (!inTheAir()) await readyEnd(nextTurn);
            stop.signal.throwIfAborted();
            const made = await brushes.watercolorSceneSoon(canvas.value, course, options, { signal: stop.signal, told });
            if (stop.signal.aborted) return made.dispose();
            if (inTheAir()) {
                made.join(state);
                last = performance.now();
                cancelAnimationFrame(raf);
                raf = requestAnimationFrame(frame);
            } else if (ui.phase === 'done' && (there || (ui.lost && state.done))) {
                await toTheEnd(made, stop.signal);
                if (stop.signal.aborted) return made.dispose();
                made.render();
                last = performance.now();
                cancelAnimationFrame(raf);
                if (endedAt !== null || ui.result?.waits) raf = requestAnimationFrame(frame);
            } else {
                made.rest(0, {});
                wordsOn(made);
                made.render();
            }
            scene = made;
            if (ui.sheet) return void (seen = washIn(made, stop.signal));
            pictureIn();
        }
        /** The picture is there: over whatever stood in its place. */
        function pictureIn() {
            Object.assign(ui, { drawn: true, lost: false });
            stand?.go(ui.fade);
            stand = null;
            if (!navigator.connection?.saveData) paintingHere();
        }
        /** What stands for the picture: the song's own painting, or the light one of its land, the nearer to the hour it was lost at. Sent for once. */
        function paintingHere() {
            if (standing?.of !== song.id) standing = { of: song.id, painting: null, light: lightToStand(song.id) };
            standing.painting ??= paintingToStand(globalThis.stackapellaPaper?.paintingOf?.(song.id));
            return nearest(standing.painting, standing.light, lostAtNight);
        }
        /**
         * A picture lost after the song, made again as it would be by now: its fireworks aren't flown twice, and the sun is as far up. Of a flight closed
         * before its end, or a line flown alone, it's where that stood.
         */
        async function toTheEnd(made, signal) {
            const others = () => beside?.seen() ?? [];
            const beat = lastBeat(course, state);
            if (endedAt === null || course.only) {
                made.join(state);
                return made.update(state, state.done ? beat : Math.min(shownBeat, beat), 0, others());
            }
            stars = endOn(made) ?? stars;
            let turn = performance.now();
            const lasts = PULL_BACK_SECONDS + (made.waits ?? 0);
            for (let at = 0, dt; (dt = Math.min(0.1, Math.min(lasts + FLIES_ON, (performance.now() - endedAt) / 1000) - at)) > 0.001 && (at < lasts || !made.rested()); at += dt) {
                made.update(state, beat, dt, others());
                if (performance.now() - turn < 10) continue;
                await nextTurn();
                if (signal.aborted) return;
                turn = performance.now();
            }
        }
        /** Seconds since the song's end, by the picture's own clock; with the picture lost, by the page's. */
        const sinceEnd = () => scene?.since() ?? (ui.lost && endedAt !== null ? (performance.now() - endedAt) / 1000 : null);
        /** Whose planes fly beside this one: the flight's that's watched, or the one chosen to sing with. */
        const flownBeside = () => (flown && ['done', 'watching'].includes(ui.phase) ? beside && besideIt(flown) : friend) ?? null;
        /** Who a flight has beside it: those it was sung with, or its own second voice while it's heard as a round (flight-round.js). */
        const besideIt = (again) => again.friend ?? (again.inRound ? again.round.met : null);
        const setOutWith = (again) => besideIt(again)?.setOut(again.friend ? again.lifts : undefined) ?? null;
        let seen = null; // the picture that came last, all there on its paper
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // for the picture, never audio
        /** The page let in to draw between two long pieces of work. Out of sight nothing waits: there it could be stopped any moment. */
        const nextTurn = () => (document.hidden ? null : wait(0));
        /**
         * The first picture, on the paper the page opened with (js/fly-boot.js): the canvas starts as that same paper and the light painting
         * on it, so its coming isn't seen, and the live one is washed over it, sky first. A plain fade with less motion asked for, for
         * a picture with no paper of its own, and when it isn't the start that's waited for (a flight come back to, or already in the air).
         */
        function washIn(made, signal) { // a tap kept is answered as it begins; only watching waits for it, to set off with the plane in sight (`seen`)
            const paper = globalThis.stackapellaPaper;
            const under = paper.take();
            const watching = ui.watch === 'opening';
            const starting = watching || ['loading', 'ready', 'starting', 'refused', 'mic', 'route', 'part'].includes(ui.phase);
            const washes = starting && !still() && !document.hidden && !paper.covered && made.layFrom(under);
            ui.fade = washes ? 0.3 : 0.7;
            pictureIn();
            const covered = wait(ui.fade * 1000 + 60).then(() => {
                if (scene !== made) return; // another land is on its way, on a sheet of its own
                ui.sheet = false;
                paper.done();
            });
            // Softly behind the card, its own frames laying it once the flight draws. Quicker when they've tapped: the plane is what they're waiting for.
            const lay = (k) => (['tone', 'settling'].includes(ui.phase) || inTheAir() ? made.laid(k) : made.lay(k));
            const ms = ui.phase === 'starting' ? 1100 : watching ? 1500 : undefined;
            laying = washes;
            return covered.then(() => (washes ? washed({ lay }, () => !signal.aborted && !left && scene === made, ms) : null)).finally(() => {
                laying = false;
                if (scene === made && wordsOn()) made.render(); // the ring too, which the wash alone doesn't draw
            });
        }
        /**
         * The start card, over the first picture, the light painting or the live one: its button works from then on, and the live picture washes
         * in behind it. A tap before that picture is there is kept (`play`): the mic is asked for in the tap, the button says it's painting, and
         * the flight begins the moment it can.
         */
        async function settle() {
            const paper = globalThis.stackapellaPaper;
            const able = Date.now();
            for (let since = null; !left && ui.phase === 'loading'; await wait(50)) {
                since ??= paper?.underAt ?? (ui.drawn ? Date.now() : null);
                if (Date.now() >= Math.min(since === null ? Infinity : since + CARD_AFTER, able + CARD_BY)) break;
            }
            if (left || ui.phase !== 'loading') return; // it couldn't be drawn, and says so
            paper?.hush(); // the button says what's waited for now
            const named = document.activeElement?.matches('[data-kite-opening] *');
            ui.phase = 'ready';
            await nextTick();
            await lettersIn('[data-kite-intro]');
            ui.settled = true;
            wait(CARD_MS).then(() => (ui.shown = true));
            if (named) focusOn('[data-kite-start-button]'); // the opening's own heading had it, and is gone
            await painted();
            markUsable(); // the rest of the app is fetched once the picture has all it needs
        }
        /** Resolves once the faces `selector`'s words are set in have loaded, or in 0.4 seconds: the button never waits for its lettering. */
        const lettersIn = (selector) => {
            const faces = new Set([...document.querySelectorAll(`${selector} *`)].map((el) => getComputedStyle(el)).map((look) => `${look.fontWeight} 16px ${look.fontFamily}`));
            const loading = [...faces].map((face) => document.fonts.load(face).catch((error) => console.info('A face did not load', error?.message ?? error)));
            return Promise.race([Promise.all(loading), wait(400)]);
        };
        const seenAgain = () => new Promise((resolve) => {
            const look = () => {
                if (document.hidden && !left) return;
                document.removeEventListener('visibilitychange', look);
                resolve();
            };
            document.addEventListener('visibilitychange', look);
        });
        /** Resolves to whether there's a picture to fly in, once the newest is done. */
        async function painted() {
            for (let was = null; was !== picture; ) {
                was = picture;
                await was;
                if (was === picture && !scene && ui.lost && document.hidden) await seenAgain(); // it's painted again then (`hidden`)
            }
            return !!scene;
        }
        /**
         * Whether what was tapped can begin: painted, on the screen, and what the tap opened (when the page had been away `since` times) still open. A phone
         * locked meanwhile may have ended the mic or stopped the sound, and before a flight sets off nobody is told: both are asked for again, and
         * where the sound won't come back without a tap, the button is there for one.
         */
        async function mayBegin(since) {
            const phase = ui.phase;
            const over = () => left || ui.phase !== phase;
            for (;;) {
                if (!(await painted()) || over()) return false;
                if (since === absences) return true;
                if (document.hidden) await seenAgain();
                if (over()) return false;
                since = absences;
                await Promise.race([unlock().catch((error) => console.warn('The sound did not come back', error)), wait(SOUND_BACK)]);
                if (over()) return false;
                if (engine.ctx?.state !== 'running') {
                    if (document.hidden) continue;
                    if (lineOf) lineOff();
                    else Object.assign(ui, { phase: 'ready', stumbled: true });
                    quietMic().catch((error) => console.warn('The mic did not close', error));
                    return false;
                }
                const opened = await (opening = openFlightMic());
                if (over()) return false;
                if (!opened) return refuse(), false;
            }
        }
        function cantDraw(error) {
            console.warn('The plane could not be drawn', error);
            if (ui.phase === 'starting' && lineOf) return lineOff(); // the flight it's a line of is still there
            ui.why ??= 'draw';
            ui.error = String(error?.message ?? error);
            markUsable();
            globalThis.stackapellaPaper?.take(); // no more waiting: the card says what happened, on the paper
            ui.notBack = true; // told, if one was lost in the air
            if (choosing || ['flying', 'watching', 'settling', 'done', 'mic'].includes(ui.phase)) return; // the take and the words go on without it, and so does choosing a mic
            picker.open = false;
            Object.assign(ui, { phase: 'noDrawing', settled: true, shown: true }); // another song tried from it has its start card there
            quietMic().catch((failed) => console.warn('The mic did not close', failed)); // Start may have opened it
        }

        /**
         * The phone took the picture away (it needed the memory, or the page was away a while). A flight goes on: the take is
         * recording, the rules are heard, the words go on at their heights. When the picture is given back it's painted again with a
         * little less in it; when it isn't, on a new canvas. Till then a painting is there (flight-stand-in.js).
         */
        function pictureLost(event) {
            if (left || event.target !== canvas.value) return; // one done with isn't asked for again
            event.preventDefault();
            making?.abort();
            if (!givesWay()) {
                losses += 1;
                tier = Math.min(2, (scene?.drawn().tier ?? tier) + 1);
            }
            standsIn();
            scene?.dispose();
            scene = null;
            Object.assign(ui, { drawn: false, lost: true, notBack: losses > LOSSES });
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
            if (course && !document.hidden) paintAgain();
        }
        /** The picture that was lost: for the flight, or the end card, that's there. One taken too often isn't tried again, and who waits for it to begin is told. */
        function paintAgain() {
            if (ui.phase === 'noDrawing' || givesWay()) return;
            if (losses <= LOSSES) repaint(ui.phase === 'done' ? country : null, { there: true });
            else if (['loading', 'part'].includes(ui.phase) || (ui.phase === 'starting' && !choosing)) cantDraw(new Error('Taken away too often'));
        }
        /**
         * A video is flown on a canvas of its own, and two pictures at once are more than some phones have room for: there the one behind the window, whose
         * still is all that's seen of it (flight-veil.js), or the one being made again there, is given up until the video is made, or stopped, and has let its own go.
         */
        function makeWay(film) {
            if (ui.phase !== 'done' || !matchMedia('(pointer: coarse)').matches) return film;
            films += 1;
            making?.abort();
            brushes?.putAway(canvas.value); // heard as any other loss (pictureLost)
            film.over.then(() => {
                films -= 1;
                if (!films && !left && !document.hidden && idle()) paintAgain();
            });
            return film;
        }
        const givesWay = () => films > 0 && ui.phase === 'done';
        /** `anew`: for the flight that's next, in place of what stands there. */
        function standsIn(anew = false) {
            if (ui.sheet || (stand && !anew)) return; // the opening has its own
            if (anew) lostAtNight = 0; // a morning, as every flight begins
            else if (scene) lostAtNight = scene.night();
            const was = stand;
            const nightThere = night.still && night.of === flown && ui.phase === 'done' && endedAt !== null;
            stand = standIn(canvas.value, { still: nightThere ? night.still : null, painting: paintingHere() });
            if (was) stand.seen.then(() => was.go(0)); // never bare paper between them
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
                asItIs = opened.template;
                template = toOpen(asItIs);
                Object.assign(song, { id: entry.id, parts: opened.parts, part: partFor(opened.parts, part).key });
                ui.title = flownTitle({ ...template, titles: entry.titles ?? template.titles });
                knowKeys();
                return true;
            } catch (error) {
                console.info('That song did not open to fly', error?.message ?? error);
                return false;
            }
        }

        /** The song as it opens: a round goes once through its tune until that's been flown well (flight-round.js). */
        const toOpen = (all) => (opensOnce(all, record.best[all.id]) ? onceThrough(all) : all);
        /** The first of these that opens here. */
        async function opensOn(ids) {
            for (const id of ids) if (await takeSong(id)) return true;
            return false;
        }

        /** Asked as the song is chosen, and never waited for. */
        function knowKeys() {
            voices = [];
            ui.known = false;
            beyond = [];
            led = false;
            const chosen = template;
            const part = song.part;
            everyVoice(wholeOf(chosen)).then((found) => {
                if (chosen !== template || part !== song.part) return;
                voices = found.filter(({ partKey }) => partKey === part);
                beyond = harmonyKeys(chosen, part, found);
                ui.known = true; // a kept flight's card may be there before it
            });
        }

        /** The world drawn again for the song and part now chosen, the plane on its grass: behind the card, which has them at once. */
        function redraw(over = [], part = null) {
            leaveFriend();
            meetOwn(over, part);
            onTheGrass();
            ui.kept = false;
            Object.assign(ui, { locked: null, deleted: false });
            repaint();
            // The address names what's flown, so a reload or a shared address opens it again.
            history.replaceState(history.state, '', flightPath(song.id, harmonyFlown(), location.search));
        }

        function leaveFriend() {
            settleLayers();
            template = asItIs ? toOpen(asItIs) : template; // a flight from before may have been sung to other notes than the song has now
            friend = mine = sungNote = null;
            Object.assign(ui, { plusLayer: null, straight: false, friend: null, gone: false, paused: null, note: null, way: null, mine: null });
        }
        /** The same song without them, by its rings. */
        function flyAlone() {
            silence();
            cancelAnimationFrame(raf);
            ui.phase = 'ready';
            redraw();
            focusOn('[data-kite-start-button]');
        }
        /**
         * A guest's link to a song that needs a free account: kept for the start card, which opens on a song they can fly now and says
         * so, with the way to an account that comes back to this very link. `flight`: the friend's flight it came with, still theirs to
         * watch and hear on its own page. False when the song needs none.
         */
        function lock(id, flight = null) {
            const entry = songNamed(withAccount, id, { withheld });
            if (!entry) return false;
            ui.locked = { song: flownTitle(entry), to: accountToFly(location), watch: flight && sitePageUrl(`/h/${encodeURIComponent(flight)}`) };
            return true;
        }
        /** A friend's link (?with=<a shared flight's id>): their song, key and country. False when it isn't there any more, is only to watch now, or its song isn't open here. */
        async function meet(id) {
            try {
                const met = await meetFlight(id);
                if (lock(met.song, met.id)) return false;
                if (!(await takeSong(met.song, met.part)) || template.tempo !== met.tempo) throw new Error('its song is not open here');
                template = met.songOf(wholeOf(template));
                friend = met;
                ui.friend = { name: met.name, parts: partsBeside().length > 0 };
            } catch (error) {
                console.info('That flight did not open to sing with', error?.message ?? error);
                if (error?.code === 'shared_paused') {
                    const { name = null, song: sung = null, part = null } = error.body?.flight ?? {};
                    if (!lock(sung, id)) ui.paused = { id, name, song: sung, part };
                } else ui.gone = true;
                return false;
            }
            onTheGrass();
            repaint();
            await settle();
            return true;
        }

        /** What another flight of this song can be sung over: their last one kept here, while there's room for a voice and it's theirs to add. */
        const toSingOver = async () => {
            const stack = await lastStack(template.id).catch((error) => (console.warn('Their last flight was not found', error), []));
            return stack.length < MOST && !layerLimitReached(stack.length) ? stack : [];
        };
        /** Their own last flight of this song and what it was sung over, met as a friend's is; `part`, the one they've said they'll sing with it. False when there's none. */
        function meetOwn(stack, part = null) {
            if (!stack.length) return false;
            template = asFlown(songOf(stack, wholeOf(template)), stack.map((part) => part.flight)); // a round as long as it was sung
            friend = ownFlights(template, stack);
            sungNote = friend.note; // it says which note is comfortable: none to hold first
            ui.friend = { own: true, name: null, voices: stack.length, parts: partsBeside().length > 0 };
            const later = nextOf(friend.sang);
            const suits = ui.friend.parts ? partBeside(part ?? later) : null;
            ui.friend.round = !!later && suits?.part === later;
            if (suits) takePart(suits);
            if (suits && part) ui.way = 'rings';
            return true;
        }
        /** From the end card to the start card, to sing over what's there now; or, with nothing to sing over, only the start card. */
        async function singOver() {
            await settleLayers();
            const stack = await toSingOver();
            if (left) return;
            silence();
            cancelAnimationFrame(raf);
            ui.phase = 'ready';
            redraw(stack);
            focusOn('[data-kite-start-button]');
        }
        /** Who may sing the tune with them next (flight-guide.js, leadFor): `{ name }`, null for one who'd rather not be named; or null when there's nobody, or it helped no more the last time. */
        function leadNext() {
            if (!ui.known || friend || !flown || flown.friend || !(wavers(ui.result?.tune) || ui.result?.apart)) return null;
            const recording = leadFor(voices, flown.course.shift, { had: flown.led || (!!flown.voice && guideFor(state.open) >= HEARD) });
            return recording && { name: recording.credit?.trim().split(/\s+/)[0] || null };
        }
        /** The song once more with that singer under them, begun in this tap; from a speaker, headphones are asked about first. */
        function singWithLead() {
            led = true;
            return onSpeaker() ? tryHeadphones() : play();
        }
        /** The same song once more, on headphones: the question they answer first, then it's flown. Asked once a visit (once on this device after a flight whose key moved): whoever has none gets the next thing that helps. */
        function tryHeadphones() {
            ui.phonesAsked = true;
            ui.phonesEver = true;
            local.set(PHONES_ASKED, '1');
            silence();
            askListening();
        }
        /** Another song offered on the end card, an easier one or the first round, its start card ready to go; the list, when it won't open. */
        const flyEasier = () => ui.easier && flyOther(ui.easier);
        async function flyOther(entry) {
            if (picker.busy || ui.phase !== 'done') return;
            let opened = false;
            await choose(entry.id, async () => {
                opened = await takeSong(startingVersion(entry));
                if (!opened || left) return;
                const over = await toSingOver();
                silence();
                cancelAnimationFrame(raf);
                ui.phase = 'ready';
                redraw(over);
            });
            if (left) return;
            if (opened) focusOn('[data-kite-start-button]');
            else anotherSong();
        }
        /** After one star, the easier song there is to offer, found while the sky is still being watched. */
        watch(() => ui.result, async (now) => {
            ui.easier = null;
            if (now?.praise?.won !== 1 || now.together) return;
            try {
                const { easiestFirst } = await import('../fly-song-facts.js');
                const order = easiestFirst(picker.songs, startingVersion);
                const well = (id) => {
                    const best = record.best[id];
                    const known = order.find((one) => startingVersion(one.song) === id);
                    return !!best && starsFor({ stars: best.stars, rings: best.of ?? known.rings }) > 1;
                };
                if (ui.result === now) ui.easier = easierSong(order, song.id, well);
            } catch (error) {
                console.info('No easier song is known', error?.message ?? error);
            }
        });
        /** Fly again: with the flight just kept, or the same voice over the same ones once more. Nothing kept, it's only sung again, begun in this tap. */
        async function again() {
            if (!friend && flown && ui.take === null) {
                // Pressed before the take is kept (a tap brings the card at once): a moment, and that flight is there to sing over.
                const flight = flown;
                await takeKnown();
                if (left || flown !== flight || ui.phase !== 'done') return; // gone on meanwhile: pressed twice, or another song
                // The mic and the sound may be opened only in the tap itself (an iPhone's Safari), and that's over by now: from here it's the start card, whose button is a tap.
                if (!ui.take || !flown.slot) return toStart();
            }
            return friend || !ui.take || !flown?.slot ? play() : singOver();
        }
        /** Once the take is kept with its flight, or known not to be; three seconds at most, so that the button always answers. */
        const takeKnown = () => new Promise((resolve) => {
            const stop = watch(() => ui.take, () => done()); // before the page is drawn again, and after the flight is kept with it
            const wait = setTimeout(() => done(), 3000);
            const done = () => {
                stop();
                clearTimeout(wait);
                resolve();
            };
        });
        /** On their own instead: the song sung again in the place of the first, begun in this tap. */
        function startOver() {
            leaveFriend();
            onTheGrass();
            repaint();
            return play();
        }
        /** One voice more, from the end card; the third takes Plus, asked here before a note of it is sung. */
        function addVoice() {
            const limit = layerLimitReached(ui.layers.voices);
            if (!limit) return void singOver();
            if (!account.me) return signUpToKeep('layer'); // an account first, and back to this card
            ui.plusLayer = limit;
        }
        async function openOwn(projectId) {
            if (session.project?.id !== projectId) await openSession(projectId);
            return session.project;
        }
        let whole = null; // the flight just sung over their own, with them
        let earlier = null; // and what was there before it, as it's watched and shared
        let settling = Promise.resolve();
        /** Kept: every voice stays, or they go back to what was there before this one. Watch and Share follow at once; nothing's taken off till they leave the card. */
        function layered(again) {
            if (!again.part) again.friend.free = again.slot.id; // sung again, it goes where this one is
            whole = again;
            earlier = null;
            ui.layers = { voices: again.friend.stack.length + 1, all: true, linked: false };
        }
        function keepLayers(all) {
            if (!ui.layers || ui.layers.all === all || ui.phase !== 'done') return;
            ui.layers.all = all;
            leaves(whole.slot, !all);
            if (!all && !earlier) {
                earlier = keptFlown(whole.friend.stack);
                keepToWatch(earlier, earlier.slot);
            }
            flown = all ? whole : earlier;
            Object.assign(ui, { linked: !!flown.linked, hers: !!flown.hers, round: !!flown.round, behind: behindNow(flown) });
        }
        /** They left that card: a voice gone back from is taken off, and only it. One that can't be yet is finished with the next time (lastStack). */
        function settleLayers() {
            const going = ui.layers && !ui.layers.all ? whole : null;
            whole = earlier = ui.layers = null;
            if (going) settling = settling.then(() => openOwn(going.friend.project)).then(() => takeBack(going.slot)).catch((error) => console.warn('The voice was not taken off', error));
            return settling;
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
        const focusOn = (...selectors) => nextTick(() => selectors.map((selector) => [...document.querySelectorAll(selector)].find((el) => !el.closest('[inert]'))).find(Boolean)?.focus()); // never on a card that's leaving
        /** The list closed: Start is next once a song was picked, else back on the song's name. */
        function closePicker(picked = false) {
            const over = !picked && picker.after && !(friend && !friend.own);
            Object.assign(picker, { open: false, failed: false, after: false });
            if (over) return void singOver(); // back from the list with no other song: this one, over what was just sung
            focusOn(picked ? '[data-kite-start-button]' : '[data-flight-choose]');
        }
        /** A song from the list flies its tune, whichever part was flown before. */
        async function pickSong(id) {
            if (picker.busy) return;
            await choose(id, async () => {
                picker.failed = !(await takeSong(id === song.id ? id : startingVersion(picker.songs.find((s) => s.id === id) ?? { id })));
                if (!picker.failed) redraw(await toSingOver());
            });
            if (!picker.failed) closePicker(true);
        }
        const pickPart = (key) => choose(song.id, async () => {
            song.part = key;
            knowKeys();
            redraw();
        });
        /** The list opened: from the start card (also after a refused mic), or after a flight. */
        function anotherSong() {
            cancelAnimationFrame(raf);
            silence();
            picker.after = ui.phase === 'done';
            ui.phase = 'ready';
            picker.open = true;
        }
        /** The song of the day (flight-today.js), for somebody who has flown before: made the first time it's asked for that day, and none once it's flown. */
        const today = ref(null);
        const todayEntry = () => picker.songs.find((entry) => entry.id === record.today?.id) ?? null;
        async function knowToday() {
            if (newHere()) return void (today.value = null);
            try {
                const { easiestFirst, songFacts } = await import('../fly-song-facts.js');
                const day = dayOf();
                const starsOf = ({ stars, of }, id) => starsFor({ stars, rings: of ?? songFacts(id)?.rings ?? 0 });
                record.today = todaysSong(record.today, day, { songs: picker.songs, best: record.best, starsOf, order: easiestFirst, range: range(), lands: landsSeen(record.skies), lang: locale.lang });
                keep({ ...record });
                const entry = todayEntry();
                today.value = entry && record.best[startingVersion(entry)]?.day !== day ? entry : null;
            } catch (error) {
                console.info('The song of the day is not known', error?.message ?? error); // the card is as it is without one
            }
        }
        /** Whether it's on the card: never of the song that's chosen, and not while there's something to say but how to fly over their own last flight, where the screen has room for both. */
        const sayToday = () => !!today.value && !newHere() && ['ready', 'starting'].includes(ui.phase) && !picker.open && ![today.value.id, startingVersion(today.value)].includes(song.id) && (!toSay() || (!!ui.friend?.own && !ui.straight && !ui.low && !ui.short));
        watch(() => ui.phase === 'ready' && sayToday(), (on) => {
            if (!on || record.today.shown) return;
            count('flight_today_shown');
            record.today = { ...record.today, shown: true };
            keep({ ...record });
        });
        watch(() => ui.phase, (phase, was) => phase === 'ready' && was !== 'loading' && was !== 'starting' && knowToday());
        async function pickToday() {
            await pickSong(today.value.id);
            if (picker.failed) picker.open = true; // the list says so, with the others to choose from
        }
        /** What every song is to fly, how hard it is to sing and their own best, for the list of them all. */
        async function knowAll() {
            try {
                const { songFacts } = await import('../fly-song-facts.js');
                for (const entry of picker.songs) {
                    const known = songFacts(startingVersion(entry));
                    if (known) picker.facts[entry.id] = { ...(ROUNDS.includes(entry.id) ? {} : factsSaid(known, record.best[startingVersion(entry)])), hard: known.hard };
                }
            } catch (error) {
                console.info('What there is to fly of the songs is not known', error?.message ?? error); // the list is A to Z then
            }
        }
        /** What each of those offered first is to fly, for its tile: opened and counted as the game does, so it says what the start will. One that can't be opened just now goes without. */
        async function knowFour() { // a round, as long as it opens, by this alone
            for (const entry of fourToFly(picker.songs, locale.lang)) {
                try {
                    const id = startingVersion(entry);
                    const { template: all, parts } = (await openSong(id)) ?? {};
                    if (!all) continue;
                    const opens = toOpen(all);
                    const part = partFor(parts, null).key;
                    const known = courseFrom(opens, { shift: keyFromRange(opens, range(), part), range: range(), line: part, open: openNow() });
                    picker.facts[entry.id] = { ...picker.facts[entry.id], ...factsOf(known, record.best[id]) };
                } catch (error) {
                    console.info('What there is to fly of a song is not known', entry.id, error?.message ?? error);
                }
            }
        }
        watch(() => picker.open, (open) => open && knowAll().then(knowFour));
        /**
         * The harmony offered at the end, sung with themselves (Hillel, 2026-12-23: "expecting that I would see my first plane and another plane"): the flight just sung flies
         * beside them, with its voice, and the harmony's rings are the ones to sing. They've said what they want, so nothing's asked: it begins in this tap.
         * With no take of that flight to sing over, or `alone`, the harmony on its own.
         */
        async function flyPart(key, { alone = false } = {}) {
            if (picker.busy) return;
            const first = ui.take && !alone ? session.parts.find(({ id }) => id === flown?.slot?.id) : null;
            const stack = stackOf(first, session.parts);
            if (!stack.length) await pickPart(key);
            else redraw(stack, key);
            if (ui.phase === 'done') await play();
        }

        /** Nobody waits for the stars either: a tap or a key has them painted, all at once. */
        const paintAll = () => {
            if (ui.phase === 'done' && ui.result?.praise) ui.result.painted = true;
        };
        function cardNow(event) {
            if (!ui.carded) return ending.now();
            paintAll();
            if (!event?.target?.closest?.('button, a')) cardRises(); // a button does its own
        }
        /** The end card after the win (flight-cards.js), with the focus. */
        let cardFocus = null;
        const ending = endCard({
            waited: () => !ui.carded && ui.phase === 'done' && !ui.result?.waits,
            show(hurried) {
                if (hurried) paintAll();
                if (sheet && !hurried) return void (ui.opening || openSheet());
                cardThere();
            },
        });
        function cardThere() {
            sheet?.off();
            sheet = null;
            folding = null;
            if (sheetAt.value) sheetAt.value.style.opacity = ''; // tapped before its paper was laid out
            Object.assign(ui, { carded: true, folded: false, opening: false });
            focusOn(cardFocus);
        }
        /** The count and the card, one sheet of paper (flight-one-paper.js): there from the song's end, small (`ui.folded`), and drawn down when the card is due. */
        let sheet = null;
        const sheetAt = ref(null);
        /** On a phone held upright the card opens halfway first, and the plane comes home over it (flight-half-card.js): the rest once it's down, or as it's asked for. */
        let halfway = null;
        let risesAt = 0;
        /** Seconds from the song's end until the plane is down. */
        const downAt = () => DOWN - LIGHT + lightOf(course, country);
        let laidAt = null; // when the plane was first seen down, or gone, while the card was half open
        /** Seconds till the rest of the card may come; asked again and again while the plane's still in the air. */
        function stillToCome() {
            if (!scene || endedAt === null) return 0;
            const now = performance.now();
            const most = WHOLE_BY + (scene.waits ?? 0) - (now - endedAt) / 1000;
            if (!scene.rested()) return most;
            laidAt ??= now;
            return Math.min(most, LAIN - (now - laidAt) / 1000);
        }
        const halves = () => !ui.side && !ui.low && !still() && !!scene && !ui.lost && (sinceEnd() ?? Infinity) < downAt();
        /** Of the screen's height, from the foot, what the half card takes with its stars: the picture goes up by as much (kite-watercolor.js, `foot`). */
        const footShare = () => (halfway && sheetAt.value ? (innerHeight - sheetAt.value.getBoundingClientRect().top + (ui.result?.praise ? onCard().over : 0)) / innerHeight : 0);
        function cardOpens() {
            const holds = halves() && halfOf(sheetAt.value?.querySelector('.fly-sheet'));
            cardThere();
            if (!holds) return;
            halfway = halfCard({ wrap: sheetAt.value, rest: cardRises });
            laidAt = null;
            const look = () => {
                const more = stillToCome();
                if (more <= 0) return cardRises();
                risesAt = setTimeout(look, 1000 * Math.max(0.05, Math.min(0.5, more))); // for the card, never audio
            };
            look();
        }
        function cardRises() {
            clearTimeout(risesAt);
            halfway?.rise();
            halfway = null;
        }
        /** Left as it is: they've gone on. */
        function cardLeft() {
            clearTimeout(risesAt);
            halfway?.leave();
            halfway = null;
        }
        watch(() => ui.phase, cardLeft, { flush: 'sync' });
        // Turned on its side there's no height for half a card: all of it is there at once.
        watch(
            () => ui.side || ui.low,
            (short) => {
                if (!short || !halfway) return;
                clearTimeout(risesAt);
                halfway.off();
                halfway = null;
            },
            { flush: 'post' },
        );
        async function openSheet() {
            ui.opening = true;
            await nextTick(); // whatever comes on the card with it is there before it opens
            await new Promise(requestAnimationFrame); // and laid out by the page itself, not in the same piece of work
            sheet?.open(cardOpens); // gone if a tap brought the card meanwhile
        }
        /**
         * A step a frame, the picture drawn between them: the last note's own has the fireworks and their bells to begin; then the flight's recording is put together
         * and kept; the card is made, out of sight; the page lays it out; and it's there, small. All in one it was the longest frame of the flight, right where they
         * look (0.4 s on a slow phone, measured 2026-12-25). None of it is late: the sheet is first seen as the first ring opens, more than a second in (flight-count.js).
         */
        let folding = null;
        let recorded = null; // settled once the flight's recording is kept, or can't be: nothing of it is held here
        async function foldSheet(caught, since) {
            const mine = (folding = {});
            const next = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))); // for the picture, never audio
            const due = () => folding === mine && !left && ui.phase === 'done' && !ui.carded;
            await next();
            await Promise.race([recorded, wait(RECORDING)]);
            await next();
            if (!due()) return;
            ui.folded = true;
            await nextTick();
            if (sheetAt.value && ui.folded) sheetAt.value.style.opacity = 0;
            await next();
            if (due() && ui.folded && sheetAt.value) {
                sheet = onePaper({ wrap: sheetAt.value, caught, since, opened: (i) => scene?.opened(i) ?? null, foot: () => !ui.side && !ui.low, low: (card) => (halves() ? card.offsetHeight - (halfOf(card) ?? card.offsetHeight) : 0) });
            }
        }
        /** Where the card will cover the sky (a phone), how many seconds of the end are seen whole before it comes; 0 beside the sky, and with no ring to see go up. A tap brings it at once. */
        const skyFirst = () => (ui.side || ui.low || !ui.result?.stars ? 0 : still() ? STILL_FIRST : SKY_FIRST);
        /** `won`: there are fireworks to see first, and the rings to count; else at once, and so with nothing sung. */
        function cardSoon(won = false, focus = '[data-kite-end]') {
            cardFocus = focus;
            sheet?.off();
            sheet = null;
            folding = null;
            Object.assign(ui, { carded: false, folded: false, opening: false });
            const { stars: caught, rings } = ui.result ?? {};
            if (!won || !caught) return ending.now();
            const counts = scene && rings && !still();
            const since = sinceEnd;
            if (counts) foldSheet(caught, since);
            const toSee = () => Math.max(countLeft(caught, since()), since() === null ? 0 : skyFirst() - since());
            ending.afterWin(counts ? toSee : scene && skyFirst() ? () => Math.max(0, skyFirst() - (since() ?? 0)) : null); // with less motion nothing is counted: only the sky is looked at
            if (!ui.carded) focusOn('[data-kite-told]');
        }
        /** How it went, for who can't see it: said once, when the take is scored, as the music in the mic can change it; and in any case after a moment. */
        function tell(nth) {
            if (nth !== flights || !ui.result?.untold) return;
            ui.result.untold = false;
            if (ui.phase === 'done' && !ui.carded) focusOn('[data-kite-told]');
        }
        /** The first note's card, once the start card before it is nearly gone. */
        const cardFollows = (el, done) => comes(el, done, 200);
        /** The start card come back to; its first coming is its own (`cardIn`). On the way to another flight, only if there's a wait. */
        const cardBack = (el, done) => (ui.shown ? comes(el, done, ui.phase === 'starting' ? 500 : 0) : done());
        // The start card's own coming, once: it settles from a little lower, or only fades in with less motion.
        const cardIn = () => ({ opacity: ui.settled || ui.phase === 'noDrawing' ? 1 : 0, transform: ui.settled || still() || ui.phase === 'noDrawing' ? 'none' : 'translateY(10px)', transition: `opacity ${CARD_MS}ms ease, transform ${CARD_MS}ms cubic-bezier(0.2, 0.7, 0.2, 1)` });
        /** The mics' names, where the browser already gives them (it was allowed one before), without opening any. */
        async function knowMics() {
            if (!audio.mic && (await micPermission()) === 'granted') audio.mics = await engine.listMics();
        }
        /** A headset plugged in or taken away with no mic open (an open one is followed by js/audio.js). A browser that gives no names now leaves those it gave of what's still there. */
        async function micsChanged() {
            if (audio.mic) return;
            const list = await engine.listMics();
            if (!audio.mic) audio.mics = list.some(isNamed) ? list : audio.mics.filter((known) => list.some((mic) => mic.deviceId && mic.deviceId === known.deviceId));
        }
        const onMics = () => micsChanged().catch((error) => console.info('The mics are not known now', error?.message ?? error));
        navigator.mediaDevices?.addEventListener?.('devicechange', onMics);

        /** Back at their flight with Plus on, by what they wanted it for (share.js `backWith`): the end of that way, counted. */
        function backFromPlus(reason) {
            if (reason && isPlus()) count(`plus_resumed:${reason}`); // one that isn't a reason of ours is dropped (usage.js)
        }

        async function prepare() {
            count('flight_open');
            countFor('flight_from', (door = flightDoor(location.search)));
            const ask = flightAsk(location.search);
            screenFrame().then((each) => (screen = each));
            if (account.me) sayFilmGiven();
            knowMics().catch((error) => console.info('The mics are not known yet', error?.message ?? error));
            const [found] = await Promise.all([loadSongsToFly(), loadLearning().catch((error) => console.warn('The range could not be read', error))]);
            picker.songs = found.songs;
            withheld = found.withheld;
            withAccount = found.withAccount;
            knowToday();
            // `choir`: back to hear the choir made for it, by its song, whose own page plays it when the flight is gone.
            if (asked.has('flown') && (await reopen(asked.get('flown'), { choir: asked.has('choir'), sharing: asked.has('share'), video: asked.get('plus') === 'video_flight' }))) return backFromPlus(asked.get('plus'));
            ui.elsewhere = asked.has('flown'); // sung in another browser, or deleted since
            if (asked.has('flown') && asked.has('choir')) return navigate(`/t/${encodeURIComponent(asked.get('choir'))}/choir`, { replace: true });
            if (asked.has('with') && (await meet(asked.get('with')))) return;
            const wanted = ui.paused ?? ask; // one that's only to watch now: its song, to fly alone
            // A link's song, else the game's first else any that opens. A link to one that's withheld here, unknown or not
            // open yet starts on the picker, with nothing said.
            const linked = await takeSong(wanted.song, wanted.part);
            if (!linked && ask.song) lock(ask.song);
            if (!linked && !(await opensOn([FIRST_SONG, STAND_IN, NEXT_SONG]))) {
                for (const other of picker.songs) if (await takeSong(startingVersion(other))) break;
            }
            if (!template) throw new Error('no song to fly');
            picker.open = ask.linked && !linked && !ui.locked;
            if (!wanted.part && !ui.locked) meetOwn(await toSingOver()); // a link to one part is asked for that
            onTheGrass();
            repaint();
            await settle();
        }

        /** What this flight's rare moment sounds like, if it has one that does and it's there to be seen (flight-moment-sounds.js). */
        const momentSounds = () => (scene ? soundsOf(course, country) : null);
        let chimes = null; // this flight's (flight-chimes.js)
        /** The course in the key the singer has it in by now: the song's own, or the one it came to them in (flight-key.js). What's rung goes by it. */
        const inTheirKey = () => landedIn(course, state.moves);
        const chimesNow = () => {
            const own = inTheirKey();
            return chimes?.state === state && chimes.own === own ? chimes : (chimes = Object.assign(chimesOf(own), { state, own }));
        };
        const soundsNow = () => (ui.phase === 'watching' ? film?.sound : company)?.sounds();
        /** A catch's chime: one soft stroke of the winning sound's own bar, a tone that goes with what's playing, or a few with a rare moment there. Never on a speaker. */
        function chime(beat) {
            if (!ring(speaker ? [] : chimesNow().ring(beat, soundsNow(), momentSounds()?.ring(beat)))) return;
            if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(8); // Android; never before a real tap (Chrome refuses it)
        }
        /** The second note of it, as a ring turns out to be sung right on its note: that much later, and by the same rules. */
        function chimeAgain(beat) {
            const midi = speaker ? null : chimesNow().right(beat, soundsNow());
            if (midi !== null) ring([{ midi, after: 0 }]);
        }
        /** Whether there was any of it to sound. */
        function ring(tones) {
            const c = engine.ctx;
            for (const { midi, after } of tones) {
                const at = c.currentTime + 0.01 + after;
                const bar = Object.assign(c.createBufferSource(), { buffer: bells.ring(midi) });
                const soft = Object.assign(c.createBiquadFilter(), { type: 'lowpass' }); // struck softly, and so darker, as the end's are
                soft.frequency.value = Math.min(c.sampleRate * 0.45, 2.75 * hertz(midi));
                const gain = c.createGain();
                gain.gain.value = CHIME_LEVEL;
                bar.connect(soft).connect(gain).connect(c.destination);
                bar.start(at);
            }
            return tones.length > 0;
        }

        /** The end: the rings caught ring the tune as their fireworks open, and it comes home. The singing's over, so on a speaker too. */
        const quiet = () => farewellFor(course.song) === 'stars';
        let bells = null; // made while the song is flown, the rings' chimes first
        let valley = null; // and the room they ring in while the plane's still on the grass: nothing long is left for the singing
        function newBells() {
            const made = valley?.ctx === engine.ctx ? valley : bellsFor(engine.ctx);
            valley = null;
            made.goesWith(inTheirKey(), { quiet: quiet(), moment: momentSounds()?.end, rings: true });
            return made;
        }
        let hush = null;
        let starBells = []; // when each of the end card's stars has its bell, on the audio clock
        /** The birds of this land (flight-birds.js): never on a speaker while a mic is open and the song isn't over. */
        const birds = birdsong({ context: () => engine.ctx, allowed: () => prefs.sounds, speaker: () => speaker });
        const birdsHere = () => ({ country, quiet: quiet(), alone: !friend && !course.only }); // none in a line flown again: it's practice, and short
        function won(cents = 0, loud = 1) {
            const score = victoryOf(inTheirKey(), course.free ? beside.state : state, { placed: stars.filter((star) => !star.met), quiet: quiet(), still: still(), moment: momentSounds()?.end, light: lightOf(course, country), card: skyFirst() && skyFirst() + UNFOLDS, stars: ui.result?.praise && !ui.result.painted && !course.only ? ui.result.praise.won : 0 });
            const from = engine.ctx.currentTime + 0.02;
            starBells = score.filter((note) => note.star !== undefined).map((note) => from + note.at);
            hush = score.length ? playVictory(engine.ctx, score, from, bells, { cents, loud, slowly: !!scene }) : null; // with no picture there are no frames to make the rest in
            if (scene) birds.dawn(); // no sun seen to come up, no birds
        }
        /** The end's sound, stopped: flying again, or the page left or hidden. */
        function silence() {
            hush?.();
            hush = null;
            birds.hush();
            endTaste();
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
                gain.gain.value = 0; // its own, not an event at `now`: the ramp below cancels those, and it came in at full volume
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

        /** The mic didn't open: back at the start card, with the true reason in the app's own words for it. */
        function refuse() {
            const { cause } = adviceFor(micRefusal(), placeHere());
            const waved = cause === 'blocked' && /dismiss/i.test(micRefusal()?.message ?? ''); // Chrome's question closed without an answer: it asks again
            ui.noMic = waved ? tk('kite.refused') : CAUSES[cause].title;
            ui.blocked = !waved && ['blocked', 'macFirefox'].includes(cause); // asking again gets the same answer: how to allow it comes first
            ui.phase = 'refused';
            focusOn('[data-flight-mic-how].fly-btn', '[data-kite-start-button]');
        }

        /** `way`: how to sing with the friend's flight, from its two buttons; left out, as before. */
        async function play(way = null) {
            if (!['ready', 'done', 'refused'].includes(ui.phase) || picker.busy) return;
            if (friend) ui.way = way ?? ui.way ?? 'free';
            ui.straight = !way && (ui.straight || ui.phase === 'done');
            // The third voice of their own takes Plus (Hillel, 2026-12-23): asked before the mic, never after they've sung.
            if (friend?.own && (ui.plusLayer = layerLimitReached(friend.stack.length))) return;
            // Headphones or a speaker, as Sing asks: on a speaker the flight is silent while they sing (docs/kite-game-plan.md 1b).
            if (onSpeaker() === null) return askListening();
            Object.assign(ui, { phase: 'starting', kept: false, deleted: false, stumbled: false, elsewhere: false });
            const since = absences;
            lineOf = null;
            silence();
            company?.stop(); // the last flight's music, still ringing out
            company = null;
            opening = openFlightMic(); // first, inside the tap
            const settled = settleLayers();
            if (spent || idle() || (friend && course !== courseWith())) {
                onTheGrass();
                repaint();
            }
            const [opened] = await Promise.all([opening, settled]);
            if (left || ui.phase !== 'starting') return;
            if (!opened) return refuse();
            if (!micAllowed) count('flight_mic');
            micAllowed = true;
            speaker = onSpeaker();
            if (speaker === null) return askListening(); // headphones, and with the mic open no name says which kind; or the last time, and the sound's way out is seen to be another
            if (!(await mayBegin(since))) return; // it couldn't be drawn, which is said; or left meanwhile
            count('kite_start');
            doneWithFlyNews(); // Home needn't tell them of it now
            countFor('fly_s', song.id);
            started += 1;
            if (started === 1) countFor('flight_flew', door);
            if (started === 2) count('flight_second');
            flights += 1;
            ui.result = ui.line = ui.go = null;
            ui.badges = [];
            ui.newBest = false;
            ui.shared = ui.linked = false;
            ui.take = ui.removing = ui.asking = null;
            ui.choir = false;
            Object.assign(ui, { canWatch: false, watch: null, hers: false, round: false, behindBusy: false });
            flown = null;
            endedAt = null;
            start = 0;
            if (friend && (friend.own || ui.way === 'free')) return liftoffTogether(); // their own earlier flight says which part suits them, and its key
            if (friend && mine) {
                cancelAnimationFrame(raf);
                return void offWithPart(false); // their note is known: the same part, or another
            }
            firstNote();
        }
        /** The first moment: the plane on the grass, waiting for the singer's own note; again when they chose another mic in the middle of it. */
        function firstNote() {
            birds.plan(course, birdsHere());
            tuneUp(template, { course, octave: 0 });
            toneState = listener();
            hummed = null;
            hearing.awaits();
            toneSpan = 0;
            steps = pacer();
            voiced = false;
            toneSince = performance.now();
            ui.tone = 0;
            ui.tip = ui.found = null;
            ui.phase = 'tone';
            scene?.wordsGo();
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
        let choosing = false;
        let opening = null; // the mic, on its way
        let setting = null; // a flight setting off
        let keeping = null; // what was sung of one cut short, being kept
        let meter = 0;
        /** The mic's level, for as long as its sheet is open. */
        function readMeter() {
            ui.level = Math.round(meterLevel(micDb()) * 100);
            if (ui.phase === 'mic' || (ui.held === 'held' && ui.micHeld)) meter = requestAnimationFrame(readMeter);
        }
        /** From a flight that stands still since nobody was heard: the same sheet, over it. The mic is closed again as it shuts, and opened as they fly on. */
        async function pickMicHeld() {
            const mine = turn;
            const opened = await (opening = openFlightMic());
            if (left || mine !== turn || ui.held !== 'held') return;
            if (!opened) return; // flying on opens it again, and says what's wrong there
            Object.assign(ui, { micFailed: false, micHeld: true });
            focusOn('[data-kite-mic-pick][aria-checked=true]', '[data-kite-mic-done]');
            cancelAnimationFrame(meter);
            readMeter();
        }
        async function pickMic() {
            if (ui.held === 'held') return pickMicHeld();
            if (!['ready', 'done', 'refused', 'tone'].includes(ui.phase)) return;
            cancelAnimationFrame(raf);
            silence();
            micFrom = ['done', 'tone'].includes(ui.phase) ? ui.phase : 'ready';
            ui.phase = 'starting';
            lineOf = null;
            choosing = true; // no picture is waited for
            const opened = await (opening = openFlightMic());
            choosing = false;
            if (ui.phase !== 'starting') return; // left meanwhile
            if (!opened) {
                return refuse();
            }
            ui.micFailed = false;
            ui.phase = 'mic';
            focusOn('[data-kite-mic-pick][aria-checked=true]', '[data-kite-mic-done]');
            readMeter();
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
            if (ui.held === 'held') {
                ui.micHeld = false;
                inTurn(() => restMic(() => !left && ui.held === 'held' && !ui.micHeld));
                return focusOn('[data-flight-held]');
            }
            if (micFrom === 'tone' && engine.mic) firstNote(); // on with the hum, into the new one
            else ui.phase = micFrom === 'tone' ? 'ready' : micFrom;
            focusOn('[data-kite-mic-change]', '[data-kite-tone]', '[data-kite-start-button]', '[data-kite-back]');
        }

        /** Asked by the start itself, with their last answer marked: it's one tap when it's still so. */
        function askListening() {
            ui.phase = 'route';
            focusOn(`[data-kite-route-choice=${kindUntold() ? 'wired' : heardOn() === 'speakers' ? 'speakers' : 'headphones'}]`);
        }
        /** Headphones or a speaker (Sing's own choice, kept): then the flight starts, when it was the start that asked. Changed from the start card, it counts from the next flight. */
        function chooseListening(route) {
            const changing = ui.listening;
            sayListening(route);
            if (ui.phase === 'route') ui.told = true;
            if (ui.phase === 'flying') inTurn(hearOtherwise);
            leaveRoute();
            if (!changing) play();
        }
        /** Opened by a tap on what they listen on, at the start (Hillel, 2026-12-23: "I selected speakers ... and don't see where to change it"). */
        function changeListening() {
            if (ui.held === 'held') {
                ui.listening = true;
                return;
            }
            if (!['ready', 'refused'].includes(ui.phase)) return;
            ui.listening = true;
            askListening();
        }
        /** Not yet, or done: back to the start. */
        function leaveRoute() {
            const changing = ui.listening;
            if (ui.phase === 'flying') return void (ui.listening = false); // the sheet of a flight that stands still again
            Object.assign(ui, { listening: false, phase: 'ready' });
            focusOn(...(changing ? ['[data-kite-listen-change]'] : []), '[data-kite-start-button]');
            quietMic().catch((error) => console.warn('The mic did not close', error)); // it may have been open already; not when the flight goes on
        }

        /**
         * Back stays in the game until its start (Hillel, 2026-12-23: "I end up on the app screen, which is a bit confusing"): from anywhere past the start it leads there, the
         * same song chosen, and only from there out of the game. The browser's own Back and a phone's swipe do the same, by one step of its
         * history for all there is past the start: made once, and never seen again when the start was come to another way (`popped`).
         */
        /** The song's name, as large as it goes: a long one a little smaller, a phone on its side by its height. */
        const nameLook = () => {
            const long = Math.max(0.72, Math.min(1, 34 / Math.max(1, ui.title?.length ?? 1)));
            const line = innerHeight < 400 && ui.title?.length <= 34 ? `, (54vw - 40px) / ${(0.54 * ui.title.length).toFixed(2)}` : ''; // where there's little height, one line of it
            return { ...START.game, color: INK, fontWeight: 800, fontSize: ui.tiny ? (aside() ? 'min(1.75rem, 3.8vw)' : `min(1.75rem, 3.8vw, max(0.9375rem, (100vw - 330px) / ${(0.46 * (ui.title?.length ?? 1)).toFixed(2)}))`) : aside() ? `calc(${long} * min(2.25rem, 9.5vh, 4.6vw${line}))` : ui.low ? 'min(2.25rem, 9.5vh, 4.6vw)' : `clamp(1.625rem, ${(9.6 * Math.max(long, 0.86)).toFixed(2)}vw, ${(4.125 * long).toFixed(3)}rem)`, lineHeight: 1.05, letterSpacing: '-0.0076em', textWrap: 'balance', overflowWrap: 'anywhere' };
        };
        const startLook = () => ({ gap: '2px', width: '100%', maxWidth: '400px', minHeight: ui.tiny ? '46px' : ui.low ? '52px' : ui.short ? '66px' : '82px', padding: ui.low ? '4px 24px' : '8px 24px', borderRadius: '41px', boxShadow: '0 4px 12px rgba(58, 43, 40, 0.35)', opacity: ui.phase === 'starting' ? 0.85 : 1 });
        /**
         * What the song is to fly, for the start: its rings and its length, counted as the game does, and their own best of them when there is one. Over a flight
         * it says none: the start asks there which way they'll sing, each with rings of its own or none, and the best kept is another part's.
         */
        const facts = ref({});
        function knowFacts() {
            facts.value = friend ? {} : factsOf(course, record.best[`${song.id}${harmonyFlown() ? `/${harmonyFlown()}` : ''}`]);
        }
        /** `{ said, best }` of a course: "24 rings · 0:36", and the most of them caught. */
        function factsOf(flying, best) {
            return factsSaid({ rings: flying.free ? 0 : flying.notes.length, seconds: (flying.whole ?? flying.beats) * flying.secondsPerBeat }, best);
        }
        function factsSaid({ rings, seconds }, best) {
            return {
                said: rings ? t('kite.fact.both', { rings: t('kite.fact.rings', { count: rings }), length: formatTime(seconds) }) : null,
                best: best?.stars > 0 && best.stars <= rings && (best.of ?? rings) === rings ? { stars: best.stars, rings } : null, // one from when the song had more rings isn't said, nor of a round's other length
            };
        }
        /** They haven't finished a flight yet, or have deleted every one: the start says only what a first one needs. */
        const newHere = () => record.finished <= record.deleted;
        /** How it's flown, in a line by the button: on a first visit on every screen, then where there's room. */
        const sayHow = () => !toSay() && (newHere() || (!ui.low && !ui.short));
        /** The browser keeps the mic from us: nothing on the start helps but how to allow it. */
        const stuck = () => ui.phase === 'refused' && ui.blocked;
        /** One button starts it: with two ways to sing (a friend's part, over their own last flight) it's theirs to say which. */
        const oneWay = () => !ui.friend?.parts && !ui.friend?.own;
        /** To sign in from the start, and back to this song. */
        const signInHref = () => `/signin?next=${encodeURIComponent(flightPath(song.id, harmonyFlown()))}`;
        /** Something to say on the start: a friend's ways, or what just happened. */
        const toSay = () => !!(ui.friend || ui.locked || ui.gone || ui.paused || ui.kept || ui.deleted || ui.stumbled || ui.elsewhere || ['refused', 'noDrawing'].includes(ui.phase));

        /** On a phone's side the words and the button stand together down the right, and the picture is free at the left; not with a card of ways or news, or an app's own browser's way out over the button, which take the room. */
        const aside = () => ui.low && !toSay() && !appBrowser();
        const ASIDE = { left: 'auto', right: 'max(6px, env(safe-area-inset-right))', width: 'min(54vw, 30rem)', paddingInline: '8px' };

        // Where the start's words stand, for the picture to leave its paper bare there and set its ring (kite-watercolor.js, wordsHere). Until it can, a soft patch of paper of the page's own.
        const titleAt = ref(null);
        const headAt = ref(null);
        const startAt = ref(null);
        const starts = () => ['loading', 'ready', 'starting', 'refused', 'route', 'mic'].includes(ui.phase);
        const bareUnder = computed(() => (ui.bare && ui.drawn ? {} : { background: 'radial-gradient(closest-side, rgba(252, 248, 238, 0.9) 45%, rgba(252, 248, 238, 0.72) 70%, transparent)' })); // i18n-ignore: a style
        function wordsOn(picture = scene) {
            if (!picture?.wordsHere || !starts()) return false;
            const box = (el, out) => {
                const r = el?.getBoundingClientRect();
                const on = r?.width ? new DOMMatrixReadOnly(getComputedStyle(el.closest('[data-kite-intro]')).transform).f : 0; // where it comes to rest, not where it is on its way in
                return r?.width ? { left: r.left - out, right: r.right + out, top: r.top - on - out * 0.6, bottom: r.bottom - on + out * 0.6 } : null;
            };
            const title = box(titleAt.value, ui.short ? 16 : 34);
            if (!title) return false;
            const button = !toSay() && box(startAt.value, 0);
            ui.bare = picture.wordsHere(true, { title, foot: null, ring: !toSay(), clear: button ? { title: box(headAt.value, 0), button, beside: aside() } : null });
            return ui.bare;
        }
        /** Said again as they come, change or move; the picture is drawn once more with them, unless it's being laid just now and draws itself. */
        const placed = new ResizeObserver(() => {
            if (wordsOn() && scene && !laying) scene.render();
        });
        watch([titleAt, headAt, startAt], (now, before) => {
            before.forEach((el) => el && placed.unobserve(el));
            now.forEach((el) => el && placed.observe(el));
        }, { flush: 'post' });
        let laying = false;
        const inside = computed(() => picker.open || !['loading', 'ready', 'refused', 'noDrawing'].includes(ui.phase));
        watch(inside, (on) => {
            if (on && !left && !history.state?.inFlight) history.pushState({ ...history.state, inFlight: true }, '');
        });
        let stepping = false; // our own way back, on its way
        let cameBack = 0;
        function back() {
            if (stepping || performance.now() - cameBack < 400) return; // a second tap of the same press never leaves the game
            if (!inside.value && !history.state?.inFlight) return goBack('/');
            stepping = true;
            if (history.state?.inFlight) return history.back(); // `popped` goes on from here
            stepping = false;
            toStart();
        }
        function popped() {
            const ours = stepping;
            stepping = false;
            if (left || page.name !== 'kite' || history.state?.inFlight) return;
            if (inside.value) toStart();
            else if (ours) goBack('/');
            else history.back(); // the start was here already: this step was only the one past it
        }
        /** The start again after a flight of their own, over it where it can be, as when the page opens: a voice they went back from is off first. */
        async function overLast() {
            await choose(song.id, async () => {
                const settled = settleLayers();
                leaveFriend();
                await settled;
                const stack = await toSingOver();
                if (!left && ui.phase === 'ready') redraw(stack);
            });
            if (left || ui.phase !== 'ready') return;
            focusOn('[data-kite-start-button]');
            quietMic().catch((error) => console.warn('The mic did not close', error));
        }
        /** To the start from wherever they are: a flight in the air ends as one cut short does, what was sung kept, and the mic and the sound stop. */
        function toStart() {
            const was = ui.phase;
            led = false;
            cameBack = performance.now();
            cancelAnimationFrame(meter);
            Object.assign(picker, { open: false, failed: false });
            Object.assign(ui, { sharing: null, listening: false });
            const begins = was === 'starting' && !!lineOf;
            if (course.only && (begins || ['flying', 'settling'].includes(was))) {
                history.pushState({ ...history.state, inFlight: true }, ''); // the next step back is from the end card
                return begins ? lineOff() : leaveLine();
            }
            if (['flying', 'tone', 'settling'].includes(was)) {
                endEarly();
                if (!making && scene) {
                    for (let i = 0; i < 90; i++) scene.rest(1 / 30, {}); // down on its grass again
                    wordsOn();
                    scene.render();
                }
            } else if (['done', 'watching'].includes(was)) {
                stopAll();
                flights += 1; // a score still being worked out is that flight's, not this card's
                flown = null;
                endedAt = null;
                spent = true;
                Object.assign(ui, { phase: 'ready', watch: null, boost: null, count: null, note: null, removing: null, asking: null, take: null, canWatch: false, shared: false, linked: false, choir: false, result: null, line: null, kept: false, deleted: false });
                if (!friend || friend.own) return void overLast();
                onTheGrass();
                repaint();
            } else ui.phase = 'ready';
            if (!friend) history.replaceState(history.state, '', flightPath(song.id, harmonyFlown(), location.search));
            focusOn('[data-kite-start-button]');
            quietMic().catch((error) => console.warn('The mic did not close', error));
        }
        /** The mic closed once what was sung is kept, or what was opening has opened; unless they've started again by then. */
        async function quietMic() {
            await Promise.allSettled([opening, setting, keeping]);
            if (!left && !inside.value) closeMic();
        }

        /**
         * The note is found (or the wait is over): the song's project opens on its part in that key (its own key once it has a
         * take), and the take starts from the song's start with a bar's count-in.
         */
        let between = null; // since their note was found (flight-found.js)
        /** The count waits until they've stopped singing, and never longer than flight-found.js says, whatever the page's own frames do. */
        async function theyStop(stopped) {
            const by = performance.now() + 9000;
            while (!stopped() && !mayCount(between) && performance.now() < by) await wait(30); // for the singer: the count itself is on the audio clock
        }
        const liftoff = (sung) => setOff(async (stopped) => {
                between = foundNote({ first: !record.finished });
                ui.found = { note: sung !== null, on: false, starts: null };
                const asked = sung === null ? keyFromRange(template, range(), song.part) : keyFromNote(template, sung, { range: range(), part: song.part });
                const guide = tuneUnder();
                // To have the tune in a real voice under them, the nearest key one sang it in. With no tune under them (a speaker, or a good singer's closed rings), to have one sing with them afterward: that key or the one beside it.
                const near = guide ? voices.map(({ transpose }) => transpose) : beyond;
                const wanted = nearestKey(asked, near, { part: template.parts.find((part) => part.key === song.part).range, range: range() ?? (sung === null ? null : reachFrom(sung)), most: guide ? MOVES : NEIGHBOR });
                const opened = await openFlight(wholeOf(template), song.part, wanted, voices);
                if (stopped()) return;
                if (!opened.slot) throw new Error(`no ${song.part} part to fly`);
                // A project's key stays; their note sets the octave.
                const octave = sung === null || opened.shift === wanted ? octaveFor(wanted, opened.shift) : octaveFrom(template, sung, opened.shift, { range: range(), part: song.part });
                Object.assign(course, newCourse(opened.shift, octave)); // heights are relative to the course: the world doesn't move, only the staff's lines do
                if (sung !== null) ui.found.starts = startsAway(course, octave, sung);
                state = flight(course, { octave });
                ear = flightLine(course);
                flown = { course, octave, line: ear.line, country, part: song.part, rings: '', forks: '', speaker: !!speaker, led: led && !speaker, slot: null, take: null };
                ui.forks = course.forks.length;
                ui.project = opened.project.id;
                const music = speaker ? null : await musicUnder(template, flown);
                if (stopped()) return;
                const under = music && soundtrack(engine.ctx, [music]); // made ready first: it starts with the count
                const how = { speaker, guide, chords: !music, firstNote: true, octave: -octave };
                readyFlight(opened.slot, how).catch((error) => console.info('Not made ready ahead: the flight\'s start does it', error)); // while they still hold their note
                await theyStop(stopped);
                if (stopped()) return;
                waits = waitsFor();
                await takeOff(opened.slot, { ...how, speaker, cuts: waits?.cuts });
                if (under && !stopped()) keepCompany(under, [music]);
                if (speaker) tuneUp(template, flown);
                flown.voice = voiceHeard(opened.slot);
        });
        /** The part's card: off with it. A tap, so the mic and the sound are asked for again first (a phone may have let them go meanwhile). */
        async function startPart() {
            if (ui.phase !== 'part' || ui.joining) return;
            ui.joining = true;
            const since = absences;
            try {
                const opened = await (opening = openFlightMic());
                if (left || ui.phase !== 'part') return;
                if (!opened) refuse();
                else if (await mayBegin(since)) await liftoffTogether();
            } finally {
                ui.joining = false;
            }
        }
        /** Or with no rings after all. */
        function flyFreely() {
            if (ui.joining) return;
            ui.phase = 'ready';
            play('free');
        }
        /**
         * With a friend's flight the key and tempo are set, so it starts with the count-in, and a part's first note under it. On headphones their
         * voice is heard, begun on the take's own clock; on a speaker it would be sung back into the mic, so it's their plane and the words that lead.
         */
        const liftoffTogether = () => setOff(async (stopped) => {
            last = performance.now();
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame);
            const part = course.free ? null : mine;
            const heard = await friend.voices(engine.ctx);
            const project = friend.own ? await openOwn(friend.project) : await openFlightWith(wholeOf(template), { partKey: part?.part ?? friend.part, shift: course.shift });
            if (stopped()) return;
            // Sung again, one of their own goes where it was: freely too, in the part it made.
            const slot = part ? await slotFor(part.part) : session.parts.find((one) => one.id === friend.free) ?? null;
            if (stopped()) return;
            if (part && !slot) throw new Error(`no ${part.part} part to fly`);
            const octave = part ? -part.octave : 0;
            const lifts = part?.lifts;
            const before = friend.own ? beforeIn(slot, overOf(friend.stack)) : null;
            state = fresh({ octave });
            beside = friend.setOut(lifts);
            ear = flightLine(course);
            flown = { course, octave, line: ear.line, country, part: part?.part ?? null, rings: '', forks: '', friend, lifts, before, speaker: !!speaker, slot: null, take: null };
            Object.assign(ui, { forks: 0, project: project.id });
            waits = waitsFor();
            if (part) offerVoices(part.part, part.voices);
            await takeOff(slot, { speaker, guide: tuneUnder(), chords: false, firstNote: !!part, octave: -octave, cuts: waits?.cuts });
            flown.voice = voiceHeard(slot);
            if (speaker || stopped()) return;
            keepCompany(soundtrack(engine.ctx, heard, { fades: fadesFrom(course) }), heard);
        });
        /** What they sing with, `voices`, begun on the take's own clock: a friend's flight, their own earlier ones, or the music. */
        function keepCompany(sound, voices) {
            const zero = songStart();
            const from = Math.max(Math.min(...voices.map(({ at }) => at ?? 0)), engine.ctx.currentTime + SOON - zero);
            Object.assign(aloft, { voices, ctx: engine.ctx });
            company = sound;
            company.play(from, zero + from);
        }
        /** The take begun by `begin(stopped)`, and the plane with it; `stopped()` when the page was hidden, or left, meanwhile. */
        const setOff = (begin) => (setting = setsOff(begin));
        async function setsOff(begin) {
            waits = null;
            ui.found = null; // only a note just hummed is said to be found
            Object.assign(ui, { phase: 'settling', held: null });
            scene?.wordsGo();
            birds.hush();
            try {
                await begin(() => left || ui.phase !== 'settling');
                // The sound is on its way. What's left has turns of the page of its own, so none of it is in the flight's first frame.
                await aTurn();
                if (!left && ui.phase === 'settling') bells = newBells();
                await aTurn();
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
                birds.plan(course, birdsHere());
                ui.phase = 'flying';
                touched = performance.now();
                if (course.only) return; // a line for practice is no flight of its own: nothing of it is kept
                record.skies = flownNow(record.skies, course, country);
                keep(record);
            } catch (error) {
                console.error('The flight could not start', error);
                if (left) return;
                ui.error = String(error?.message ?? error);
                stopAll();
                Object.assign(ui, { phase: 'ready', stumbled: true });
            }
        }

        // ---- Stopped and gone on with while it's sung (flight-pause.js)

        const MUTED_FOR = 1200; // ms
        const COUNTED = 0.3; // seconds before the first note that the count and the starting note are over by, on any speaker
        const IN_HAND = 400; // ms: the tap that began it, or a second one meant as the first, stops nothing
        /** The flight in the air as it set off, all it takes to go on with it: { slot, options, octave }, `line` where it goes on from (null: the start), `voices` what's sung with, on `ctx`, `kept` what's on the device of it already, `heard` whether anybody has been in it. */
        let aloft = null;
        let touched = 0; // when it was last begun, stopped or gone on with
        let turn = 0; // which stop or going on is the newest
        let shownBeat = 0; // where in the song the picture is
        let returning = null; // the way back: { seconds, at, since, there() }
        let broughtTo = null; // the beat it was brought back to, for the first frame as it goes on
        let ahead = 0; // the beats the picture is still ahead of the song by then, soon none
        let stood = null; // the picture it stands still in
        let work = Promise.resolve(); // the recording's stops and starts, one after another
        const inTurn = (job) => (work = work.then(job).catch((error) => console.error('The flight could not be stopped or gone on with', error)));

        function takeOff(slot, options) {
            aloft = { slot, options, octave: state.octave, line: null, kept: null, unheard: course.free || course.only ? null : linesUnheard(course), asked: false, inVain: false, again: false, heard: false, silence: null, over: false };
            broughtTo = null;
            ahead = 0;
            return startFlight(slot, options);
        }
        /** A tap on the picture, or the space bar: it stops, or goes on. */
        function tapped() {
            if (ui.phase !== 'flying' || performance.now() - touched < IN_HAND) return;
            if (ui.held === 'held') goOnFlying().catch((error) => {
                console.error('The flight could not go on', error);
                if (!left && ui.held === 'back') endEarly(); // the start card and what was sung, never a picture that stands still for good
            });
            else if (!ui.held) holdFlying();
        }
        /** From the song's first note again, all that was sung of it let go: the way back there, and its count. */
        function flyOver() {
            if (ui.held !== 'held') return;
            Object.assign(aloft, { line: null, inVain: false, again: false, over: true });
            tapped();
        }
        /** What they listen on, changed while it stands still: it goes on so from there, with what can be heard that way. */
        async function hearOtherwise() {
            const loud = !!onSpeaker();
            if (left || ui.held !== 'held' || loud === !!speaker) return;
            const flight = aloft;
            speaker = flown.speaker = loud;
            company?.stop();
            company = null;
            const voices = loud ? [] : friend ? await friend.voices(engine.ctx) : [await musicUnder(template, flown)].filter(Boolean);
            if (left || flight !== aloft) return;
            Object.assign(aloft.options, { speaker: loud, ...(friend ? {} : { chords: !loud && !voices.length }), guide: tuneUnder() });
            Object.assign(aloft, { voices, ctx: engine.ctx });
            if (voices.length) company = soundtrack(engine.ctx, voices, { fades: fadesFrom(course) });
            waits = waitsFor(aloft.line);
            aloft.silence = null;
        }
        /** How far the song has come, for the bar and the sheet: `{ name, at, of, passed, caught, done }`. Sung freely there's no ring to count. */
        const far = () => {
            const rings = course.free ? [] : [...ui.rings].slice(...(course.only ?? [])); // one line for practice: its own
            const of = rings.length;
            const passed = rings.filter((state) => state !== 'a').length;
            const go = ui.go && !ui.go.told && (ui.go.more ? t('kite.line.more', { count: ui.go.more }) : t('kite.line.go', ui.go)); // till the line begins
            const caught = rings.filter((state) => state !== 'a' && state !== 'm').length;
            return { name: (course.only && ui.result?.line?.words) || ui.title, said: go || null, passed, caught, at: of ? Math.min(of, passed + 1) : null, of, done: of ? passed / of : ui.done };
        };
        function spaced(event) {
            if (event.code !== 'Space' || event.repeat || ui.phase !== 'flying' || event.target.closest?.('button, a, input, select, textarea, [role=dialog]')) return;
            event.preventDefault();
            tapped();
        }
        /**
         * It all stands still: the sound, the wind, the picture and the words. `away`: the page out of sight, a call, the mic taken. It may never be come
         * back to, so what was sung is kept on the device at once, as an interrupted take is. `quietLine`: the beat a line in which nobody was heard began on:
         * the card says so, and going on begins that line again (flight-unheard.js). `waited`: the beat the song has stood still at for them in vain. `noSound`: a call or another app
         * has the mic, and that's said.
         */
        function holdFlying({ away = false, quietLine = null, noSound = false, waited = waits?.waiting ? waits.at / course.secondsPerBeat : null } = {}) {
            if (ui.held !== 'held') {
                turn += 1;
                if (!aloft.line || (waited ?? shownBeat) >= aloft.line.sings - 0.01) aloft.line = lineAt(course, quietLine ?? shownBeat, { state, waited });
                company?.pause();
                silence();
                windTo(null);
                stood = scene;
                touched = performance.now();
                Object.assign(ui, { held: 'held', quietLine: quietLine !== null, noSound, micHeld: false });
                inTurn(holdFlight);
                inTurn(() => restMic(() => !left && ui.held === 'held'));
            }
            if (away && !aloft.kept && !course.only) inTurn(keepSoFar);
        }
        /** What one sung freely is called in the song: with a friend's, or over their own. */
        const freeName = (met = friend) => (met?.own ? t('kite.layers.part', { n: met.stack.length + 1 }) : t('kite.with.part'));
        async function keepSoFar() {
            if (aloft.kept) return;
            const flight = aloft;
            const kept = await endFlight({ interrupted: true, held: true, unheard: nobody() });
            if (!['slot', 'new'].includes(kept?.kind)) return;
            Object.assign(flight, { kept: kept.kind, slot: kept.part });
            if (course.free) keepFree(kept.part, freeName());
            else scoreFlight(kept.part).catch((error) => console.warn('What was sung so far was not scored', error));
        }
        /** The flight as it stood where it goes on from, every ring it had caught still caught, and the way back there. */
        function goBackToLine() {
            const { line, octave } = aloft;
            const seconds = (beat) => beat * course.secondsPerBeat;
            const to = (line?.beat ?? startOf(course)) - course.countIn;
            state = fresh({ octave });
            ahead = 0;
            if (beside) beside = friend.setOut(flown.lifts);
            spoken = null;
            if (line) {
                const { at, to } = listensFrom(ear, line, course.secondsPerBeat);
                steps = pacer(at);
                aloft.to = to;
                heardAgain(state, ear.line, heed);
                Object.assign(state, { heard: null, boost: null, glow: false, from: line.sings });
                beside?.until(seconds(to));
            } else {
                steps = pacer();
                ear = flightLine(course);
                if (!course.only) flown.line = ear.line;
            }
            scene?.back(state);
            ui.note = null;
            return new Promise((there) => (returning = { ...wayBack(shownBeat, to, still()), since: performance.now(), there }));
        }
        /** On from the start of the line that was being sung, its count first: nobody can come in in the middle of a word. */
        async function goOnFlying() {
            const mine = ++turn;
            const stopped = () => left || mine !== turn || ui.phase !== 'flying';
            touched = performance.now();
            opening = openFlightMic(); // first, inside the tap
            ui.held = 'back';
            const back = goBackToLine();
            const [opened] = await Promise.all([opening, back, work]);
            if (stopped()) return;
            if (!opened) {
                if (micTaken()) return holdFlying({ away: true, noSound: true }); // still on the call: it stands here till it's over
                endEarly();
                return ui.phase === 'done' ? null : refuse(); // a line's flight is still there
            }
            await inTurn(async () => {
                if (stopped()) return;
                try {
                    if (waits) waits = waitsFor(aloft.line, !aloft.inVain || aloft.heard); // it has waited for nothing yet on this recording's clock. A singer who goes on means to sing: waited for there once more
                    // From the song's start again, but not because they asked for it: what was sung is kept, should nobody sing now.
                    // A line flown by itself begins at the line, each time round and after a pause: from the song's start they'd wait for all that comes before it.
                    const start = aloft.heard && !aloft.over && !course.only ? { beat: 0, sings: course.notes[0].beat } : null;
                    const from = aloft.line ?? start;
                    Object.assign(aloft, { again: aloft.inVain && aloft.heard, inVain: false, silence: null, over: false });
                    const key = from ? keyAt(state.moves, from.sings) : 0; // the note to begin on is in the key the song came to (flight-key.js)
                    await startFlight(aloft.slot, { ...aloft.options, octave: aloft.options.octave + key, goesOn: from && inSeconds(course, from), cuts: waits?.cuts });
                } catch (error) {
                    console.error('The flight could not go on', error);
                    if (!stopped()) endEarly();
                    return;
                }
                if (stopped()) return; // stopped again meanwhile, and that's next in turn
                aloft.kept = null;
                if (company) {
                    if (aloft.ctx !== engine.ctx) company = soundtrack(engine.ctx, aloft.voices, { fades: fadesFrom(course) }); // the mic came back at another rate
                    keepCompany(company, aloft.voices);
                }
                start = engine.ctx.currentTime - flightPosition();
                lineNow = -1;
                broughtTo = returning.at(Infinity);
                touched = performance.now();
                ui.held = null;
            });
        }
        let mutedSince = null;
        /** The mic silent without a word, as a call takes it: for longer than a phone needs to change where its sound goes, the flight stands still. */
        function hushed(time) {
            mutedSince = micMuted() ? mutedSince ?? time : null;
            if (mutedSince === null || time - mutedSince < MUTED_FOR) return false;
            mutedSince = null;
            holdFlying({ away: true, noSound: true });
            return true;
        }
        /** A frame of one that's stopped, drawn once in a picture that's new (the phone took the last one), or on its way back. */
        function heldFrame(time, dt) {
            if (ui.held === 'held') {
                if (scene === stood) return;
                stood = scene;
                drawAt(shownBeat, 0, time);
            } else {
                const since = (time - returning.since) / 1000;
                drawAt(returning.at(since), dt, time);
                if (since >= returning.seconds) returning.there();
            }
            scene?.render();
        }

        /** One of the rules' steps: `midi` sung (null for nothing) at `at` seconds in the song. */
        const heed = (at, midi) => (course.free ? soar(state, course, { seconds: at, midi, dt: STEP, theirs: friend.sungBy }) : step(state, course, { beat: at / course.secondsPerBeat, midi, dt: STEP }));

        function frame(time) {
            raf = requestAnimationFrame(frame);
            let stilled = false;
            const gap = (time - last) / 1000;
            const dt = Math.min(0.1, gap);
            last = time;
            const dark = !!scene?.lost(); // the page is told of it only after this frame
            if (dark && ui.drawn) {
                standsIn();
                ui.drawn = false;
            }
            if (timing && ui.phase === 'flying') clock(gap);
            if (ui.phase === 'tone') {
                hearing.listen();
                const now = engine.ctx.currentTime;
                for (const at of steps.due(now)) {
                    const heard = hearing.reading(now - at);
                    voiced = !!heard?.midi;
                    const was = toneState.held;
                    toneState = hear(toneState, { hz: heard?.hz ?? 0, loudness: heard?.loudness ?? -100 }, STEP);
                    if (heard?.hz && toneState.held > 0.3) hummed = heard.loudness;
                    toneSpan = spanOf(toneSpan, { was, held: toneState.held, dt: STEP });
                }
                birds.waiting(voiced);
                const held = Math.min(1, toneState.held / NOTE_SECONDS);
                ui.tone = Math.floor(held * 6) / 6; // a letter of the hum at a time: the page isn't made again for every frame
                const waited = (time - toneSince) / 1000;
                ui.tip = tip(toneState, { needs: NOTE_SECONDS, waited, after: HUM_AFTER });
                if (ui.tip === 'close') ui.unheard = true;
                scene?.rest(dt, { progress: held, voiced });
                words.value?.ready(course, scene); // painted while they hum, so nothing's left to make in the song
                const found = (sung) => {
                    hearing.hums(hummed);
                    (friend ? offerPart : liftoff)(sung);
                };
                if (isHum(toneState, { needs: NOTE_SECONDS, span: toneSpan })) found(toneState.note);
                else if (startAnyway(toneState, waited)) found(null);
                scene?.render();
                return;
            }
            if (ui.phase === 'settling') {
                if (ui.found) {
                    hearing.listen();
                    const now = engine.ctx.currentTime;
                    for (const at of steps.due(now)) waitOn(between, { voiced: !!hearing.reading(now - at)?.midi, dt: STEP });
                    ui.found.on = singsOn(between);
                }
                if (course.only) scene?.update(state, course.starts - course.countIn, dt, []); // in the air before its line
                else scene?.rest(dt, { progress: 1, voiced: true });
                if (engine.ctx && valley?.ctx !== engine.ctx && !engine.playing) valley = bellsFor(engine.ctx); // once the take has begun they're the flight's (newBells)
                valley?.more();
                words.value?.ready(course, scene);
                scene?.render();
                return;
            }
            if (ui.phase === 'flying' && (ui.held || hushed(time))) return heldFrame(time, dt);
            if (ui.phase === 'flying') {
                const position = flightPosition();
                const now = sungPosition();
                if (position === null || now === null) {
                    scene?.render();
                    return;
                }
                // Beat 0 on the engine's clock, for the flows' fake singer (data-kite-start).
                if (!start) start = engine.ctx.currentTime - position;
                const heardAt = waits ? waits.show(position) : position;
                const sounding = heardAt / course.secondsPerBeat; // what's heard now
                // Gone on with: the picture was brought to the count's first beat, and the sound begins a moment before it.
                if (broughtTo !== null) ahead = broughtTo - sounding;
                else ahead = Math.abs(ahead) < 0.001 ? 0 : ahead * Math.exp(-dt * 4);
                broughtTo = null;
                const beat = sounding + ahead;
                // The rules, a 60th of a second at a time with what was sung in each, however late this frame is (flight-ears.js).
                hearing.listen();
                let quietLine = null;
                const due = aloft.line && now < aloft.line.sings * course.secondsPerBeat ? [] : steps.due(now); // before the line gone on from, nothing is asked for
                for (const taken of due) {
                    const heard = hearing.reading(now - taken, !speaker || !!aloft.line || taken > course.notes[0].beat * course.secondsPerBeat - COUNTED); // the count out of the speaker isn't them
                    const said = spoken?.of === state && taken >= spoken.from && taken < spoken.till ? null : (heard?.midi ?? null);
                    if (!waits && !aloft.asked && !aloft.heard) quietLine ??= aloft.unheard?.hear(taken / course.secondsPerBeat, said !== null) ?? null;
                    for (const one of waits ? waits.hear(taken, said, heard?.loudness ?? null) : [{ at: taken, midi: said }]) {
                        if (aloft.line && one.at < aloft.to + STEP / 2) continue; // the start of a note sung again: they've heard that
                        const midi = ear.hear(one.at, one.midi);
                        state.wave.level = heard?.loudness ?? null;
                        heed(one.at, midi);
                    }
                }
                if (state.rings) aloft.heard ||= wasHeard(state);
                // A wait with not a sound in it is a pause, never a stop and then another: one that says so where nobody has been heard yet, once, and an ordinary one for a singer who has stopped.
                const silence = waits?.unheard ?? null;
                if (silence !== null && silence !== aloft.silence) {
                    aloft.silence = silence;
                    quietLine = silence / course.secondsPerBeat;
                }
                if (waits?.waiting) Object.assign(state, { heard: null, glow: false, boost: null, hint: null }); // the wind only
                beside?.until(heardAt + LEAD);
                lineBegins(beat);
                birds.flying(position, state.heard !== null);
                inFlight(beat, dt, time);
                if (state.done) land();
                else if (quietLine !== null) {
                    const how = whenSilent({ heard: aloft.heard, asked: aloft.asked, waited: !!waits, again: aloft.again && Math.abs(quietLine - aloft.line.sings) < 0.01 });
                    if (how) aloft.inVain = !!waits; // nobody heard yet: that line isn't waited for again, and they come in with its count, or only listen
                    if (how === 'unheard') {
                        aloft.asked = true;
                        holdFlying({ quietLine });
                    } else if (how) holdFlying({ away: true, waited: quietLine }); // they may not come back: what was sung is kept at once
                }
            } else if (ui.phase === 'watching') {
                if (!film) return;
                const position = film.sound.position();
                if (position < -RUN_UP && scene) { // off the grass as it was sung, never in one frame
                    birds.watching(position);
                    scene.rest(dt, { voiced: true });
                    words.value?.ready(course, scene);
                    return scene.render();
                }
                film.flight.until(position + LEAD);
                beside?.until(position + LEAD);
                birds.watching(position);
                inFlight(position / course.secondsPerBeat, dt, time);
                if (state.done) watched();
            } else {
                scene?.update(state, course.ends ?? course.beats + 1, dt, beside?.seen() ?? []);
                stilled = ui.phase === 'done';
                hush?.more(scene ? undefined : Infinity); // with the picture gone no other frame is coming
                const past = endedAt === null ? 0 : (time - endedAt) / 1000 - PULL_BACK_SECONDS - (scene?.waits ?? 0); // seconds it has been long enough
                if (!scene || past > (scene.rested() ? 0 : FLIES_ON)) {
                    cancelAnimationFrame(raf);
                    fileStill();
                }
            }
            scene?.render();
            if (dark) return;
            if (stilled) {
                takeStill();
                keepNight();
            } else if (ui.phase === 'flying') stillAtRing(time);
        }

        /** As a line begins, the tune under it is as loud as the rings are open (flight-guide.js). */
        let lineNow = -1;
        let told = null; // each line's rings, for a screen reader in the rests (flight-said.js)
        const lean = leaning(); // and on a speaker the way to its notes, which over them the mic would hear
        let spoken = null; // while that's said the flight (`of`, its state) doesn't listen, `from` and `till` in the take's seconds: until the next note, or where the song waits for them, and would take the word for them, as long as it lasts
        let movesTold = 0;
        function tellRings(beat) {
            if (state.moves.length !== movesTold) lean.clear(); // the way to the notes was to where they were
            movesTold = state.moves.length;
            if (told?.course !== course) told = { course, ...linesTold(course) };
            const some = told.tell(beat, ui.rings, { lean: speaker ? lean : null, voiced: state.heard !== null || !!state.follows?.decides(beat) }); // the song on its way to them says it instead (flight-key.js)
            if (some !== undefined) ui.said = some && (some.way ? t(WAY_WORDS[some.way]) : t('kite.air.rings', some));
            else if (ui.said && beat >= startOf(course) && beat < startOf(course) + 1) ui.said = null; // when to sing, said before the first word
            if (!some?.way) return;
            const from = sungPosition() ?? 0;
            spoken = { of: state, from, till: waits ? from + WORD_SECONDS : some.until * course.secondsPerBeat - 0.1 };
        }
        function lineBegins(beat) {
            if (wholeOf(template) !== template && beat > course.notes.at(-1).beat + course.notes.at(-1).length - 0.5) return followTune(0); // the tune under them would begin again
            const line = course.phrases.findLastIndex(([from]) => beat >= from);
            if (line === lineNow || course.only) return;
            lineNow = line;
            followTune(led ? LED : guideFor(state.open, !!friend));
        }
        /** What the rules said this frame, heard and drawn: a flight being sung and one being watched alike. */
        function inFlight(beat, dt, time) {
            for (const event of state.events) {
                if (isNews(event) || event.type === 'harmony') {
                    chime(beat);
                    if (ui.phase === 'flying') ringCaught(beat, time);
                } else if (event.type === 'right') chimeAgain(beat);
                else if (event.type === 'near') whoosh();
            }
            windTo(state.boost);
            drawAt(beat, dt, time);
            state.events.length = 0;
            bells?.more();
            if (course.free && ui.phase === 'flying') nameIt(beat);
        }
        /** The page and the picture, at that beat. */
        function drawAt(beat, dt, time) {
            shownBeat = beat;
            show(beat, time);
            scene?.update(state, Math.min(beat, lastBeat(course, state)), dt, beside?.seen() ?? []);
            height.value?.draw({ course, state, scene, position: beat, aloud: !speaker });
            if (speaker && ui.phase === 'flying') lean.hear(height.value?.way ?? null, dt);
        }
        /** The note being sung, by name with no octave, at the right edge, on the staff, and as high as the plane. */
        function nameIt(beat) {
            const sung = state.heard === null ? null : nameNote(state.heard).replace(/-?\d+$/, '');
            if (sung === null) ui.note = null;
            else ui.note = { name: sung, top: Math.round(Math.max(0.12, Math.min(0.8, scene?.project(Math.max(0, beat), state.y).y ?? 0.5)) * 100) };
        }
        /** The ending drawn, of the rings flown; sung freely with a friend, their rings, the line sung beside them and where the two met. */
        function starsOut(on = scene) {
            beside?.until(Infinity);
            return (course.free ? on?.finish(beside.state, { sung: { stars: state.sky.stars, line: drawnLine(state.sky) } }) : on?.finish(state)) ?? null;
        }

        /** The ending on a picture the song wasn't flown in: over the song's last place first. A new one stands at the first, and there's no land there by the end. */
        function endOn(made) {
            beside?.until(Infinity);
            made.join(state);
            made.update(state, lastBeat(course, state), 0, beside?.seen() ?? []);
            return starsOut(made);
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
            const waiting = waits && ui.phase === 'flying' && !ui.held;
            const sings = waiting ? waits.words(flightPosition() ?? 0) / course.secondsPerBeat : beat;
            const back = ui.held === 'back'; // on its way there nothing is counted
            // The last number leaves on its beat, though the picture waits for them there: the count is over, and it's theirs to begin.
            ui.count = ui.phase === 'flying' && !back && !(waiting && waits.waiting) ? countNow(course, waiting ? sings : beat - ahead, aloft.line?.beat) : null;
            // Never the count over a flight watched again; and on its way back to a line, that line's first word waits for them.
            const says = back ? (aloft.line?.beat ?? startOf(course)) - 0.001 : waiting ? sings : ui.phase === 'flying' ? beat - ahead : beat;
            words.value?.draw(course, says, { scene, line: ui.phase === 'flying' ? aloft.line : null, counts: ui.phase === 'flying' && !back });
            ui.through = [...state.rings, ...state.forks].filter(isCaught).length;
            ui.rings = state.rings.map((ring) => (isCaught(ring) ? 't' : ring.state[0])).join('');
            if (ui.phase === 'flying' && !ui.held && !course.free && !course.only) tellRings(beat);
            else if (ui.go && !ui.go.told && ui.phase === 'flying' && !ui.held && beat - ahead >= startOf(course)) {
                ui.go.told = true; // the bar goes back to its rings
                ui.said = null;
            }
            if (time - shownAt < 200) return;
            shownAt = time;
            if (course.free) ui.done = Math.round(100 * Math.max(0, Math.min(1, beat / course.beats))) / 100;
            ui.y = Math.round(state.y * 10) / 10;
        }

        /** The rings caught, against the best on this part (null: the tune), which it may now be: by the score, since how many are caught goes by how open they were. Never by how long a note was held: bests kept as `score`, when that counted, give way. */
        function scored(part) {
            const done = { ...result(state), heard: !!aloft?.heard, moved: state.moves.length > 0 };
            const key = `${song.id}${part ? `/${part}` : ''}`;
            const kept = record.best[key];
            const tuned = { who: account.me?.id ?? null, song: key, speaker: flown.speaker, tune: done.moved ? null : (done.tune ?? null) }; // like with like: in the key it was asked in
            bestWas = { key, had: kept ?? null };
            flown.tuned = tuned;
            const { best, newBest, better } = besideBest(done, kept); // its `last`, this flight's score, is for the next one's line of praise (praised)
            ui.newBest = newBest;
            const day = dayOf();
            if (!part && done.stars && kept?.day !== day && record.today?.day === day && todayEntry() && startingVersion(todayEntry()) === song.id) count('flight_today_flown');
            record.best = { ...record.best, [key]: onDay(best, kept, done.stars ? starsFor(done) : 0, day) };
            record.stars += done.stars;
            record.finished += 1;
            record.open = state.open;
            keep({ ...record });
            return { ...done, best, part, tuneWas: keepTune(tuned), better };
        }

        /** Nobody was heard by the rings so far: what's kept of it isn't a part sung yet, so no badge for it (stores/session.js, countTake). Sung freely, any voice was. */
        const nobody = () => !!course && !course.free && !course.only && !aloft?.heard && unheard(result(state));

        /** How it went, said warmly (flight-praise.js): the stars, one line that isn't the last one said, and what's told under it. */
        function praised(done) {
            const line = praiseFor(done, { last: record.said });
            record.said = line;
            keep({ ...record });
            return { won: starsFor(done), line, ...toldOf(done), unheard: unheard(done) };
        }

        /**
         * The end of a flight sung with a friend's: a part is scored as any flight of it is, and singing freely never is. As soon as the take is kept
         * both voices play, with both planes, no tap asked (that's what it was for), to their fireworks.
         */
        function landTogether() {
            const rings = !course.free;
            const done = rings ? scored(harmony(flown.part)) : { stars: state.sky.stars.length, rings: 0, part: null };
            if (rings) Object.assign(flown, { rings: ringLetters(state.rings), open: openOf(state, course) });
            Object.assign(ui, { result: { ...done, learn: null, together: true, waits: true, voice: flown.voice, praise: rings ? praised(done) : null, painted: false }, note: null, phase: 'done' });
            count('kite_end');
            count(friend.own ? 'flight_own' : 'flight_with');
            countFor('fly_d', song.id);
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
                cardSoon(true);
            };
            endFlight({ unheard: nobody() })
                .then((kept) => {
                    const own = again.friend.own;
                    const sung = kept?.kind === 'slot' || (!rings && kept?.kind === 'new'); // a free one that was stopped and kept has its part already
                    if (sung && !rings) keepFree(kept.part, freeName(again.friend));
                    if (nth !== flights || ui.phase !== 'done') return;
                    if (!sung) return onlyStars();
                    ui.take = { project, percent: null };
                    keepToWatch(again, kept.part);
                    if (own) layered(again);
                    watchFlight(BY_ITSELF);
                    ui.result.waits = false;
                    if (rings || own) return keepScored(again, kept.part, { nth, project });
                })
                .catch(onlyStars);
        }

        /** A part's take kept with its flight, scored as Sing scores a take. On no leaderboard: a flight is no part of the competition (js/flight-take.js). */
        async function keepScored(again, part, { nth, project }) {
            if (nth === flights) keepFlight(part, { ...flightData(again), speaker: again.speaker, ...(again.friend?.own ? { over: overOf(again.friend.stack), before: again.before } : {}) });
            const marks = await scoreFlight(part);
            if (marks.music && again.tuned) dropTune(again.tuned); // a share that may be the music's
            if (nth !== flights) return;
            ui.take = { project, percent: marks.percent };
            // The music was in the mic: the rings alone say how it went. Found out before the card is there, all but always; once it's there it stays as it is.
            if (marks.music && ui.result?.line) ui.result.line.advice = null; // what was off may have been the music
            if (marks.music && ui.result?.praise && !ui.carded && !ui.result.painted) ui.result.praise = praised(heardMusic(ui.result));
            if (!marks.music && !again.friend) tellWell();
        }

        function land() {
            windTo(null);
            if (course.only) return landLine();
            led = false; // for that flight alone
            if (friend) return landTogether();
            stars = starsOut() ?? [];
            const done = scored(harmonyFlown());
            // `fly`: after the tune, the harmony the end card offers to fly; `learn`: after a part, that part's page.
            ui.result = { ...done, learn: done.part, ...(done.part ? { fly: null } : harmonyNext(done)), line: toFlyAgain(done), voice: flown.voice, praise: praised(done), painted: false, untold: true };
            won(0, speaker ? 1 : LANDING);
            ui.phase = 'done';
            cardSoon(true);
            endedAt = performance.now();
            count('kite_end');
            countFor('fly_d', song.id);
            if (done.harmony) count('kite_harmony');
            // The take, kept as Sing keeps one (scored by report.js, synced, counted).
            const nth = flights;
            setTimeout(() => tell(nth), TELLS_BY);
            const again = Object.assign(flown, { rings: ringLetters(state.rings), forks: ringLetters(state.forks), open: openOf(state, course) });
            const project = ui.project;
            const ended = endFlight({ unheard: nobody() });
            recorded = Promise.allSettled([ended]).then(() => null);
            ended
                .then(async (kept) => {
                    if (kept?.kind !== 'slot') {
                        if (nth === flights) ui.take = false;
                        return;
                    }
                    if (nth === flights) {
                        ui.take = { project, percent: null };
                        keepToWatch(again, kept.part);
                    }
                    await keepScored(again, kept.part, { nth, project });
                })
                .catch((error) => {
                    console.warn('The flight\'s take was not kept', error);
                    if (nth === flights && !ui.take) ui.take = false;
                })
                .finally(() => tell(nth));
        }

        /**
         * The line of this flight to offer again, when one went badly (flight-advice.js), with what to do better in it where that's plain. None where the song came to their key (flight-key.js): the
         * lines missed before that were sung right, and flown alone they'd be back in the key they were missed in.
         */
        const toFlyAgain = (done) => (state.moves.length ? null : roughAgain(state, course, flown.line, { stars: starsFor(done), off: astray(done.tune) }));
        const adviceKey = (line) => `${song.id}${flown.part ? `/${flown.part}` : ''}/${line.advice}`;
        /**
         * A flight that went well is told the one thing to do better in the place of the harmony or the round, and they take turns: the same thing isn't said of the same song twice running, the
         * step that was waiting comes then. One that isn't on the card hasn't had its turn; with only the question of an account
         * before it, it's `owed`: next after "Not now", or once they come back with one. Asked once the take is checked, so it's never of the music, and
         * before the card is there: what's on a card isn't changed for it.
         */
        function tellWell() {
            if (ui.carded || !ui.result || ui.result.line || ui.result.praise?.unheard || state.moves.length) return;
            const line = wellAgain(state, course, flown.line);
            if (!line) return;
            const key = adviceKey(line);
            if (record.advised === key) {
                record.advised = null;
                return keep({ ...record });
            }
            ui.result.line = line;
            if (tellOwed()) return;
            if (askedToKeep()) {
                record.owed = key;
                return keep({ ...record });
            }
            ui.result.line = null;
        }
        /** That line counts as told once it's what the card leads with. Whether it is. */
        function tellOwed() {
            const line = ui.result?.line;
            if (!line?.well || !('data-kite-fly-line' in (nextOn()[0]?.attrs ?? {}))) return false;
            Object.assign(record, { advised: adviceKey(line), owed: null });
            keep({ ...record });
            return true;
        }
        /**
         * That line alone (flight-again.js): the same country and key, from a bar before it, no note to hold first, and round again by itself, three goes at the
         * most, the tune under them softer each time. Nothing of it is kept: the flight's own take, best, points and rings stay as they were.
         */
        async function flyLine() {
            const again = flown;
            const line = ui.result?.line;
            if (ui.phase !== 'done' || !line || !again?.slot) return;
            silence();
            company?.stop(); // the whole flight's music: the line has none, and its next go would wait for it
            company = null;
            const since = absences;
            lineOf = { course, state, endedAt };
            Object.assign(ui, { phase: 'starting', line: null, stumbled: false });
            opening = openFlightMic(); // first, inside the tap
            cancelAnimationFrame(raf);
            start = 0;
            endedAt = null;
            course = { ...lineCourse(again.course, line), open: openNow() };
            state = flight(course, { octave: line.octave });
            repaint(again.country);
            const opened = await opening;
            if (left || ui.phase !== 'starting') return;
            if (!opened) return refuse();
            speaker = onSpeaker();
            if (!(await mayBegin(since))) return;
            lineOf = null;
            scene.join(state);
            last = performance.now();
            raf = requestAnimationFrame(frame);
            await setOff(async (stopped) => {
                await Promise.race([seen, wait(2500)]); // counted in once the plane and its first ring are in sight, as when it's watched
                if (stopped()) return;
                ear = flightLine(course);
                goes = firstGo(line);
                ui.go = { ...goes, told: false };
                await takeOff(again.slot, { speaker, guide: HEARD * goes.loud, octave: -line.octave, line: { seconds: course.starts * course.secondsPerBeat } });
            });
        }
        let lineOf = null; // the end it's flown from, till it begins
        let goes = null; // which go this is, and how the last one went
        /** The line can't be flown: back at the end card it was asked from. */
        function lineOff() {
            ({ course, state, endedAt } = lineOf);
            lineOf = null;
            ui.phase = 'done';
            if (ui.sheet) { // the paper the line's own land was to begin on
                globalThis.stackapellaPaper.take();
                ui.sheet = false;
                globalThis.stackapellaPaper.done();
            }
            standsIn(true);
            opening.then(() => ui.phase === 'done' && closeMic());
            focusOn('[data-kite-fly-line]', '[data-kite-watch]');
        }
        function landLine() {
            const rings = state.rings.slice(...course.only);
            const caught = rings.filter((ring) => ring.state === 'through').length;
            goes = nextGo(goes, { caught, rings: rings.length, sung: rings.some((ring) => ring.closest < Infinity), alone: !!speaker || !goes.loud });
            if (!goes.over) return goAgain();
            Object.assign(ui, { line: { words: ui.result.line.words, stars: goes.best, rings: rings.length, more: Math.max(0, goes.best - goes.flight) }, go: null, said: null, count: null, phase: 'done' });
            ui.result.line = null; // it has had its goes: the card offers what comes after it
            endedAt = performance.now();
            endFlight().catch((error) => console.warn('The practiced line did not end well', error));
            cardSoon(false, '[data-kite-again]');
        }
        /** Back to the line's start through the same sky, as after a pause, and its count again: no card between, and no tap. */
        function goAgain() {
            ui.go = { ...goes, told: false };
            const way = speaker ? lean.way : null;
            lean.clear();
            ui.said = [way && `${t(WAY_WORDS[way])}.`, goes.more ? t('kite.line.more', { count: goes.more }) : null, singAfter()].filter(Boolean).join(' ');
            Object.assign(aloft.options, { guide: HEARD * goes.loud, firstNote: !goes.loud });
            holdFlying();
            goOnFlying().catch((error) => {
                console.error('The line could not be flown again', error);
                if (!left && ui.phase === 'flying') leaveLine();
            });
        }
        /** Out of it in the middle, by a tap or because it can't go on: the flight's own end card, as it was left, the line still offered. */
        function leaveLine() {
            const flying = ui.phase === 'flying';
            turn += 1; // one on its way round goes no further
            stopAll();
            if (flying) keeping = inTurn(() => endFlight({ interrupted: true }));
            Object.assign(ui, { phase: 'done', line: null, go: null, said: null, held: null, listening: false, count: null, boost: null, note: null });
            endedAt = performance.now();
            cardSoon(false, '[data-kite-watch]');
        }
        /** Back to the flight it's a line of, as it was left. */
        function lineDone() {
            ui.line = null;
            focusOn('[data-kite-watch]');
        }

        /** The recording the flight is watched with, and its music (flight-music.js), made while the fireworks are out so the tap is quick. */
        function keepToWatch(again, part) {
            const samples = takeOf(part);
            if (!again || !samples) return;
            again.slot = part;
            again.take = { samples, sampleRate: part.sampleRate, at: part.offsetSeconds, ...(again.friend?.own ? { by: levelOf(again.friend.stack.length + 1) } : {}) };
            if (movesOf(again).length) again.heard = heardAs(again); // and nobody else's voice goes with it: theirs are in the song's one key
            else hearLater(template, again, engine.ctx?.sampleRate ?? 48000);
            ui.canWatch = true;
            const unknown = (error) => console.info('What can go with it is not known', error?.message ?? error);
            again.roundKnown = knowRound(again).catch(unknown);
            again.known = again.roundKnown.then(() => knowHarmony(again)).catch(unknown);
            knowChoir(again).catch((error) => console.info('Their choirs are not known', error?.message ?? error));
        }
        /** Where the song came to their key in this flight (flight-key.js); mostly nowhere. */
        const movesOf = (again) => (again.moves ??= again.friend ? [] : movesIn(again.course, again.line, again.octave));
        /** Its sound, the piano playing each line in the key it was sung in. */
        function heardAs(again) {
            const sung = asSung(template, again.course, movesOf(again));
            const one = { ...again, course: sung.course };
            hearLater(sung.template, one, engine.ctx?.sampleRate ?? 48000);
            return one.heard;
        }
        /** Whether this flight goes as a round (flight-round.js), and, on one that was left as one, that again. */
        async function knowRound(again) {
            if (again.friend || movesOf(again).length) return;
            const song = template;
            again.round = await roundOf(song, again);
            if (flown === again) ui.round = !!again.round;
            if (!again.round || !again.roundFirst) return;
            const voice = await roundBehind(song, again);
            again.inRound = !!voice && again.roundFirst; // unless it was watched without it meanwhile
        }
        /** A real singer's harmony there is to have behind this flight (flight-harmony.js), and, on one that was left with it, there again. */
        async function knowHarmony(again) {
            if ((again.friend && !again.friend.own) || again.friend?.moves?.length || movesOf(again).length) return;
            const song = template;
            if (again.friend) return knowUnder(song, again);
            if (wholeOf(song) !== song) return; // she sang all of a round
            again.hers = await harmonyOf(song, again, await everyVoice(song));
            if (flown === again) ui.hers = !!again.hers;
            if (!again.hers || !again.harmonyFirst) return;
            const voice = await harmonyBehind(song, again);
            again.harmony = !!voice && again.harmonyFirst;
        }
        /** One of a harmony over themselves: a real singer goes softly under it, unless they've said not. Here alone: Share and the video have only their own voices (toSend). */
        async function knowUnder(song, again) {
            const found = underOwn(song, again, await everyVoice(wholeOf(song)));
            if (!found || !(await found.voice)) return;
            again.hers = found;
            if (flown === again) ui.hers = true;
        }
        /**
         * What a flight opened again was left with is behind it from the start: on a slow phone that's made some seconds after its Watch can be pressed. It's waited for a while
         * past their own sound; later than that it's heard without, this time, and it stays kept as it was left.
         */
        async function asItWasLeft(again) {
            if (again.friend?.own) {
                await Promise.race([again.known, wait(JOINS)]);
                if (again.hers) again.harmony ??= true;
                return;
            }
            if (!again.roundFirst && !again.harmonyFirst) return;
            const long = Promise.resolve(again.heard).catch(() => null).then(() => wait(LEFT_WITH));
            await Promise.race([again.roundFirst ? again.roundKnown : again.known, long]);
            again.roundFirst = again.harmonyFirst = false;
        }
        /** Who a choir of themselves is for: an account (its email confirmed) with AI features on, after a flight of their own in a song with other parts. */
        // The switch as the server answers it for this account (off for one under 18), never a guest's left over from before they signed up.
        const choirFits = (again) => ownChoirOn() && !account.configStale && !!account.me && account.me.emailVerified !== false && !again.friend && !movesOf(again).length && (template?.parts?.length ?? 0) > 1 && wholeOf(template) === template; // a choir sings a round to its end
        const aboutChoir = (again) => ({ id: again.slot?.id, template, shift: again.course.shift, ...again.choirAbout });
        /**
         * What the end card can say of one: their choirs as the account has them, and, where this flight could be the recording, whether it would make a voice
         * (flight-voice.js: checked here, on the device; one that wouldn't is never offered it).
         */
        async function knowChoir(again) {
            if (!account.me) return;
            await configForMe();
            if (!choirFits(again)) return;
            const [own, { flightVoice }] = await Promise.all([import('../own-choir.js'), import('../flight-voice.js'), import('../components/flight-choir.js'), loadOwnChoir()]);
            if (!ownChoir.data) return;
            const tune = own.tunePart(template);
            const clip = own.clipSongs().find(({ templateId }) => templateId === template.id) ?? null;
            const all = (again.part ?? tune) === tune && !String(again.forks ?? '').includes('c'); // the whole tune, no harmony in it
            again.clip = clip;
            again.voice = clip && all ? await flightVoice(again, template, clip) : null;
            again.choirAbout = { minutes: own.partMinutes(template), usable: !!again.voice?.ok, able: !own.tooLong(template) && (!ownChoir.data.checkNeeded || !!own.checkKey()) };
            if (flown === again) ui.choir = true;
        }
        const choirNow = () => (ui.choir && flown?.slot && choirFits(flown) ? choirRow(ownChoir.data, aboutChoir(flown)) : { state: 'none' });
        /** With one ready for this flight, Watch has the choice; else null. */
        const behindChoice = () => (flown?.slot && choirFits(flown) ? choirReady(ownChoir.data, aboutChoir(flown)) : null);
        function askChoir(offer) {
            ui.asking = offer;
            focusOn('[data-flight-choir-ask]');
        }
        function askedChoir(focus) {
            ui.asking = null;
            focusOn(focus);
        }
        /** The ready one, heard: with the flight it was made for, from its first note. */
        async function hearChoir(request) {
            if (behindChoice()?.id !== request.id) {
                const id = flightAskedFor(request.id);
                if (!id || !(await reopen(id, { choir: true }))) return navigate(`/t/${encodeURIComponent(request.templateId)}/choir`);
            }
            flown.choirFirst = true;
            return watchFlight();
        }
        async function loadChoir(again) {
            if (!ownChoir.data) await loadOwnChoir();
            const request = choirReady(ownChoir.data, aboutChoir(again));
            if (!request) return null;
            const choir = await loadBehind(request, again.part ?? tuneOf(template).key);
            count('flight_choir_on');
            (await import('../own-choir.js')).markSeen(request);
            return choir;
        }
        /** Its choir there from the start, when it was opened to hear it. */
        async function bringChoir(again) {
            if (!again.choirFirst) return;
            again.choirFirst = false;
            try {
                again.choir = await loadChoir(again);
            } catch (error) {
                console.warn('The choir did not load', error);
                toast(t('common.loadFailed'), { tone: 'error' });
            }
        }
        /** A flight as others see it: sung freely over their own, the one of them whose rings count leads. */
        function shownAs(again) {
            if (!again.friend?.own || again.part) return again;
            const all = [...again.friend.stack, again.slot];
            const [lead] = inOrder(all);
            const shown = keptFlown(all, lead);
            shown.take = { samples: takeOf(lead), sampleRate: lead.sampleRate, at: lead.offsetSeconds, by: levelOf(all.length) };
            return shown;
        }
        /**
         * What Share sends. A flight sung with a friend goes as the singer's own part alone, their plane by itself and the song's music under it, made the first time it's asked for:
         * a link with both voices would need the friend's yes. It has its rings; one sung freely has none, and no link.
         */
        function toSend(again) {
            if (!again.friend) return again;
            if (again.friend.own) return { ...shownAs(again), hers: null, harmony: false }; // their own voices, and nobody else's
            if (!again.solo) {
                const how = flightData(again);
                again.solo = { ...flownFrom(how), speaker: again.speaker, slot: again.slot, take: again.take, friend: null, course: courseOf(how) };
                hearLater(template, again.solo, engine.ctx?.sampleRate ?? 48000);
            }
            return again.solo;
        }
        /** The course a flight was flown on, by what's kept of it. */
        const courseOf = (how) => courseFlown(template, { shift: how.shift, harmony: how.fork ?? false, line: how.part, octave: how.octave, open: how.open, rules: how.v ?? null }, how.rings);
        /** A kept flight, and those it was sung over, as it's watched and shared: `slot` leads, the newest of `stack` unless it's said. */
        function keptFlown(stack, slot = stack.at(-1)) {
            const { flight: how } = slot;
            const others = stack.length > 1 ? ownFlights(template, stack, { but: slot }) : null;
            return { ...flownFrom(how), speaker: !!how.speaker, slot, take: null, friend: others, lifts: others?.lifts, course: !others ? courseOf(how) : how.part ? { ...others.course, free: false } : others.course };
        }

        /**
         * A flight kept with its take, opened at its end card as it was left: back from signing in to share it (?flown=<its part's id>),
         * with Share open again when that's what they had tapped (&share=1).
         * False when it's gone.
         */
        async function reopen(partId, { choir = false, sharing = false, video = false } = {}) {
            const kept = await openKeptFlight(partId).catch((error) => console.warn('The kept flight did not open', error));
            if (!kept || !(await takeSong(kept.project.template?.id, kept.flight.part))) return false;
            const stack = stackOf(kept.slot, session.parts);
            template = asFlown({ ...kept.project.template, tempo: kept.project.bpm || kept.project.template.tempo }, stack.map((part) => part.flight)); // as it was sung: the song may have other notes now
            knowKeys(); // who sang what of that
            if (!stack.length) return false; // sung freely to one that's gone
            flown = keptFlown(stack);
            Object.assign(flown, { choirFirst: choir, harmonyFirst: !!kept.flight.hers && !choir, roundFirst: !!kept.flight.round && !choir });
            course = flown.course;
            state = fresh({ octave: flown.octave });
            (course.free ? flyFree(state, course, flown.line, flown.friend.line) : fly(state, course, flown.line)).until(Infinity);
            beside = setOutWith(flown);
            state.events.length = 0;
            const done = { ...result(state), moved: !course.free && state.moves.length > 0 };
            const part = harmonyFlown();
            const key = `${song.id}${part ? `/${part}` : ''}`;
            const best = record.best[key] ?? { stars: done.stars, points: done.score };
            bestWas = { key, had: null };
            flown.tuned = { who: account.me?.id ?? null, song: key, speaker: !!kept.flight.speaker, tune: done.moved ? null : (done.tune ?? null) };
            // Sung over their own: the same way again is over those, not over itself.
            const together = stack.length > 1 && meetOwn(stack.slice(0, -1));
            ui.result = together ? { ...done, ...(course.free ? { stars: state.sky.stars.length, rings: 0 } : {}), best, part: course.free ? null : part, learn: null, together, waits: false, praise: course.free ? null : praised(done), painted: true } : { ...done, best, part, learn: part, ...(part ? { fly: null } : harmonyNext(done)), line: toFlyAgain(done), voice: null, praise: praised(done), painted: true };
            if (!together && !ui.result.line && kept.slot.score && !state.moves.length) { // as its card had it (tellWell)
                const line = wellAgain(state, course, flown.line);
                if (line && [record.advised, record.owed].includes(adviceKey(line))) ui.result.line = line;
            } else if (ui.result.line && !kept.slot.score) ui.result.line.advice = null; // it may have been the music
            ui.take = { project: kept.project.id, percent: null };
            ui.project = kept.project.id;
            keepToWatch(flown, kept.slot);
            if (together) { // the card it was: kept or gone back from, and a voice more
                if (!flown.part) friend.free = flown.slot.id;
                layered(flown);
            }
            tellOwed();
            knowLink(flown);
            Object.assign(ui, { settled: true, shown: true }); // a start card come to from here has no first coming to wait for
            ui.phase = 'done';
            cardSoon();
            history.replaceState(history.state, '', flightPath(song.id, part));
            if (sharing && account.me) shareFlight({ video });
            endedAt = performance.now();
            await repaint(flown.country);
            if (left || ui.phase !== 'done' || !scene || scene.since() !== null) return true; // lost meanwhile, and made again at its end
            stars = endOn(scene);
            endedAt = last = performance.now();
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame);
            return true;
        }

        /**
         * The flight just sung, watched: the same country, the plane flown by the pitch it was flown by, the singer's own recording and the
         * music, to its fireworks and back to the end card. A tap's work, from the end card or to start over; the mic is closed for it.
         */
        async function watchFlight(how) {
            if (!flown?.take || !['done', 'watching'].includes(ui.phase)) return;
            if (how !== BY_ITSELF) count('flight_again');
            stopAll();
            closeMic(); // nothing listens
            soundFor('playback');
            Object.assign(ui, { phase: 'watching', watch: 'opening', boost: null });
            focusOn('[data-flight-watch]');
            const sounding = unlock().catch((error) => console.warn('The sound could not start', error)); // first, inside the tap
            speaker = false; // no mic to hear the chimes
            endedAt = null;
            course = flown.course;
            state = fresh({ octave: flown.octave });
            const turn = ++viewing;
            const again = flown;
            await asItWasLeft(again);
            if (left || ui.watch !== 'opening' || turn !== viewing) return; // closed, or started over, meanwhile
            beside = setOutWith(again);
            repaint(again.country);
            await sounding;
            const [[voices, cents]] = await Promise.all([bringChoir(again).then(() => Promise.all([voicesOf(again, undefined, engine.ctx), centsOf(again)])), painted()]);
            ui.behind = behindNow(again);
            if (scene) await Promise.race([seen, wait(4000)]); // a page out of sight draws nothing: its sound is held below all the same
            if (left || ui.watch !== 'opening' || turn !== viewing) return; // closed, or started over, meanwhile
            bells ??= newBells(); // a kept flight opened again has none yet
            if (!scene) ui.drawn = false; // heard all the same, over the painting
            film = {
                cents,
                sound: soundtrack(engine.ctx, voices, { fades: fadesFrom(course) }),
                flight: course.free ? flyFree(state, course, flown.line, flown.friend.line) : fly(state, course, flown.line),
            };
            film.flight.hears(voices[0]);
            birds.plan(course, { country: flown.country, quiet: quiet(), alone: !besideIt(flown), line: flown.line });
            film.sound.play(-RUN_UP - STIRS);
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
            birds.hush();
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
            focusOn('[data-flight-watch]'); // for Escape and the space bar: the sheet it was on is gone
        }
        /** What can play behind them besides the music, where there's anything: a real singer's harmony, their AI choir. */
        const behindWhat = () => [
            { key: 'band', name: ui.hers || ui.round ? t('kite.hers.me') : t('kite.choir.band') },
            ...(ui.round ? [{ key: 'round', name: t('kite.round.name') }] : []),
            ...(ui.hers ? [{ key: 'hers', name: herName() }] : []),
            ...(behindChoice() ? [{ key: 'choir', name: t('kite.choir.name') }] : []),
        ];
        const herFirst = () => flown.hers.recording.credit?.trim().split(/\s+/)[0]; // as people say it; the shared page has the whole of it
        const sheUnder = () => !!ui.layers?.all && ui.hers && ui.behind === 'hers'; // under their own harmony: told in the place of who they sang along with, so the card is no taller
        /** Whose voices "Hear both" plays, beside it: theirs, with a real singer's by name. (In a round the line there says already that both are theirs.) */
        const hearHow = () => (herFirst() ? t('kite.next.hearWith', { name: herFirst() }) : t('kite.next.hearSinger'));
        function herName() {
            const name = herFirst();
            return name ? t('kite.hers.with', { name }) : t('kite.hers.unnamed');
        }
        const behindNow = (again) => (again.choir ? 'choir' : again.inRound ? 'round' : again.harmony ? 'hers' : 'band');
        /**
         * A few seconds of the harmony that's offered next, with their own voice (flight-both.js), by a tap on the end card and never by itself; a second tap, or going on, ends it.
         * The mic is closed for it. Only where there's a real voice to hear: a singer's of that very part, or their own again in a round.
         */
        const canTaste = (part, round) => ui.take !== false && ui.canWatch && (round ? ui.round && flown.round?.part === part : ui.hers && flown.hers?.partKey === part);
        let tasting = null; // the one asked for: { sound }
        async function tasteBoth(part, round) {
            if (tasting) return endTaste();
            if (ui.phase !== 'done' || !flown?.take) return;
            silence();
            const mine = (tasting = { sound: null });
            const again = flown;
            const [song, { phrases, secondsPerBeat, notes }] = [template, again.course];
            closeMic(); // nothing listens
            soundFor('playback');
            ui.tasting = 'opening';
            const sounding = unlock(); // first, inside the tap
            try {
                const [[singer], other] = await Promise.all([voicesOf(again, 'music', engine.ctx), round ? roundBehind(song, again) : harmonyBehind(song, again), sounding]);
                if (tasting !== mine) return;
                const first = song.parts.find(({ key }) => key === (again.part ?? tuneOf(song).key)).guide.notes;
                const second = song.parts.find(({ key }) => key === part).guide.notes;
                const rings = again.rings ?? ''; // a letter each (flight-line.js, ringLetters)
                const place = other && tasteOf({ first, second, phrases, secondsPerBeat, ends: round ? again.round.ends : Infinity, caught: (beat) => rings[notes.findLastIndex((note) => note.beat <= beat + 0.01)] !== 'm' });
                if (!place) {
                    if (flown === again) ui[round ? 'round' : 'hers'] = false; // they don't go together, after all
                    return endTaste();
                }
                mine.sound = soundtrack(engine.ctx, [singer, other]);
                ui.tasting = 'playing';
                await mine.sound.play(place.from, engine.ctx.currentTime + SOON, place.until).ended;
            } catch (error) {
                console.warn('Both voices could not be played', error);
                if (tasting === mine) toast(t('common.loadFailed'), { tone: 'error' });
            }
            if (tasting === mine) endTaste();
        }
        function endTaste() {
            if (!tasting) return;
            const { sound } = tasting;
            tasting = ui.tasting = null;
            sound?.stop();
            soundFor('play-and-record');
        }
        /** Another behind them, as it plays: they never stop. Share and the video have what was last heard. */
        async function playBehind(which) {
            const again = flown;
            if (ui.behindBusy || which === behindNow(again)) return;
            ui.behindBusy = true;
            try {
                const choir = which === 'choir' ? await loadChoir(again) : null;
                if (which === 'round' && !(await roundBehind(template, again))) {
                    ui.round = flown === again ? false : ui.round; // nor could they, after all
                    return;
                }
                if (which === 'hers' && !(await harmonyBehind(template, again))) {
                    ui.hers = flown === again ? false : ui.hers; // she can't go with it after all: never worse for having asked
                    return;
                }
                if (which === 'choir' && !choir) return;
                const turned = (which === 'round') !== !!again.inRound;
                Object.assign(again, { choir, harmony: which === 'hers', inRound: which === 'round' });
                if (again.slot?.flight && !again.friend) keepFlight(again.slot, { ...again.slot.flight, hers: again.harmony, round: again.inRound });
                if (which === 'hers') count('flight_hers_on');
                if (which === 'round') count('flight_round_on');
                const voices = await behind(again);
                if (flown !== again) return;
                ui.behind = which;
                // A plane more, or one fewer, and its coming in is what there is to hear: from the start again.
                if (turned && ui.phase === 'watching') return void (await watchFlight(BY_ITSELF));
                await film?.sound.behind(voices);
            } catch (error) {
                console.warn('What plays behind them did not load', error);
                toast(t('common.loadFailed'), { tone: 'error' });
            } finally {
                ui.behindBusy = false;
            }
        }
        const toggleWatch = () => (ui.watch === 'playing' ? holdWatch() : goOnWatching());
        /** Closed before its end: back to the end card, over the picture as it stood. */
        function closeWatch() {
            if (ui.phase !== 'watching') return;
            stopAll();
            Object.assign(ui, { phase: 'done', watch: null, boost: null });
            cardSoon(false, '[data-kite-watch]');
        }
        /** Its last note: the fireworks again, then the end card, as when it was sung. */
        function watched() {
            windTo(null);
            stars = starsOut() ?? stars;
            won(flown.choir ? 0 : film?.cents);
            soundFor('play-and-record');
            Object.assign(ui, { phase: 'done', watch: null, boost: null });
            endedAt = performance.now();
            cardSoon(true, '[data-kite-watch]');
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

        /** The page hidden, a call, the mic taken by another app or pulled out: a flight stands still till they're back, and one not yet begun is over. */
        function cutShort() {
            endTaste();
            if (ui.phase === 'watching') return holdWatch();
            if (ui.phase === 'flying') return holdFlying({ away: true });
            if (['tone', 'settling'].includes(ui.phase)) endEarly();
        }
        /** A flight that ends before its song: stopped, and no mic to go on with. What was sung is kept, as Sing keeps an interrupted take, and the start card says so. */
        function endEarly() {
            if (course.only) return leaveLine();
            const flying = ui.phase === 'flying';
            const flight = aloft;
            const had = !!flight?.kept;
            const silent = flying && nobody();
            stopAll();
            state = fresh();
            beside = null;
            Object.assign(ui, { phase: 'ready', count: null, boost: null, note: null, held: null, kept: flying && had && (flight.slot ?? true) });
            if (flying && !had) {
                keeping = inTurn(() => (flight.kept ? Promise.resolve({ kind: flight.kept, part: flight.slot, already: true }) : endFlight({ interrupted: true, unheard: silent })) // or kept meanwhile, by the job before it
                    .then(async (kept) => {
                        if (kept?.kind === 'new' && !kept.already) keepFree(kept.part, freeName());
                        ui.kept = ['slot', 'new'].includes(kept?.kind) && ['ready', 'refused'].includes(ui.phase) && (kept.part ?? true);
                        if (kept?.kind !== 'slot' || kept.already) return;
                        await scoreFlight(kept.part);
                    })
                    .catch((error) => console.warn('The interrupted take was not kept', error)));
            }
            if (!document.hidden && spent) repaint();
        }
        function hidden() {
            if (document.hidden) {
                absences += 1;
                silence();
                cutShort();
            } else if (ui.phase === 'ready' && (spent || idle())) repaint(); // a fresh world while they read the card
            else if (idle() && (ui.lost || ui.phase === 'flying')) paintAgain(); // the same one, where they left it
        }
        const interrupted = () => cutShort();

        // Turned, or the browser's own bars in or out: the canvas's size changed, so it's drawn again before it's next seen.
        const resize = () => {
            ui.low = innerHeight < 500;
            ui.short = !ui.low && innerHeight < 640; // a small phone: the plane needs the room more than the button does
            ui.wide = !ui.low && innerWidth >= 700;
            ui.side = ui.wide && innerWidth >= 1000 && innerWidth > innerHeight;
            ui.flat = ui.side && innerHeight < 700; // a low window on a computer: the same card, closer
            ui.tiny = innerHeight < 350; // a small one on its side
            ui.narrow = innerWidth < 350; // or upright
            if (!scene || !state) return;
            scene.resize();
            wordsOn();
            if (ui.held === 'held' || ui.watch === 'paused') drawAt(shownBeat, 0, performance.now()); // it stands still, so no frame is coming to put the words and the plane at their new places
            scene.render();
        };
        watch(() => ui.watch, (now, was) => was === 'opening' && resize(), { flush: 'post' }); // the watching's own buttons have come: the planes keep under them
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
        async function shareFlight({ video = false } = {}) {
            if ((notSaved() && !(await saveAgain(flown.slot.id))) || !(await allSaved())) return; // a link plays what's on the account, those it was flown over too
            if (!account.config?.flightShares || !flown?.take) return share();
            const newest = flown.slot; // where it's opened again
            const again = toSend(flown);
            const { slot, line, take } = again;
            const own = again.friend?.own ? again.friend : null;
            const counted = !!own || !!ui.layers; // by its own rings: the card may say another's
            const caught = counted ? `${again.rings}${again.forks ?? ''}`.split('c').length - 1 : ui.result.stars;
            const known = Promise.resolve(again.known); // one led by an earlier voice (`shownAs`) has nothing more to go with it
            const how = { ...flightData(again), ...(counted || !ui.result.praise ? {} : { won: ui.result.praise.won }), ...(own ? { with: own.stack.map(flightBeside) } : {}) };
            // `data` is read once the mix is made: on a flight opened again just now, that it's a round isn't known before.
            ui.sharing = {
                parts: [{ id: slot.id, name: slot.name || partName(again.part ?? song.part), color: slot.color }],
                flight: {
                    takeId: newest.takeId ?? newest.id, get data() { return { ...how, ...(again.inRound ? { round: again.round.part } : {}) }; }, stars: caught, rings: counted ? again.rings.length : ui.result.rings, seconds: take.at + take.samples.length / take.sampleRate,
                    back: `/fly-the-song?flown=${encodeURIComponent(newest.id)}`,
                    mix: async () => known.then(async () => flightMix({ voices: await (movesOf(again).length ? voicesOf(again, undefined, engine.ctx) : voicesToJoin(template, again, engine.ctx)), part: slot, line, fades: fadesFrom(again.course), sampleRate: engine.ctx?.sampleRate ?? 48000, choirParts: again.choir?.parts, guides: again.harmony ? [again.hers.recording.id] : [] })),
                    called: ui.friend && !ui.friend.own ? partToSend() : null, choir: !!again.choir, get seen() { return hereSeen(); }, guests: opensForGuests(picker.songs, song.id),
                    toVideo: video, film: null, filmSeconds: filmSeconds(again.course, again.country),
                    // Its last line, made quietly once Share is open (components/share.js): how long, or null where it would come out badly. What's made is kept with the flight, so Share opened again has it.
                    short: null, made: madeOf(again),
                },
            };
            // Offered once this browser has shown it can (asked here, in the tap).
            const opened = ui.sharing;
            filmWorks().then((works) => {
                if (ui.sharing !== opened) return;
                if (works) {
                    if (shortWorks() && (scene?.drawn().tier ?? tier) < 2) opened.flight.short = shortOf(again.course, again.country).seconds;
                    opened.flight.film = filmOf;
                }
                count(works ? 'flight_film_offered' : 'flight_film_unable');
            });
            count('kite_share');
            /** The same flight as a video file, made from a tap (flight-film.js). */
            function filmOf({ words, title, short = false, onProgress }) {
                return makeWay(filmFlight({
                    course: again.course, octave: again.octave, line, country: again.country, voices: known.then(() => voicesOf(again, undefined, engine.ctx)), words, short, onProgress, cents: centsOf(again),
                    beside: known.then(() => besideIt(again) && { planes: besideIt(again).planes, order: besideIt(again).order, setOut: () => setOutWith(again) }),
                    birds: prefs.sounds ? known.then(() => birdsAgain(engine.ctx, again.course, { line, country: again.country, quiet: quiet(), alone: !besideIt(again), filmed: true })) : null,
                    title, game: t('kite.title'), credit: again.rings.length ? (n) => t('kite.end.stars', { stars: n, rings: again.rings.length }) : null, won: ui.result?.praise?.won ?? 0, quiet: quiet(),
                    label: again.choir ? t('kite.choir.name') : '', mark: again.choir ? aiMark() : null,
                }));
            }
        }
        /** Where a flight's short video is kept once it's made: another behind it (their choir, a round) or in it is another video. */
        function madeOf(again) {
            const what = [again.slot?.id, again.friend?.stack?.length, !!again.choir, !!again.inRound, !!again.harmony, prefs.sounds].join();
            if (flown.short?.what !== what) flown.short = { what, blob: null };
            return flown.short;
        }
        /** A link made or stopped in the Share sheet. One with more than one of their voices is remembered with the newest, so going back stops it. */
        function linked(on, id = null) {
            ui.linked = on;
            if (flown) flown.linked = on;
            if (ui.layers && flown === whole) ui.layers.linked = on;
            if (on && id && flown?.friend?.own) linkedBy(flown.slot, id);
        }
        /** A flight opened again: whether a link to it is out there, for what its card says. */
        async function knowLink(again) {
            if (!account.me || !account.config?.flightShares) return;
            const links = await sharedFrom(ui.project).catch((error) => (console.info('Its links are not known', error?.message ?? error), []));
            const own = again.friend?.own && (again.slot?.flight.links ?? []);
            if (left) return;
            again.linked = own ? links.some((link) => own.includes(link.id)) : links.some((link) => link.hasFlight && link.partId === again.slot?.id && new Date(link.createdAt) >= new Date(again.slot.recordedAt ?? 0));
            if (flown === again) ui.linked = again.linked;
            if (ui.layers && whole === again) ui.layers.linked = again.linked;
        }

        const notSaved = () => !!ui.take && !!flown?.slot?.unsaved; // it couldn't be saved, and is only here (session.js, keepUnsaved)
        /** Where the recording is, as the end card says it (docs/design-rules.md): never more than the privacy notice does. */
        const savedWhere = () => {
            if (notSaved()) return notSavedWords(flown.slot);
            if (ui.linked) return t('kite.saved.link');
            if (!account.me) return t('kite.saved.guest');
            return account.me.emailVerified === false ? t('kite.saved.here') : t('kite.saved.account');
        };
        /** A guest with a flight kept on this device, who could make an account here: invited to on its end card, until they do or say Not now. */
        const guestHere = () => account.loaded && !account.me && !!flown?.slot && !!ui.take && ui.canWatch && account.config?.signups !== 'paused';
        const inviteNow = () => guestHere() && !ui.keepLater;
        const askedToKeep = () => inviteNow() && nextOn()[0]?.is === 'keep'; // else the saved line has the way to it, once on a card
        /** Counted once a flight, however often its card comes back. */
        function keepShown() {
            if (!flown || flown.invited) return;
            flown.invited = true;
            count('flight_keep_shown');
        }
        function inviteLater() {
            laterNow();
            ui.keepLater = true;
            tellOwed();
            focusOn('[data-kite-end]');
        }
        /** To sign-up, and back to this flight, which the address names first so Not now there comes back to it too. One sung freely with a friend has no end card of its own: back to theirs. */
        function signUpToKeep(why = 'flight') {
            if (why === 'flight') count('flight_keep_tap');
            const back = flown.friend && !flown.friend.own && !flown.part ? `/fly-the-song?with=${encodeURIComponent(flown.friend.id)}` : `/fly-the-song?flown=${encodeURIComponent(flown.slot.id)}`;
            history.replaceState(history.state, '', back);
            navigate(`/signin?mode=signup&for=${why}&next=${encodeURIComponent(back)}`);
        }
        /** The list's last line for a guest: there are more songs than it has. */
        const moreSongs = () => (!account.me && withAccount.length ? accountToFly({ pathname: '/fly-the-song', search: '' }) : null);
        const sayBest = () => ui.phase !== 'noDrawing' && (!heardOn() || (heardOn() === 'speakers' && !ui.friend?.parts && !ui.friend?.own)); // over their own or a friend's flight the card says what a speaker does
        const askBest = () => sayBest() && !heardOn(); // the line is itself the way to say what they listen on: headphones are named once
        // That the singing is recorded: on a small phone, until a flight is done, and again once every one of them is deleted. Said at the foot of the question
        // that comes before the mic, else on the start itself: always once before any sound is kept (docs/design-rules.md, "Say that singing is recorded").
        const mustSay = () => newHere() || (!ui.low && !ui.short);
        const sayRecorded = () => mustSay() && ui.phase !== 'refused' && onSpeaker() !== null && !(ui.told && newHere());
        const recordedWhere = () => {
            if (!account.me) return t('kite.recorded.guest');
            return account.me.emailVerified === false ? t('kite.recorded.here') : t('kite.recorded.account');
        };

        /** Delete, on the end card: asked once, on a card of its own. */
        async function askToDelete() {
            const again = flown;
            if (!again?.slot || ui.removing) return;
            const back = await onAccount(again.slot.id);
            if (flown !== again || ui.phase !== 'done') return;
            ui.removing = { back, busy: false, voice: askedFrom(again.slot.id) && !!ownChoir.data?.voice };
            focusOn('[data-kite-keep]');
        }
        function keepIt() {
            if (ui.removing?.busy) return;
            ui.removing = null;
            focusOn('[data-kite-delete]');
        }
        /** The recording and its score gone (flight-take.js), and the song there to fly again. */
        async function deleteIt() {
            if (!ui.removing || ui.removing.busy) return;
            ui.removing.busy = true;
            const { slot, tuned } = flown;
            try {
                await deleteFlight(slot);
            } catch (error) {
                console.error('The flight was not deleted', error);
                toast(t('common.didntWork'), { tone: 'error' });
                ui.removing.busy = false;
                return;
            }
            // The best on this device, when it was this flight's: the one before it, if there was one.
            if (record.best[bestWas.key]?.points === ui.result.score) {
                const { [bestWas.key]: gone, ...rest } = record.best;
                record.best = bestWas.had ? { ...rest, [bestWas.key]: bestWas.had } : rest;
            }
            if (tuned) dropTune(tuned);
            record.deleted += 1;
            keep({ ...record });
            flights += 1; // a score still being worked out is nobody's
            whole = earlier = ui.layers = null; // gone, and nothing to go back from
            silence();
            cancelAnimationFrame(raf);
            flown = null;
            endedAt = null;
            Object.assign(ui, { phase: 'ready', removing: null, take: null, canWatch: false, shared: false, linked: false, result: null, line: null });
            redraw();
            Object.assign(ui, { deleted: true, told: false }); // the next is their first again: it's said again
            focusOn('[data-kite-start-button]');
        }

        function closeShare() {
            ui.sharing = null;
            focusOn('[data-kite-share]');
        }

        /** The share card: a firework for each ring over the night hills, "I sang Amazing Grace: 28 of 35 rings", and where to play. */
        async function share() {
            const W = 1080;
            const H = 1350;
            await flightFacesSoon();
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
            titleOn(g, { title: t('kite.share.title', { song: ui.title }), line: t('kite.end.stars', { stars: ui.result.stars, rings: ui.result.rings }), x: W / 2, top: 64, width: W - 80, k: 0.8 });
            Object.assign(g, { font: `${HEAD_WEIGHT} 50px ${HEAD}`, textAlign: 'center', textBaseline: 'alphabetic' });
            paperOn(g, { x: W / 2, y: H - 148, w: g.measureText(t('kite.title')).width + 80, h: 92, k: 0.8, seed: 4 });
            g.fillStyle = INK;
            g.fillText(t('kite.title'), W / 2, H - 86);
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

        let unveil = () => {}; // what's behind an app window opened from here (flight-veil.js)
        onMounted(() => {
            document.head.append(robots);
            Object.assign(document.documentElement.style, { scrollbarGutter: 'auto', overflow: 'hidden' });
            document.documentElement.dataset.paper = ''; // the Share sheet and the notices opened from here are the game's paper too (css/input.css)
            document.addEventListener('visibilitychange', hidden);
            window.addEventListener('popstate', popped);
            document.addEventListener('keydown', ending.keyed);
            document.addEventListener('keydown', spaced);
            engine.onInterrupt = interrupted;
            unveil = veilUnder(() => (night.still && night.of === flown && ui.phase === 'done' ? { still: night.still, night: true } : scene && ui.drawn && !scene.lost() ? (scene.render(), { still: sharpStill(canvas.value), night: false }) : null));
            const stop = watch(allowed, async (on) => {
                if (!on) return;
                queueMicrotask(() => stop());
                await nextTick();
                watchSize();
                prepare().catch((error) => {
                    console.error('The flight could not start', error);
                    ui.error = String(error?.message ?? error);
                    Object.assign(ui, { why: 'load', phase: 'noDrawing', settled: true, shown: true });
                });
            }, { immediate: true });
        });
        onBeforeUnmount(() => {
            left = true;
            dropStill();
            badgeHold.on = false;
            firstFlight.over = false;
            robots.remove();
            Object.assign(document.documentElement.style, { scrollbarGutter: '', overflow: '' });
            delete document.documentElement.dataset.paper;
            document.removeEventListener('visibilitychange', hidden);
            window.removeEventListener('popstate', popped);
            navigator.mediaDevices?.removeEventListener?.('devicechange', onMics);
            document.removeEventListener('keydown', ending.keyed);
            document.removeEventListener('keydown', spaced);
            ending.off();
            cardLeft();
            sizes?.disconnect();
            placed.disconnect();
            clearTimeout(lostFor);
            unveil();
            if (engine.onInterrupt === interrupted) engine.onInterrupt = null;
            stopAll();
            making?.abort();
            letGo();
            settleLayers().then(() => leaveFlight(work)).catch((error) => console.warn('The flight\'s song did not close', error));
            scene?.dispose();
            brushes?.putAway(canvas.value);
        });

        // Neither is the lesser: singing along is as good a way to fly as a part.
        const ways = [{ key: 'rings', name: tk('kite.with.follow'), how: tk('kite.with.followHow') }, { key: 'free', name: tk('kite.with.free'), how: tk('kite.with.freeHow') }];
        /** Their best at the song on their own, `{ caught, rings }`, by the flight they have; null when that isn't known. */
        const bestAlone = () => {
            const best = record.best[`${song.id}${harmonyFlown() ? `/${harmonyFlown()}` : ''}`];
            const rings = friend?.stack?.find((part) => part.flight.part === song.part)?.flight.rings?.length ?? 0;
            return best?.stars > 0 && best.stars <= rings && (best.of ?? rings) === rings ? { caught: best.stars, rings } : null;
        };
        /** The song on their own again, as clear a choice as singing with it: against their best, and which recording it takes the place of. */
        const aloneWay = () => {
            const best = bestAlone();
            const goes = friend.stack.length > 1 ? t('kite.layers.takesPart', { part: partSaid(song.part) }) : t('kite.layers.takesPlace');
            return { key: 'alone', name: best && best.caught < best.rings ? t('kite.layers.beat') : t('kite.layers.alone'), how: !best ? goes : ui.narrow && ui.friend.parts ? t('kite.layers.bestOnly', best) : t('kite.layers.bestThen', { ...best, then: goes }) };
        };
        /** The stars their last flight of this song won: as its end card gave them, or by its rings where that card is gone; null for one sung freely. */
        const lastWon = () => {
            if (ui.result?.praise && flown?.course.song.id === template.id) return ui.result.praise.won;
            const rings = friend.stack.at(-1)?.flight.rings;
            return rings?.length ? starsFor({ stars: [...rings].filter((ring) => ring === 'c').length, rings: rings.length }) : null;
        };
        /** Three ways of one weight, and the first is the one that helps most (Hillel, 2026-12-27): after one star, or with under half of it in tune, that flight again, and harmony last. Singing over their own last flight: a part by its rings, when one suits, or whatever sounds good; or on their own again. */
        const overWays = () => {
            const all = [...(ui.friend.parts ? [ui.friend.round ? { key: 'rings', name: t('kite.round.sing'), how: t('kite.round.singHow') } : { key: 'rings', name: t('kite.layers.harmony'), how: t('kite.layers.harmonyHow', { part: partSaid(ui.mine.part) }) }] : []), { key: 'free', name: t('kite.layers.along'), how: t('kite.layers.alongHow') }, aloneWay()];
            const off = ui.result?.praise && flown?.course.song.id === template.id && wavers(ui.result.tune);
            return lastWon() === 1 || off ? all.reverse() : all;
        };
        /** What the end card says of `n` voices, 2 to 4. */
        const layerWords = (n) => Object.fromEntries(Object.entries(LAYER_WORDS[n]).map(([name, key]) => [name, t(key)]));
        const thirdVoice = () => (ui.plusLayer.used > 2 ? t('kite.layers.addFourth') : t('kite.layers.addThird'));
        const otherWay = () => ways.find((way) => way.key !== ui.way);
        const friendName = () => ui.friend?.name ?? t('kite.with.friend');
        /** What Share is called after a flight with a friend: by their name, where it's one a button can hold. */
        /** On a phone on its side, beside "Hear you both": the short of `partToSend`, or null where there's no name for it. */
        const sendTo = () => (ui.low && !ui.shared && ui.friend?.name && !ui.friend.own && ui.friend.name.length <= 24 ? t('kite.with.sendTo', { name: ui.friend.name }) : null);
        const partToSend = () => (ui.friend?.name && !ui.friend.own && ui.friend.name.length <= 24 ? t('kite.with.sendPart', { name: ui.friend.name }) : t('kite.with.sharePart'));
        /** Someone's flight that's only to watch now (`ui.paused`), as it's said: never of money. */
        const pausedWords = () => (ui.paused.name ? t('kite.with.paused', { name: ui.paused.name }) : t('kite.with.pausedUnnamed'));
        const pausedPage = () => sitePageUrl(`/h/${encodeURIComponent(ui.paused.id)}`);
        const songUrl = () => sitePageUrl(`/songs/${song.id}`, locale.lang);
        /** No voice was heard and no ring caught: nothing to watch or to share, so to fly again is the one thing to do. */
        const nothingSung = () => ui.take === false && !ui.canWatch && !ui.result?.stars;
        const onCard = () => (ui.low ? ON_LOW : ui.side ? ON_SIDE : ui.wide ? ON_WIDE : ui.short ? ON_SHORT : ON_CARD);
        let stillOf = null; // the flight the still kept is of
        const stillWanted = () => !!(ui.sharing || ui.plusLayer);
        watch(stillWanted, (wanted) => wanted && fileStill());
        /** This song's own land, or a still of the flight just flown over it: never one with a friend's plane in it. */
        const hereSeen = () => (stillOf === flown && !(flown?.friend && !flown.friend.own) ? ui.still : null) ?? landOf(course.song);
        /**
         * The one next step on an end card (Hillel's redesign, 2026-12-24), never two, the first of these there is: their AI choir when there's news of it; an account,
         * for a guest's recording; its hardest line again, after two stars; one thing to do better in it, when it went well but plainly shows one (every other time, tellWell); the harmony, over the flight just flown; a choir of them, once they've sung that;
         * else the harmony again, or a part's page. The harmony, or a voice more over their own flights, comes from two stars up, and nothing does when no voice was
         * heard. An array of one or none, for the card to draw.
         * The first harmony of all, after the song everyone starts on, is a round (flight-songs.js, firstRound).
         * After one star it's what helps, before an account is asked for (Hillel, 2026-12-27): headphones in place of a speaker, the hardest line, or an easier song.
         * So it is with little in tune, whatever the stars (flight-again.js, astray). Under half in tune, a real singer with them comes before all of that, where one sang it in their key,
         * and a voice over themselves waits (flight-praise.js, wavers). So it does under three quarters (mayHarmonize): their AI choir, the tune with a real singer, or the part
         * by itself with the band leads in its place, and the harmony is where it always is, under Fly again (Hillel: singing again, they choose it themselves).
         */
        function nextOn() {
            const { line, fly: part, alone, learn, together } = ui.result;
            if (together) return ui.layers?.all && ui.layers.voices < 4 && (!ui.result.rings || mayHarmonize(ui.result)) ? [moreVoice()] : []; // sung freely it has no rings to go by
            const choir = choirNow().state;
            const round = ui.take !== false && !!part && nextOf([flown.part]) === part; // in a round the harmony is the tune again, coming in later
            const said = part && { name: round ? t('kite.next.round') : ui.take === false ? t('kite.next.partAlone', { part: partSaid(part) }) : t('kite.next.part', { part: partSaid(part) }), what: ui.take === false ? t('kite.next.partAloneHow') : onSpeaker() ? t('kite.layers.speakerEnd') : round ? t('kite.round.singHow') : canTaste(part, round) ? hearHow() : t('kite.next.partHow'), label: round ? t('kite.next.roundGo') : ui.take === false ? t('kite.end.flyPart', { part: partSaid(part) }) : t('kite.layers.addPart', { part: partSaid(part) }), drawn: 'rings', off: !!picker.busy || (ui.take !== false && !ui.canWatch), attrs: { 'data-kite-fly-part': '' }, go: () => flyPart(part), ...(canTaste(part, round) ? { later: ui.tasting ? t('kite.next.hearStop') : t('kite.next.hear'), laterAttrs: { 'data-kite-taste': ui.tasting ?? '', 'aria-busy': ui.tasting === 'opening' }, then: () => tasteBoth(part, round) } : {}) };
            if (['ready', 'making', 'failed'].includes(choir)) return [{ is: 'choir' }];
            const off = astray(ui.result.tune); // whatever the stars, what helps is a line with its tune under them
            const better = line?.advice;
            const again = line && ui.take !== false && { name: off && !onSpeaker() ? t('kite.next.lineTune') : better ? t((line.well ? WELL : ADVICE)[better]) : t('kite.next.line'), what: line.words || null, label: t('kite.next.lineGo'), drawn: 'line', off: !ui.canWatch, attrs: { 'data-kite-fly-line': '' }, go: flyLine };
            if (ui.result.praise?.unheard) return []; // the one thing to do is to fly again
            const lead = leadNext();
            const withThem = lead && !(onSpeaker() && ui.phonesAsked) && { name: onSpeaker() ? t('kite.next.phones') : lead.name ? t('kite.next.with', lead) : t('kite.next.withSinger'), what: lead.name ? t('kite.next.withHow', lead) : t('kite.next.withSingerHow'), label: onSpeaker() ? t('kite.next.otherGo') : t('kite.next.withGo'), drawn: onSpeaker() ? 'phones' : 'voices', off: !!picker.busy, attrs: { 'data-kite-lead': '' }, go: singWithLead };
            if (withThem && wavers(ui.result.tune)) return [withThem];
            const low = ui.result.praise?.won === 1 || off;
            const phones = onSpeaker() && !ui.phonesAsked && { name: t('kite.next.phones'), what: ui.take === false ? t('kite.next.phonesHow') : t('kite.next.phonesOver'), label: t('kite.next.otherGo'), drawn: 'phones', attrs: { 'data-kite-try-phones': '' }, go: tryHeadphones };
            if (low) {
                if (phones) return [phones];
                if (again) return [again];
                if (ui.easier) return [{ name: t('kite.next.easier', { song: flownTitle(ui.easier) }), what: t('kite.next.easierHow'), label: t('kite.next.easierGo'), drawn: 'line', off: !!picker.busy, attrs: { 'data-kite-easier': ui.easier.id }, go: flyEasier }];
            }
            if (inviteNow()) return [{ is: 'keep' }];
            if (phones && ui.result.moved && !ui.phonesEver) return [phones]; // to hear the key they lost
            if (again) return [again];
            const sung = said && mayHarmonize(ui.result) && firstRound(picker.songs, song.id, record.best);
            if (sung) return [{ name: t('kite.next.firstRound'), what: t('kite.next.firstRoundHow', { song: flownTitle(sung) }), label: t('kite.next.easierGo'), drawn: 'rings', off: !!picker.busy, attrs: { 'data-kite-first-round': sung.id }, go: () => flyOther(sung) }];
            if (said && !record.best[`${song.id}/${part}`]) return [said];
            if (choir === 'offer') return [{ is: 'choir' }];
            if (said) return [said];
            if (withThem) return [withThem];
            if (alone) return [{ name: t('kite.next.partAlone', { part: partSaid(alone) }), what: t('kite.next.partAloneHow'), label: t('kite.end.flyPart', { part: partSaid(alone) }), drawn: 'rings', off: !!picker.busy, attrs: { 'data-kite-fly-alone': alone }, go: () => flyPart(alone, { alone: true }) }];
            if (ui.result.moved) return []; // the tune isn't theirs yet, so no harmony to learn: Fly again and Another song are the way on
            return [{ name: learn ? t('kite.next.learn', { part: partSaid(learn) }) : t('kite.next.learnAny'), what: null, label: t('kite.next.learnGo'), drawn: 'learn', href: learn ? partUrl() : songUrl(), target: siteLinkTarget(), attrs: { 'data-kite-song': '' }, go: () => count('kite_song') }];
        }
        const moreVoice = () => ({ name: isPlus() ? t('kite.next.voice') : ui.layers.voices > 2 ? t('kite.next.fourth') : t('kite.next.third'), what: isPlus() ? t('kite.next.voiceHow') : t('kite.next.upToFour'), label: t('kite.next.voiceGo'), drawn: 'voices', plus: !isPlus(), off: !ui.canWatch, attrs: { 'data-kite-add-voice': '' }, go: addVoice });
        /** And after a flight with a friend's: an account, else the other way of singing with them. */
        function nextWith() {
            if (ui.result.praise?.unheard) return [];
            if (inviteNow()) return [{ is: 'keep' }];
            if (!ui.friend.parts) return [];
            const rings = otherWay().key === 'rings';
            return [{ name: rings ? t('kite.next.otherRings') : t('kite.next.otherFree'), what: t(otherWay().how), label: t('kite.next.otherGo'), drawn: rings ? 'rings' : 'line', attrs: { 'data-kite-other-way': '' }, go: () => play(otherWay().key) }];
        }
        const rowOf = ({ go, then, ...row }) => row; // i18n-ignore: what the row is told; `go` and `then` are what its two buttons do
        const againWords = () => (!ui.result.together ? t('kite.end.again') : ui.result.part ? t('kite.layers.redo', { part: partSaid(ui.result.part) }) : t('kite.layers.redoFree'));
        /** A small picture, tall as a phone, of this part of the canvas and the words over it, as the saved video has them: only straight after a frame is drawn, as it isn't kept a moment longer. */
        function pictured({ x, y, wide, tall }) {
            const small = Object.assign(document.createElement('canvas'), { width: 360, height: 640 });
            const g = small.getContext('2d');
            g.drawImage(canvas.value, x, y, wide, tall, 0, 0, 360, 640);
            const over = words.value?.$el.querySelector?.('canvas'); // the same place on the page, at a sharpness of its own
            if (over?.width) {
                const [across, down] = [over.width / canvas.value.width, over.height / canvas.value.height];
                g.drawImage(over, x * across, y * down, wide * across, tall * down, 0, 0, 360, 640);
            }
            return small;
        }
        /**
         * The flight's own picture, for "Fly again" and beside Share's video: the plane in a ring just caught, one from a third of the way on
         * and, if there is one, another as the night comes, made a file only after the singing. `stillBox` places the plane clear of the play sign that goes over it (components/flight-share.js); a ring with no room for that waits for the next,
         * and one that fills it is kept only until a roomier comes.
         */
        let ringStill = { of: null, at: null, picture: null, kept: 0, next: 0 }; // of: the flight's state; at: when its latest ring was caught; kept, next: 1 for the first picture, 2 for the later one
        function ringCaught(beat, time) {
            if (ringStill.of !== state) ringStill = { of: state, at: null, picture: null, kept: 0, next: 0 };
            const next = beat > course.beats * 0.7 ? 2 : beat > course.beats / 3 ? 1 : 0;
            if (next > ringStill.kept && !course.only) Object.assign(ringStill, { at: time, next });
        }
        function stillAtRing(time) {
            if (ringStill.of !== state || ringStill.at === null || time - ringStill.at < 90 || !scene) return; // a moment on, the ring has lit
            ringStill.at = null;
            const box = stillBox(scene.inSight().plane, canvas.value);
            try {
                if (box?.roomy) Object.assign(ringStill, { picture: pictured(box), kept: ringStill.next });
                else if (box && !ringStill.picture) ringStill.picture = pictured(box);
            } catch (error) {
                console.info('No still of the ring', error?.message ?? error);
            }
        }
        /** Picked after the last note, once: the ring's, else the fireworks at their fullest. Without either, the song's land stands in. */
        let picked = { of: null, picture: null };
        function takeStill() {
            if (picked.of === flown || !flown || (ui.layers && !ui.layers.all)) return; // gone back to one, the picture is still of both
            const caught = ringStill.of === state ? ringStill.picture : null;
            if (!caught && !((scene?.since() ?? 0) >= STILL_AT)) return;
            const from = canvas.value;
            const wide = Math.min(from.width, (from.height * 9) / 16);
            const tall = (wide * 16) / 9;
            try {
                picked = { of: flown, picture: caught ?? pictured({ x: (from.width - wide) / 2, y: (from.height - tall) / 2, wide, tall }) };
            } catch (error) {
                console.info('No still of the flight', error?.message ?? error);
                picked = { of: flown, picture: null };
            }
            if (stillWanted()) fileStill();
        }
        /**
         * And made a file only when it's to be seen (Share, Plus's sheet), or once the end has come to rest: that waits for all the graphics card still has
         * to draw, and among the fireworks they stood still for it (measured 2026-12-25: 40 to 150 ms on a computer).
         */
        function fileStill() {
            if (!picked.picture || picked.of !== flown || stillOf === flown) return;
            stillOf = flown;
            try {
                picked.picture.toBlob((blob) => {
                    if (!blob || left || stillOf !== flown) return;
                    dropStill();
                    ui.still = URL.createObjectURL(blob);
                }, 'image/jpeg', 0.82);
            } catch (error) {
                console.info('No still of the flight', error?.message ?? error);
            }
        }
        /** Their own night sky at its fullest, for behind Share and Plus (flight-veil.js): kept straight after that frame is drawn, one for a flight. */
        let night = { of: null, still: null };
        function keepNight() {
            if (!flown || !scene) return;
            const since = scene.since();
            // Under the fireworks (on a slow device the first frame after that moment, as long as it's still night), and once more when the last of them has fallen, for a calmer one, where the northern lights have the sky then.
            const first = night.of !== flown;
            const now = first ? since >= STILL_AT && since < CALM_AT + 1 && ui.drawn && !ui.lost : !night.calm && scene.waits && since >= CALM_AT && since < CALM_AT + 1;
            if (!now) return;
            try {
                night = { of: flown, still: sharpStill(canvas.value), calm: since >= CALM_AT };
            } catch (error) {
                console.info('No still of the night', error?.message ?? error);
                night = { ...night, of: flown, calm: true };
            }
        }
        function dropStill() {
            if (ui.still) URL.revokeObjectURL(ui.still);
            ui.still = null;
        }
        const partUrl = () => sitePageUrl(`/songs/${song.id}/${ui.result.learn}`, locale.lang);
        const notes = () => JSON.stringify((course?.notes ?? []).flatMap((ring, i) => everyNote([ring]).map((note) => [note.beat, note.length, note.midi, i])));
        // Which mic is sung into, once the browser gives names; a choice only with two real ones (Hillel, 2026-12-23: "just one device to drop doesn't make sense"; flight-mics.js).
        const device = isAppleMobile() ? 'apple' : /Android/.test(navigator.userAgent) ? 'android' : null;
        const micsNow = computed(() => micsHere(micChoices(), { chosen: [currentMicId(), ui.sungInto, local.get('stackapella.mic')], device }));
        const micName = (mic) => (mic.plain ? t('micHelp.yourMic') : mic.label);
        watch(currentMicId, (id) => id && (ui.sungInto = id));
        // The other one taken away while they choose: nothing is left to choose.
        watch(() => micsNow.value.mics.length, (many) => (ui.phase === 'mic' || ui.micHeld) && !ui.switching && many < 2 && micDone());
        return {
            cardIn, cardNow, saidOf, cardComes: comes, cardFollows, cardBack, cardSettles: (el, done) => (ui.folded ? done() : settles(el, done)), sheetAt, cardGoes: goes, paper: PAGE,
            canvas, height, words, ui, notSaved, unsavedPart: () => flown.slot.id, saveAgain: (id = flown.slot.id) => saveAgain(id), notSavedWords, record, allowed, unreachable, ask, t, boldParts, navigate, dress: DRESS, sky: SKY, micsNow, micName, harmonyFlown, look: 'watercolor',
            audio, voiceLine: VOICE_LINE * 100, pickMic, useMic, micDone,
            endAt: () => (ui.low || ui.side ? 'justify-start' : 'justify-center px-4'), endFoot: () => (ui.side ? END_SIDE : END_FOOT), endCard: (wide = false) => (ui.low ? LOW_CARD : ui.side ? SIDE_CARD : wide && ui.wide ? WIDE_CARD : END_CARD), onCard, nothingSung, again, nextOn, nextWith, rowOf, againWords,
            bellsLeft: () => starBells.map((at) => at - engine.ctx.currentTime),
            outTo: () => t(course.only ? 'kite.line.done' : 'kite.air.toStart'),
            song, picker, closePicker, leaveRoute, pickSong, anotherSong, lineDone, partName, partSaid,
            play, partToSend, sendTo, hereSeen, titleAt, headAt, startAt, facts, oneWay, stuck, sayHow, sayBest, askBest, signInHref, today, sayToday, pickToday, bareUnder, nameLook, startLook, toSay, aside, ASIDE, four: () => fourToFly(picker.songs, locale.lang), begin: START, titleTop: TITLE_TOP, back, inside, backWord, heardOn, kindUntold, planeTo, planeAt, leadSight, changeListening, chooseListening, pictureLost, pictureBack, reload: async () => (await mayReload()) && location.reload(), calm: still(), watchFlight, friendName, flyAlone, pausedWords, pausedPage, ways, otherWay, partsBeside, otherParts, countSaid: () => t('kite.tone.wait', { count: Array.from({ length: course.countIn }, (_, i) => formatNumber(i + 1)).join(', ') }), changePart, startPart, flyFreely, toggleWatch, tapped, holdWatch, goOnWatching, far, flyOver, behindWhat, herFirst, sheUnder, playBehind, closeWatch, shareFlight, closeShare, linked, keepLayers, startOver, flownAddress: () => (flown?.slot ? `/fly-the-song?flown=${encodeURIComponent(flown.slot.id)}` : '/fly-the-song'), overWays, layerWords, thirdVoice, onSpeaker, savedWhere, guestHere, inviteNow, askedToKeep, inviteLater, keepShown, signUpToKeep, moreSongs, recordedWhere, sayRecorded, mustSay, newHere, askToDelete, keepIt, deleteIt, goBack, siteLinkTarget, notes,
            flown: () => flown, template: () => template, choirNow, behindChoice, askChoir, askedChoir, hearChoir, choirMinutes: () => flown.choirAbout.minutes,
            start: () => start, course: () => course, goesFrom: () => aloft?.line?.sings ?? course.notes[0].beat, waiting: () => waits && { now: waits.waiting, cuts: waits.cuts }, measure: () => ({ position: film?.sound.position() ?? null, since: scene?.since() ?? null, song: film?.sound.position() ?? (engine.ctx ? flightPosition() : null), picture: scene?.drawn() ?? null, sky: state?.sky ?? null, beside: beside?.seen().map(({ y }) => y) ?? [], moves: state?.moves ?? [], plane: state?.y ?? null, hung: scene && course ? scene.framed().heightOf(Math.max(...course.notes.map(({ midi }) => midi))) : null }), sight: () => scene?.inSight() ?? null, madeWith: () => asMade,
        };
    },
    template: `
        <div v-if="allowed" class="fixed inset-0 select-none overflow-hidden" style="color: #3b2c2a; z-index: 40; overflow: clip;" :style="{ fontFamily: dress.font, background: ui.sheet ? 'transparent' : paper }" @click="cardNow"
            :data-kite="ui.phase === 'ready' && !ui.shown ? 'loading' : ui.phase" :data-kite-song-id="song.id" :data-kite-part="song.part" :data-kite-look="look" :data-kite-start="start()" :data-kite-spb="course()?.secondsPerBeat" :data-kite-notes="notes()" :data-kite-y="ui.y" :data-kite-land="ui.land" :data-kite-through="ui.through" :data-kite-rings="course()?.notes.length" :data-kite-open="course()?.open" :data-kite-error="ui.error" :data-kite-ring-states="ui.rings" :data-kite-forks="ui.forks" :data-kite-boost="ui.boost" :data-kite-watching="ui.watch" :data-kite-held="ui.held" :data-kite-drawn="ui.drawn && !ui.painting ? '' : null" :data-kite-staff="ui.written ? 'notes' : 'bars'">
            <!-- Clipped, not only hidden: a card's torn edge reaches past the foot, and a focus there must not scroll the whole game up a pixel. -->
            <canvas ref="canvas" role="img" tabindex="-1" :aria-label="t('kite.air.picture')" :key="ui.canvas" class="absolute inset-0 h-full w-full" style="display: block; outline: none;" :style="{ opacity: ui.drawn ? 1 : 0, transition: ui.drawn ? 'opacity ' + ui.fade + 's ease' : 'none' }" @webglcontextlost="pictureLost" @webglcontextrestored="pictureBack"></canvas>
            <FlightWatch v-if="ui.phase === 'watching'" :state="ui.watch" :far="far()" :beside="ui.watch === 'paused' ? planeTo() : 0" :keeps="ui.watch === 'paused' ? planeAt() : null" @toggle="toggleWatch" @again="watchFlight" @close="closeWatch">
                <FlightBehind v-if="behindWhat().length > 1" :choices="behindWhat()" :on="ui.behind" :busy="ui.behindBusy" @choose="playBehind" />
            </FlightWatch>
            <template v-if="ui.phase === 'flying'">
                <FlightTouch @toggle="tapped" />
                <FlightBar :far="far()" :out-to="outTo()" :out-attrs="{ 'data-kite-back': '' }" :pause-attrs="{ 'data-flight-pause': '' }" @out="back" @pause="tapped" />
                <FlightPaused v-if="ui.held === 'held' && !ui.listening && !ui.micHeld" :unheard="ui.quietLine" :no-sound="ui.noSound" :mic="ui.quietLine && micsNow.using ? micName(micsNow.using) : null" :other-mics="micsNow.mics.length > 1" @mic="pickMic" :far="far()" :beside="planeTo()" :keeps="planeAt()" :again="!course().only" :out-to="ui.low && ui.quietLine ? t('kite.air.exit') : outTo()" :clears="far().passed" :listens="course().only ? null : onSpeaker() ? t('kite.sound.speakers') : t('kite.sound.headphones')" :loud="!!onSpeaker()" @on="tapped" @again="flyOver" @listen="changeListening" @out="back" />
            </template>
            <div v-if="!['watching', 'flying'].includes(ui.phase)" class="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2" style="z-index: 1; padding: max(10px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 0 max(14px, env(safe-area-inset-left));">
                <button type="button" class="fly-chip fly-back pointer-events-auto" :class="{ 'is-round': inside }" :aria-label="inside ? t('kite.toStart') : null" @click.stop="back" data-kite-back><Icon name="back" :size="20" /><span v-if="!inside" translate="no">{{ backWord() }}</span></button>
            </div>
            <p class="sr-only" aria-live="polite" data-kite-said>{{ ui.said }}</p>
            <p v-if="ui.count" class="sr-only" :data-kite-count="ui.count">{{ t('countIn.label') }}</p>
            <p v-if="ui.pace" class="pointer-events-none absolute left-0 px-2 text-xs tabular-nums" style="bottom: env(safe-area-inset-bottom); z-index: 1; color: #fff; background: rgba(20, 16, 30, 0.6);" translate="no" data-kite-pace>{{ ui.pace }}</p>
            <!-- The first moment: the plane on the grass, the singer's own note. -->
            <Transition :css="false" @enter="cardFollows" @leave="cardGoes"><div v-if="ui.phase === 'tone' || (ui.found && ui.phase === 'settling')" class="pointer-events-none absolute inset-x-0 px-4 text-center" style="top: 17%; outline: none;" tabindex="-1" data-kite-tone>
                <FlightNote :found="ui.found" :held="ui.tone" :tip="ui.tip" :friend="!!ui.friend" :count="course().countIn" :calm="calm" />
                <button v-if="micsNow.mics.length > 1 && !ui.found" type="button" class="fly-chip pointer-events-auto mt-4" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="16" class="shrink-0" /><span class="truncate" translate="no">{{ micName(micsNow.using) }}</span><span class="shrink-0 underline">{{ t('capture.change') }}</span></button>
                <p v-else-if="ui.tip === 'close' && micsNow.using && !ui.found" class="fly-chip mt-4" data-kite-mic-name><Icon name="mic" :size="16" class="shrink-0" /><span class="truncate" translate="no">{{ micName(micsNow.using) }}</span></p>
            </div></Transition>
            <!-- Which way when off the note, for a screen reader. -->
            <FlightHeight v-if="ui.phase === 'flying'" ref="height" />
            <!-- Low, under the lowest word there can be (flight-frame.js). -->
            <div v-if="ui.lost && ui.phase === 'flying' && !ui.held" class="fly-lost" role="status" data-kite-lost><p>{{ ui.notBack ? t('kite.notBack') : t('kite.lost') }}</p></div>
            <p v-if="ui.note" class="pointer-events-none absolute" style="right: max(12px, env(safe-area-inset-right)); transform: translateY(-50%);" :style="{ top: ui.note.top + '%' }" aria-hidden="true" translate="no" data-kite-note><span class="inline-block px-3 py-1 text-lg font-bold" :style="dress.pill">{{ ui.note.name }}</span></p>
            <Transition :css="false" @enter="cardComes" @leave="cardGoes"><FlightWords v-if="['tone', 'settling', 'flying', 'watching'].includes(ui.phase)" ref="words" /></Transition>
            <!-- What's asked or chosen opens over the sky, as the options do, so the plane stays in sight. -->
            <FlightSheet v-if="ui.phase === 'route' || (ui.held === 'held' && ui.listening)" :beside="ui.phase === 'flying' ? planeTo() : 0" :keeps="ui.phase === 'flying' ? planeAt() : null" :deep="ui.phase === 'flying'" :label="'kite-route'" :about="ui.phase === 'flying' ? 'kite-route-here' : mustSay() ? 'kite-route-kept' : null" :width="560" @close="leaveRoute" data-kite-route>
                <h2 id="kite-route" class="fly-title">{{ t('kite.route.title') }}</h2>
                <FlightListen :on="kindUntold() ? null : heardOn()" :later="!ui.listening" :untold="kindUntold()" :with="ui.friend?.own ? t('kite.route.own') : ui.friend ? t('kite.route.friend', { name: friendName() }) : t('kite.route.wired')" :after="ui.friend ? t('kite.route.atEnd') : t('kite.route.speakers')" @choose="chooseListening" />
                <p v-if="ui.phase === 'flying'" id="kite-route-here" class="fly-small">{{ t('kite.route.fromHere') }}</p>
                <!-- Before the mic is opened, that the singing is recorded and where it stays: asked here, the start needn't say it. -->
                <p v-else-if="mustSay()" id="kite-route-kept" class="fly-foot is-told" data-kite-recorded><Icon name="lock" :size="17" class="shrink-0" /><span class="fly-foot-words"><template v-for="(part, i) in boldParts(recordedWhere())" :key="i"><a v-if="part.bold" class="fly-link" :href="signInHref()" data-kite-sign-in @click.prevent="navigate(signInHref())">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></span></p>
            </FlightSheet>
            <FlightSheet v-if="ui.phase === 'mic' || (ui.held === 'held' && ui.micHeld)" :beside="ui.phase === 'flying' ? planeTo() : 0" :keeps="ui.phase === 'flying' ? planeAt() : null" :deep="ui.phase === 'flying'" :label="'kite-mic'" :width="560" @close="micDone" data-kite-mic>
                <h2 id="kite-mic" class="fly-title">{{ t('studio.chooseMic') }}</h2>
                <div class="fly-choices" role="radiogroup" aria-labelledby="kite-mic" data-kite-mics>
                    <FlightChoice v-for="(m, i) in micsNow.mics" :key="m.deviceId" :name="m.systemDefault && !m.plain ? t('mic.systemDefaultNamed', { name: m.label }) : micName(m)" raw icon="mic" :on="micsNow.using.deviceId === m.deviceId" :first="!micsNow.using.deviceId && i === 0" :current="t('kite.route.current')" :off="ui.switching" :data-kite-mic-pick="m.deviceId" @choose="useMic(m.deviceId)" />
                </div>
                <div>
                    <div class="fly-meter" role="meter" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="ui.level" :aria-label="t('mic.level')" data-kite-mic-level><div :class="{ 'is-heard': ui.level >= voiceLine }" :style="{ width: ui.level + '%' }"></div></div>
                    <p class="fly-small mt-2" aria-hidden="true">{{ t(ui.level >= voiceLine ? 'meter.hearing' : 'meter.listening') }}</p>
                </div>
                <p v-if="ui.micFailed" class="fly-text" style="font-weight: 600;" role="alert">{{ t('kite.refused') }}</p>
                <button type="button" class="fly-btn w-full" :disabled="ui.switching" data-kite-mic-done @click="micDone">{{ t('common.done') }}</button>
            </FlightSheet>
            <!-- The part found for them, while its rings are painted: named, and the count comes by itself. Every part, and Start, for who would rather choose. Sung freely instead, any time. -->
            <div v-if="ui.phase === 'part'" class="pointer-events-none absolute inset-0 flex items-start justify-center px-4" :style="{ paddingTop: sky }">
                <div v-if="!ui.picking" class="fly-sheet fly-ask pointer-events-auto" data-kite-your-part>
                    <div role="status">
                        <p v-if="ui.heard" class="fly-text is-said">{{ t('kite.tone.found') }}</p>
                        <p class="fly-title">{{ t('kite.with.yours', { part: partName(ui.mine.part) }) }}</p>
                    </div>
                    <p class="fly-text">{{ ui.painting ? t('kite.painting') : countSaid() }}</p>
                    <button v-if="partsBeside().length > 1" type="button" class="fly-link" data-kite-other-parts @click="otherParts">{{ t('kite.with.otherPart') }}</button>
                    <button v-else type="button" class="fly-link" data-kite-other-parts @click="flyFreely">{{ t('kite.with.free') }}</button>
                </div>
                <div v-else class="fly-sheet fly-ask pointer-events-auto" role="dialog" aria-labelledby="kite-part" data-kite-part-card>
                    <p id="kite-part" class="fly-title" aria-live="polite">{{ t('kite.with.yours', { part: partName(ui.mine.part) }) }}</p>
                    <p class="fly-text" data-kite-part-line>{{ ui.mine.leans === 'low' ? t('kite.with.low') : ui.mine.leans === 'high' ? t('kite.with.high') : t('kite.with.rings') }}</p>
                    <div v-if="partsBeside().length > 1" class="fly-seg mx-auto w-fit max-w-full flex-wrap" role="radiogroup" :aria-label="t('kite.with.parts')">
                        <button v-for="key in partsBeside()" :key="key" type="button" role="radio" :aria-checked="ui.mine.part === key" :disabled="ui.joining" :data-kite-part-pick="key" @click="changePart(key)">{{ partName(key) }}</button>
                    </div>
                    <button type="button" class="fly-btn w-full" :disabled="ui.joining" :aria-busy="ui.joining" data-kite-part-start @click="startPart">{{ ui.joining && ui.painting ? t('kite.painting') : t('kite.with.go') }}</button>
                    <button type="button" class="fly-link" :disabled="ui.joining" data-kite-part-free @click="flyFreely">{{ t('kite.with.free') }}</button>
                </div>
            </div>
            <!-- The whole picture does what the one button does. -->
            <FlightStartTouch v-if="(ui.phase === 'ready' || (ui.phase === 'refused' && !stuck())) && ui.shown && oneWay() && !picker.open && !picker.busy" @start="play()" />
            <FlightLead v-if="ui.phase === 'ready' && ui.shown && ui.drawn && !ui.friend && !picker.open" :key="ui.canvas" :sight="leadSight" />
            <div class="pointer-events-none absolute inset-0 overflow-hidden" data-kite-painting></div><!-- the song's own watercolor is washed away here, under the start (js/fly-song-painting.js) -->
            <FlightPicker v-if="picker.open && ui.phase === 'ready'" :songs="picker.songs" :four="four()" :facts="picker.facts" :current="song.id" :busy="picker.busy" :failed="picker.failed" :more="moreSongs()" @more="navigate($event)" @pick="pickSong" @close="closePicker" />
            <!-- While it opens there's only the picture: its name is said, not shown. -->
            <PaperOpening v-if="ui.phase === 'loading'" />
            <!-- The start, as Hillel drew it (2026-12-23): the painting whole on its paper, the song's name in its sky, one button at the foot with the sound under it, and no card between. -->
            <Transition :css="false" @enter="cardBack" @leave="cardGoes"><div v-if="['ready', 'starting', 'refused', 'noDrawing'].includes(ui.phase) && !picker.open" class="pointer-events-none absolute inset-0 flex flex-col items-center justify-between gap-3 px-4" :style="{ paddingTop: ui.tiny ? '4px' : ui.low ? 'max(10px, env(safe-area-inset-top))' : titleTop, paddingBottom: ui.wide ? 'max(clamp(14px, 5.5vh, 50px), env(safe-area-inset-bottom))' : ui.tiny ? 'max(6px, env(safe-area-inset-bottom))' : 'max(12px, env(safe-area-inset-bottom))', ...(aside() ? ASIDE : {}), ...cardIn() }" :data-aside="aside() ? '' : null" data-kite-intro>
                <div class="flex w-full min-h-0 flex-col items-center gap-3">
                    <div ref="headAt" class="relative flex max-w-full flex-col items-center text-center" :style="{ gap: ui.low || ui.short ? '6px' : ui.wide ? '14px' : '10px', }" data-kite-name>
                        <div ref="titleAt" :style="{ padding: '0 8px', maxWidth: ui.low && !aside() ? 'calc(100vw - 270px)' : '100%', ...bareUnder }">
                            <h1 :style="begin.game">{{ t('kite.title') }}</h1>
                            <p v-if="ui.title" class="max-w-full" :style="nameLook()" translate="no" data-kite-song-name>{{ ui.title }}</p>
                            <p v-if="ui.friend && !ui.friend.own" class="fly-name" style="font-size: 1.125rem;" data-kite-with>{{ t('kite.with.who', { name: friendName() }) }}</p>
                            <p v-else-if="!ui.friend && harmonyFlown()" class="fly-name" style="font-size: 1.125rem;" data-kite-part-name>{{ partName(song.part) }}</p>
                        </div>
                        <!-- What the song is to fly, what they've done with it, and the way to another. -->
                        <div v-if="ui.title && (!ui.friend || ui.friend.own)" class="fly-chip fly-facts pointer-events-auto" data-kite-facts>
                            <span v-if="facts.said" class="fly-of" :class="{ 'is-spare': facts.best }" data-kite-fact="rings">{{ facts.said }}</span>
                            <span v-if="facts.best" class="fly-best" data-kite-fact="best"><Icon name="starFilled" :size="17" class="shrink-0" style="color: #d08f1f;" /><template v-if="ui.tiny || ui.narrow"><span aria-hidden="true">{{ t('kite.fact.bestBare', facts.best) }}</span><span class="sr-only">{{ t('kite.fact.best', facts.best) }}</span></template><template v-else>{{ ui.wide ? t('kite.fact.best', facts.best) : t('kite.fact.bestShort', facts.best) }}</template></span>
                            <button type="button" aria-haspopup="dialog" :disabled="ui.phase === 'starting'" data-flight-choose @click="anotherSong">{{ t('kite.songs.change') }}<Icon name="chevron" :size="18" class="shrink-0" style="rotate: -90deg;" /></button>
                        </div>
                        <FlightToday v-if="!toSay() && sayToday()" :key="today.id" :song="today" :why="record.today.why" :low="ui.low" :busy="ui.phase === 'starting' || !!picker.busy" @pick="pickToday" />
                    </div>
                    <!-- Only when there's something to say, or two ways to choose from: with a friend, or over their own last flight. -->
                    <div v-if="toSay()" class="fly-sheet fly-say pointer-events-auto" :class="{ 'has-ways': ui.friend?.parts || ui.friend?.own, 'has-three': ui.friend?.own && ui.friend.parts }" data-kite-say>
                    <!-- Flown before: over their last flight, in harmony or along with it (docs/fly-replay-plan.md). -->
                    <div v-if="ui.friend?.own && ui.straight && ui.phase === 'starting'" data-kite-straight>
                        <p class="fly-text is-said">{{ ui.way === 'rings' && ui.friend.round ? t('kite.round.sing') : ui.way === 'rings' && ui.mine ? t('kite.layers.singPart', { part: partSaid(ui.mine.part) }) : t('kite.layers.along') }}</p>
                        <p v-if="ui.painting" class="fly-small" role="status">{{ t('kite.painting') }}</p>
                    </div>
                    <template v-else-if="ui.friend?.own && ui.phase !== 'noDrawing' && !stuck()">
                        <p id="kite-over" class="fly-text is-said" data-kite-over>{{ t('kite.layers.ask') }}</p>
                        <div class="fly-ways" :class="{ 'is-three': ui.friend.parts }" role="group" aria-labelledby="kite-over">
                            <button v-for="way in overWays()" :key="way.key" type="button" :class="{ 'is-away': ui.phase === 'starting' && ui.way !== way.key }" class="fly-btn" :disabled="ui.phase === 'starting'" :aria-busy="ui.phase === 'starting' && ui.way === way.key" :data-kite-start-button="way.key" :data-kite-alone="way.key === 'alone' ? '' : null" @click="way.key === 'alone' ? startOver() : play(way.key)"><span class="fly-way-name">{{ ui.phase === 'starting' && ui.way === way.key && ui.painting ? t('kite.painting') : way.name }}</span><span class="fly-way-how">{{ way.how }}</span></button>
                        </div>
                        <p v-if="onSpeaker()" class="fly-small" data-kite-over-speaker>{{ t('kite.layers.speaker') }}</p>
                    </template>
                    <template v-else-if="ui.friend && !ui.friend.own && !stuck()">
                        <p v-if="!ui.friend.parts" class="fly-text">{{ t('kite.with.how') }}</p>
                        <p v-else id="kite-ways" class="fly-text is-said" data-kite-ways>{{ t('kite.with.ask', { name: friendName() }) }}</p>
                        <!-- With a friend's flight, two ways to sing under the question, neither the bigger: a written part by its rings, or whatever sounds good. At the foot they'd cover the plane. -->
                        <div v-if="ui.friend.parts && ui.phase !== 'noDrawing'" class="fly-ways" role="group" aria-labelledby="kite-ways">
                            <button v-for="way in ways" :key="way.key" type="button" :class="{ 'is-away': ui.phase === 'starting' && ui.way !== way.key }" class="fly-btn" :disabled="ui.phase === 'starting'" :aria-busy="ui.phase === 'starting' && ui.way === way.key" :data-kite-start-button="way.key" @click="play(way.key)"><span class="fly-way-name">{{ t(way.name) }}</span><span class="fly-way-how">{{ ui.phase === 'starting' && ui.painting && ui.way === way.key ? t('kite.painting') : t(way.how) }}</span></button>
                        </div>
                        <!-- And for who would only like to try the game: the song with nobody. -->
                        <button v-if="ui.phase !== 'noDrawing'" type="button" class="fly-btn is-line is-small w-full" :disabled="ui.phase === 'starting'" data-kite-alone @click="flyAlone">{{ t('kite.with.alone') }}</button>
                    </template>
                    <!-- Their link's song needs an account; this one doesn't (the coordinator, 2026-12-23: try it first, be asked at the end). -->
                    <p v-if="ui.locked && ui.phase !== 'noDrawing'" class="fly-text" role="status" data-kite-locked><template v-for="(part, i) in boldParts(t('kite.locked', { song: ui.locked.song }))" :key="i"><a v-if="part.bold" :href="ui.locked.to" data-kite-locked-account @click.prevent="navigate(ui.locked.to)">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></p>
                    <p v-if="ui.locked?.watch && ui.phase !== 'noDrawing'" class="fly-small"><a :href="ui.locked.watch" class="inline-flex min-h-11 items-center" data-kite-locked-watch>{{ t('kite.lockedWatch') }}</a></p>
                    <p v-if="ui.gone" class="fly-text is-said" role="status" data-kite-gone>{{ t('kite.with.gone') }}</p>
                    <p v-if="ui.paused" class="fly-text is-said" role="status" data-kite-paused>{{ pausedWords() }}</p>
                    <p v-if="ui.kept?.unsaved" class="fly-text is-said" data-kite-cut v-says="ui.kept.id">{{ notSavedWords(ui.kept) }} <button type="button" class="fly-link" data-kite-save-again @click="saveAgain(ui.kept.id)">{{ t('common.tryAgain') }}</button></p>
                    <p v-else-if="ui.kept" class="fly-text is-said" role="status" data-kite-kept>{{ t('kite.kept') }}</p>
                    <p v-if="ui.deleted && ui.phase === 'ready'" class="fly-text is-said" role="status" data-kite-deleted>{{ t('kite.delete.done') }}</p>
                    <p v-if="ui.stumbled && ui.phase === 'ready'" class="fly-text is-said" role="alert" data-kite-stumbled>{{ t('common.didntWork') }}</p>
                    <p v-if="ui.phase === 'refused'" class="fly-text is-said" role="alert" data-kite-refused>{{ t(ui.noMic) }}</p>
                    <p v-if="ui.elsewhere && ui.phase === 'ready'" class="fly-text is-said" role="status" data-kite-elsewhere>{{ t('kite.elsewhere') }}</p>
                    <p v-if="ui.phase === 'noDrawing'" class="fly-text is-said" role="alert" data-kite-no-drawing>{{ ui.why === 'load' ? t('common.loadFailed') : t('kite.noDrawing') }}</p>
                </div>
                    <FlightToday v-if="toSay() && sayToday()" :key="today.id" :song="today" :why="record.today.why" :low="ui.low" :busy="ui.phase === 'starting' || !!picker.busy" @pick="pickToday" />
                </div>
                <div class="pointer-events-auto flex w-full shrink-0 flex-col items-center" :style="{ gap: ui.tiny ? '4px' : ui.low || ui.short ? '8px' : '14px', maxWidth: ui.wide || ui.low ? '44rem' : '25rem' }" data-kite-foot>
                    <FlightMic v-if="['ready', 'refused'].includes(ui.phase)" :refused="ui.phase === 'refused'" :blocked="stuck()" @again="play()" />
                    <button v-if="ui.phase === 'noDrawing'" type="button" class="fly-btn w-full" data-kite-reload @click="reload">{{ t('common.tryAgain') }}</button>
                    <template v-else>
                        <!-- Sung before the world is painted: the button waits for it, and says so. -->
                        <button v-if="oneWay() && !stuck()" ref="startAt" type="button" class="fly-btn fly-big flex-col" :style="startLook()" :disabled="ui.phase === 'starting' || !!picker.busy" :aria-busy="ui.phase === 'starting'" :aria-describedby="[sayHow() && 'kite-how', sayBest() && 'kite-best'].filter(Boolean).join(' ') || null" data-kite-start-button @click="play()"><span :style="[begin.big, aside() && { fontSize: 'min(1.6875rem, 3.6vw)' }]">{{ ui.phase === 'starting' && ui.painting ? t('kite.painting') : ui.friend ? t('kite.with.start', { name: friendName() }) : t('kite.start') }}</span><span :style="begin.small">{{ ui.friend ? t('kite.with.startHow') : t('kite.startHow') }}</span></button>
                        <!-- Right under the button: how it's flown, and until we know they're on headphones that those are best (Hillel, 2026-12-24), where they're about to tap and never in the way of it. -->
                        <div v-if="ui.phase !== 'refused' && (sayHow() || sayBest())" class="fly-hints">
                            <p v-if="sayHow()" id="kite-how" class="fly-chip is-thin fly-how" data-kite-how>{{ t('kite.how') }}</p>
                            <component :is="askBest() ? 'button' : 'p'" v-if="sayBest()" id="kite-best" class="fly-chip is-thin fly-headphones" v-bind="askBest() ? { type: 'button', 'aria-haspopup': 'dialog', disabled: ui.phase === 'starting', onClick: changeListening, 'data-kite-listen-change': '' } : null" data-kite-best><Icon name="headphones" :size="20" class="shrink-0" /><span>{{ t('kite.sound.best') }}</span><Icon v-if="askBest()" name="chevron" :size="16" class="shrink-0" /></component>
                        </div>
                        <div v-if="ui.paused && ui.phase === 'ready'" class="fly-chip">
                            <a :href="pausedPage()" :target="siteLinkTarget()" data-kite-paused-hear>{{ ui.paused.name ? t('kite.with.hearFlight', { name: ui.paused.name }) : t('kite.with.hearFlightUnnamed') }}</a>
                        </div>
                        <!-- What they sing into and hear it on, each a tap to change, and that the singing is recorded and where it's kept. -->
                        <div v-if="!stuck()" class="flex w-full flex-col items-center" :style="{ gap: ui.tiny ? '4px' : ui.low ? '6px' : '10px' }" data-kite-sound>
                            <div class="flex w-full flex-wrap items-center justify-center" style="gap: 8px 10px;">
                                <button v-if="micsNow.mics.length > 1" type="button" class="fly-chip fly-mic min-w-0" :class="{ 'is-told': ui.unheard }" aria-haspopup="dialog" :disabled="ui.phase === 'starting'" data-kite-mic-change @click="pickMic"><Icon name="mic" :size="18" class="shrink-0" /><span class="fly-of fly-label">{{ t('kite.sound.micIs') }}</span><span class="min-w-0 truncate" translate="no">{{ micName(micsNow.using) }}</span><span class="sr-only">{{ t('capture.change') }}</span><Icon name="chevron" :size="16" class="shrink-0" /></button>
                                <p v-else-if="micsNow.using && (!newHere() || ui.unheard)" class="fly-chip fly-mic min-w-0" :class="{ 'is-told': ui.unheard }" data-kite-mic-name><Icon name="mic" :size="18" class="shrink-0" /><span class="fly-of fly-label">{{ t('kite.sound.micIs') }}</span><span class="min-w-0 truncate" translate="no">{{ micName(micsNow.using) }}</span></p>
                                <button v-if="!askBest() && ui.phase !== 'refused'" type="button" class="fly-chip min-w-0" aria-haspopup="dialog" :disabled="ui.phase === 'starting'" data-kite-listen-change @click="changeListening"><Icon :name="heardOn() === 'speakers' ? 'volume' : 'headphones'" :size="18" class="shrink-0" /><span v-if="heardOn()" class="fly-of fly-label">{{ t('kite.sound.on') }}</span><span class="min-w-0 truncate">{{ !heardOn() ? t('kite.route.ask') : heardOn() === 'speakers' ? t('kite.sound.speakers') : t('kite.sound.headphones') }}</span><span v-if="heardOn()" class="sr-only">{{ t('capture.change') }}</span><Icon name="chevron" :size="16" class="shrink-0" /></button>
                            </div>
                            <p v-if="sayRecorded()" class="fly-chip is-thin fly-recorded" data-kite-recorded><Icon name="lock" :size="17" class="shrink-0" /><span><template v-for="(part, i) in boldParts(recordedWhere())" :key="i"><a v-if="part.bold" :href="signInHref()" data-kite-sign-in @click.prevent="navigate(signInHref())">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></span></p>
                        </div>
                    </template>
                </div>
            </div></Transition>
            <!-- A page can't know there's a screen reader: it's told how it went at once, on a button that brings the end card, and never waits for the sky. -->
            <button v-if="ui.phase === 'done' && !ui.carded && ui.result && !ui.result.waits && !ui.result.untold" type="button" class="sr-only" data-kite-told>{{ ui.result.praise ? saidOf(ui.result.praise) : ui.title }}</button>
            <!-- The end: the win first, then its card. On a phone on its side it stands at the left, since the little house and the morning are at the middle and the right. -->
            <Transition :css="false" @enter="cardSettles" @leave="cardGoes">
            <!-- A choir of them, asked for: one yes, in the end card's place. -->
            <div v-if="ui.phase === 'done' && ui.carded && ui.asking" class="absolute inset-x-0 flex" :class="endAt()" :style="endFoot()" @keydown.esc.stop="askedChoir('[data-flight-choir-offer]')">
                <div class="fly-sheet" :style="endCard()" data-flight-choir-ask role="dialog" aria-labelledby="flight-choir-ask" tabindex="-1"><FlightChoirAsk :flown="flown()" :template="template()" :offer="ui.asking" :minutes="choirMinutes()" @close="askedChoir('[data-flight-choir-offer]')" @asked="askedChoir('[data-kite-end]')" /></div>
            </div>
            <div v-else-if="ui.phase === 'done' && (ui.carded || ui.folded) && ui.result?.together && !ui.friend?.own && !ui.result.waits" ref="sheetAt" :inert="ui.folded" :aria-hidden="ui.folded ? 'true' : null" class="absolute inset-x-0 flex" :class="endAt()" :style="endFoot()">
                <FlightStars v-if="ui.result.praise" :key="onCard().size" class="absolute inset-x-0" :style="onCard().stars" :won="ui.result.praise.won" :size="onCard().size" :apart="onCard().apart" :landing="ui.result.painted ? null : bellsLeft" :poured="ui.folded" @painted="ui.result.painted = true" />
                <div class="fly-sheet fly-end" :class="{ 'is-tight': ui.low || ui.short || ui.flat }" :style="[endCard(true), ui.result.praise ? onCard().under : null]" :data-kite-end="ui.folded ? null : ''" :data-kite-together="ui.folded ? null : ''" tabindex="-1" role="group" :aria-label="ui.result.praise ? saidOf(ui.result.praise) : null" :aria-labelledby="ui.result.praise ? null : 'kite-end'">
                    <FlightPraise v-if="ui.result.praise" :mic="ui.result.praise.unheard && micsNow.using ? micName(micsNow.using) : null" :other-mics="micsNow.mics.length > 1" @mic="pickMic" :praise="ui.result.praise" :painted="ui.result.painted" :best="ui.newBest" :low="ui.low || ui.short" :flat="ui.low" :wide="ui.wide && !ui.side" :sang="ui.result.part ? t('kite.with.endPart', { part: partSaid(ui.result.part), song: ui.title, name: friendName() }) : t('kite.with.end', { song: ui.title, name: friendName() })" />
                    <p v-else id="kite-end" class="fly-title">{{ ui.result.part ? t('kite.with.endPart', { part: partSaid(ui.result.part), song: ui.title, name: friendName() }) : t('kite.with.end', { song: ui.title, name: friendName() }) }}</p>
                    <FlightEarned v-if="ui.badges.length && !ui.low" :ids="ui.badges" />
                    <p v-if="!ui.result.rings && ui.result.stars" class="fly-text" data-kite-result>{{ t('kite.with.stars', { count: ui.result.stars }) }}</p>
                    <!-- Both of them to hear, here; and their own part to send, back to the friend or to anyone. -->
                    <div v-if="ui.canWatch || ui.take === null" class="fly-pair is-main is-with" :class="{ 'is-brief': ui.low }">
                        <button type="button" class="fly-btn" :class="{ 'is-soft': ui.result.praise?.unheard }" :disabled="!ui.canWatch" :aria-busy="!ui.canWatch" data-kite-watch @click="watchFlight"><Icon name="play" :size="20" class="shrink-0" />{{ t('kite.with.hear') }}</button>
                        <button v-if="ui.result.part && !ui.result.praise?.unheard" type="button" class="fly-btn is-line" :disabled="!ui.canWatch" data-kite-share @click="shareFlight"><Icon name="share" :size="20" class="shrink-0" /><template v-if="sendTo()"><span class="min-w-0 truncate" aria-hidden="true">{{ sendTo() }}</span><span class="sr-only">{{ partToSend() }}</span></template><template v-else>{{ ui.shared ? t('kite.end.shared') : partToSend() }}</template></button>
                    </div>
                    <template v-for="next in nextWith()" :key="next.is ?? next.name">
                        <FlightKeepRow v-if="next.is === 'keep'" @shown="keepShown" @keep="signUpToKeep()" @later="inviteLater" />
                        <FlightNext v-else v-bind="rowOf(next)" @go="next.go" @later="next.then()" />
                    </template>
                    <div class="fly-pair" data-kite-ways>
                        <button type="button" class="fly-btn" :class="{ 'is-soft': !ui.result.praise?.unheard }" data-kite-again @click="play()"><Icon name="again" :size="18" class="shrink-0" />{{ t('kite.end.again') }}</button>
                        <button type="button" class="fly-btn is-soft" data-kite-alone @click="flyAlone">{{ t('kite.with.alone') }}</button>
                    </div>
                    <!-- Where the recording is, and the way to be rid of it, asked about in its place. Nothing was kept when the take couldn't be. -->
                    <div v-if="ui.removing" class="fly-foot is-asked" role="alertdialog" aria-labelledby="kite-delete" aria-describedby="kite-delete-what" data-kite-deleting @keydown.esc.stop="keepIt">
                        <p class="fly-foot-words"><span id="kite-delete" class="fly-foot-ask">{{ t('kite.delete.ask') }}</span> <span id="kite-delete-what">{{ [ui.removing.back ? t('kite.delete.back') : t('kite.delete.gone'), ...(ui.linked ? [t('kite.delete.link')] : []), ...(ui.removing.voice ? [t('kite.delete.voice')] : [])].join(' ') }}</span></p>
                        <div class="fly-foot-ways"><button type="button" class="fly-btn is-soft is-small" :disabled="ui.removing.busy" data-kite-keep @click="keepIt">{{ t('kite.delete.keep') }}</button><button type="button" class="fly-btn is-gone is-small" :aria-busy="ui.removing.busy" data-kite-delete-it @click="deleteIt">{{ t('kite.delete.it') }}</button></div>
                    </div>
                    <div v-else-if="ui.take" class="fly-foot" data-kite-stays><p class="fly-foot-words">{{ ui.linked || ui.shared ? savedWhere() : t('kite.with.stays', { name: friendName() }) }}</p><button type="button" class="fly-link is-gone" :disabled="!ui.canWatch" data-kite-delete @click="askToDelete">{{ t('kite.delete.name') }}</button></div>
                </div>
            </div>
            <!-- After one line's goes: how the best went, and on into the whole song. -->
            <div v-else-if="ui.phase === 'done' && ui.carded && ui.line" class="absolute inset-x-0 flex" :class="endAt()" :style="endFoot()">
                <div class="fly-sheet fly-end" :class="{ 'is-tight': ui.low || ui.short || ui.flat }" :style="endCard()" data-kite-line>
                    <p v-if="ui.line.words" class="fly-title" translate="no">{{ ui.line.words }}</p>
                    <div v-if="ui.line.stars">
                        <p class="fly-name" data-kite-line-result>{{ t('kite.line.best', { caught: ui.line.stars, rings: ui.line.rings }) }}</p>
                        <p v-if="ui.line.more" class="fly-text is-said" data-kite-line-more>{{ t('kite.line.over', { count: ui.line.more }) }}</p>
                    </div>
                    <button type="button" class="fly-btn w-full" data-kite-again @click="play()">{{ t('kite.line.whole') }}</button>
                    <button type="button" class="fly-link" data-kite-line-done @click="lineDone">{{ t('kite.line.done') }}</button>
                </div>
            </div>
            <div v-else-if="ui.phase === 'done' && (ui.carded || ui.folded) && ui.result && (!ui.result.together || ui.friend?.own) && !ui.result.waits" ref="sheetAt" :inert="ui.folded" :aria-hidden="ui.folded ? 'true' : null" class="absolute inset-x-0 flex" :class="endAt()" :style="endFoot()">
                <FlightStars v-if="ui.result.praise" :key="onCard().size" class="absolute inset-x-0" :style="onCard().stars" :won="ui.result.praise.won" :size="onCard().size" :apart="onCard().apart" :landing="ui.result.painted ? null : bellsLeft" :poured="ui.folded" @painted="ui.result.painted = true" />
                <div class="fly-sheet fly-end" :class="{ 'is-tight': ui.low || ui.short || ui.flat }" :style="[endCard(true), ui.result.praise ? onCard().under : null]" :data-kite-take-score="ui.take?.percent ?? null" :data-kite-end="ui.folded ? null : ''" tabindex="-1" role="group" :aria-label="ui.result.praise ? saidOf(ui.result.praise) : null" :aria-labelledby="ui.result.praise ? null : 'kite-end'">
                    <FlightPraise v-if="ui.result.praise" :mic="ui.result.praise.unheard && micsNow.using ? micName(micsNow.using) : null" :other-mics="micsNow.mics.length > 1" @mic="pickMic" :praise="ui.result.praise" :painted="ui.result.painted" :best="ui.newBest" :low="ui.low || ui.short" :flat="ui.low" :wide="ui.wide && !ui.side" :sang="ui.result.together ? t('kite.layers.end', { song: ui.title }) : ui.result.part ? t('kite.praise.part', { part: partName(ui.result.part), song: ui.title }) : ui.title" />
                    <p v-else id="kite-end" class="fly-title">{{ t('kite.layers.end', { song: ui.title }) }}</p>
                    <FlightEarned v-if="ui.badges.length && !ui.low" :ids="ui.badges" />
                    <p v-if="!ui.result.rings && ui.result.stars" class="fly-text" data-kite-result>{{ t('kite.with.stars', { count: ui.result.stars }) }}</p>
                    <p v-if="ui.result.voice && !sheUnder()" class="fly-small" data-kite-voice>{{ ui.result.voice.name ? t('kite.end.voice', { name: ui.result.voice.name }) : t('kite.end.voiceUnnamed') }}</p>
                    <!-- The flight just flown, watched and heard, or sent to someone: what more there is to choose (a choir behind it, a video) opens from these two. -->
                    <div v-if="!nothingSung()" class="fly-pair is-main">
                        <button v-if="ui.canWatch || ui.take === null" type="button" class="fly-btn" :class="{ 'is-soft': ui.result.praise?.unheard }" :disabled="!ui.canWatch" :aria-busy="!ui.canWatch" data-kite-watch @click="watchFlight"><Icon name="play" :size="20" class="shrink-0" />{{ t('kite.end.watch') }}</button>
                        <button v-if="!ui.result.praise?.unheard" type="button" class="fly-btn is-line" data-kite-share @click="shareFlight"><Icon name="share" :size="20" class="shrink-0" />{{ ui.shared ? t('kite.end.shared') : t('kite.end.share') }}</button>
                    </div>
                    <!-- What was just sung over their own: all of it kept, or back to what was there. Watch and Share follow; it's settled as they leave the card. -->
                    <template v-if="ui.layers">
                        <div class="fly-seg" role="group" aria-labelledby="kite-end" :data-kite-layers="ui.layers.voices">
                            <button v-for="all in [true, false]" :key="all" type="button" class="flex flex-1 items-center justify-center gap-1.5" :aria-pressed="ui.layers.all === all" :disabled="!ui.canWatch" :data-kite-keep-all="all" @click="keepLayers(all)"><Icon v-if="ui.layers.all === all" name="check" :size="16" class="shrink-0" />{{ all ? layerWords(ui.layers.voices).keep : layerWords(ui.layers.voices).back }}</button>
                        </div>
                        <p v-if="sheUnder()" class="fly-small" data-kite-under>{{ herFirst() ? t('kite.layers.under', { name: herFirst() }) : t('kite.layers.underSinger') }}</p>
                        <p v-if="!ui.layers.all && ui.layers.linked" class="fly-small" role="status" data-kite-link-stops>{{ layerWords(ui.layers.voices).stops }}</p>
                    </template>
                    <template v-for="next in nextOn()" :key="next.is ?? next.name">
                        <FlightChoirRow v-if="next.is === 'choir'" :row="choirNow()" @ask="askChoir" @hear="hearChoir" />
                        <FlightKeepRow v-else-if="next.is === 'keep'" @shown="keepShown" @keep="signUpToKeep()" @later="inviteLater" />
                        <FlightNext v-else v-bind="rowOf(next)" @go="next.go" @later="next.then()" />
                    </template>
                    <div class="fly-pair" data-kite-ways>
                        <button type="button" class="fly-btn" :class="{ 'is-soft': (ui.canWatch || ui.take !== false) && !ui.result.praise?.unheard }" data-kite-again @click="again()"><Icon name="again" :size="18" class="shrink-0" />{{ againWords() }}</button>
                        <button type="button" class="fly-btn is-soft" data-kite-another @click="anotherSong"><Icon name="note" :size="18" class="shrink-0" />{{ t('kite.end.another') }}</button>
                    </div>
                    <!-- Where the recording is, and the way to be rid of it, asked about in its place. Nothing was kept when the take couldn't be. -->
                    <div v-if="ui.removing" class="fly-foot is-asked" role="alertdialog" aria-labelledby="kite-delete" aria-describedby="kite-delete-what" data-kite-deleting @keydown.esc.stop="keepIt">
                        <p class="fly-foot-words"><span id="kite-delete" class="fly-foot-ask">{{ t('kite.delete.ask') }}</span> <span id="kite-delete-what">{{ [ui.removing.back ? t('kite.delete.back') : t('kite.delete.gone'), ...(ui.linked ? [t('kite.delete.link')] : []), ...(ui.removing.voice ? [t('kite.delete.voice')] : [])].join(' ') }}</span></p>
                        <div class="fly-foot-ways"><button type="button" class="fly-btn is-soft is-small" :disabled="ui.removing.busy" data-kite-keep @click="keepIt">{{ t('kite.delete.keep') }}</button><button type="button" class="fly-btn is-gone is-small" :aria-busy="ui.removing.busy" data-kite-delete-it @click="deleteIt">{{ t('kite.delete.it') }}</button></div>
                    </div>
                    <div v-else-if="ui.take !== false" class="fly-foot" data-kite-saved><Icon :name="ui.linked ? 'share' : 'lock'" :size="16" class="shrink-0" /><p v-says="notSaved() ? unsavedPart() : null" class="fly-foot-words"><template v-if="!ui.linked && !notSaved() && askedToKeep()">{{ t('kite.saved.here') }}</template><template v-else-if="!ui.linked && !notSaved() && guestHere()"><template v-for="(part, i) in boldParts(t('kite.saved.guestLink'))" :key="i"><button v-if="part.bold" type="button" class="fly-link" data-kite-invite-link @click="signUpToKeep()">{{ part.text }}</button><template v-else>{{ part.text }}</template></template></template><template v-else>{{ savedWhere() }}<template v-if="notSaved()">{{ ' ' }}<button type="button" class="fly-link" data-kite-save-again @click="saveAgain()">{{ t('common.tryAgain') }}</button></template></template></p><button v-if="!ui.layers || ui.layers.all" type="button" class="fly-link is-gone" :disabled="!ui.canWatch" data-kite-delete @click="askToDelete">{{ t('kite.delete.name') }}</button></div>
                </div>
            </div>
            </Transition>
            <FlightPlus v-if="ui.plusLayer" :title="thirdVoice()" :text="t('kite.layers.plus')" from="flight_voice" :next="flownAddress()" picture :seen="hereSeen()" data-kite-plus-sheet @close="ui.plusLayer = null" />
            <ShareSheet v-if="ui.sharing" :title="ui.title" :parts="ui.sharing.parts" :flight="ui.sharing.flight" @linked="linked" @close="closeShare" />
        </div>
        <template v-else>
            <PaperOpening back />
            <div v-if="unreachable" class="fixed inset-0 flex items-center justify-center px-4" style="z-index: 39;">
                <div class="fly-sheet fly-ask" role="alert" data-kite-unreachable>
                    <p class="fly-title">{{ t('kite.title') }}</p>
                    <p class="fly-text">{{ t('kite.unreachable') }}</p>
                    <button type="button" class="fly-btn w-full" data-kite-ask-again @click="ask">{{ t('common.tryAgain') }}</button>
                </div>
            </div>
        </template>`,
};

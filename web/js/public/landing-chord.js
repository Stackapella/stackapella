// The landing's "Hear a chord from Amazing Grace" (Hillel, 2026-12-01, direction B: "one moment, then a rail"), on the
// card for lesson 1's moment (server/resources/views/pages/landing.blade.php, [data-chord-moment]): one chord of the
// song, sung by its recorded voices only (as the rest of the page: never the app's practice voice). First the middle
// voice alone, the note that's "yours", then the same chord again with the two guide voices around it, as lesson 1 does.
// The chord is the song's own: the longest moment in the page's line where the top three parts all hold one note
// together (heldChord), the card's rows top to bottom.
//
// Everything sounds on the AudioContext clock (each voice a buffer started with its offset and length, its gain ramped in
// and out there); a frame loop only reads that clock to light the rows. A press answers at once ("Loading the voices…"
// with how far, the landing's own words), a second press stops, and a voice that can't be had fails in words, the next
// press trying again. The song's big player and this one never sing over each other: a press here stops it, and it
// starting stops this. Counted anonymously: landing_chord on a press that plays, landing_chord_done when it plays to its end.
import { catalogueGuides, realVoice } from './app-voices.js';
import { countAnon } from './count.js';

const RATE = 48000;
/** Before the chord's notes start and after they end, so a singer's onset and release are heard whole (seconds). */
const LEAD = 0.06;
const TAIL = 0.25;
/** The silence between the voice alone and the chord. */
const GAP = 0.45;
/** Fades in and out, so no voice clicks. */
const FADE = 0.04;
/** A moment shorter than this many beats is no chord to listen to. */
const MIN_BEATS = 1.5;

/**
 * The chord to play: in `parts` (the page's line, top part first), the longest moment where the first three each hold
 * one note that starts on the same beat; the earliest of equal ones. { from, beats, keys: [top, middle, low] } in beats,
 * or null when the song has no such moment of at least MIN_BEATS. Pure.
 */
export function heldChord(parts) {
    const three = (parts ?? []).slice(0, 3);
    if (three.length < 3) return null;
    let best = null;
    for (const note of three[0].notes ?? []) {
        const others = three.slice(1).map((part) => (part.notes ?? []).find((n) => n.beat === note.beat));
        if (others.some((n) => !n)) continue;
        const beats = Math.min(note.length, ...others.map((n) => n.length));
        if (beats >= MIN_BEATS && (!best || beats > best.beats)) best = { from: note.beat, beats };
    }
    return best && { ...best, keys: three.map((part) => part.key) };
}

/**
 * What sounds when, in seconds from the press's start: the middle voice alone, then all three. `seconds` is the chord's
 * own length. [{ at, keys }] for the two plays, and `end`. Pure.
 */
export function chordPlan(keys, seconds) {
    const one = LEAD + seconds + TAIL;
    return { plays: [{ at: 0, keys: [keys[1]] }, { at: one + GAP, keys }], end: one * 2 + GAP, one };
}

function setUp(card) {
    const button = card.querySelector('[data-chord-play]');
    const page = document.querySelector('[data-lnf]');
    const data = page?.querySelector('[data-song]');
    if (!button || !data || !window.AudioContext) return;
    const song = JSON.parse(data.textContent);
    const chord = heldChord(song.parts);
    if (!chord) return;
    const secondsPerBeat = 60 / song.tempo;
    const from = chord.from * secondsPerBeat;
    const seconds = chord.beats * secondsPerBeat;
    const plan = chordPlan(chord.keys, seconds);
    const rows = { [chord.keys[0]]: card.querySelector('[data-chord-row="top"]'), [chord.keys[1]]: card.querySelector('[data-chord-row="you"]'), [chord.keys[2]]: card.querySelector('[data-chord-row="low"]') };
    const words = button.querySelector('.lnf-chord-w');
    const label = words.textContent;
    const load = page.querySelector('[data-lnf-load]');
    const loadingWords = load?.dataset.loading ?? '';
    const failedWords = load?.dataset.failed ?? '';
    const status = document.createElement('p');
    status.className = 'lnf-chord-load';
    status.setAttribute('role', 'status');
    button.after(status);
    button.hidden = false;

    let context = null;
    let voices = null; // { key: AudioBuffer }, once here
    let loading = null;
    let play = null; // { stop, frame }
    let pressed = 0; // which press is current: a press while loading cancels it

    async function fetchVoices() {
        const guides = (await catalogueGuides(song.song, { version: song.version })) ?? {};
        const decoder = new OfflineAudioContext(1, 1, RATE);
        const got = new Map();
        const total = () => [...got.values()].reduce((sum, v) => sum + v.total, 0);
        const done = () => [...got.values()].reduce((sum, v) => sum + v.loaded, 0);
        const out = {};
        await Promise.all(chord.keys.map(async (key) => {
            const guide = guides[key];
            if (!guide || guide.source === 'ai') throw new Error(`No recorded ${key}`);
            const voice = await realVoice(guide, decoder, (loaded, all) => {
                got.set(key, { loaded, total: all });
                if (card.hasAttribute('data-loading') && got.size === chord.keys.length && total() > 0) status.textContent = `${loadingWords} ${Math.min(99, Math.round((done() / total()) * 100))}%`;
            });
            // Only the chord, cut from the song: from LEAD before it to TAIL after (the voice's samples start offsetSeconds into the song).
            const start = Math.max(0, Math.round((from - LEAD - voice.offsetSeconds) * RATE));
            const length = Math.round((LEAD + seconds + TAIL) * RATE);
            const buffer = new AudioBuffer({ length, numberOfChannels: 1, sampleRate: RATE });
            buffer.copyToChannel(voice.samples.subarray(start, start + length), 0, Math.max(0, -Math.round((from - LEAD - voice.offsetSeconds) * RATE)));
            out[key] = buffer;
        }));
        return out;
    }

    function light(state) {
        for (const [key, row] of Object.entries(rows)) {
            row?.toggleAttribute('data-on', state.on.includes(key));
            row?.toggleAttribute('data-wait', state.playing && !state.on.includes(key) && !state.heard.includes(key));
        }
    }

    function stop() {
        if (!play) return;
        const { sources, gain, raf } = play;
        play = null;
        cancelAnimationFrame(raf);
        const now = context.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + FADE);
        for (const source of sources) {
            try {
                source.stop(now + FADE);
            } catch {
                // a source already ended has nothing to stop
            }
        }
        card.removeAttribute('data-playing');
        words.textContent = label; // its name is what it shows: no aria-label to drift from it (WCAG 2.5.3)
        light({ on: [], heard: [], playing: false });
        status.textContent = '';
    }

    function start() {
        const gain = new GainNode(context, { gain: 1 });
        gain.connect(context.destination);
        const at = context.currentTime + 0.08;
        const sources = [];
        for (const { at: offset, keys } of plan.plays) {
            for (const key of keys) {
                const source = new AudioBufferSourceNode(context, { buffer: voices[key] });
                const fade = new GainNode(context, { gain: 0 });
                fade.gain.setValueAtTime(0, at + offset);
                fade.gain.linearRampToValueAtTime(1, at + offset + FADE);
                fade.gain.setValueAtTime(1, at + offset + plan.one - FADE);
                fade.gain.linearRampToValueAtTime(0, at + offset + plan.one);
                source.connect(fade).connect(gain);
                source.start(at + offset);
                sources.push(source);
            }
        }
        card.setAttribute('data-playing', '');
        words.textContent = button.dataset.labelStop; // its stop words while it plays, seen and heard alike
        status.textContent = card.dataset.alone;
        let said = 0;
        const frame = () => {
            if (!play) return;
            const t = context.currentTime - at;
            if (t >= plan.end) {
                countAnon('landing_chord_done');
                return stop();
            }
            // Until the first voice's start (scheduled just ahead) the first play is the one coming: its rows light with it.
            const now = plan.plays.findLast((p) => t >= p.at) ?? plan.plays[0];
            const sounding = t < now.at + plan.one ? now.keys : [];
            if (now === plan.plays[1] && said === 0) {
                said = 1;
                status.textContent = card.dataset.chord;
            }
            light({ on: sounding, heard: now === plan.plays[1] ? chord.keys : [chord.keys[1]], playing: true });
            play.raf = requestAnimationFrame(frame);
        };
        play = { sources, gain, raf: requestAnimationFrame(frame) };
    }

    function cancelLoading() {
        card.removeAttribute('data-loading');
        button.removeAttribute('aria-busy');
        status.textContent = '';
    }

    // The song's own player: pressing here stops it; it starting stops this.
    const songPlaying = () => page.hasAttribute('data-playing') || page.hasAttribute('data-loading');
    new MutationObserver(() => {
        if (songPlaying()) {
            pressed++;
            stop();
            if (card.hasAttribute('data-loading')) cancelLoading();
        }
    }).observe(page, { attributes: true, attributeFilter: ['data-playing', 'data-loading'] });

    button.addEventListener('click', async () => {
        if (play) return stop();
        const press = ++pressed;
        if (card.hasAttribute('data-loading')) {
            // A second press while the voices come: cancel (they keep downloading, for the next press).
            return cancelLoading();
        }
        countAnon('landing_chord');
        context ??= new AudioContext({ latencyHint: 'playback', sampleRate: RATE });
        if (context.state === 'suspended') context.resume();
        if (songPlaying()) page.querySelector('[data-play]')?.click();
        if (!voices) {
            card.setAttribute('data-loading', '');
            button.setAttribute('aria-busy', 'true');
            status.textContent = loadingWords;
            try {
                voices = await (loading ??= fetchVoices());
            } catch (error) {
                loading = null;
                console.warn('The chord could not load', error); // i18n-ignore
                if (press === pressed) status.textContent = failedWords;
                return;
            } finally {
                if (press === pressed) {
                    card.removeAttribute('data-loading');
                    button.removeAttribute('aria-busy');
                }
            }
            if (press !== pressed) return;
        }
        start();
    });
}

for (const card of document.querySelectorAll('[data-chord-moment]')) setUp(card);

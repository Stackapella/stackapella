// The song part pages' player (docs/seo-growth-plan.md, item 1; /songs/<song>/<part>, the view
// site/song-part.blade.php): the app's own Sing lane (js/embed/lane.js) on the page, for a free song, with
// three ways to play the part, chosen in one segmented row (the free tools' segmented control):
// - Your part: the part alone;
// - With the others: the part on top, the other parts clearly there;
// - Sing it: the others under you and your part silent, while the mic (asked for on that tap, live-mic.js) is
//   followed as Sing follows a singer: your pitch drawn and each note lit as you hit it, and how many you lit beside
//   the time. Nothing is recorded or sent.
// A new way to play carries on from the same place. The mic never holds the music (Hillel, 2026-11-18: with the mic
// blocked, Sing it stopped, and the reason was a line under the lane, off the screen): the others play at once, and a
// mic that can't be had says so in a chip on the lane itself, where the eye is; once it's allowed (or plugged in) the
// player listens again by itself, mid-song.
// A small toggle under it shows the part in lanes (part-lanes.js: the tune faint over your part, a few bars at a time) or as
// sheet music (part-sheet.js: your part, the tune cued above it, lit as it sounds). Lanes first, the printed score one tap
// away (Hillel's drawings, 2026-12-24); a view picked by hand is kept on this device. In lanes, Sing it shows the app's own
// moving lane, where your voice is drawn.
// The part sings with its real singer's voice where it has one, and a small toggle swaps it for the synth.
// "Open in the app" takes the song and the part there (startUrl: /?song=<slug>&part=<key>). The words come
// from the page, in its language. A Plus song (the API refuses it signed out) never mounts a player: the
// page offers the app instead, and a load that fails hides the player the same way.
// Tested in tests/flows/part_player.py.

import { mount as mountLane } from '../embed/lane.js';
import { mountPartLanes } from './part-lanes.js';
import { playState } from './play-state.js';
import { segmented } from './tool-layout.js';
import { whenHuman } from '../automated.js';

// The view picked by hand ('lane' or 'sheet'): this device's choice, a convenience (nothing breaks without it). The key's ending is
// from when there were two looks, so a view picked before 2026-12-24 still counts, in the other look too when that's the only one.
const VIEW_KEY = 'stk-part-view:serious';
const OLD_VIEW_KEY = 'stk-part-view:game';
const attr = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Seconds of singing heard before "Is this part for me?" answers (docs/next-features-2026-11-29.md, feature 2). */
export const FIT_SECONDS = 10;

/** Semitones out of a voice's range a part may be and still sit well. */
const FIT_SLACK = 2;

/** How far `part` (`{ low, high }` in MIDI) runs outside `voice`'s range, in semitones, both ends added. */
const outside = (part, voice) => Math.max(0, voice.low - part.low) + Math.max(0, part.high - voice.high);

/**
 * Is this part for me? From the range the vocal range test saved on this device, else from where the notes were just
 * sung: the octave they were sung in against the part's own notes (the middle reading, so a slip or a breath doesn't
 * count), the part's range moved by it. Sung where written, it sits well; an octave down, it sits high. Then `well` when
 * the part sits within that range (two semitones' slack), else `high` or `low` by the end it runs past, and `other`, the
 * song's part that fits clearly better (or null). `offsets`: each reading's semitones from the part's note then;
 * `part`: `{ low, high }`; `parts`: the others, `{ key, name, low, high, url }`. Null when too little was sung to tell.
 */
export function partFit({ offsets = [], part, parts = [], saved = null }) {
    let voice = saved;
    if (!voice) {
        const heard = offsets.filter(Number.isFinite).sort((a, b) => a - b);
        if (heard.length < 20) return null;
        const shift = 12 * Math.round(heard[Math.floor(heard.length / 2)] / 12);
        voice = { low: part.low + shift, high: part.high + shift };
    }
    const off = outside(part, voice);
    if (off <= FIT_SLACK) return { verdict: 'well', other: null };
    const verdict = part.high - voice.high >= voice.low - part.low ? 'high' : 'low';
    const best = parts.map((p) => ({ ...p, off: outside(p, voice) })).sort((a, b) => a.off - b.off)[0] ?? null;
    return { verdict, other: best && best.off + FIT_SLACK < off ? best : null };
}

/** An anonymous count, as the page's part_play goes: the kind only, a person only, where the page counts at all. */
function countFit(kind) {
    if (!document.querySelector('[data-site-visit]')) return;
    whenHuman(() => navigator.sendBeacon?.('/api/counts', new Blob([JSON.stringify({ events: [{ kind }], signedIn: false })], { type: 'application/json' })));
}

const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * Mounts the player in `el` for `part` of the song `slug` (the template from /api/templates/<slug>, or
 * `url` for a demo). `words`: hear, withOthers, sing (and hearShort, withOthersShort, singShort for a narrow phone), modes, play, pause, loading, real, synth, voice,
 * micNote, micDenied, micMissing, micUnsupported, score (":hit of :total notes lit"), open, unavailable, view, viewLane, viewSheet.
 * `listen` stands in for the mic (the flows). Returns the lane's handle.
 */
export function mountPartPlayer(el, { slug, part, url = null, startUrl = '', words = {}, listen = null, fit = null, names = {}, sungApp = '' } = {}) {
    el.dataset.ui = 'part-player';
    // One panel (Hillel's part page redesign, 2026-11-10: "it makes better use of space"): a header row first, so focus
    // goes in the order it's seen (Play and the time at the left, the modes at the right, the real voice's choice beside
    // them; under 640 px the modes take a line of their own), then the lane the panel's width, taller on a wide screen.
    el.innerHTML = `
        <div class="pl-head" data-part-head>
            <button type="button" class="btn-primary pl-play" data-ui="part-play"><span aria-hidden="true" data-play-icon></span><span data-play-label></span></button>
            <span class="pl-time" data-ui="part-time">0:00</span>
            <span class="hidden pl-score" data-ui="part-score"></span>
            <div class="pl-modes" data-ui="part-modes"></div>
            <div class="hidden pl-voice" data-ui="part-voice"></div>
        </div>
        <div class="pl-box" data-ui="part-lane">
            <div class="s-score-paper pl-sheet" translate="no" data-ui="part-sheet" hidden></div>
            <div class="pl-lanes" translate="no" data-ui="part-lanes" hidden></div>
            <p class="absolute inset-x-3 top-3 z-10 mx-auto w-fit max-w-full rounded-2xl bg-panel/95 px-4 py-2 text-center text-sm font-semibold text-warn shadow-lg" role="alert" data-ui="part-mic" hidden></p>
        </div>
        <div class="pl-under">
            <p data-ui="part-bars"></p>
            <div class="pl-view" role="group" aria-label="${attr(words.view)}" data-ui="part-view">
                <button type="button" class="pp-chip" data-view="lane" aria-pressed="true">${attr(words.viewLane)}</button>
                <button type="button" class="pp-chip" data-view="sheet" aria-pressed="false">${attr(words.viewSheet)}</button>
            </div>
        </div>
        <p class="pl-status" role="status" data-ui="part-status"></p>
        <a class="mt-1 inline-block py-2 text-sm font-semibold text-cream underline underline-offset-4 hover:text-[var(--primary)]" data-ui="part-open" hidden></a>`;
    const $ = (hook) => el.querySelector(`[data-ui="${hook}"]`);
    const playButton = $('part-play');
    const status = $('part-status');
    const open = $('part-open');
    if (startUrl) {
        open.href = startUrl;
        open.textContent = words.open ?? '';
        open.hidden = false;
    }

    const lane = mountLane($('part-lane'), { song: { slug, part, url }, words, open: listen }); // listen: a stand-in mic for the flows

    // The lanes or the sheet music, from the toggle under them; a hand-picked view is kept.
    // The song's lanes, and the sheet's code (part-sheet.js and the engraver) once the player is first seen: a part page read without it, or one
    // showing the notes, never fetches it, and the song isn't read for it before then (the page's request budget, 2026-12-11).
    const seen = new Promise((done) => {
        const watch = new IntersectionObserver((entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            watch.disconnect();
            done();
        });
        watch.observe($('part-lane'));
    });
    let mounted = null;
    let wanted = false;
    const sheet = {
        show(next) {
            wanted = Boolean(next);
            if (mounted) return mounted.show(wanted);
            $('part-sheet').hidden = !wanted;
            if (!wanted) return Promise.resolve();
            return seen
                .then(() => import('./part-sheet.js'))
                .then(({ mountPartSheet }) => {
                    mounted ??= mountPartSheet($('part-sheet'), { lane, part });
                    return mounted.show(wanted);
                });
        },
    };
    // In lanes the box shows the lanes, or while you sing, the app's own moving lane with your voice on it.
    const lanes = mountPartLanes($('part-lanes'), { lane, part, names, words, bars: $('part-bars'), seen });
    const canvas = $('part-lane').querySelector('canvas');
    let shownView = 'lane';
    let mode = 'part';
    const face = () => {
        const still = shownView === 'lane' && mode !== 'sing';
        $('part-lane').dataset.view = shownView === 'sheet' ? 'sheet' : still ? 'lanes' : 'sing';
        if (canvas) canvas.style.visibility = shownView === 'lane' && !still ? '' : 'hidden';
        lanes.mode(mode);
        lanes.show(still).catch((error) => console.warn('The lanes could not be drawn', error)); // i18n-ignore: a song that can't be read has said so (failed)
        $('part-bars').hidden = !still;
    };
    const view = (key, remember = true) => {
        shownView = key;
        face();
        for (const button of $('part-view').querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === key));
        sheet.show(key === 'sheet').catch((error) => console.warn('The sheet music could not be drawn', error)); // i18n-ignore
        if (!remember) return;
        try {
            localStorage.setItem(VIEW_KEY, key);
        } catch (error) {
            console.warn('The view choice is not kept on this device', error); // i18n-ignore
        }
    };
    $('part-view').addEventListener('click', (event) => {
        const button = event.target instanceof Element ? event.target.closest('[data-view]') : null;
        if (button) view(button.dataset.view);
    });
    /** The view picked by hand here, else the lanes. */
    const preferred = () => {
        let picked = null;
        try {
            picked = localStorage.getItem(VIEW_KEY) ?? localStorage.getItem(OLD_VIEW_KEY);
        } catch (error) {
            console.warn('The view choice is not read on this device', error); // i18n-ignore
        }
        return picked === 'sheet' ? 'sheet' : 'lane';
    };
    view(preferred(), false);
    const show = { playing: false, starting: false };
    let lit = 0;
    let passed = 0;
    let micProblem = null; // 'denied', 'no-mic' or 'unsupported' while singing along without the mic

    const say = (text) => {
        status.textContent = text ?? '';
    };
    // Is this part for me? (the part pages' `fit`): once said, its line stays in the status line, in every mode.
    let fitLine = null;
    // Hear yourself with the other parts (next batch 2026-11-30, item 1): once a Sing it run that heard singing ends, after
    // the fit's line when there is one; it stays, as the fit's does.
    let sungLine = null;
    const hint = () => {
        const lines = [fitLine, sungLine].filter(Boolean);
        if (lines.length) status.innerHTML = lines.join(' ');
        else say(mode === 'sing' ? words.micNote : '');
    };
    /** Singing along: the mic's trouble on the lane, and how many notes you've lit beside the time. */
    function singing() {
        const sing = mode === 'sing';
        const chip = $('part-mic');
        chip.textContent = micProblem === 'denied' ? words.micDenied : micProblem === 'no-mic' ? words.micMissing : micProblem ? words.micUnsupported : '';
        chip.hidden = !sing || !micProblem;
        const score = $('part-score');
        score.textContent = fill(words.score, { hit: lit, total: passed });
        score.classList.toggle('hidden', !sing || Boolean(micProblem) || passed === 0);
    }

    // Loading, a slow load and a press that failed, shown as every player shows them (play-state.js).
    const states = playState(playButton, el);
    let cancelled = false; // a second press while it loads: it stops as soon as it starts

    function paint() {
        const label = show.starting ? words.loading : show.playing ? words.pause : words.play;
        playButton.querySelector('[data-play-label]').textContent = label ?? '';
        playButton.dataset.state = show.starting ? 'starting' : show.playing ? 'playing' : 'paused';
    }

    let gone = false;
    const failed = (error) => {
        if (gone) return; // the load and the press can both fail
        gone = true;
        console.warn('The part player could not load', error);
        lane.destroy();
        for (const hook of ['part-lane', 'part-bars', 'part-view', 'part-modes', 'part-play', 'part-time', 'part-voice']) $(hook).hidden = true; // the sheet and its toggle are in the lane's box
        say(words.unavailable);
    };
    const start = (mode) => {
        if (mode !== lane.mode() || !lane.time()) {
            lit = 0;
            passed = 0;
        }
        singing(); // a mic problem stays said until the mic answers (no flicker as it's asked again)
        cancelled = false;
        lane.play(mode).catch((error) => {
            if (gone) return;
            console.warn('The part could not play', error); // i18n-ignore
            states.failed();
        });
    };

    const modes = segmented($('part-modes'), [
        // Shorter words under 400 px (Part | All | Sing), when the page gives them: the row never wraps.
        { key: 'part', label: words.hear ?? '', short: words.hearShort ?? '' },
        { key: 'all', label: words.withOthers ?? '', short: words.withOthersShort ?? '' },
        { key: 'sing', label: words.sing ?? '', short: words.singShort ?? '' },
    ], {
        current: 'part',
        label: words.modes ?? '',
        pick: (key) => {
            modes.set(key);
            const wasPlaying = show.playing;
            lane.pause();
            mode = key;
            face();
            hint();
            singing();
            if (wasPlaying) start(key);
        },
    });

    playButton.addEventListener('click', () => {
        if (show.starting) {
            cancelled = true;
            show.starting = false;
            states.idle();
            paint();
            return;
        }
        if (show.playing) lane.pause();
        else start(mode);
    });
    // The voices made ahead when someone reaches for the player, so the press starts at once.
    el.addEventListener('pointerenter', () => lane.prepare(), { once: true });
    el.addEventListener('focusin', () => lane.prepare(), { once: true });

    let voiceToggle = null;
    const offerVoice = () => {
        if (voiceToggle || !lane.hasReal()) return;
        const holder = $('part-voice');
        voiceToggle = segmented(holder, [
            // An AI voice standing in is never called "Real voice" (design rules, "AI: plain about it, never loud").
            { key: 'real', label: (lane.source() === 'ai' ? words.ai : words.real) ?? '' },
            { key: 'synth', label: words.synth ?? '' },
        ], {
            current: lane.voice(),
            label: words.voice ?? '',
            pick: (key) => {
                voiceToggle.set(key);
                const wasPlaying = show.playing;
                lane.voice(key); // pauses; the next play makes the part's voice again
                if (wasPlaying) start(mode);
            },
        });
        holder.classList.remove('hidden');
    };

    lane.on('state', ({ playing, starting }) => {
        if (playing && cancelled) {
            cancelled = false;
            lane.pause();
            return;
        }
        show.playing = Boolean(playing);
        show.starting = Boolean(starting) && !playing && !cancelled;
        if (show.starting) states.loading();
        else if (show.playing) states.playing();
        else if (states.state === 'loading') states.idle();
        paint();
        if (playing) offerVoice();
    });
    lane.on('time', ({ seconds, duration }) => {
        $('part-time').textContent = `${clock(seconds)} / ${clock(duration)}`;
    });
    // Is this part for me? (docs/next-features-2026-11-29.md, feature 2): about ten seconds of singing heard, then one line
    // in the status line: it sits well, or high or low with the part that may suit better linked; the page's way into the
    // app then carries ref=part-fit. Nothing is recorded or sent: the pitches stay in this page's memory, and only the counts go.
    const heard = [];
    let voiced = 0;
    let lastSung = null;
    let judging = false;
    lane.on('sung', ({ seconds, midi, target }) => {
        if (!fit || fitLine || mode !== 'sing' || !Number.isFinite(target)) return;
        if (lastSung !== null && seconds > lastSung && seconds - lastSung < 0.25) voiced += seconds - lastSung;
        lastSung = seconds;
        heard.push(midi - target);
        if (voiced < FIT_SECONDS || judging) return;
        judging = true;
        // The range test's saved range, read only now (the part page's speed budget: no request on load).
        import('./saved-range.js').then(({ savedRange }) => savedRange(), (error) => {
            console.warn('The saved range could not be read here', error); // i18n-ignore
            return null;
        }).then((saved) => {
            judging = false;
            if (fitLine) return;
            sayFit(partFit({ offsets: heard, part: fit, parts: fit.parts ?? [], saved }));
        });
    });
    /** The fit's line in the status line (kept in every mode), and its counts. */
    function sayFit(answer) {
        if (!answer) return;
        const said = answer.verdict === 'well' ? words.fitWell : answer.verdict === 'high' ? words.fitHigh : words.fitLow;
        const other = answer.other ? ` <a class="font-semibold text-cream underline underline-offset-4" href="${attr(answer.other.url)}" data-part-fit-other="${attr(answer.other.key)}">${attr(fill(words.fitOther, { part: String(answer.other.name).toLocaleLowerCase() }))}</a>` : '';
        fitLine = `<span data-part-fit="${answer.verdict}">${attr(said)}</span>${other}`;
        hint();
        // The way into the app the page already has now counts as the fit's (ref=part-fit), never a second link beside it:
        // the player's own Open in the app, and the page's (song-part-page.js, on this event).
        if (fit.app && !open.hidden) open.href = fit.app;
        el.dispatchEvent(new CustomEvent('part-fit', { detail: { verdict: answer.verdict, app: fit.app ?? '' } }));
        countFit('pf_shown');
        countFit(answer.verdict === 'well' ? 'pf_fits' : answer.other ? 'pf_other' : 'pf_off');
    }
    // A Sing it run that heard singing, to its end: the line, and the page's way into the app tagged part-sung (the
    // player's own Open in the app, and the page's, song-part-page.js, on this event). Counted ps_end, nothing else.
    let heardSinging = false;
    lane.on('sung', ({ midi }) => {
        if (mode === 'sing' && Number.isFinite(midi)) heardSinging = true;
    });
    lane.on('ended', () => {
        if (mode !== 'sing' || !heardSinging || micProblem || !sungApp || !words.sungNext) return;
        heardSinging = false;
        if (!sungLine) {
            sungLine = `<span data-part-sung>${attr(words.sungNext)}</span>`;
            hint();
        }
        if (!open.hidden) open.href = sungApp;
        el.dispatchEvent(new CustomEvent('part-sung', { detail: { app: sungApp } }));
        countFit('ps_end');
    });
    lane.on('note', ({ hit }) => {
        passed++;
        if (hit) lit++;
        singing();
    });
    lane.on('mic', ({ error = null }) => {
        micProblem = error;
        if (!error) {
            // Listening from here (at the start, or allowed mid-song): the notes before it aren't counted as missed.
            lit = 0;
            passed = 0;
        }
        singing();
        if (error) watchForMic();
    });
    // Once the mic is allowed, or one is plugged in, the player listens again by itself (the music never stopped).
    let watching = false;
    function watchForMic() {
        if (watching) return;
        watching = true;
        const again = () => {
            if (micProblem) lane.listen();
        };
        navigator.mediaDevices?.addEventListener?.('devicechange', again);
        navigator.permissions?.query({ name: 'microphone' }).then((permission) => {
            permission.addEventListener('change', () => {
                if (permission.state !== 'denied') again();
            });
        }, (error) => console.warn('The mic\'s permission can\'t be watched here', error)); // i18n-ignore
    }
    lane.on('error', ({ error }) => failed(error));

    paint();
    return lane;
}

// The pitch pipe (/tools/pitch-pipe), on the tools' one layout (tool-layout.js; docs/design-rules.md, "Free tools
// share one layout"). The setup row holds the octave and the key you're singing in (All notes to start with; pick one and
// its key note is ready to sound, its own notes bright, the others stepped back). The hero is the round pipe, the twelve
// notes going clockwise from C, and in its middle the button that sounds the note again, for giving the pitch: its name, its
// Hz. Over it the status says what a press does, or which chord is sounding. The bar's action is that note's chord, press
// and hold to keep it. A quick tap gives a two-second note; a press held keeps it sounding until it's let go (or slides
// off, or the page is hidden). A4 is assumed 440 and set in Settings, with an "A4 = 442" chip only when it isn't. Settings
// holds your songs with their keys (a set list kept on this device), the sound, louder for a room, keeping a note sounding
// until it's tapped again, the chord's kind and tuning, A4 and sharps or flats. On a computer, the keys A to K play it as
// a piano's do (K the next C up).
// UI and state only: the sound is voices.js's, the frequencies dsp.js's, the chord's tuning just.js's.
//
//   mountPitchPipe(el, { words })   // words: every key in WORDS; returns { stop() }

import { midiToHz } from '../../dsp.js';
import { chordTones, pureOffset } from '../../just.js';
import { pitchName } from '../../notes.js';
import { iconSvg, sheetRow, stepper, toolLayout } from '../tool-layout.js';
import { a4Row, barRow, computerRow, switchRow } from '../tool-settings.js';
import { REFERENCE } from '../tuner-reading.js';
import { chord, voice, warmAudio } from '../voices.js';
import { atClock, fill, num, onHidden, press, remember, unlock } from './kit.js';

/** The words the page passes (lang site.tools.pages.pitch-pipe.card). */
export const WORDS = [
    'notes', 'spoken', 'sharps', 'spoken_sharps', 'flats', 'spoken_flats', 'note_label', 'notes_label', 'idle', 'in_key', 'sounding', 'hz',
    'octave', 'octave_name', 'lower', 'higher', 'key', 'any_key', 'major_keys', 'minor_keys', 'more', 'done', 'sound_note', 'sound_it', 'chord_label', 'chords_named',
    'chords_play', 'sound', 'timbres', 'reference', 'louder', 'louder_hint', 'kind', 'kinds', 'tuning_kind', 'tunings', 'tunings_say', 'spelling', 'spellings',
    'latch', 'latch_hint', 'computer', 'keys_play', 'keys_range', 'keys_down', 'keys_up', 'songs', 'songs_hint', 'song_name', 'song_save', 'song_play', 'song_remove',
    'settingsTitle', 'reset',
];

// Everything the pitch pipe can be set to, in one place.
export const PIPE = {
    timbre: 'reed', // or 'triangle' (Soft) or 'oo' (Voice)
    timbres: ['reed', 'triangle', 'oo'],
    level: 0.2,
    louder: 0.34, // the louder level, for a room
    chordSum: 0.5, // a chord's voices together, well under clipping
    attack: 0.025, // fades in and out in about 100 ms: no click
    release: 0.03,
    tap: 2, // seconds a quick tap sounds
    hold: 0.3, // a press longer than this is a hold: the note stops when it's let go
    octave: 4, // the pipe's lowest C is C4, as a real pipe's
    octaves: [2, 6], // how far the octave stepper goes
    reference: 440,
    kind: 'major', // the chord the bar's action plays
    kinds: { major: 'maj', minor: 'min', seventh: 'dom7' }, // just.js's qualities (dom7's seventh is 7:4)
    tuning: 'pure', // the chord's other notes tuned pure over the note, or 'equal'
    keys: 'awsedftgyhujk', // the computer keys, C to the next C up
    spelling: 'common', // black keys as keys are usually named (B♭, E♭, F♯); or 'sharps' or 'flats'
    spellings: { common: ['notes', 'spoken'], sharps: ['sharps', 'spoken_sharps'], flats: ['flats', 'spoken_flats'] },
    songs: 40, // songs kept, at most
};

// A key's name and its seven notes: a major key's, or a natural minor's.
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
// Which way a key writes its black notes: with flats, or (the others) with sharps.
const FLAT_KEYS = { major: [5, 10, 3, 8, 1], minor: [2, 7, 0, 5, 10, 3] };

/** A key as it's kept ('9-minor'), read: { root, mode, notes }, or null for every note. */
export function pipeKey(text) {
    const [, root, mode] = /^(\d{1,2})-(major|minor)$/.exec(text ?? '') ?? [];
    if (!mode || Number(root) > 11) return null;
    return { root: Number(root), mode, notes: SCALES[mode].map((n) => (n + Number(root)) % 12), flats: FLAT_KEYS[mode].includes(Number(root)) };
}

const CONTROLS = '<div class="s-tl-setup"><span class="contents" data-octave-slot></span><select class="s-tl-pick min-w-0 flex-1" data-pipe-key></select></div>';

// Under the status: what isn't the default (A4 other than 440), a chip that opens Settings.
const READOUT = '<div class="flex flex-wrap items-center justify-center gap-1.5 empty:hidden" data-ui="pipe-summary"></div>';

const HERO = `
<div class="s-pipe" role="group" data-pipe-ring>
  <button type="button" class="s-pipe-mid" data-pipe-again><b translate="no" data-pipe-name></b><span class="s-pipe-hz" translate="no" data-pipe-hz></span><span class="s-pipe-say">${iconSvg('sound', 18)}<span data-pipe-say></span></span></button>
</div>`;

const SONGS = `
<ul class="s-pipe-list empty:hidden" data-song-list></ul>
<form class="s-pipe-add" data-song-form>
  <input class="input" type="text" maxlength="60" autocomplete="off" enterkeyhint="done" data-song-name>
  <button type="submit" class="btn-secondary min-h-12 rounded-full px-5" data-song-save></button>
</form>`;

export function mountPitchPipe(el, { words = {} } = {}) {
    warmAudio(); // the sound's AudioContext made while the page is idle, so the first tap only resumes it (voices.js)
    const config = { ...PIPE };
    const w = (key) => words[key] ?? '';
    const ui = toolLayout(el, { more: w('more'), done: w('done'), title: w('settingsTitle'), reset: w('reset') });
    ui.element.dataset.tool = 'pitch-pipe';
    ui.modes.innerHTML = CONTROLS;
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    const $ = (sel) => el.querySelector(sel);

    // The ring: twelve notes, C at the top going clockwise; and, on a computer's K, the next C up (no button of its own).
    const ring = $('[data-pipe-ring]');
    ring.setAttribute('aria-label', w('notes_label'));
    const keys = Array.from({ length: 13 }, (_, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's-pipe-key';
        b.dataset.note = String(i);
        b.style.setProperty('--i', String(i));
        b.setAttribute('aria-pressed', 'false');
        return b;
    });
    const top = keys.pop();
    ring.prepend(...keys);
    const again = $('[data-pipe-again]');
    const chordButton = ui.primary;
    chordButton.dataset.chord = '';

    const saved = remember('pitch-pipe', {
        octave: config.octave, ref: String(config.reference), timbre: config.timbre, kind: config.kind, tuning: config.tuning,
        louder: false, latch: false, spelling: config.spelling, songs: [], key: '',
    }, { key: (v) => v === '' || pipeKey(v) !== null });
    const set = saved.value;
    let last = keys[0]; // the note the chord builds on
    let sounding = null; // { button, voices, cancel }

    // ---- Settings: your songs first, then the sound, the chord, the pitch and the names ----

    const sheet = ui.sheet;
    const songsRow = sheetRow(sheet, { label: w('songs'), hint: w('songs_hint') });
    songsRow.element.classList.add('s-ts-panel');
    songsRow.body.innerHTML = SONGS;
    const songList = $('[data-song-list]');
    songList.setAttribute('aria-label', w('songs'));
    const songName = $('[data-song-name]');
    songName.placeholder = w('song_name');
    songName.setAttribute('aria-label', w('song_name'));
    const list = (map, keysOf) => keysOf.map((key) => ({ key, label: map?.[key] ?? key }));
    const rows = {
        timbre: barRow(sheet, { label: w('sound'), attr: 'timbre', items: list(words.timbres, config.timbres), pick: (v) => keep({ timbre: v }) }),
        louder: switchRow(sheet, { label: w('louder'), hint: w('louder_hint'), attr: 'louder', flip: (on) => keep({ louder: on }) }),
        latch: switchRow(sheet, {
            label: w('latch'),
            hint: w('latch_hint'),
            attr: 'latch',
            flip: (on) => {
                keep({ latch: on });
                if (!on) quiet();
            },
        }),
        kind: barRow(sheet, { label: w('kind'), attr: 'kind', items: list(words.kinds, Object.keys(config.kinds)), pick: (v) => keep({ kind: v }) }),
        tuning: barRow(sheet, { label: w('tuning_kind'), attr: 'tuning', items: list(words.tunings, ['pure', 'equal']), pick: (v) => keep({ tuning: v }) }),
        ref: a4Row(sheet, { words: words.a4, reference: REFERENCE, value: Number(set.ref), hook: 'pipe-reference', pick: (hz) => keep({ ref: String(hz) }) }),
        spelling: barRow(sheet, { label: w('spelling'), attr: 'spelling', items: list(words.spellings, Object.keys(config.spellings)), pick: (v) => keep({ spelling: v }) }),
    };
    // Its keys on a computer (a phone has none: css/input.css hides the row there).
    computerRow(sheet, { label: w('computer'), keys: [[w('keys_range'), w('keys_play')], ['Z', w('keys_down')], ['X', w('keys_up')]] });
    // Reset: every setting back to its default; your saved songs stay (they're yours, not a setting).
    ui.onReset(() => {
        quiet();
        const songs = set.songs;
        saved.reset();
        saved.save({ songs });
        render();
    });

    const octave = stepper($('[data-octave-slot]'), {
        label: w('octave'),
        name: w('octave_name'),
        lower: w('lower'),
        higher: w('higher'),
        step: (by) => toOctave(set.octave + by),
    });
    // The key you're in: its key note is the one ready to sound.
    const keyPick = $('[data-pipe-key]');
    keyPick.setAttribute('aria-label', w('key'));
    keyPick.addEventListener('change', () => {
        quiet();
        const key = pipeKey(keyPick.value);
        if (key) last = keys[key.root];
        keep({ key: keyPick.value });
    });
    // The octave the pipe sounds in, kept on this device: the stepper, Z and X on a computer, and a saved song's own.
    function toOctave(n) {
        quiet();
        set.octave = Math.min(config.octaves[1], Math.max(config.octaves[0], n));
        keep({ octave: set.octave });
    }

    const midiOf = (key) => 12 * (set.octave + 1) + Number(key.dataset.note);
    const reference = () => Number(set.ref);
    const keyOf = () => pipeKey(set.key);
    const level = () => (set.louder ? config.louder : config.level);
    // A note's name in the chosen spelling, written or spoken, by its pitch class.
    // In a key, as that key writes it, unless sharps or flats were asked for.
    const named = (pc, spoken = false, key = keyOf()) => {
        const own = set.spelling === 'common' && key ? (key.flats ? 'flats' : 'sharps') : set.spelling;
        const [written, said] = config.spellings[own] ?? config.spellings.common;
        return (words[spoken ? said : written] ?? [])[((pc % 12) + 12) % 12] ?? '';
    };
    const spell = (midi) => `${named(midi)}${pitchName(midi).octave}`;
    const chordName = (wordsFor = words.chords_named) => fill(wordsFor?.[set.kind] ?? '', { note: named(Number(last.dataset.note)) });
    const keyName = (key) => fill(words.chords_named?.[key.mode] ?? '', { note: named(key.root, false, key) });

    // The chord on the last note, close above it: each note's frequency, tuned pure over it or equal.
    function chordOf(root) {
        const quality = config.kinds[set.kind];
        return chordTones(quality).map((semis) => midiToHz(root + semis, reference(), set.tuning === 'pure' ? (pureOffset(root + semis, { root: root % 12, quality }) ?? 0) : 0));
    }

    function keep(change) {
        saved.save(change);
        render();
    }

    /** The key picker's names follow the spelling asked for. */
    let namesFor = '';
    function renderKeys() {
        if (namesFor !== set.spelling) {
            namesFor = set.spelling;
            const group = (mode, label) => {
                const g = Object.assign(document.createElement('optgroup'), { label });
                g.append(...keys.map((_, root) => new Option(keyName(pipeKey(`${root}-${mode}`)), `${root}-${mode}`)));
                return g;
            };
            keyPick.replaceChildren(new Option(w('any_key'), ''), group('major', w('major_keys')), group('minor', w('minor_keys')));
        }
        keyPick.value = set.key;
    }

    function render() {
        const button = sounding?.button ?? null;
        const key = keyOf();
        const lit = button === top ? keys[0] : button;
        const ready = button ?? null;
        keys.forEach((k) => {
            const pc = Number(k.dataset.note);
            k.textContent = named(pc);
            k.setAttribute('aria-label', fill(w('note_label'), { note: named(pc, true), octave: pitchName(midiOf(k)).octave }));
            k.setAttribute('aria-pressed', String(k === lit));
            k.dataset.outside = String(Boolean(key) && !key.notes.includes(pc));
            k.toggleAttribute('data-last', ready === null || ready === again || ready === chordButton ? k === (last === top ? keys[0] : last) : false);
        });
        $('[data-pipe-name]').textContent = spell(midiOf(last));
        $('[data-pipe-hz]').textContent = fill(w('hz'), { hz: num(midiToHz(midiOf(last), reference()), 2) });
        $('[data-pipe-say]').textContent = w(button && button !== chordButton ? 'sounding' : 'sound_it');
        again.setAttribute('aria-label', fill(w('sound_note'), { note: spell(midiOf(last)) }));
        again.setAttribute('aria-pressed', String(button === again));
        if (button === chordButton) ui.setStatus({ tone: 'good', text: chordName(), hint: w('sounding') });
        else ui.setStatus({ hint: key ? fill(w('in_key'), { key: keyName(key) }) : w('idle') });
        ui.setPrimary({ label: chordName(words.chords_play), active: button === chordButton, icon: 'sound', quiet: true });
        chordButton.setAttribute('aria-label', fill(w('chord_label'), { chord: chordName() }));
        for (const k of ['timbre', 'louder', 'latch', 'kind', 'tuning', 'spelling']) rows[k].set(set[k]);
        rows.tuning.say(words.tunings_say?.[set.tuning] ?? '');
        rows.ref.set(reference());
        const summary = $('[data-ui=pipe-summary]');
        if (reference() === config.reference) summary.replaceChildren();
        else if (!summary.firstElementChild) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 's-tl-fact';
            b.dataset.changed = 'true';
            b.addEventListener('click', () => ui.openSheet(true));
            summary.replaceChildren(b);
        }
        if (summary.firstElementChild) summary.firstElementChild.textContent = fill(w('reference'), { hz: fill(w('hz'), { hz: set.ref }) });
        octave.set(`${named(0)}${set.octave}`, { atLow: set.octave <= config.octaves[0], atHigh: set.octave >= config.octaves[1] });
        renderKeys();
        $('[data-song-save]').textContent = fill(w('song_save'), { note: named(Number(last.dataset.note)) });
        songs();
    }

    // Fades what's sounding out `after` seconds from now; the pipe lets go of it when the sound does.
    function quiet(after = 0) {
        if (!sounding) return;
        const was = sounding;
        was.cancel?.();
        was.voices.forEach((v) => v.stop(after));
        was.cancel = atClock(unlock().currentTime + after, () => {
            if (sounding !== was) return;
            sounding = null;
            render();
        });
    }

    function sound(button) {
        unlock();
        const twice = sounding?.button === button;
        quiet();
        if (twice && set.latch) {
            sounding = null;
            render();
            return; // tapped again: stopped
        }
        const shape = { timbre: set.timbre, attack: config.attack, release: config.release };
        let voices;
        if (button === chordButton) {
            const notes = chordOf(midiOf(last));
            voices = chord(notes, { ...shape, level: Math.min(level(), config.chordSum / notes.length) });
        } else {
            if (button !== again) last = button;
            voices = [voice(midiToHz(midiOf(last), reference()), { ...shape, level: level() })];
        }
        sounding = { button, voices };
        render();
    }

    function letGo(button, held) {
        if (set.latch || sounding?.button !== button) return;
        quiet(held >= config.hold ? 0 : config.tap - held);
    }

    [...keys, chordButton, again].forEach((b) => press(b, { down: () => sound(b), up: (held) => letGo(b, held) }));

    // The set list: each song a button that sounds its key (as a tap), and one to remove it.
    const kept = () => (Array.isArray(set.songs) ? set.songs : []).filter((s) => typeof s?.name === 'string' && Number.isInteger(s?.pc));
    function songs() {
        const list = kept();
        songList.replaceChildren(...list.map((song, i) => {
            const row = document.createElement('li');
            const play = document.createElement('button');
            play.type = 'button';
            play.className = 's-ts-pill s-pipe-song';
            // A song keeps its octave too (the tools review, 2026-11-14: a men's group got its note an octave high).
            const kept8 = Number.isInteger(song.octave) ? song.octave : null;
            play.textContent = fill(w('song_play'), { song: song.name, note: `${named(song.pc)}${kept8 ?? ''}` });
            play.addEventListener('click', () => {
                if (kept8 !== null && kept8 !== set.octave) toOctave(kept8);
                const key = keys[song.pc];
                sound(key);
                letGo(key, 0);
            });
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'btn-ghost s-pipe-unsong';
            remove.textContent = '×';
            remove.setAttribute('aria-label', fill(w('song_remove'), { song: song.name }));
            remove.addEventListener('click', () => {
                saved.save({ songs: kept().filter((_, j) => j !== i) });
                songs();
                songName.focus();
            });
            row.append(play, remove);
            return row;
        }));
    }
    $('[data-song-form]').addEventListener('submit', (event) => {
        event.preventDefault();
        const title = songName.value.trim().slice(0, 60);
        songName.setAttribute('aria-invalid', String(!title));
        if (!title) {
            songName.focus();
            return;
        }
        // The note's octave goes with it (a computer's K, the next C up, is the next octave's).
        const note = Number(last.dataset.note);
        saved.save({ songs: [...kept(), { name: title, pc: note % 12, octave: set.octave + Math.floor(note / 12) }].slice(-config.songs) });
        songName.value = '';
        songs();
    });
    songName.addEventListener('input', () => songName.removeAttribute('aria-invalid'));

    // A computer's keys, A to K, as a piano's: held, as a press is.
    const down = new Map();
    const onKey = (event) => {
        const typed = event.key.toLowerCase();
        // Z and X: an octave down and up, as on a music app's keyboard (the tools review).
        if ((typed === 'z' || typed === 'x') && event.type === 'keydown' && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey
            && !event.target.closest?.('input, textarea, select, [contenteditable], dialog')) {
            toOctave(set.octave + (typed === 'z' ? -1 : 1));
            return;
        }
        const key = [...keys, top][config.keys.indexOf(typed)];
        if (!key || event.metaKey || event.ctrlKey || event.altKey || event.target.closest?.('input, textarea, select, [contenteditable], dialog')) return;
        if (event.type === 'keydown' && !event.repeat && !down.has(key)) {
            down.set(key, performance.now());
            sound(key);
        } else if (event.type === 'keyup' && down.has(key)) {
            letGo(key, (performance.now() - down.get(key)) / 1000);
            down.delete(key);
        }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKey);

    last = keys[keyOf()?.root ?? 0];
    render();
    const off = onHidden(() => {
        sounding = null;
        down.clear();
        render();
    });
    return {
        stop() {
            quiet();
            off();
            octave.destroy();
            document.removeEventListener('keydown', onKey);
            document.removeEventListener('keyup', onKey);
        },
    };
}

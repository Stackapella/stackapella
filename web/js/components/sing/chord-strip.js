// Play along's chord strip (docs/play-along-plan.md, item 3; Hillel's approval, 2026-12-01), over Sing's words: NOW, the
// chord to play, its name big beside its diagram (components/chord-box.js); NEXT, smaller, with a dot per beat until the
// change, lit as the audio clock passes each, turning the part's colour one beat before it; and the chip "Capo 2 · G
// shapes". On a phone it's a band across the top of the words; from 900 px it's the right-hand panel, with "In this
// song: G C D D7" under it.
//
// The chords are the player's (js/play-along.js playAlong: Easy or as written, in the song's written key); each is played
// as the shape root + transpose - capo, named as fingered, as a capo chart writes it, in the singer's note names. The
// playhead comes from `beat` (a function, read on the strip's own frame while playing: no re-render a frame, only when the
// beat changes). Before Play it shows the chord the line starts on. Game mode reskins the same pieces (input.css, .cs-*):
// the name in pixel caps, the dots as bulbs, square boxes; nothing is added.

import { t } from '../../i18n.js';
import { chordName, noteIn, shapeFor } from '../../chord-shapes.js';
import { drawnKeyNote } from '../../note-names.js';
import { ChordBox } from '../chord-box.js';

const EPS = 1e-6;
/** Dots for at most this many beats to the change: a long-held chord shows the last two bars' worth. */
const MAX_DOTS = 8;

const pc = (n) => ((n % 12) + 12) % 12;

/** The index of the chord sounding at `beat` in `chords` (sorted by beat): the last one begun, or -1 before the first. Pure. */
export function chordAt(chords, beat) {
    let at = -1;
    for (let i = 0; i < chords.length; i++) {
        if (chords[i].beat <= beat + EPS) at = i;
        else break;
    }
    return at;
}

/**
 * What the strip shows at `beat` (null while stopped: the line's start, `lineStart`): `now` and `next` (indices, or -1),
 * and the beats to the change as dots: `dots` in all (from the chord's start, at most MAX_DOTS), `lit` gone by, and
 * `soon` within a beat of it. Pure.
 */
export function stripAt(chords, beat, lineStart = 0) {
    const at = beat ?? lineStart;
    let now = chordAt(chords, at);
    // Stopped before the first chord (a pickup line): the first chord, the one to have ready.
    if (now < 0 && chords.length && beat === null) now = 0;
    const next = now + 1 < chords.length ? now + 1 : -1;
    if (now < 0 || next < 0) return { now, next, dots: 0, lit: 0, soon: false };
    const change = chords[next].beat;
    const dots = Math.min(MAX_DOTS, Math.max(1, Math.round(change - Math.max(chords[now].beat, change - MAX_DOTS))));
    const left = change - at;
    const lit = beat === null ? 0 : Math.max(0, Math.min(dots, dots - Math.ceil(left - EPS)));
    return { now, next, dots, lit, soon: beat !== null && left <= 1 + EPS };
}

/** A chord as played: its shape (or null) and its name as fingered, capo applied, in the singer's note names. */
export function playedChord(chord, { instrument, transpose = 0, capo = 0, keyOf = null }) {
    const sounding = { root: pc(chord.root + transpose), quality: chord.quality, bass: chord.bass === null || chord.bass === undefined ? null : pc(chord.bass + transpose) };
    const key = keyOf ? { tonic: pc(keyOf.tonic + transpose), mode: keyOf.mode } : null;
    const shape = shapeFor(instrument, sounding, { capo, key });
    const fingered = { root: pc(sounding.root - capo), quality: chord.quality, bass: shape?.bassDropped || sounding.bass === null ? null : pc(sounding.bass - capo) };
    const shapeKey = key ? { tonic: pc(key.tonic - capo), mode: key.mode } : null;
    return { shape, chord: fingered, name: shownChord(chordName(fingered, shapeKey)) };
}

/** A chord name ("F#m7", "D/F#") in the singer's note names, its sharps and flats drawn: "F♯m7", "Fa♯m7", "Re/Fa♯". */
export function shownChord(name) {
    return name.replace(/([A-G][#b]?)/g, (note) => drawnKeyNote(note));
}

/** The shapes' key, "G" for an A song under capo 2 (minor: "Em"), in the singer's note names. */
export function shapesKey(keyOf, transpose = 0, capo = 0) {
    if (!keyOf) return '';
    const tonic = pc(keyOf.tonic + transpose - capo);
    return drawnKeyNote(noteIn(tonic, { tonic, mode: keyOf.mode })) + (keyOf.mode === 'minor' ? 'm' : '');
}

export const ChordStrip = {
    components: { ChordBox },
    props: {
        play: { type: Object, required: true }, // js/play-along.js's: { instrument, leftHanded, capo, transpose, chords, easy }
        beat: { type: Function, default: () => null }, // the playhead in beats, or null while stopped
        playing: Boolean,
        meter: { type: Number, default: 4 }, // beats per bar where the playhead is
        keyOf: { type: Object, default: null }, // the written key: { tonic, mode }
        partColor: { type: String, default: 'var(--color-primary)' },
        lineStart: { type: Number, default: 0 },
        lineEnd: { type: Number, default: 0 },
    },
    data: () => ({ at: null }),
    template: `
        <section class="cs" :aria-label="t('sing.play.stripLabel')" :data-playing="playing ? '' : null" data-chord-strip :style="{ '--cs-part': partColor }">
            <div class="cs-now" data-strip-now>
                <p class="cs-tag">{{ t('sing.play.now') }}</p>
                <div class="cs-now-body">
                    <p class="cs-name" translate="no" :aria-hidden="nowChord?.shape ? 'true' : null">{{ nowChord ? nowChord.name : '' }}</p>
                    <ChordBox v-if="nowChord?.shape" class="cs-box" :shape="nowChord.shape" :chord="nowChord.chord" :instrument="play.instrument" :left-handed="!!play.leftHanded" :music-key="shapeKeyOf" />
                </div>
                <p class="cs-chip" translate="no" data-capo-chip>{{ chip }}</p>
            </div>
            <div class="cs-next" :data-soon="state.soon ? '' : null" data-strip-next>
                <p class="cs-tag">{{ t('sing.play.next') }}<span v-if="nextChord" class="cs-next-name" translate="no">{{ nextChord.name }}</span></p>
                <ChordBox v-if="nextChord?.shape" class="cs-box cs-box-sm" :shape="nextChord.shape" :chord="nextChord.chord" :instrument="play.instrument" :left-handed="!!play.leftHanded" :fingers="false" :music-key="shapeKeyOf" />
                <p v-if="state.dots" class="cs-dots" aria-hidden="true" data-beat-dots><i v-for="i in state.dots" :key="i" :data-on="i <= state.lit ? '' : null"></i></p>
            </div>
            <p v-if="names.length" class="cs-all" translate="no" data-in-song>{{ t('sing.play.inSong', { chords: names.join(' ') }) }}</p>
        </section>`,
    computed: {
        chords() {
            return [...(this.play?.chords ?? [])].sort((a, b) => a.beat - b.beat);
        },
        opts() {
            return { instrument: this.play.instrument, transpose: this.play.transpose || 0, capo: this.play.capo || 0, keyOf: this.keyOf };
        },
        state() {
            return stripAt(this.chords, this.at, this.lineStart);
        },
        nowChord() {
            return this.state.now >= 0 ? playedChord(this.chords[this.state.now], this.opts) : null;
        },
        nextChord() {
            return this.state.next >= 0 ? playedChord(this.chords[this.state.next], this.opts) : null;
        },
        shapeKeyOf() {
            return this.keyOf ? { tonic: pc(this.keyOf.tonic + (this.play.transpose || 0) - (this.play.capo || 0)), mode: this.keyOf.mode } : null;
        },
        chip() {
            const key = shapesKey(this.keyOf, this.play.transpose || 0, this.play.capo || 0);
            return this.play.capo ? t('sing.play.stripCapo', { capo: this.play.capo, key }) : t('sing.play.stripNoCapo', { key });
        },
        /** "In this song: G C D D7": each chord once, in the order first played. */
        names() {
            return [...new Set(this.chords.map((c) => playedChord(c, this.opts).name))];
        },
    },
    watch: {
        playing: {
            immediate: true,
            handler(on) {
                cancelAnimationFrame(this.raf);
                if (!on) {
                    this.at = null;
                    return;
                }
                const frame = () => {
                    const beat = this.beat();
                    // Only a new half beat re-renders (a chord as written may change on one); the dots move a beat at a time.
                    const step = (b) => (b === null ? null : Math.floor(b * 2 + EPS));
                    if (step(beat) !== step(this.at)) this.at = beat;
                    this.raf = requestAnimationFrame(frame);
                };
                this.raf = requestAnimationFrame(frame);
            },
        },
    },
    unmounted() {
        cancelAnimationFrame(this.raf);
    },
};

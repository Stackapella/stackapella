// Music as the app draws it (Hillel's designs, 2026-12-25; docs/design-rules.md, "The painted app"): one lane a voice in its
// color, one lane tall with the words on its notes, the rest slim bars. Always the song's real arrangement (js/openings.js):
// a song without notes has no lanes, never a stand-in. How it looks is in css/painted.css.

import { voiceOf } from './painted.js';

/** How wide a word is at the notes' 13.5 px, near enough to give it room without measuring. */
export const wide = (word) => [...word].reduce((sum, c) => sum + (/[iljtfr'’,.!?I ]/.test(c) ? 4.7 : /[mwMW]/.test(c) ? 12 : 7.9), 0);
const said = (word) => (word ?? '').replace(/-+$/, '');
const BEAT = 21; // px a beat takes when its words need no more
const ROOM = 11; // px around a word on its note
const BARE = 9; // px of a note without its word, in a round
const SEEN = { wide: 198, phone: 128 }; // px into a tile where a second voice must have come in: a phone's tile is 160 across
const ROWS = 6;

/** A lane's voice, and for a part that isn't one of the four (a lead, a drone) the color of its place among the parts. */
const lane = (key, i) => ({ key, voice: voiceOf(key), color: voiceOf(key) ? null : { '--v': `var(--color-part-${(i % 8) + 1})`, '--v-on': `var(--color-part-text-${(i % 8) + 1})` } });

/**
 * The tall lane's beats and where each falls, in px: words for its first `worded` notes and again from `entry` (null: no other
 * voice comes in, so every note has its word), bare narrow ones between.
 */
function measure(notes, beats, worded, entry) {
    const stops = [[0, 0]];
    const until = (beat, px) => stops.push([beat, stops.at(-1)[1] + px]);
    for (const [i, [start, length, , word]] of notes.entries()) {
        const [at] = stops.at(-1);
        const bare = entry !== null && i >= worded && start < entry - 1e-6;
        if (start > at) until(start, bare ? BARE : (start - at) * BEAT);
        until(start + length, bare ? BARE : Math.max(length * BEAT, word ? wide(said(word)) + ROOM : 11));
    }
    if (beats > stops.at(-1)[0]) until(beats, (beats - stops.at(-1)[0]) * BEAT);
    return stops;
}

const placeIn = (stops) => (beat) => {
    const i = Math.max(1, stops.findIndex(([b]) => b >= beat - 1e-6));
    const [[a, x], [b, y]] = [stops[i - 1], stops[i]];
    return b > a ? x + ((beat - a) / (b - a)) * (y - x) : y;
};

/**
 * Where everything sits: { width (px at least), rows: [{ key, voice, color, tall, notes: [{ x, w, y, word }] }] }, x and w in
 * hundredths of the width, y 0 (highest) to 1. A beat of the tall lane is as wide as its word needs and every lane is stretched
 * alike, so the parts stay above each other. In a round whose second voice comes in late, the notes just before it are narrow and
 * bare, so its entry is in sight.
 */
export function laneLayout(opening, tallKey = opening.tune, seen = SEEN.wide) {
    const tall = opening.parts.find((p) => p.key === tallKey && p.notes.length) ?? opening.parts.find((p) => p.key === opening.tune) ?? opening.parts.find((p) => p.notes.length);
    const entries = opening.parts.filter((p) => p !== tall && p.notes.length).map((p) => p.notes[0][0]);
    const entry = entries.length ? Math.min(...entries) : null;
    const before = entry === null ? 0 : tall.notes.filter(([start]) => start < entry - 1e-6).length;
    let worded = before;
    let stops = measure(tall.notes, opening.beats, worded, entry);
    while (worded > 1 && placeIn(stops)(entry) > seen) stops = measure(tall.notes, opening.beats, --worded, entry);
    const place = placeIn(stops);
    const width = stops.at(-1)[1];
    const pitches = tall.notes.map((n) => n[2]);
    const [low, high] = [Math.min(...pitches), Math.max(...pitches)];
    const draw = (part) => part.notes.map(([start, length, pitch, word], i) => {
        const [x, end] = [place(start), place(start + length)];
        const bare = part !== tall || (i >= worded && i < before);
        return { x: (x / width) * 100, w: ((end - x) / width) * 100, y: high > low ? (high - pitch) / Math.max(high - low, 7) : 0.5, word: bare ? '' : said(word) };
    });
    // The tall lane is always among those shown.
    const shown = opening.parts.length > ROWS ? opening.parts.filter((p, i) => i < ROWS - 1 || p === tall).slice(0, ROWS) : opening.parts;
    return { width: Math.round(width), rows: shown.map((p, i) => ({ ...lane(p.key, i), tall: p === tall, notes: draw(p) })) };
}

/**
 * A song's opening as lanes. `opening`: from openingOf, or 'asked' while it's on its way (its `keys` as quiet empty lanes, the
 * same height, so nothing moves); `tall`: the part to draw tall, the tune when none; `quiet`: the others are dimmed;
 * `tile`: it stands in a tile, narrow on a phone.
 */
export const SongLanes = {
    props: { opening: { type: [Object, String], default: 'asked' }, tall: { type: String, default: undefined }, keys: { type: Array, default: () => [] }, quiet: Boolean, tile: Boolean },
    template: `
        <span class="pa-song" translate="no" :data-quiet="quiet ? '' : null" aria-hidden="true" :data-song-lanes="layout ? 'song' : 'empty'">
            <span v-for="row in rows" :key="row.key" class="pa-song-lane" :data-tall="row.tall ? '' : null" :data-part-voice="row.voice ?? row.key" :data-part="row.key" :style="row.color">
                <span v-if="row.notes" class="pa-song-notes" :style="{ minWidth: layout.width + 'px' }"><i v-for="(n, i) in row.notes" :key="i" :style="{ insetInlineStart: n.x + '%', width: n.w + '%', '--y': n.y }">{{ n.word }}</i></span>
            </span>
        </span>`,
    computed: {
        layout: (vm) => (typeof vm.opening === 'object' && vm.opening ? laneLayout(vm.opening, vm.tall, vm.tile && window.innerWidth < 768 ? SEEN.phone : SEEN.wide) : null),
        rows: (vm) => vm.layout?.rows ?? vm.keys.slice(0, ROWS).map((key, i) => ({ ...lane(key, i), tall: vm.tall ? key === vm.tall : i === 0 })),
    },
};

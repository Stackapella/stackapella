// The share video's look before it's made (docs/plus-value-plan.md, feature 4): a still of its first seconds, the parts as
// they were sent with the share. It mirrors the server's drawing (App\Services\Sharing\ShareVideoRenderer and VideoGrid),
// in the same 1080 x 1920 measures, so what's chosen is what comes back. Text and shapes only: never a drawn singer.

import { gridRows } from '../share.js';

const LOOKS = { dark: { ground: '#141218', text: '#f4efe6', muted: '#a49c90' }, light: { ground: '#f7f3ec', text: '#1d1a22', muted: '#6c6459' } };
const SECONDS_IN = 2; // the moment shown: far enough in for the first notes to be on both sides of the now line
const bytes = (base64) => (base64 ? Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) : new Uint8Array());

/** The tiles in the frame ([{ x, y, w, h, across }]), between `top` and `bottom`, as VideoGrid::layout places them. */
export function tilePlaces(count, top, bottom) {
    const [margin, gap] = [48, 16];
    const rows = gridRows(count);
    const h = Math.min(440, (bottom - top - gap * (rows.length - 1)) / rows.length);
    const from = top + (bottom - top - h * rows.length - gap * (rows.length - 1)) / 2;
    return rows.flatMap((across, r) => {
        const w = (1080 - 2 * margin - gap * (across - 1)) / across;
        return Array.from({ length: across }, (_, i) => ({ x: margin + i * (w + gap), y: from + r * (h + gap), w, h, across }));
    });
}

/** A part's waveform and pitch line across a box, as two SVG paths, with the moment `at` (seconds of the mix) in its middle. */
export function partPaths(track, { x, y, w, h, speed }, start, at) {
    const [peaks, contour] = [bytes(track.peaks), bytes(track.contour)];
    const step = speed / 20;
    const middle = y + h / 2;
    const from = Math.max(Math.ceil(start * 20), Math.ceil((at - w / 2 / speed) * 20));
    const to = Math.min(peaks.length, Math.floor((at + w / 2 / speed) * 20));
    const place = (k) => (x + w / 2 + (k - at * 20) * step).toFixed(1);
    const sung = contour.slice(Math.floor(start * 20), Math.floor(start * 20) + 1200).filter(Boolean);
    const [low, high] = sung.length ? [sung.reduce((a, b) => Math.min(a, b)), sung.reduce((a, b) => Math.max(a, b))] : [0, 0];
    const span = Math.max(21, high - low); // at least a fifth, so a held note is a calm line
    let wave = '';
    let pitch = '';
    let last = null;
    for (let k = from; k < to; k++) {
        const tall = Math.max(1, (peaks[k] / 255) * (h / 2));
        wave += `M${place(k)} ${(middle - tall).toFixed(1)}V${(middle + tall).toFixed(1)}`;
        if (!contour[k]) continue;
        const joined = last !== null && k - last <= 3 && Math.abs(contour[k] - contour[last]) <= 36;
        pitch += `${joined ? 'L' : 'M'}${place(k)} ${(middle - ((contour[k] - (low + high) / 2) / span) * h * 0.8).toFixed(1)}`;
        last = k;
    }
    return { wave, pitch, sings: (peaks[Math.floor(at * 20)] ?? 0) >= 8 };
}

export const VideoPreview = {
    props: {
        tracks: { type: Array, required: true }, // the share's: [{ name, color, peaks, contour? }]
        start: { type: Number, default: 0 }, // where the video's section starts, in seconds of the mix
        layout: { type: String, default: 'strip' },
        look: { type: String, default: 'dark' },
        words: { type: Boolean, default: true },
        corner: { type: Boolean, default: false }, // the standard grid's small mark
        title: { type: String, default: '' },
    },
    template: `
        <svg viewBox="0 0 1080 1920" class="block w-40 shrink-0 rounded-2xl border border-line" role="img" :aria-label="t('share.video.preview')" data-video-preview :data-layout="layout">
            <rect width="1080" height="1920" :fill="colors.ground" />
            <text x="48" y="250" font-size="72" font-weight="700" :fill="colors.text" translate="no">{{ shortTitle }}</text>
            <text v-if="corner" x="1032" y="150" font-size="34" font-weight="700" text-anchor="end" :fill="colors.muted" translate="no">Stackapella</text>
            <g v-for="(tile, i) in tiles" :key="i" :data-tile="i">
                <template v-if="layout === 'grid'">
                    <rect :x="tile.x" :y="tile.y" :width="tile.w" :height="tile.h" rx="22" :fill="colors.text" fill-opacity="0.07" />
                    <rect v-if="tile.sings" :x="tile.x + 3" :y="tile.y + 3" :width="tile.w - 6" :height="tile.h - 6" rx="19" :fill="tile.color" fill-opacity="0.09" :stroke="tile.color" stroke-width="6" />
                    <text :x="tile.x + 20" :y="tile.y + 46" font-size="34" font-weight="700" :fill="tile.sings ? colors.text : colors.muted" translate="no">{{ tile.name }}</text>
                </template>
                <path :d="tile.wave" :stroke="tile.color" stroke-width="5" :stroke-opacity="tile.pitch ? 0.45 : 1" />
                <path v-if="tile.pitch" :d="tile.pitch" fill="none" :stroke="tile.color" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
                <line :x1="tile.x + tile.w / 2" :x2="tile.x + tile.w / 2" :y1="tile.box.y" :y2="tile.box.y + tile.box.h" :stroke="colors.text" stroke-width="4" stroke-opacity="0.7" />
            </g>
            <!-- Where the words go: bars, since they change as they're sung. -->
            <template v-if="words"><rect x="190" y="1340" width="700" height="44" rx="22" :fill="colors.text" /><rect x="320" y="1450" width="440" height="32" rx="16" :fill="colors.muted" fill-opacity="0.6" /></template>
        </svg>`,
    computed: {
        colors() {
            return LOOKS[this.look] ?? LOOKS.dark;
        },
        shortTitle() {
            const title = this.title || this.t('project.untitled');
            return title.length > 22 ? `${title.slice(0, 21).trimEnd()}...` : title;
        },
        tiles() {
            const at = this.start + SECONDS_IN;
            if (this.layout !== 'grid') {
                const h = 620 / Math.max(1, this.tracks.length);
                return this.tracks.map((track, i) => {
                    const box = { x: 0, y: 600 + i * h, w: 1080, h: h * 0.84, speed: 160 };
                    return { ...box, box, color: track.color, ...partPaths({ peaks: track.peaks }, box, this.start, at) };
                });
            }
            const shown = this.tracks.slice(0, 9);
            return tilePlaces(shown.length, 420, this.words ? 1240 : 1536).map((tile, i) => {
                const box = { x: tile.x, y: tile.y + 64, w: tile.w, h: tile.h - 84, speed: tile.across === 1 ? 144 : 96 };
                const room = Math.floor((tile.w - 40) / 19); // about how many letters fit
                const name = shown[i].name.length > room ? `${shown[i].name.slice(0, room - 2).trimEnd()}...` : shown[i].name;
                return { ...tile, box, name, color: shown[i].color, ...partPaths(shown[i], box, this.start, at) };
            });
        },
    },
};

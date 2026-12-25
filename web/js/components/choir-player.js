// The finished AI choir: the parts are the player (Hillel's "Choir Onboarding", 2026-12-08, screen 6a). Who to hear as three
// pills, a lane a part with its own notes, the line across them as it plays, and Play. Tap a lane to mute it: free, heard at
// once (own-choir-player.js mixPlaying), and one always stays on. It only shows and asks: views/own-choir.js plays.
// The words are on the notes (Hillel's designs, 2026-12-25), so the lanes show a page of the song at a time (`page`, a share of it)
// and turn it as the line comes to its end: the real length, never squeezed until nothing can be read. A page holds fewer bars where
// a word would not stand whole on its note (a phone).

import { formatTime } from '../theme.js';
import { t } from '../i18n.js';
import { Icon } from './icon.js';
import { wide } from './lanes.js';
import { PartBadge, voiceOf } from './painted.js';

/**
 * A part's notes as its lane draws them: [{ from, to, y, word }], `from` and `to` shares of the song, y 0 (the part's highest
 * note) to 1. `words` off: the notes alone. Null (no notes known) is one long bar. Pure.
 */
export function laneNotes(notes, { words = true } = {}) {
    if (!notes?.length) return [{ from: 0, to: 1, y: 0.5, word: '' }];
    const pitches = notes.map((n) => n.pitch).filter(Number.isFinite);
    const [low, high] = pitches.length ? [Math.min(...pitches), Math.max(...pitches)] : [0, 0];
    return notes.map((n) => ({ from: n.from, to: n.to, y: high > low && Number.isFinite(n.pitch) ? (high - n.pitch) / Math.max(high - low, 7) : 0.5, word: words ? (n.word ?? '').replace(/-+$/, '') : '' }));
}

const PAD = 8; // px of a note its word can't use: its padding and the gap after it

/**
 * The pages the lanes turn through: [{ from, size }], shares of the song. Each takes as many whole bars as leave every word that
 * starts in it whole on its note, `most` at most; where even one bar is too many, as many of its beats as do (two at least). Pure.
 */
export function lanePages(lanes, { bar, beats = 4, most = 1, room = 0 }) {
    const edge = 1e-6;
    const words = lanes.flatMap((l) => l.bars.filter((b) => b.word));
    const cut = (from, to) => words.filter((b) => b.from >= from - edge && b.from < to - edge && ((Math.min(b.to, to) - b.from) / (to - from)) * room < wide(b.word) + PAD).length;
    const beat = bar / beats;
    const pages = [];
    for (let from = 0; from < 1 - edge;) {
        const end = Math.min(1, (Math.floor(from / bar + 1e-3) + 1) * bar); // this bar's
        const ends = [];
        for (let to = end; to < Math.min(1, from + most) + edge; to += bar) ends.unshift(to);
        if (!ends.length) ends.push(end);
        else if (from + most >= 1 - edge && ends[0] < 1 - edge) ends.unshift(1);
        for (let to = end - beat; to > from + 2 * beat - edge; to -= beat) ends.push(to);
        let to = ends[0];
        if (room > 0) {
            const cuts = ends.map((e) => cut(from, e));
            to = ends[cuts.indexOf(Math.min(...cuts))];
        }
        pages.push({ from, size: to - from });
        from = to;
    }
    return pages;
}

export const ChoirPlayer = {
    components: { Icon, PartBadge },
    props: {
        lanes: { type: Array, required: true }, // [{ key, name, color, you, on, bars }], `bars` from laneNotes
        page: { type: Object, default: () => ({ bar: 1, beats: 4, most: 1 }) }, // a bar and the most to show at once, shares of the song
        presets: { type: Array, required: true }, // [{ value, label }]
        chosen: { type: String, default: null }, // the preset heard, or null (a mix of their own)
        playing: Boolean,
        loading: Boolean,
        at: { type: Number, default: 0 },
        seconds: { type: Number, default: 0 },
    },
    emits: ['preset', 'lane', 'play'],
    data: () => ({ room: 0 }), // px a lane has for its notes
    setup: () => ({ formatTime }),
    computed: {
        mode: (vm) => vm.presets.find((p) => p.value === vm.chosen)?.label ?? t('ownChoir.version.own'),
        share: (vm) => (vm.seconds > 0 ? Math.min(1, Math.max(0, vm.at / vm.seconds)) : 0),
        pages: (vm) => lanePages(vm.lanes, { ...vm.page, room: vm.room }),
        /** The page the line is on: the last one stays up at the very end. */
        here: (vm) => vm.pages.findLast((p) => p.from <= vm.share + 1e-9) ?? vm.pages[0],
        shown: (vm) => vm.lanes.map((l) => ({ ...l, voice: voiceOf(l.key), bars: l.bars.filter((b) => b.to > vm.here.from + 1e-6 && b.from < vm.here.from + vm.here.size - 1e-6).map((b) => vm.barOn(b)) })),
    },
    mounted() {
        this.sizes = new ResizeObserver(() => (this.room = this.$el.querySelector('.pa-choir-notes')?.clientWidth ?? 0));
        this.sizes.observe(this.$el);
    },
    beforeUnmount() {
        this.sizes?.disconnect();
    },
    methods: {
        /** A note on the page shown, in shares of it; one held over from the page before has said its word there. */
        barOn(b) {
            const { from, size } = this.here;
            const start = Math.max(b.from, from);
            return { x: (start - from) / size, w: (b.to - start) / size, y: b.y, word: b.from < from - 1e-6 ? '' : b.word };
        },
    },
    template: `
        <div class="flex flex-col gap-4 rounded-3xl bg-panel px-4 py-[18px] min-[900px]:gap-5 min-[900px]:px-8 min-[900px]:py-7" data-ui="choir-panel" data-choir-track>
            <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
                <div class="flex min-w-0 flex-1 basis-56 items-center gap-4">
                    <button type="button" class="grid size-16 shrink-0 place-items-center rounded-full bg-cream text-ink transition hover:brightness-110" :aria-busy="loading ? 'true' : null" data-disc="play" data-choir-play @click="$emit('play')"><span v-if="loading" class="spinner size-5" aria-hidden="true"></span><Icon v-else :name="playing ? 'pause' : 'play'" :size="22" /><span class="sr-only">{{ playing ? t('ownChoir.review.pause') : t('ownChoir.ready.button') }}</span></button>
                    <div class="min-w-0 flex-1"><p class="text-base font-bold text-cream" data-choir-mode>{{ mode }}</p><p class="text-sm leading-snug text-subtle"><span class="tabular-nums" data-choir-time>{{ formatTime(at) }} / {{ formatTime(seconds) }}</span> · {{ t('ownChoir.version.tapToMute') }}</p></div>
                </div>
                <div v-if="presets.length > 1" class="seg flex max-w-full" role="group" :aria-label="t('ownChoir.version.label')" data-listen-to>
                    <button v-for="p in presets" :key="p.value" type="button" class="seg-option tap-44 px-4 leading-tight" :aria-pressed="p.value === chosen ? 'true' : 'false'" :data-listen="p.value" data-ui="choir-pill" @click="$emit('preset', p.value)">{{ p.label }}</button>
                </div>
            </div>
            <div class="pa-choir-lanes relative" role="group" :aria-label="t('ownChoir.version.parts')" data-choir-lanes>
                <button v-for="l in shown" :key="l.key" type="button" class="pa-choir-lane" :style="{ '--v': l.color, '--v-ink': l.you ? l.color : paintInk(l.color), '--v-on': l.you ? 'var(--color-ink)' : paintText(l.color) }" :aria-pressed="l.on ? 'true' : 'false'" :data-choir-lane-key="l.key" @click="$emit('lane', l.key)">
                    <span class="pa-choir-name"><PartBadge :part="l.you ? l.name : l.key" /><b class="truncate" translate="no">{{ l.name }}</b><Icon :name="l.on ? 'volume' : 'volumeOff'" :size="18" class="ms-auto shrink-0" /></span>
                    <span class="pa-choir-notes" translate="no" aria-hidden="true"><i v-for="(b, i) in l.bars" :key="i" :style="{ insetInlineStart: b.x * 100 + '%', width: b.w * 100 + '%', '--y': b.y }" data-choir-bar>{{ b.word }}</i></span>
                </button>
                <span class="pa-choir-now" :class="playing || at > 0 ? '' : 'invisible'" :style="{ '--at': (share - here.from) / here.size }" aria-hidden="true" data-choir-playhead></span>
            </div>
        </div>`,
};

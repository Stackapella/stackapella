// The finished AI choir: the parts are the player (Hillel's "Choir Onboarding", 2026-12-08, screen 6a). Who to hear as three
// pills, a lane a part with its own notes, the line across them as it plays, and Play. Tap a lane to mute it: free, heard at
// once (own-choir-player.js mixPlaying), and one always stays on. It only shows and asks: views/own-choir.js plays.

import { formatTime } from '../theme.js';
import { t } from '../i18n.js';
import { Icon } from './icon.js';

/** A part's notes as a lane's bars: those that follow on drawn as one, so a lane shows where it sings and where it rests. Pure. */
export function laneBars(notes, gap = 0.004) {
    const bars = [];
    for (const n of [...(notes ?? [])].sort((a, b) => a.from - b.from)) {
        const last = bars.at(-1);
        if (last && n.from - last.to <= gap) last.to = Math.max(last.to, n.to);
        else bars.push({ from: n.from, to: n.to });
    }
    return bars;
}

export const ChoirPlayer = {
    components: { Icon },
    props: {
        lanes: { type: Array, required: true }, // [{ key, name, color, you, on, bars: [{ from, to }] }], each bar a share of the song
        presets: { type: Array, required: true }, // [{ value, label }]
        chosen: { type: String, default: null }, // the preset heard, or null (a mix of their own)
        playing: Boolean,
        loading: Boolean,
        at: { type: Number, default: 0 },
        seconds: { type: Number, default: 0 },
    },
    emits: ['preset', 'lane', 'play'],
    setup: () => ({ formatTime }),
    computed: {
        mode: (vm) => vm.presets.find((p) => p.value === vm.chosen)?.label ?? t('ownChoir.version.own'),
        share: (vm) => (vm.seconds > 0 ? Math.min(1, Math.max(0, vm.at / vm.seconds)) : 0),
    },
    template: `
        <div class="flex flex-col gap-3.5 rounded-3xl bg-panel px-4 py-[18px] min-[900px]:gap-5 min-[900px]:px-8 min-[900px]:py-7" data-ui="choir-panel" data-choir-track>
            <div v-if="presets.length > 1" class="flex gap-1.5 min-[900px]:max-w-md" role="group" :aria-label="t('ownChoir.version.label')" data-listen-to>
                <button v-for="p in presets" :key="p.value" type="button" class="tap-44 flex min-h-9 min-w-0 flex-1 items-center justify-center rounded-full border px-2 py-1 text-center text-sm font-semibold leading-tight transition" :class="p.value === chosen ? 'border-cream bg-cream text-ink' : 'border-line text-cream hover:border-muted'" :aria-pressed="p.value === chosen ? 'true' : 'false'" :data-listen="p.value" data-ui="choir-pill" @click="$emit('preset', p.value)">{{ p.label }}</button>
            </div>
            <div class="relative flex flex-col [--lane-name:5.25rem] min-[900px]:gap-1 min-[900px]:[--lane-name:8rem]" role="group" :aria-label="t('ownChoir.version.parts')" data-choir-lanes>
                <button v-for="l in lanes" :key="l.key" type="button" class="grid min-h-11 w-full grid-cols-[var(--lane-name)_minmax(0,1fr)] items-center gap-2 rounded-lg text-start hover:bg-raised/60 min-[900px]:min-h-14" :aria-pressed="l.on ? 'true' : 'false'" :data-choir-lane-key="l.key" @click="$emit('lane', l.key)">
                    <span class="flex min-w-0 items-center gap-1.5 text-sm min-[900px]:gap-2.5 min-[900px]:text-base" :class="[l.you ? 'font-bold' : 'font-medium', l.on ? 'text-cream' : 'text-subtle']"><span class="size-2 shrink-0 rounded-full" :style="{ background: l.on ? l.color : 'transparent', boxShadow: 'inset 0 0 0 1.5px ' + l.color }" aria-hidden="true"></span><span class="truncate" translate="no">{{ l.name }}</span></span>
                    <span class="relative block h-2.5 transition-opacity duration-150 min-[900px]:h-4" :class="l.on ? '' : 'opacity-30'" aria-hidden="true"><span v-for="(b, i) in l.bars" :key="i" class="absolute inset-y-0 rounded-full" :style="{ insetInlineStart: b.from * 100 + '%', width: (b.to - b.from) * 100 + '%', background: l.color }" data-choir-bar></span></span>
                </button>
                <span class="pointer-events-none absolute inset-y-0 w-0.5 rounded-full bg-cream" :class="playing || at > 0 ? '' : 'invisible'" :style="{ insetInlineStart: 'calc(var(--lane-name) + 0.5rem + ' + share + ' * (100% - var(--lane-name) - 0.5rem))' }" aria-hidden="true" data-choir-playhead></span>
            </div>
            <div class="flex items-center gap-3.5 border-t border-line pt-3 min-[900px]:pt-5">
                <button type="button" class="grid size-13 shrink-0 place-items-center rounded-full bg-cream text-ink transition hover:brightness-110" :aria-busy="loading ? 'true' : null" data-disc="play" data-choir-play @click="$emit('play')"><span v-if="loading" class="spinner size-5" aria-hidden="true"></span><Icon v-else :name="playing ? 'pause' : 'play'" :size="20" /><span class="sr-only">{{ playing ? t('ownChoir.review.pause') : t('ownChoir.ready.button') }}</span></button>
                <div class="min-w-0 flex-1"><p class="text-base font-bold text-cream" data-choir-mode>{{ mode }}</p><p class="text-sm leading-snug text-subtle"><span class="tabular-nums" data-choir-time>{{ formatTime(at) }} / {{ formatTime(seconds) }}</span> · {{ t('ownChoir.version.tapToMute') }}</p></div>
            </div>
        </div>`,
};

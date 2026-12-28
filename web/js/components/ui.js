// Shared UI: modal sheet, toasts, and the waveform canvas.

import { nextTick, reactive, shallowReactive } from 'vue';
import { Icon } from './icon.js';
import { route } from '../router.js';

let dialogs = 0;

/** A dialog: a bottom sheet on phones, a centred card from tablet up. */
let openSheets = 0; // sheets open now (one can open over another); the page is locked while any is open

export const Modal = {
    components: { Icon },
    // end: the title's last words, in the deep red on their own line (docs/design-rules.md, "The painted app").
    // titleIsContent: a song's or person's name, not our words. tone: a status header (77.png): the
    // header tinted and a dot before the title, 'bad', 'busy' or 'good', with `subtitle` under it.
    // closer: the close button (a confirmation has its own safe answer instead).
    // sheet: a bottom sheet you act from (the song's sheet; Hillel's design, 2026-11-20): a grab handle on a phone, the
    // title larger, `lead` (its one line) under it, and the close a full 44 px circle. `meta`: one quiet line of facts
    // under the title instead (the song sheet's "For beginners · Key of C · Slow · 1:02", Hillel's design, 2026-11-29).
    // panel: a settings panel in the 2026-11-23 language (Hillel's Session settings design): the header a row over a
    // hairline that stays put while the body scrolls, its title 18 px, the close the 44 px round button; the body is the
    // caller's, edge to edge (its sections carry their own padding). With `wider`, 880 px from a wide screen.
    props: { panel: Boolean, sheet: Boolean, end: { type: String, default: '' }, lead: { type: String, default: '' }, meta: { type: Array, default: () => [] }, title: String, titleIsContent: Boolean, wide: Boolean, wider: Boolean, dismissable: { type: Boolean, default: true }, closer: { type: Boolean, default: true }, tone: { type: String, default: null }, subtitle: { type: String, default: '' }, dot: { type: String, default: '' } },
    emits: ['close'],
    data: () => ({ headingId: `dialog-${++dialogs}` }),
    setup: () => ({ TONES: { bad: 'bg-record/15', busy: 'bg-warn/15', good: 'bg-good/15' } }),
    template: `
        <Teleport to="body">
            <div class="fixed inset-0 z-40 flex items-end justify-center overscroll-none bg-black/60 md:items-center md:p-6" @click.self="dismissable && $emit('close')">
                <section ref="panel" role="dialog" aria-modal="true" :aria-labelledby="headingId" tabindex="-1"
                    class="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-edge bg-panel outline-none"
                    :class="[panel ? 'pb-[env(safe-area-inset-bottom)] shadow-[0_24px_60px_rgb(0_0_0/0.5)] md:rounded-2xl' : 'p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-3xl', wider ? (panel ? 'md:max-w-xl lg:max-w-[880px]' : 'md:max-w-xl lg:max-w-4xl') : wide ? 'md:max-w-xl' : 'md:max-w-md', sheet ? 'pt-2.5' : '']" :data-panel="panel ? '' : null">
                    <span v-if="sheet" class="mx-auto mb-4 block h-1 w-9 rounded-full bg-line md:hidden" aria-hidden="true" data-sheet-handle></span>
                    <header class="flex justify-between gap-4" :class="panel ? 'sticky top-0 z-10 items-center border-b border-edge bg-panel px-6 py-3.5' : tone ? 'mb-4 items-start -mx-6 -mt-6 rounded-t-3xl px-6 pb-5 pt-6 transition-colors ' + TONES[tone] : 'mb-4 items-start'" :data-tone="tone">
                        <div class="flex min-w-0 items-start gap-3">
                            <span v-if="tone" class="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-ink/40" aria-hidden="true"><span class="size-3 rounded-full" :class="tone === 'bad' ? 'bg-record' : tone === 'busy' ? 'animate-pulse bg-warn' : 'bg-good'"></span></span>
                            <span v-if="dot" class="mt-2 size-3 shrink-0 rounded-full" :style="{ background: dot }" aria-hidden="true"></span>
                            <div class="min-w-0">
                                <h2 :id="headingId" class="text-cream" :class="panel ? 'text-lg font-semibold' : sheet ? 'text-2xl font-bold leading-tight tracking-tight' : 'text-xl font-bold'" :translate="titleIsContent ? 'no' : null"><template v-if="end && end !== title && title.endsWith(end)">{{ title.slice(0, -end.length).trimEnd() }} <span class="pa-red pa-apart">{{ end }}</span></template><template v-else>{{ title }}</template></h2>
                                <p v-if="meta.length" class="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-[15px] text-muted" data-song-facts><template v-for="(fact, i) in meta" :key="fact"><span v-if="i" class="text-faint" aria-hidden="true">·</span><span>{{ fact }}</span></template></p>
                                <p v-if="lead" class="t-lead mt-1.5" translate="no" data-sheet-lead>{{ lead }}</p>
                                <p v-if="subtitle" class="mt-1 text-sm text-cream/85" aria-live="polite">{{ subtitle }}</p>
                            </div>
                        </div>
                        <div class="flex shrink-0 items-center gap-2" :class="panel ? 'gap-3' : '-mt-1'">
                            <slot name="actions" />
                            <button v-if="dismissable && closer" type="button" class="rounded-full" :class="panel ? 'icon-btn-quiet -me-2.5 text-muted hover:text-cream' : sheet ? '-me-2.5 -mt-1.5 grid size-11 place-items-center bg-raised text-cream' : '-me-2 p-2 text-muted hover:text-cream'" @click="$emit('close')" :aria-label="t('common.close')">
                                <Icon name="close" />
                            </button>
                        </div>
                    </header>
                    <slot />
                </section>
            </div>
        </Teleport>`,
    mounted() {
        // Hillel: scrolling the sheet scrolled the screen behind. The page holds still while a sheet
        // is open, and the sheet's own scroll stops at its ends (overscroll-contain above).
        if (openSheets++ === 0) document.documentElement.classList.add('overflow-hidden');
        // A toast from the screen behind (its actions are for that screen) would sit on the sheet's title.
        toasts.list = toasts.list.filter((item) => !item.actions?.length);
        // Focus moves into the sheet, stays there (Tab wraps), and goes back where it was on close.
        this.returnTo = document.activeElement;
        this.onKey = (event) => {
            if (event.key === 'Escape' && this.dismissable) {
                this.$emit('close');
            } else if (event.key === 'Tab' && this.$refs.panel) {
                const focusable = [...this.$refs.panel.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([tabindex="-1"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')];
                if (!focusable.length) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    last.focus();
                    event.preventDefault();
                } else if (!event.shiftKey && document.activeElement === last) {
                    first.focus();
                    event.preventDefault();
                }
            }
        };
        document.addEventListener('keydown', this.onKey);
        // Into the sheet once it's drawn; a sheet closed before then (Home's dialogs mount at idle or a first tap) has no
        // panel left to focus (Sentry JAVASCRIPT-T, iOS Safari).
        nextTick(() => {
            const panel = this.$refs.panel;
            if (!panel) return;
            (panel.querySelector('[data-autofocus]') ?? panel.querySelector('input:not([disabled]):not([tabindex="-1"]),select:not([disabled]),textarea:not([disabled]),button.primary,.btn-primary') ?? panel).focus();
        });
    },
    unmounted() {
        if (--openSheets === 0) document.documentElement.classList.remove('overflow-hidden');
        document.removeEventListener('keydown', this.onKey);
        this.returnTo?.focus?.();
    },
};

export const toasts = reactive({ list: [], moved: 0 });
let nextToast = 1;

const SETTLE_MS = 800; // a message its own line says waits this long to show: the line may be about to
const inSight = shallowReactive(new Map()); // a line on the screen -> what it says (v-says)

/**
 * A line that says what a message does (its `saidBy`): while it's in sight the message doesn't show over it, and is only told to a screen reader.
 * `v-says.bar`: a bar of buttons stands over the bottom of the screen.
 */
export const says = {
    mounted(el, { value, modifiers }) {
        el.says = value;
        el.seen = new IntersectionObserver(([...seen]) => (seen.at(-1).isIntersecting && el.says ? inSight.set(el, el.says) : inSight.delete(el)), { threshold: 0.6, rootMargin: modifiers.bar ? '-56px 0px -140px' : '0px' });
        el.seen.observe(el);
    },
    updated(el, { value }) {
        if (el.says === value) return;
        el.says = value;
        el.seen.unobserve(el); // it says again whether it's seen
        el.seen.observe(el);
    },
    unmounted(el) {
        el.seen.disconnect();
        inSight.delete(el);
    },
};
/** Whether a line in sight says it already. */
export const saidInSight = (item) => !!item.saidBy && [...inSight.values()].includes(item.saidBy);

/** Shows a short message; `actions` are `{ label, run }` buttons. `saidBy`: what a line on the screen says too (v-says); a new one takes the last one's place. */
export function toast(message, { actions = [], tone = 'info', seconds = 6, saidBy = null } = {}) {
    const id = nextToast++;
    if (saidBy) dismissSaidBy(saidBy);
    toasts.list.push({ id, message, actions, tone, seconds, saidBy, settling: !!saidBy, until: Date.now() + seconds * 1000 });
    if (saidBy) setTimeout(() => toasts.list.forEach((item) => item.id === id && (item.settling = false)), SETTLE_MS);
    if (Number.isFinite(seconds)) setTimeout(() => dismissToast(id), seconds * 1000); // Infinity: until whoever said it takes it back (dismissSaidBy)
}

export function dismissToast(id) {
    toasts.list = toasts.list.filter((t) => t.id !== id);
}

/** What a line said is over (a take is saved): its message goes with it. */
export function dismissSaidBy(saidBy) {
    toasts.list = toasts.list.filter((item) => item.saidBy !== saidBy);
}

/** The bar at the top of the screen came or went with no change of page (a flight watched again): the messages find their place again. */
export const barMoved = () => (toasts.moved += 1);

/**
 * The bottom of the bar at the top of the screen, in px, or 0 when none is there: the header under the top centre of
 * the window (an app or admin bar, sticky or not, a lesson's or Sing's own), never one inside a sheet or a toast. A row
 * of controls marked `data-toast-under` straight under it counts as the bar too (Sing's Listen / Sing along / On your
 * own: a badge's toast covered Sing along on a short phone, ai-voice's check).
 */
export function topBarBottom(doc = document) {
    const x = Math.round(doc.documentElement.clientWidth / 2);
    const header = doc.elementsFromPoint(x, 2).map((el) => el.closest('header')).find((h) => h && !h.closest('[role=dialog], [data-toasts]'));
    let bottom = header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0;
    if (!header) return bottom;
    for (const el of doc.querySelectorAll('[data-toast-under]')) {
        const box = el.getBoundingClientRect();
        if (box.height > 0 && box.top >= bottom - 1 && box.top <= bottom + 24) bottom = Math.round(box.bottom);
    }
    return bottom;
}

/**
 * Near the top, above everything (Hillel's call), but never on the header (design rules: "A passing message never
 * covers the header"; the admin's sticky bar and the app's Back and title were covered on a phone): just under the bar
 * at the top of the screen, measured as each one shows and as the page scrolls, else just inside the safe area.
 * Tapping one dismisses it.
 */
export const Toasts = {
    directives: {
        countdown: { mounted: (el, { value }) => el.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: value * 1000, easing: 'linear', fill: 'forwards' }) },
    },
    setup: () => ({ toasts, dismissToast, route, quiet: (item) => item.settling || saidInSight(item) }),
    data: () => ({ under: 0 }),
    computed: {
        top() {
            return `max(calc(env(safe-area-inset-top) + 1rem), ${this.under + 8}px)`;
        },
    },
    watch: {
        'toasts.list.length': {
            handler(now, before) {
                if (now && !before) this.follow(true);
                else if (!now) this.follow(false);
                nextTick(this.place);
            },
        },
        'toasts.moved'() {
            nextTick(this.place);
        },
    },
    mounted() {
        // The slot's message (a new version) shows without a toast: it follows the screen's bar too.
        this.$watch(() => route.name, () => nextTick(() => requestAnimationFrame(this.place)), { immediate: true });
    },
    unmounted() {
        this.follow(false);
    },
    methods: {
        place() {
            this.under = topBarBottom();
        },
        /** While a toast shows, it keeps under the bar as the page scrolls or turns. */
        follow(on) {
            this.onMove ??= () => !this.frame && (this.frame = requestAnimationFrame(() => ((this.frame = 0), this.place())));
            for (const event of ['scroll', 'resize']) (on ? addEventListener : removeEventListener)(event, this.onMove, { passive: true });
        },
    },
    // Under the header everywhere, a lesson's and Sing's included (a badge's toast once covered Back and the lesson's
    // name while singing; "Tenor fits your range" covered the song and part, the first-15-minutes review).
    template: `
        <div class="pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-3" :style="{ top }" aria-live="polite" data-toasts>
            <slot />
            <!-- The studio shows its messages in its own card above the transport (components/studio.js StudioNotice). -->
            <div v-for="item in route.name === 'studio' ? [] : toasts.list" :key="item.id"
                :data-toast-tone="item.tone" :data-quiet="quiet(item) ? '' : null"
                :class="quiet(item) ? 'sr-only' : 'pointer-events-auto relative flex max-w-md items-center gap-3 overflow-hidden rounded-2xl border px-4 py-3 text-sm shadow-xl ' + (item.tone === 'error' ? 'border-record/50 bg-[color-mix(in_srgb,var(--color-record)_16%,var(--color-raised))] text-cream' : 'border-line bg-raised text-cream')">
                <span class="flex-1" @click="dismissToast(item.id)">{{ item.message }}</span>
                <button v-for="action in quiet(item) ? [] : item.actions" :key="action.label" type="button" class="font-semibold text-accent-strong hover:underline"
                    @click="action.run(); dismissToast(item.id)">{{ action.label }}</button>
                <!-- With an Undo: a bar runs down the time left (78.png) -->
                <span v-if="item.actions.length && Number.isFinite(item.until) && !quiet(item)" v-countdown="(item.until - Date.now()) / 1000" class="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent" aria-hidden="true"></span>
            </div>
        </div>`,
};

/**
 * Draws a waveform as rounded vertical bars, the way the design does. `peaks` hold the loudest
 * sample per `framesPerPeak` frames; the canvas spans `lengthSeconds` of the timeline. `color` may be a CSS variable
 * (`var(--color-record)`): a canvas can't read one, so it's resolved from the page at each draw and drawn again when the
 * theme changes (the studio's live take drew black, unseen on a dark theme: the showreel agent, 2026-11-10).
 */
/** A colour a canvas can use: a `var(--name)` (with an optional fallback) read from `el`'s computed style, else as given. */
export function canvasColour(colour, el = document.documentElement) {
    const match = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(colour?.trim() ?? '');
    if (!match) return colour;
    return getComputedStyle(el).getPropertyValue(match[1]).trim() || match[2]?.trim() || colour;
}

export const Waveform = {
    props: {
        peaks: { type: Object, default: null },
        framesPerPeak: Number,
        sampleRate: Number,
        offsetSeconds: { type: Number, default: 0 },
        lengthSeconds: { type: Number, required: true },
        color: String,
        dim: Boolean,
        version: { type: Number, default: 0 }, // bump to redraw when peaks grow in place
        trimStartFrames: { type: Number, default: 0 }, // trimmed ends show faint (feature 17)
        trimEndFrames: { type: Number, default: 0 },
    },
    template: `<canvas ref="canvas" class="touch-pan-y block h-full w-full"></canvas>`,
    mounted() {
        this.observer = new ResizeObserver(() => this.draw());
        this.observer.observe(this.$refs.canvas);
        this.onTheme = () => this.draw();
        document.addEventListener('stackapella:theme', this.onTheme);
        this.draw();
    },
    unmounted() {
        this.observer.disconnect();
        document.removeEventListener('stackapella:theme', this.onTheme);
    },
    watch: {
        $props: { deep: true, handler() { this.draw(); } },
    },
    methods: {
        draw() {
            const canvas = this.$refs.canvas;
            if (!canvas) {
                return;
            }
            const ratio = window.devicePixelRatio || 1;
            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            const g = canvas.getContext('2d');
            g.scale(ratio, ratio);
            g.clearRect(0, 0, width, height);
            const peaks = this.peaks;
            if (!peaks || !peaks.length || !width) {
                return;
            }
            const pxPerSecond = width / this.lengthSeconds;
            const secondsPerPeak = this.framesPerPeak / this.sampleRate;
            const step = width < 500 ? 3 : 4; // a bar every few pixels, as in the design
            const barWidth = step - 1.5;
            const middle = height / 2;
            g.fillStyle = canvasColour(this.color, canvas);
            // Dimmed (a guide, a muted part): fainter on a dark page, less so on a light one, where pale bars wash out.
            const level = this.dim ? (document.documentElement.dataset.theme?.endsWith('-light') ? 0.5 : 0.3) : 1;
            const keptFrom = this.trimStartFrames / this.framesPerPeak;
            const keptTo = peaks.length - this.trimEndFrames / this.framesPerPeak;
            for (let x = Math.max(0, this.offsetSeconds * pxPerSecond); x < width; x += step) {
                const from = Math.floor((x / pxPerSecond - this.offsetSeconds) / secondsPerPeak);
                const to = Math.floor(((x + step) / pxPerSecond - this.offsetSeconds) / secondsPerPeak);
                if (from >= peaks.length) {
                    break;
                }
                let peak = 0;
                for (let i = Math.max(0, from); i <= Math.min(peaks.length - 1, to); i++) {
                    peak = Math.max(peak, peaks[i]);
                }
                // Square root, so quiet singing still shows, with a dot for silence.
                const bar = Math.max(1.5, Math.min(1, Math.sqrt(peak) * 1.15) * (height * 0.46));
                g.globalAlpha = from >= keptFrom && from < keptTo ? level : level * 0.25;
                g.beginPath();
                g.roundRect(x, middle - bar, barWidth, bar * 2, barWidth / 2);
                g.fill();
            }
        },
    },
};

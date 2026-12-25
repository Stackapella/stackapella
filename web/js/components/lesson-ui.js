// The lesson screens' shared pieces (Hillel, 2026-12-15: "please apply these style improvements to all lessons/courses.
// make sure we're using shared components so style updates are shared"). The language is lesson 1's design 2: an
// eyebrow, a title and one muted line; panels; one list card with divided rows; pill buttons; accent chips; the step
// header; a note disc; one primary at the foot. A look changes here, once (docs/design-rules.md, "Lesson screens share
// their pieces"); tool/lesson_ui_check.py fails these class strings written anywhere else. Attributes and listeners
// fall through to each piece's root, so a screen's data- hooks and clicks stay where they were.

import { Icon } from './icon.js';
import { RedEnd } from './painted.js';

/** The small capitals over a title: the accent, muted for a quieter label, or plain (the screen colours it: a unit's paint). */
export const Eyebrow = {
    props: { tone: { type: String, default: 'accent' }, tag: { type: String, default: 'p' } },
    template: `<component :is="tag" class="text-xs font-semibold uppercase tracking-[0.12em]" :class="tone === 'muted' ? 'text-muted' : tone === 'plain' ? '' : 'text-accent-strong'" data-ui="eyebrow"><slot /></component>`,
};

/**
 * A screen's eyebrow, title and one line (the line is the slot). `own`: the title is the course's words (no browser
 * translation). Focus lands on the title (focus()), as the screen's h1 did.
 */
export const ScreenTitle = {
    components: { Eyebrow, RedEnd },
    // end: the title's last words, in the deep red (components/painted.js RedEnd).
    // center: the finder's, over its ring; plain: a step whose only words are its instruction (smaller, not a headline).
    props: { eyebrow: { type: String, default: '' }, title: { type: String, required: true }, end: { type: String, default: '' }, own: Boolean, center: Boolean, plain: Boolean },
    template: `
        <div class="flex flex-col" :class="center ? 'items-center text-center' : ''" data-ui="screen-title">
            <Eyebrow v-if="eyebrow" class="mb-2" :translate="own ? 'no' : null">{{ eyebrow }}</Eyebrow>
            <h1 ref="h" tabindex="-1" class="text-cream outline-none [text-wrap:balance]" :class="long ? 'text-[17px] leading-normal' : plain ? 'text-2xl font-semibold leading-snug' : center ? 'text-[28px] font-extrabold leading-tight tracking-[-0.02em] sm:text-4xl' : 't-title'" :translate="own ? 'no' : null" data-step-line><RedEnd v-if="end" :title="title" :end="end" /><template v-else>{{ title }}</template></h1>
            <p v-if="$slots.default" class="text-[17px] leading-normal text-muted [text-wrap:pretty]" :class="center ? 'mt-2' : 'mt-3'" data-ui="screen-line"><slot /></p>
        </div>`,
    computed: {
        // A paragraph standing in for a title (no line under it, past about 70 characters): at the line's size, never a
        // headline filling the screen (the coordinator, 2026-12-15; the content can give those steps short titles).
        long: (vm) => !vm.$slots.default && vm.title.length > 70,
    },
    methods: {
        focus(options) {
            this.$refs.h?.focus(options);
        },
    },
};

/**
 * A panel: the page's raised ground. `edge`: with its hairline (the chord card's); `card`: the smaller card inside a
 * screen (the range, the parts that may suit), less rounded, its own padding.
 */
export const Panel = {
    props: { tag: { type: String, default: 'div' }, edge: Boolean, card: Boolean },
    template: `<component :is="tag" class="bg-panel" :class="card ? 'rounded-2xl border border-line p-4' : edge ? 'rounded-3xl border border-edge' : 'rounded-3xl'" data-ui="panel"><slot /></component>`,
};

/** One card of rows divided by hairlines (a list: `tag` ol or ul). */
export const ListCard = {
    props: { tag: { type: String, default: 'ul' } },
    template: `<component :is="tag" class="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel" data-ui="list-card"><slot /></component>`,
};

/**
 * A row of a list card: what leads it (the lead slot: a number, a disc), its title, and its detail under the title or,
 * with `end`, at the row's end where there's room. `own`: the course's words.
 */
export const ListRow = {
    props: { title: { type: String, required: true }, detail: { type: String, default: '' }, end: Boolean, own: Boolean },
    template: `
        <li class="flex items-center px-4" :class="end ? 'gap-3 py-3' : 'gap-3.5 py-3.5'" data-ui="list-row">
            <slot name="lead" />
            <span v-if="end" class="min-w-0 flex-1 text-[15px] font-semibold leading-tight text-cream" :translate="own ? 'no' : null">{{ title }}</span>
            <span v-if="end && detail" class="hidden shrink-0 text-end text-[13px] text-muted min-[480px]:block" :translate="own ? 'no' : null">{{ detail }}</span>
            <span v-if="!end" class="min-w-0"><span class="block font-semibold text-cream" :translate="own ? 'no' : null">{{ title }}</span><span v-if="detail || $slots.detail" class="block text-[13px] text-muted" :translate="own ? 'no' : null"><slot name="detail">{{ detail }}</slot></span></span>
        </li>`,
};

/** The number a step's row leads with. */
export const StepNumber = {
    props: { n: { type: Number, required: true } },
    template: `<span class="grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-[13px] font-bold tabular-nums text-accent-strong" aria-hidden="true">{{ n }}</span>`,
};

/** A round, bordered button with an icon: Hear it, In a chord. `pressed`: sounding now (its icon says so). */
export const PillButton = {
    components: { Icon },
    props: { icon: { type: String, default: 'play' }, pressed: { type: Boolean, default: null } },
    template: `<button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-full border border-edge bg-panel px-5 font-semibold text-cream" :aria-pressed="pressed === null ? null : pressed ? 'true' : 'false'" data-ui="pill"><Icon :name="pressed ? 'volume' : icon" :size="14" class="text-accent-strong" /><slot /></button>`,
};

/** The accent chips (the parts that may suit), each its own word. */
export const Chips = {
    props: { items: { type: Array, required: true } },
    template: `<span v-for="item in items" :key="item" class="rounded-full bg-accent/15 px-3 py-1 text-[13px] font-semibold text-accent-strong" data-ui="chip">{{ item }}</span>`,
};

/**
 * The step header's middle: Step 1 of 2 and its bars; All set (both lit) once a step's done its job; Lesson N complete at
 * the end. `label`: the words beside the bars (the screen says which; the slot adds to them). More than four steps share
 * a fixed width.
 */
export const StepHeader = {
    components: { Icon },
    // compact: beside a lesson's title in the bar (every lesson but the first): smaller, the bars narrower on a phone.
    props: { step: { type: Number, default: 0 }, total: { type: Number, default: 0 }, label: { type: String, required: true }, state: { type: String, default: 'step' }, compact: Boolean },
    template: `
        <div class="flex items-center justify-center gap-2.5" data-header-dots>
            <p v-if="state === 'complete'" class="flex items-center gap-1.5 text-[13px] text-cream" data-header-done><Icon name="check" :size="14" class="text-good" />{{ label }}</p>
            <template v-else><span class="tabular-nums text-muted" :class="compact ? 'text-xs' : 'text-[13px]'" data-step-label>{{ label }}<slot /></span><span class="flex items-center" :class="[compact ? 'w-12 gap-1 sm:w-24' : many ? 'w-20 gap-1.5 sm:w-28' : 'gap-1.5']" aria-hidden="true" data-step-bars><span v-for="i in total" :key="i" class="h-1 rounded-full" :class="[compact || many ? 'flex-1' : 'w-7 sm:w-10', state === 'allSet' || i - 1 === step ? 'bg-accent' : i - 1 < step ? 'bg-accent/50' : 'bg-line']"></span></span></template>
        </div>`,
    computed: {
        many: (vm) => vm.total > 4, // more than four steps share a fixed width
    },
};

/**
 * A note in a disc. Large (the note found): in the sky, inside a ring turned gold that your voice's red line has come to (Hillel's
 * learning screens, 2026-12-24; css/painted.css), "your note" under it, with the capture's hooks; small (the wall's list): the disc alone.
 */
export const NoteDisc = {
    props: { note: { type: String, required: true }, label: { type: String, default: '' }, small: Boolean },
    template: `
        <span v-if="small" class="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-[13px] font-extrabold text-ink" translate="no" aria-hidden="true" data-ui="note-disc">{{ note }}</span>
        <div v-else class="pa-sky" data-ui="capture-found">
            <svg viewBox="0 0 512 290" preserveAspectRatio="none" aria-hidden="true"><path d="M-10 262 C 60 250, 110 232, 168 196" /><path d="M-10 262 C 60 250, 110 232, 168 196" /></svg>
            <span class="pa-sky-ring" aria-hidden="true"></span>
            <div class="pa-sky-disc">
                <span translate="no" data-note data-ui="capture-note">{{ note }}</span>
                <span v-if="label">{{ label }}</span>
            </div>
            <i class="pa-voice" aria-hidden="true"></i>
        </div>`,
};

/** The one primary way on, held at the foot of the screen over the page. */
export const FootAction = {
    template: `<div class="sticky bottom-0 z-10 -mx-4 w-[calc(100%+2rem)] bg-ink/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur" data-ui="foot-action"><slot /></div>`,
};

/** A small accent badge with an icon (the wall's "Lesson 1 done"). */
export const Badge = {
    components: { Icon },
    props: { icon: { type: String, default: 'check' } },
    template: `<p class="flex shrink-0 items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-strong" data-ui="badge"><Icon :name="icon" :size="14" /><slot /></p>`,
};

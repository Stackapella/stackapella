// The parts every screen of Fly the Song is made of (Hillel's redesign, 2026-12-24; docs/design-rules.md, "Fly the Song's look"): a sheet of torn
// paper over the darkened painting, a row to choose from, and the one violet row that says what's next. How they look is css/input.css's `.fly-*`
// (chips, buttons and the switch are only that); what they say and do is the screen's.
//
//   <FlightSheet label="id-of-its-title" :width="660" deep @close="...">   a tap outside it, or Escape, closes it
//   <FlightChoice name="..." what="..." icon="mic" :on="true" current="Current choice" @choose="..." />   in a role="radiogroup"
//   <FlightNext name="Next: add the alto" what="..." label="Add the alto" drawn="rings" @go="..." />

import { Icon } from './icon.js';
import { t } from '../i18n.js';

const FOCUSED = 'a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]';

/** One sheet over the painting. The keyboard stays on it, and goes to `[data-focus]` in it, else to the sheet itself. */
export const FlightSheet = {
    components: { Icon },
    props: {
        label: { type: String, required: true }, // the id of what names it
        about: { type: String, default: null }, // and of what more is said of it
        width: { type: Number, default: 640 }, // px, at the most
        deep: Boolean, // over a flight: darker behind it
        cross: Boolean, // its own close button at the top right
        role: { type: String, default: 'dialog' },
        closed: { type: Boolean, default: true }, // whether a tap outside or Escape closes it
    },
    emits: ['close'],
    mounted() {
        (this.$refs.sheet.querySelector('[data-focus]') ?? this.$refs.sheet).focus({ preventScroll: true });
    },
    methods: {
        t,
        out() {
            if (this.closed) this.$emit('close');
        },
        /** Tab goes round the sheet, never to what's behind it. */
        round(event) {
            const all = [...this.$refs.sheet.querySelectorAll(FOCUSED)].filter((el) => el.offsetParent !== null && el.tabIndex >= 0);
            if (!all.length) return event.preventDefault();
            const at = document.activeElement;
            const [first, last] = [all[0], all.at(-1)];
            if (event.shiftKey ? at === first || !all.includes(at) : at === last) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        },
    },
    template: `
        <div class="fly-behind" :class="{ 'is-deep': deep }" @click.self.stop="out" @keydown.esc.stop="out" @keydown.tab="round">
            <div ref="sheet" class="fly-sheet" :style="{ maxWidth: width + 'px' }" :role="role" aria-modal="true" :aria-labelledby="label" :aria-describedby="about" tabindex="-1" data-fly-sheet>
                <button v-if="cross" type="button" class="fly-round is-soft fly-cross" :aria-label="t('common.close')" data-fly-close @click="$emit('close')"><Icon name="close" :size="22" /></button>
                <slot></slot>
            </div>
        </div>`,
};

/** One of a few to choose from: a mark, its name, a line about it, and whether it's the one. Arrow keys go between them, as radio buttons do. */
export const FlightChoice = {
    components: { Icon },
    props: { name: { type: String, required: true }, what: { type: String, default: null }, icon: { type: String, default: null }, on: Boolean, current: { type: String, default: null }, tag: { type: String, default: null }, off: Boolean, first: Boolean, raw: Boolean },
    emits: ['choose'],
    methods: {
        /** To the row before or after, chosen only by Enter, a space or a tap: choosing here can start something. */
        turn(event, step) {
            const all = [...event.currentTarget.closest('[role=radiogroup]').querySelectorAll('[role=radio]:not(:disabled)')];
            all[(all.indexOf(event.currentTarget) + step + all.length) % all.length].focus();
        },
    },
    template: `
        <button type="button" role="radio" class="fly-choice" :aria-checked="on ? 'true' : 'false'" :tabindex="on || first ? 0 : -1" :data-focus="on || first ? '' : null" :disabled="off" @click="$emit('choose')" @keydown.down.prevent="turn($event, 1)" @keydown.right.prevent="turn($event, 1)" @keydown.up.prevent="turn($event, -1)" @keydown.left.prevent="turn($event, -1)">
            <span v-if="icon" class="fly-disc" aria-hidden="true"><Icon :name="icon" :size="24" /></span>
            <span class="fly-choice-words"><span class="fly-choice-name"><span :translate="raw ? 'no' : null">{{ name }}</span> <span v-if="tag" class="fly-tip">{{ tag }}</span> <span v-if="on && current" class="fly-current">{{ current }}</span></span><span v-if="what" class="fly-choice-what">{{ what }}</span></span>
            <span class="fly-dot" aria-hidden="true"></span>
        </button>`,
};

/** What a next step looks like, drawn in the notes' own colors: a harmony's rings under the tune, one line, voices one over the other, a note, a lock. */
const DRAWN = {
    rings: '<path d="M6 12h10M20 8h10M34 12h6" stroke="#c2571f" stroke-width="4"/><g stroke="#5a3ec8" stroke-width="3.5"><circle cx="10" cy="30" r="5"/><circle cx="22" cy="26" r="5"/><circle cx="34" cy="30" r="5"/></g>',
    line: '<path d="M4 34c8 1 10-11 18-11s10-8 18-10" stroke="#c2571f" stroke-width="3"/><g stroke="#5a3ec8" stroke-width="3.5"><circle cx="11" cy="31" r="5"/><circle cx="23" cy="22" r="5"/><circle cx="35" cy="14" r="5"/></g>',
    voices: '<g stroke-width="4.5"><path d="M7 10h22" stroke="#c2571f"/><path d="M13 18h24" stroke="#c98a1c"/><path d="M7 26h20" stroke="#3c7a72"/><path d="M13 34h18" stroke="#5a3ec8"/></g>',
    learn: '<path d="M4 12h36M4 19h36M4 26h36M4 33h36" stroke="#a99bd8" stroke-width="1.5"/><g fill="#5a3ec8"><ellipse cx="12" cy="29.5" rx="4.2" ry="3.2"/><ellipse cx="30" cy="22.5" rx="4.2" ry="3.2"/></g><path d="M16 29V13M34 22V7" stroke="#5a3ec8" stroke-width="2.2"/>',
    keep: '<rect x="9" y="19" width="26" height="18" rx="4.5" stroke="#5a3ec8" stroke-width="3.5"/><path d="M14.5 19v-4a7.5 7.5 0 0 1 15 0v4" stroke="#c2571f" stroke-width="3.5"/><circle cx="22" cy="28" r="2.5" fill="#5a3ec8"/>',
};

/**
 * The one next step on an end card, never two: what it is, a line about it, and its button. `label` null: nothing to press (it's being made). `plus`: it
 * needs Plus, and says so. `later`: a quiet way to put it away. `done`: 0 to 1, how far it has come.
 */
export const FlightNext = {
    props: { name: { type: String, required: true }, what: { type: String, default: null }, label: { type: String, default: null }, drawn: { type: String, default: 'rings' }, href: { type: String, default: null }, target: { type: String, default: null }, off: Boolean, plus: Boolean, later: { type: String, default: null }, done: { type: Number, default: null }, attrs: { type: Object, default: () => ({}) }, laterAttrs: { type: Object, default: () => ({}) } },
    emits: ['go', 'later'],
    setup: () => ({ DRAWN, t }),
    template: `
        <div class="fly-next" :role="done === null ? null : 'status'" data-fly-next>
            <svg class="fly-next-mark" width="44" height="44" viewBox="0 0 44 44" fill="none" stroke-linecap="round" aria-hidden="true" v-html="DRAWN[drawn]"></svg>
            <div class="fly-next-words">
                <p class="fly-next-name">{{ name }}<span v-if="plus" class="fly-plus" data-kite-plus>{{ t('home.plus') }}</span></p>
                <p v-if="what" class="fly-next-what">{{ what }}</p>
                <div v-if="done !== null" class="fly-done" aria-hidden="true"><div :style="{ width: Math.max(4, 100 * done) + '%' }"></div></div>
            </div>
            <div v-if="label || later" class="fly-next-ways">
                <component v-if="label" :is="href ? 'a' : 'button'" :type="href ? null : 'button'" :href="href" :target="href ? target : null" :disabled="href ? null : off" class="fly-btn is-next" v-bind="attrs" @click="$emit('go', $event)">{{ label }}</component>
                <button v-if="later" type="button" class="fly-link" v-bind="laterAttrs" @click="$emit('later')">{{ later }}</button>
            </div>
        </div>`,
};

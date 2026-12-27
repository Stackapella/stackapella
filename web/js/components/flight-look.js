// The parts every screen of Fly the Song is made of (Hillel's redesign, 2026-12-24; docs/design-rules.md, "Fly the Song's look"): a sheet of torn
// paper over the darkened painting, a row to choose from, and the one row between two tear lines that says what's next. How they look is css/input.css's `.fly-*`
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
        beside: { type: Number, default: 0 }, // px from the left that stay in sight, where the sheet has room to stand to the right of them
        keeps: { type: Object, default: null }, // { top, bottom }, px: the plane; with no room beside it, the sheet stands over or under it, whichever hides less
        cross: Boolean, // its own close button at the top right
        role: { type: String, default: 'dialog' },
        closed: { type: Boolean, default: true }, // whether a tap outside or Escape closes it
    },
    emits: ['close'],
    data: () => ({ under: false }),
    computed: {
        aside: (vm) => (vm.beside && innerWidth - vm.beside >= vm.width + 72 ? { justifyContent: 'flex-start', paddingInlineStart: `${Math.round(vm.beside + 40)}px` } : null),
    },
    mounted() {
        if (this.keeps && !this.aside) {
            const { top, bottom, height } = this.$refs.sheet.getBoundingClientRect();
            const foot = innerHeight - 20;
            this.under = Math.max(0, this.keeps.bottom - (foot - height)) < Math.max(0, Math.min(bottom, this.keeps.bottom) - Math.max(top, this.keeps.top));
        }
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
        <div class="fly-behind" :class="{ 'is-deep': deep, 'is-under': under }" :style="aside" @click.self.stop="out" @keydown.esc.stop="out" @keydown.tab="round">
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

/** What a next step looks like, in lanes as the app draws music, in the voices' own colors: the tune sung and a harmony still to sing under it, one line, voices one under the other, written notes; a pair of headphones; and a lock, on the lilac of what's private. */
const DRAWN = {
    rings: '<rect width="60" height="20" rx="5" fill="#f3e3d0"/><rect y="24" width="60" height="20" rx="5" fill="#efe4c8"/><path d="M9 11h9M27 8h8M44 12h7" stroke="#a14301" stroke-width="7"/><g stroke="#7a5a00" stroke-width="1.6" stroke-dasharray="2.6 2.6"><rect x="5.5" y="31.5" width="16" height="7" rx="3.5"/><rect x="24" y="28.5" width="14" height="7" rx="3.5"/><rect x="41" y="32.5" width="14" height="7" rx="3.5"/></g>',
    line: '<rect y="4" width="60" height="36" rx="5" fill="#f3e3d0"/><path d="M9 29h9M26 21h8M43 14h8" stroke="#a14301" stroke-width="7"/>',
    voices: '<g fill="#f3ead8"><rect width="60" height="13" rx="4"/><rect y="15.5" width="60" height="13" rx="4"/><rect y="31" width="60" height="13" rx="4"/></g><g stroke-width="5.5"><path d="M8 6.5h20M40 6.5h11" stroke="#a14301"/><path d="M14 22h26" stroke="#7a5a00"/><path d="M8 37.5h14M34 37.5h17" stroke="#1f5e3a"/></g>',
    learn: '<rect y="2" width="60" height="40" rx="5" fill="#f3ead8"/><path d="M5 11h50M5 18.5h50M5 26h50M5 33.5h50" stroke="#b9a88c" stroke-width="1.2"/><g fill="#3a2b28"><ellipse cx="19" cy="30" rx="4.2" ry="3.2"/><ellipse cx="40" cy="22.5" rx="4.2" ry="3.2"/></g><path d="M23 29.5V13M44 22V7" stroke="#3a2b28" stroke-width="2"/>',
    phones: '<rect width="60" height="44" rx="5" fill="#f3e3d0"/><path d="M17 27v-4a13 13 0 0 1 26 0v4" stroke="#3a2b28" stroke-width="3"/><path d="M18 27v7M42 27v7" stroke="#a14301" stroke-width="7"/>',
    keep: '<rect width="60" height="44" rx="5" fill="#ebe5f5"/><rect x="19" y="20" width="22" height="16" rx="4" stroke="#3f28a0" stroke-width="3"/><path d="M23.5 20v-3.5a6.5 6.5 0 0 1 13 0V20" stroke="#3f28a0" stroke-width="3"/><circle cx="30" cy="28" r="2.2" fill="#3f28a0"/>',
};

/**
 * The one next step on an end card, never two: what it is, a line about it, and its button. `label` null: nothing to press (it's being made). `plus`: it
 * needs Plus, and says so. `later`: a quiet way to put it away, or to hear it first. `done`: 0 to 1, how far it has come.
 */
export const FlightNext = {
    props: { name: { type: String, required: true }, what: { type: String, default: null }, label: { type: String, default: null }, drawn: { type: String, default: 'rings' }, href: { type: String, default: null }, target: { type: String, default: null }, off: Boolean, plus: Boolean, later: { type: String, default: null }, done: { type: Number, default: null }, attrs: { type: Object, default: () => ({}) }, laterAttrs: { type: Object, default: () => ({}) } },
    emits: ['go', 'later'],
    setup: () => ({ DRAWN, t }),
    template: `
        <div class="fly-next" :role="done === null ? null : 'status'" data-fly-next>
            <svg class="fly-next-mark" width="60" height="44" viewBox="0 0 60 44" fill="none" stroke-linecap="round" aria-hidden="true" v-html="DRAWN[drawn]"></svg>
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

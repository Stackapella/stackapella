// The Theme button at the top of Home (components/appearance.js has the panel it opens): only the button here, so Home's
// first screen and the pages that prefetch it don't carry the whole theme picker; the panel loads on the first open.

import { defineAsyncComponent } from 'vue';
import { t, tk } from '../i18n.js';
import { appearance, game, modeChosen, shownColour, shownMode } from '../stores/appearance.js';
import { lazyView } from '../lazy.js';
import { Icon } from './icon.js';
import { Modal } from './ui.js';

export const MODE_ICONS = { light: 'sun', dark: 'moon', system: 'device' };
// Each colour's name in each mode (Hillel: "Light, Midnight" sounded wrong): the ids stay.
export const FAMILY_WORDS = {
    stage: { dark: tk('appearance.colour.stage.dark'), light: tk('appearance.colour.stage.light') },
    warm: { dark: tk('appearance.colour.warm.dark'), light: tk('appearance.colour.warm.light') },
    midnight: { dark: tk('appearance.colour.midnight.dark'), light: tk('appearance.colour.midnight.light') },
    graphite: { dark: tk('appearance.colour.graphite.dark'), light: tk('appearance.colour.graphite.light') },
};
// Game mode's arcade versions of the themes' names.
export const GAME_FAMILY_WORDS = {
    stage: { dark: tk('appearance.arcade.stage.dark'), light: tk('appearance.arcade.stage.light') },
    warm: { dark: tk('appearance.arcade.warm.dark'), light: tk('appearance.arcade.warm.light') },
    midnight: { dark: tk('appearance.arcade.midnight.dark'), light: tk('appearance.arcade.midnight.light') },
    graphite: { dark: tk('appearance.arcade.graphite.dark'), light: tk('appearance.arcade.graphite.light') },
};
/** The colour themes' names in the skin showing. */
export const familyWords = () => (game() ? GAME_FAMILY_WORDS : FAMILY_WORDS);
export const MODE_KEYS = { light: 'appearance.mode.light', dark: 'appearance.mode.dark', system: 'appearance.mode.auto' };

const panelLoader = lazyView(() => import('./appearance.js').then((m) => m.ThemePanel));
const ThemePanel = defineAsyncComponent(panelLoader);
const whenIdle = (run) => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 8000 }) : setTimeout(run, 1500));

/**
 * At the top of the home: one Theme button (the mode's icon, and its name from a tablet up) opening the
 * panel, under the button from a tablet up, as a sheet on a phone. It closes on Done, Escape or a
 * click outside, never on a choice.
 */
export const ThemeSwitch = {
    components: { Icon, Modal, ThemePanel },
    data: () => ({ open: false, phone: window.matchMedia('(max-width: 767px)').matches }),
    setup: () => ({ MODE_ICONS, MODE_KEYS, FAMILY_WORDS, familyWords }),
    template: `
        <div ref="root" class="relative">
            <button ref="button" type="button" class="flex h-11 min-w-11 items-center justify-center gap-2 rounded-full glass-bubble px-3 text-sm font-semibold text-cream transition hover:bg-raised" :aria-expanded="open ? 'true' : 'false'" aria-haspopup="dialog" :aria-label="t('appearance.button', { colour: t(familyWords()[colour][shown]), mode: t(MODE_KEYS[mode]) })" @click="open = !open">
                <Icon :name="MODE_ICONS[mode]" :size="16" />
                <span>{{ t('appearance.theme') }}</span>
            </button>
            <Modal v-if="open && phone" :title="t('appearance.title')" @close="close">
                <p class="t-hint -mt-3 mb-4">{{ t('appearance.instant') }}</p>
                <ThemePanel @done="close" />
            </Modal>
            <section v-else-if="open" ref="panel" role="dialog" :aria-labelledby="'appearance-title-' + $.uid" class="absolute end-0 top-full z-40 mt-2 w-[44rem] max-w-[calc(100vw-2rem)] rounded-3xl border border-edge bg-panel p-6 shadow-2xl" data-theme-menu data-ui="stage">
                <header class="mb-4 flex items-baseline justify-between gap-3">
                    <h2 :id="'appearance-title-' + $.uid" class="text-lg font-semibold text-cream">{{ t('appearance.title') }}</h2>
                    <span class="t-hint">{{ t('appearance.instant') }}</span>
                </header>
                <ThemePanel wide @done="close" />
            </section>
        </div>`,
    computed: {
        mode: () => modeChosen(),
        colour: () => (appearance.version, shownColour()),
        shown: () => (appearance.version, shownMode()),
    },
    watch: {
        open(open) {
            if (!open || this.phone) return;
            // The chosen mode gets focus, so arrow keys work straight away.
            this.$nextTick(() => this.$refs.panel?.querySelector('[role=radio][tabindex="0"]')?.focus());
        },
    },
    mounted() {
        // Fetched once the screen is idle, so the first open shows the panel at once (a failure is left for that open).
        whenIdle(() => panelLoader.prefetch().catch((error) => console.info('The theme panel will load when opened', error?.message ?? error)));
        this.onOutside = (event) => this.open && !this.phone && !this.$refs.root.contains(event.target) && this.close({ focus: false });
        this.onKey = (event) => event.key === 'Escape' && this.open && !this.phone && this.close();
        document.addEventListener('pointerdown', this.onOutside);
        document.addEventListener('keydown', this.onKey);
    },
    unmounted() {
        document.removeEventListener('pointerdown', this.onOutside);
        document.removeEventListener('keydown', this.onKey);
    },
    methods: {
        close({ focus = true } = {}) {
            this.open = false;
            if (focus) this.$nextTick(() => this.$refs.button?.focus());
        },
    },
};

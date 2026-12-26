// A take that couldn't be saved, where its part is shown (the studio's row, Just recorded): it says so, with Try again, until it is (session.js, keepUnsaved).

import { t } from '../i18n.js';
import { saveAgain } from '../stores/session.js';
import { says } from './ui.js';

/** What a part's line says of its take that isn't saved. */
export const notSavedWords = (part) => (part.unsaved === 'full' ? t('studio.unsaved.full') : t('studio.unsaved.message'));

// The message about it (session.js, sayUnsaved) doesn't show while this is in sight, but tells a screen reader: so this isn't a status itself.
export const NotSaved = {
    directives: { says },
    props: { part: { type: Object, required: true } },
    data: () => ({ busy: false }),
    setup: () => ({ notSavedWords }),
    template: `
        <p v-if="part.unsaved" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-cream" data-not-saved v-says.bar="part.id">{{ notSavedWords(part) }}
            <button type="button" class="link tap-44" :disabled="busy" @click="again">{{ t('common.tryAgain') }}</button></p>`,
    methods: {
        async again() {
            this.busy = true;
            const saved = await saveAgain(this.part.id);
            this.busy = false;
            // Tried, and the same: seen to have been.
            if (!saved) this.$el.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 500 });
        },
    },
};

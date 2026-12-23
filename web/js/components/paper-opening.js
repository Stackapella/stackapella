// Fly the Song while it opens (docs/kite-game-plan.md, "The opening"): nothing to see but its paper (js/fly-boot.js), so the game's name is
// said for a screen reader and Back is there, just where the game has it. Shown by js/main.js while the game's code loads, in place
// of the app's loading frame, and by the game itself until its first picture is there.

import { goBack } from '../router.js';
import { Icon } from './icon.js';

export const PaperOpening = {
    components: { Icon },
    props: { back: Boolean },
    setup: () => ({ goBack }),
    template: `
        <div aria-busy="true" data-kite-opening>
            <div v-if="back" class="fixed inset-x-0 top-0" style="z-index: 40; padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));">
                <button type="button" class="grid size-11 place-items-center rounded-full" style="color: #fffaf0; background: rgba(20, 16, 30, 0.28);" :aria-label="t('common.back')" @click="goBack('/')" data-kite-back><Icon name="back" :size="20" /></button>
            </div>
            <h1 class="sr-only">{{ t('kite.title') }}</h1>
            <p class="sr-only" role="status">{{ t('kite.painting') }}</p>
        </div>`,
};

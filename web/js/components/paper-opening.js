// Fly the Song while it opens (docs/kite-game-plan.md, "The opening"): nothing to see but its paper (js/fly-boot.js), so the game's name is
// said for a screen reader and Back is there, just where the game has it. Shown by js/main.js while the game's code loads, in place
// of the app's loading frame, and by the game itself until its first picture is there.

import { goBack } from '../router.js';
import { t } from '../i18n.js';
import { Icon } from './icon.js';

/** Where Back leads from the game's start, in a word: the app by its name when that's its first screen, else only "Back". */
export const backWord = () => ((history.state?.from ?? '/').split('?')[0] === '/' ? 'Stackapella' : t('common.back')); // i18n-ignore: the app's name

export const PaperOpening = {
    components: { Icon },
    props: { back: Boolean },
    setup: () => ({ backWord, goBack }),
    template: `
        <div aria-busy="true" data-kite-opening>
            <div v-if="back" class="fixed inset-x-0 top-0" style="z-index: 40; padding: max(10px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 0 max(14px, env(safe-area-inset-left));">
                <button type="button" class="fly-chip fly-back" @click="goBack('/')" data-kite-back><Icon name="back" :size="20" /><span translate="no">{{ backWord() }}</span></button>
            </div>
            <h1 class="sr-only">{{ t('kite.title') }}</h1>
            <p class="sr-only" role="status">{{ t('kite.painting') }}</p>
        </div>`,
};

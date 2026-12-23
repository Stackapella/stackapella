// Fly the Song and the mic, at the start card's foot (docs/kite-game-plan.md, "The mic, when it can't be used"): in an app's own
// browser (Instagram, Facebook, Reddit), said before the first press, with the one way out that phone allows; and once the mic
// didn't open, the app's own help with this browser's steps a tap away (mic-help.js), and a flight to watch without one.

import { micRefusal } from '../flight-take.js';
import { flySongOn } from '../fly-song.js';
import { sitePageUrl } from '../hosts.js';
import { locale, t } from '../i18n.js';
import { appBrowser, chromeIntent, showMicHelp } from '../mic-help.js';
import { count } from '../usage.js';

export const FlightMic = {
    props: { refused: Boolean, dress: { type: Object, required: true }, button: { type: Object, required: true }, quiet: { type: String, required: true } },
    emits: ['again'],
    data: () => ({ here: appBrowser(), copied: false }),
    computed: {
        /** One line: why another browser, and what to do there. */
        line() {
            const words = { app: this.here.app ?? t('kite.inApp.thisApp'), browser: this.here.browser };
            if (this.copied) return t('kite.inApp.copied', words);
            return this.android ? t('kite.inApp.android', words) : t('kite.inApp.ios', words);
        },
        android: (vm) => vm.here?.browser === 'Chrome', // i18n-ignore: a browser's name
        /** The public page's flight, which needs no mic; while it's open to everyone. */
        flight: () => (flySongOn() ? `${sitePageUrl('/games/fly-the-song', locale.lang)}#watch` : null),
    },
    template: `
        <div v-if="here" class="px-4 pb-4 pt-3 text-center" :style="dress.card" data-flight-in-app>
            <p class="text-base font-semibold" style="text-wrap: balance;" :style="{ fontFamily: dress.font }" role="status">{{ line }}</p>
            <a v-if="android" :href="chrome()" class="mt-2" :style="button" data-flight-in-app-open @click="count('inapp_handoff')">{{ t('course.mic.openInChrome') }}</a>
            <button v-else type="button" class="mt-2" :style="button" data-flight-in-app-copy @click="copy">{{ t('micHelp.copyLink') }}</button>
        </div>
        <div v-if="refused" class="flex flex-wrap items-center justify-center self-center px-4" style="column-gap: 18px; border-radius: 999px;" :style="{ background: dress.card.background, color: dress.card.color }">
            <button type="button" :class="quiet" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-flight-mic-how @click="how">{{ t('kite.mic.how') }}</button>
            <a v-if="flight" :href="flight" :class="quiet" style="min-height: 44px;" :style="{ fontFamily: dress.font }" data-flight-mic-watch>{{ t('kite.mic.watch') }}</a>
        </div>`,
    methods: {
        t,
        count,
        chrome: () => chromeIntent(location.href),
        /** The help tries the mic itself, then the flight goes on from here. */
        how() {
            showMicHelp(micRefusal(), () => this.$emit('again'));
        },
        async copy() {
            count('inapp_handoff');
            try {
                await navigator.clipboard.writeText(location.href);
                this.copied = true;
            } catch (error) {
                // An app's browser may refuse the clipboard too: the phone's own share sheet has Copy and, often, Safari.
                console.warn('The link could not be copied', error);
                await navigator.share?.({ url: location.href }).catch((refused) => console.info('Nor shared', refused?.message ?? refused));
            }
        },
    },
};

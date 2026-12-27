// Fly the Song and the mic, at the start card's foot (docs/kite-game-plan.md, "The mic, when it can't be used"): in an app's own
// browser (Instagram, Facebook, Reddit), said before the first press, with the one way out that phone allows; and once the mic
// didn't open, the app's own help with this browser's steps a tap away (mic-help.js), and a flight to watch without one.

import { micRefusal } from '../flight-take.js';
import { flySongOn } from '../fly-song.js';
import { flyPageUrl } from '../hosts.js';
import { locale, t } from '../i18n.js';
import { appBrowser, chromeIntent, showMicHelp } from '../mic-help.js';
import { count } from '../usage.js';

export const FlightMic = {
    props: { refused: Boolean, blocked: Boolean }, // `blocked`: asking again gets the same answer, so how to allow it is the main button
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
        flight: () => (flySongOn() ? `${flyPageUrl(locale.lang)}#watch` : null),
    },
    template: `
        <div v-if="here" class="fly-sheet fly-ask" data-flight-in-app>
            <p class="fly-text is-said" role="status">{{ line }}</p>
            <a v-if="android" :href="chrome()" class="fly-btn is-line is-small w-full" data-flight-in-app-open @click="count('inapp_handoff')">{{ t('course.mic.openInChrome') }}</a>
            <button v-else type="button" class="fly-btn is-line is-small w-full" data-flight-in-app-copy @click="copy">{{ t('micHelp.copyLink') }}</button>
        </div>
        <template v-if="blocked">
            <button type="button" class="fly-btn w-full" style="max-width: 400px;" data-flight-mic-how @click="how">{{ t('kite.mic.how') }}</button>
            <div class="fly-pair w-full" style="max-width: 400px;">
                <button type="button" class="fly-btn is-line" data-kite-start-button @click="$emit('again')">{{ t('common.tryAgain') }}</button>
                <a v-if="flight" :href="flight" class="fly-btn is-line" data-flight-mic-watch>{{ t('kite.mic.watch') }}</a>
            </div>
        </template>
        <div v-else-if="refused" class="fly-chip justify-center" style="column-gap: 18px;">
            <button type="button" class="fly-link" data-flight-mic-how @click="how">{{ t('kite.mic.how') }}</button>
            <a v-if="flight" :href="flight" class="inline-flex min-h-11 items-center" data-flight-mic-watch>{{ t('kite.mic.watch') }}</a>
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

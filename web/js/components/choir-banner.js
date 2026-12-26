// The choir wait's banner (docs/decisions.md, 2026-11-24; the coordinator's spec for Hillel: "auto-start after the take,
// a banner while it's made, email when ready"): a slim slip of our paper, one line and its button, while a choir made from
// their singing is in line, being made, ready or failed. The server's state (so it survives closing the app), looked at
// every 15 s while it shows and the song is on its way. One song at a time: ready first, then failed, then on its way, then
// a take they sang here and haven't sent (2026-12-08: nothing is made until they tap, so it brings them back to it).
// It hides on that song's own choir page, while Sing records, counts in or plays (`quiet`), while a mic is open anywhere,
// and once opened or closed, until its state changes. In Sing it lies over the page's top and moves nothing (`over`);
// elsewhere it's in the page's flow, and in Settings it keeps off the painting's torn edge (css/painted.css, .pa-slip).

import { account } from '../stores/account.js';
import { audio } from '../audio.js';
import { waitingTake } from '../choir-take-state.js';
import { flightOfChoir } from '../flight-choir.js';
import { projects } from '../stores/projects.js';
import { aiOn } from '../ai-choice.js';
import { bannerRequest, bannerState, loadOwnChoir, ownChoir, ownChoirOn } from '../own-choir-state.js';
import { local } from '../storage.js';
import { count } from '../usage.js';
import { navigate } from '../router.js';
import { songTitle } from '../song-titles.js';
import { t, tk } from '../i18n.js';
import { Icon } from './icon.js';

const CLOSED = 'stackapella.choirBannerClosed';
const POLL_MS = 15000;
// Each state's words and its one action (choirWait.banner.*).
const WORDS = { queued: tk('choirWait.banner.queued'), queuedSoon: tk('choirWait.banner.queuedSoon'), tomorrow: tk('choirWait.banner.tomorrow'), making: tk('choirWait.banner.making'), slow: tk('choirWait.banner.slow'), ready: tk('choirWait.banner.ready'), failed: tk('choirWait.banner.failed') };
const ACTIONS = { ready: tk('choirWait.banner.listen'), failed: tk('choirWait.banner.why') };
// The same on a phone, on one line: the song's name is on the page its button opens.
const SHORT = { queued: tk('choirWait.slip.queued'), queuedSoon: tk('choirWait.slip.queuedSoon'), tomorrow: tk('choirWait.slip.tomorrow'), making: tk('choirWait.slip.making'), slow: tk('choirWait.slip.slow'), ready: tk('choirWait.slip.ready'), failed: tk('choirWait.slip.failed') };
const TAKE = { words: tk('choirWait.banner.take'), short: tk('choirWait.slip.take'), action: tk('choirWait.banner.finish') };
const SEE = tk('choirWait.banner.see');

export const ChoirBanner = {
    components: { Icon },
    props: {
        quiet: Boolean, // Sing while it records, counts in or plays: nothing over the singing
        over: Boolean, // lies over the page's top, under the bar it's in (Sing's), and moves nothing
    },
    data: () => ({ closed: local.get(CLOSED), poll: null }),
    setup: () => ({ ownChoir }),
    computed: {
        wanted: () => !!account.me && ownChoirOn(),
        request() {
            if (!account.me || !ownChoirOn() || !aiOn()) return null; // AI off: no banner (the spec)
            return bannerRequest();
        },
        /** Their take waiting on this device to be made into a choir, when no choir has news. */
        take: (vm) => (account.me && ownChoirOn() && aiOn() && !vm.request ? waitingTake(projects.all) : null),
        state: (vm) => (vm.take ? 'take' : bannerState(vm.request)),
        /** What closing it remembers: the song and its state (a new state shows it again). */
        key: (vm) => (vm.take ? `${vm.take.id}:take` : vm.request ? `${vm.request.id}:${vm.state}` : null),
        shown() {
            const r = this.request;
            if ((!r && !this.take) || this.quiet || audio.mic || this.closed === this.key) return false;
            if (this.take && location.pathname === `/p/${this.take.id}/sing`) return false;
            return location.pathname !== `/t/${this.take?.choir.forTemplateId ?? r.templateId}/choir` && !/^\/(signin|signup|register)/.test(location.pathname);
        },
        song: (vm) => (vm.take ? songTitle({ id: vm.take.choir.forTemplateId, title: vm.take.title }) : songTitle({ id: vm.request?.templateId, title: vm.request?.title })),
        words: (vm) => vm.say(WORDS, TAKE.words),
        short: (vm) => vm.say(SHORT, TAKE.short),
        action: (vm) => (vm.take ? t(TAKE.action) : t(ACTIONS[vm.state] ?? SEE)),
        dot: (vm) => (vm.state === 'failed' || vm.state === 'slow' ? 'bg-warn' : 'bg-accent'),
        /** On its way (not ready, not failed): looked at again every 15 s while it shows. */
        polling: (vm) => vm.shown && !vm.take && !['ready', 'failed'].includes(vm.state),
    },
    watch: {
        // Who's here and the switch may both come after the page is drawn (a screen opened by its address).
        wanted: {
            immediate: true,
            handler(now) {
                if (now && !ownChoir.loaded) loadOwnChoir().catch((error) => console.info('The choir was not loaded for its banner', error?.message ?? error));
            },
        },
        polling: {
            immediate: true,
            handler(on) {
                clearInterval(this.poll);
                this.poll = on ? setInterval(() => loadOwnChoir({ force: true }).catch((error) => console.info('The choir was not checked', error?.message ?? error)), POLL_MS) : null;
            },
        },
    },
    beforeUnmount() {
        clearInterval(this.poll);
    },
    methods: {
        /** What it says, from the full words or the phone's. */
        say(words, take) {
            if (this.take) return t(take, { song: this.song });
            const r = this.request;
            const ready = (r?.progress ?? []).filter((p) => p.status === 'ready').length;
            const which = this.state === 'queued' && r?.etaMinutes == null ? 'queuedSoon' : this.state;
            return t(words[which], { song: this.song, m: r?.etaMinutes ?? 0, n: ready, count: (r?.progress ?? []).length || 4 });
        },
        /** Not again for this song in this state, on this device. */
        done() {
            this.closed = this.key;
            local.set(CLOSED, this.key);
        },
        open() {
            if (this.take) {
                navigate(`/p/${this.take.id}/sing`);
                return;
            }
            count(`choir_banner_tap_${this.state}`);
            const to = (this.state === 'ready' && flightOfChoir(this.request)) || `/t/${encodeURIComponent(this.request.templateId)}/choir`;
            this.done(); // read (a take still to finish keeps its slip, above: nothing is made until they do)
            navigate(to);
        },
        close() {
            count('choir_banner_closed');
            this.done();
        },
    },
    template: `
        <div v-if="shown" :class="over ? 'pa-slip-over' : 'app-wrap'" role="status" :aria-label="t('choirWait.banner.label')" data-choir-banner :data-state="state">
            <div class="pa-slip" data-ui="choir-banner">
                <Icon v-if="state === 'ready'" name="starFilled" :size="17" class="shrink-0" data-slip-star />
                <span v-else class="size-2 shrink-0 rounded-full" :class="dot" aria-hidden="true"></span>
                <p class="min-w-0 flex-1 text-sm font-semibold text-cream" data-choir-banner-words><span class="sm:hidden">{{ short }}</span><span class="max-sm:hidden">{{ words }}</span></p>
                <button type="button" class="link tap-44 shrink-0 text-sm font-semibold" data-choir-banner-open @click="open">{{ action }}</button>
                <button type="button" class="icon-btn-quiet shrink-0" :aria-label="t('choirWait.banner.close')" data-choir-banner-close @click="close"><Icon name="close" :size="18" /></button>
            </div>
        </div>`,
};

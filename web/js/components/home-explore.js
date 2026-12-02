// Explore (the Home redesign, 2026-12-02, shots-review/home-redesign-2026-12-02/home-redesign.md section 3, approved by
// Hillel: "build and ship"): after week one, under the library and above More courses, what there is to try, each a
// name, one line and an arrow, the whole tile the link. The Courses row's own row: it scrolls across with snap on a phone
// (Hillel: "a sideways scrolling row on phones, like Song library and Courses"), 3 across from md. No See all (Hillel:
// only a section showing part of a longer list has one). A fixed order, never shuffled; a tile shows only when its
// feature is on and fits the person. On desktop the rows are always full (Hillel: "if AI is hidden we'll need a card to
// slot in instead so it's balanced"): the tiles that fit, then the ordered reserve until a row of three closes, with
// Free tools always last.

import { aiOn } from '../ai-choice.js';
import { giftsOn } from '../gift-kind.js';
import { formatNumber, t, tk } from '../i18n.js';
import { playAlongOffered } from '../play-along.js';
import { clipSongs, ownChoirOn } from '../own-choir-state.js';
import { choirOfferShowing } from './choir-panel.js';
import { navigate } from '../router.js';
import { singingTestOn, singingTests } from '../singing-test/store.js';
import { account } from '../stores/account.js';
import { count } from '../usage.js';

const BANDS = { finding: tk('singingTest.band.finding'), closer: tk('singingTest.band.closer'), nearly: tk('singingTest.band.nearly'), inTune: tk('singingTest.band.inTune'), precise: tk('singingTest.band.precise') };
const TOOLS = '/tools';
const PER_ROW = 3;

/**
 * The tiles, in order, for these facts: `{ test, ai, play, adult, lend, directs, groups, gifts, december, requests }`.
 * The fixed tiles that fit, then the reserve (Play along, Song requests, Send a carol, Your voice history) until the row
 * with Free tools in it is full; short of that, whole rows without Free tools. Pure: keys only.
 */
export function exploreTiles(f) {
    const fixed = [
        f.test && 'test',
        f.ai && 'ai_choir',
        'warmups',
        f.adult && f.lend && f.ai && 'be_voice',
        f.adult && !f.groups && 'lead_choir',
    ].filter(Boolean);
    const reserve = [f.play && 'play_along', f.requests && 'requests', f.gifts && f.december && 'gift', 'history'].filter(Boolean);
    const tiles = [...fixed];
    while ((tiles.length + 1) % PER_ROW && reserve.length) tiles.push(reserve.shift());
    if ((tiles.length + 1) % PER_ROW === 0) return [...tiles, 'tools'];
    // The reserve ran short (Your voice history its last, always there): whole rows without Free tools, which may drop
    // (the redesign: "last; drops when seven fit"), giving back reserve tiles until the rows close.
    while (tiles.length % PER_ROW && tiles.length > fixed.length) tiles.pop();
    return tiles.length % PER_ROW === 0 ? tiles : [...tiles, 'tools'];
}

const WORDS = {
    test: { name: tk('home.explore.test.name'), line: tk('home.explore.test.line') },
    ai_choir: { name: tk('home.explore.aiChoir.name'), line: tk('home.explore.aiChoir.line') },
    warmups: { name: tk('home.explore.warmups.name'), line: tk('home.explore.warmups.line') },
    be_voice: { name: tk('home.explore.beVoice.name'), line: tk('home.explore.beVoice.line') },
    lead_choir: { name: tk('home.explore.leadChoir.name'), line: tk('home.explore.leadChoir.line') },
    play_along: { name: tk('home.explore.playAlong.name'), line: tk('home.explore.playAlong.line') },
    requests: { name: tk('home.explore.requests.name'), line: tk('home.explore.requests.line') },
    gift: { name: tk('home.explore.gift.name'), line: tk('home.explore.gift.line') },
    history: { name: tk('home.explore.history.name'), line: tk('home.explore.history.line') },
    tools: { name: tk('home.explore.tools.name'), line: tk('home.explore.tools.line') },
};
const PATHS = { test: '/voice/test', warmups: '/warmup', be_voice: '/voices', lead_choir: '/groups?start=1', play_along: '/settings#play', requests: '/requests', history: '/voice', tools: TOOLS };

export const HomeExplore = {
    // groups: the choir groups this account sings in or directs (Lead a choir is for someone in none).
    props: { groups: { type: Array, default: () => [] } },
    emits: ['gift'],
    setup: () => ({ WORDS }),
    template: `
        <section aria-labelledby="band-explore" data-home-explore>
            <h2 id="band-explore" class="text-lg font-semibold text-cream">{{ t('home.explore.title') }}</h2>
            <ul class="mt-3 -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
                <li v-for="key in tiles" :key="key" class="w-64 shrink-0 snap-start md:w-auto" data-course-card="explore" :data-explore-tile="key">
                    <a :href="href(key)" class="flex h-full flex-col gap-1.5 rounded-[var(--radius-card)] p-4 [background:var(--fill-2)] hover:brightness-110" @click="open($event, key)">
                        <span class="flex items-start justify-between gap-2 font-bold text-cream"><span>{{ t(WORDS[key].name) }}</span><svg class="mt-0.5 shrink-0 text-muted rtl:-scale-x-100" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                        <span class="text-sm text-muted">{{ line(key) }}</span>
                    </a>
                </li>
            </ul>
        </section>`,
    computed: {
        tiles() {
            const me = account.me;
            return exploreTiles({
                test: singingTestOn(),
                // Not while ChoirPanel's own Try it offer is on Home (the AI choir offered once; the reserve fills in).
                ai: aiOn() && ownChoirOn() && !choirOfferShowing(),
                play: playAlongOffered(),
                adult: !!me?.isAdult,
                lend: !!account.config?.lendVoice,
                groups: this.groups.length > 0,
                requests: !!account.config?.songRequests,
                gifts: giftsOn(),
                december: new Date().getMonth() === 11,
            });
        },
        /** The AI choir's song: Try it's, the first tune's own song (Happy Birthday by default), as ChoirPanel opens it. */
        trySong() {
            const first = clipSongs()[0];
            return first?.songId ?? (first?.templateId === 'voice-capture' ? 'happy-birthday' : first?.templateId ?? 'happy-birthday');
        },
        /** The newest finished test, for the test tile's line. */
        lastTest() {
            return singingTests.tests.find((x) => (x.status === 'counted' || x.status === 'warmup') && x.band) ?? null;
        },
    },
    mounted() {
        count('home_explore_shown');
    },
    methods: {
        href(key) {
            if (key === 'ai_choir') return `/t/${encodeURIComponent(this.trySong)}/choir`;
            return PATHS[key] ?? '/';
        },
        line(key) {
            const last = this.lastTest;
            if (key === 'test' && last) {
                const band = t(BANDS[last.band]);
                return last.band === 'finding' ? t('home.explore.test.lastBand', { band }) : t('home.explore.test.last', { band, total: formatNumber(last.total) });
            }
            return t(WORDS[key].line);
        },
        open(event, key) {
            count(`home_explore_tap:${key}`);
            if (key === 'test') count('st_start:explore');
            if (key === 'tools') return; // the site's own page, a full load
            event.preventDefault();
            if (key === 'gift') return void this.$emit('gift');
            navigate(this.href(key));
        },
    },
};

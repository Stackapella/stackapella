// Explore (Home v2, 2026-12-02, shots-review/home-redesign-2026-12-02/home-v2-spec.md section 5, from Hillel's mockup):
// after week one, under Songs and above Courses, what there is to try in groups: Practice, Sing and share, and Lead (a tall
// tile) or Also try. Desktop: the groups as columns, each two tiles high, so the rows always close, with AI on or off;
// a phone: one sideways row, each tile with its group's name over it. Fixed order, no See all. The singing test is the
// side column's (the plan), not a tile here.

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

/**
 * Explore in groups (Home v2, home-v2-spec.md section 5): `{ groups: [{ key, tiles, tall }] }` on desktop's columns, each
 * two tiles high (Lead's one tall tile), or `{ flat: [keys] }`, one row of three with no headings when Sing and share has
 * fewer than two. Practice: Warm-ups and Free tools. Sing and share: the first two that fit of the AI choir (AI on, its
 * offer not showing), Be the voice (18+, lend_voice and AI: /voices turns off with AI), Send a carol (December, gifts),
 * Song requests, Play along, Your voice history. The third: Lead (an adult in no group), else Also try (the next two),
 * else none, the two groups at halves. Pure: keys only. `f`: { ai, play, adult, lend, groups, requests, gifts, december, test }.
 */
export function exploreGroups(f) {
    // Your voice history only while the singing test is open (ai-marketing: each tile while its feature is).
    const share = [f.ai && 'ai_choir', f.adult && f.lend && f.ai && 'be_voice', f.gifts && f.december && 'gift', f.requests && 'requests', f.play && 'play_along', f.test && 'history'].filter(Boolean);
    const lead = f.adult && !f.groups;
    // Short of two: one row. With one from Sing and share and Lead too, Free tools gives way (as in v1); with none, the
    // row is Practice's two and Lead, or Practice's two alone, at halves.
    if (share.length === 1) return { flat: lead ? ['warmups', share[0], 'lead_choir'] : ['warmups', 'tools', share[0]] };
    if (!share.length) return { flat: lead ? ['warmups', 'tools', 'lead_choir'] : ['warmups', 'tools'] };
    const groups = [{ key: 'practice', tiles: ['warmups', 'tools'] }, { key: 'share', tiles: share.slice(0, 2) }];
    if (lead) groups.push({ key: 'lead', tiles: ['lead_choir'], tall: true });
    else if (share.length >= 4) groups.push({ key: 'also', tiles: share.slice(2, 4) });
    return { groups };
}

/** Every tile shown, in order (the phone's one row). */
export const exploreKeys = (layout) => layout.flat ?? layout.groups.flatMap((g) => g.tiles);

const GROUPS = { practice: tk('home.explore.group.practice'), share: tk('home.explore.group.share'), lead: tk('home.explore.group.lead'), also: tk('home.explore.group.also') };
const TICKS = [tk('home.explore.leadChoir.tick1'), tk('home.explore.leadChoir.tick2'), tk('home.explore.leadChoir.tick3')];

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
    setup: () => ({ WORDS, GROUPS, TICKS }),
    template: `
        <section aria-labelledby="band-explore" data-home-explore>
            <h2 id="band-explore" class="text-lg font-semibold text-cream">{{ t('home.explore.title') }}</h2>
            <!-- A phone: one row across, each tile with its group's name over it (Home v2). -->
            <ul class="mt-3 -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:hidden">
                <li v-for="item in phoneRow" :key="item.key" class="w-64 shrink-0 snap-start" data-course-card="explore" :data-explore-tile="item.key">
                    <a :href="href(key)" class="flex h-full flex-col gap-1.5 rounded-[var(--radius-card)] p-4 [background:var(--fill-2)] hover:brightness-110" @click="open($event, key)">
                        <span v-if="item.group" class="t-section">{{ t(GROUPS[item.group]) }}</span>
                        <span class="flex items-start justify-between gap-2 font-bold text-cream"><span>{{ t(WORDS[item.key].name) }}</span><svg class="mt-0.5 shrink-0 text-muted rtl:-scale-x-100" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                        <span class="text-sm text-muted">{{ line(item.key) }}</span>
                    </a>
                </li>
            </ul>
            <!-- Wider: the groups as columns, each two tiles high (Lead's one tall tile), so the rows always close; or one row of three. -->
            <ul v-if="layout.flat" class="mt-3 hidden gap-3 md:grid" :class="layout.flat.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'">
                <li v-for="key in layout.flat" :key="key" data-course-card="explore" :data-explore-tile="key">
                    <a :href="href(key)" class="flex h-full flex-col gap-1.5 rounded-[var(--radius-card)] p-4 [background:var(--fill-2)] hover:brightness-110" @click="open($event, key)">
                        <span class="flex items-start justify-between gap-2 font-bold text-cream"><span>{{ t(WORDS[key].name) }}</span><svg class="mt-0.5 shrink-0 text-muted rtl:-scale-x-100" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                        <span class="text-sm text-muted">{{ line(key) }}</span>
                    </a>
                </li>
            </ul>
            <div v-else class="mt-3 hidden gap-3 md:grid" :class="layout.groups.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'">
                <section v-for="g in layout.groups" :key="g.key" class="flex flex-col gap-3" :aria-labelledby="'explore-' + g.key" :data-explore-group="g.key">
                    <h3 :id="'explore-' + g.key" class="t-section">{{ t(GROUPS[g.key]) }}</h3>
                    <ul class="grid flex-1 gap-3" :class="g.tall ? 'grid-rows-1' : 'grid-rows-2'">
                        <li v-for="key in g.tiles" :key="key" data-course-card="explore" :data-explore-tile="key">
                            <a :href="href(key)" class="flex h-full flex-col gap-1.5 rounded-[var(--radius-card)] p-4 [background:var(--fill-2)] hover:brightness-110" @click="open($event, key)">
                                <span class="flex items-start justify-between gap-2 font-bold text-cream"><span>{{ t(WORDS[key].name) }}</span><svg class="mt-0.5 shrink-0 text-muted rtl:-scale-x-100" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                                <span class="text-sm text-muted">{{ line(key) }}</span>
                                <!-- Lead's tall tile: what a director gets, and its way in at the foot. -->
                                <template v-if="g.tall">
                                    <ul class="mt-2 space-y-1.5 text-sm text-cream">
                                        <li v-for="(tick, i) in TICKS" :key="i" class="flex items-start gap-2"><span aria-hidden="true" class="text-accent">✓</span><span>{{ t(tick) }}</span></li>
                                    </ul>
                                    <span class="mt-auto pt-3 text-sm font-semibold text-accent-strong">{{ t('home.choirWay.go') }} <span aria-hidden="true" class="rtl:-scale-x-100">→</span></span>
                                </template>
                            </a>
                        </li>
                    </ul>
                </section>
            </div>
        </section>`,
    computed: {
        layout() {
            const me = account.me;
            return exploreGroups({
                // Not while ChoirPanel's own Try it offer is on Home (the AI choir offered once).
                ai: aiOn() && ownChoirOn() && !choirOfferShowing(),
                play: playAlongOffered(),
                adult: !!me?.isAdult,
                lend: !!account.config?.lendVoice,
                groups: this.groups.length > 0,
                requests: !!account.config?.songRequests,
                gifts: giftsOn(),
                december: new Date().getMonth() === 11,
                test: singingTestOn(),
            });
        },
        /** The phone's one row: every tile, its group's name over it (none in the flat row). */
        phoneRow() {
            if (this.layout.flat) return this.layout.flat.map((key) => ({ key, group: null }));
            return this.layout.groups.flatMap((g) => g.tiles.map((key) => ({ key, group: g.key })));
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

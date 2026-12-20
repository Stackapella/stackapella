// One song for the week on Home's course card (js/week-song.js; docs/retention-batch-2026-11-30.md item 4): the ask, once,
// on a return in days 1 to 6, with three songs in the singer's range and Not now; then the card's second line for the week.
// Loaded only when one of the two shows (components/home.js), so Home's first screen carries none of it.
import { t } from '../i18n.js';
import { Icon } from './icon.js';
import { account } from '../stores/account.js';
import { catalogue, loadCatalogue } from '../stores/catalogue.js';
import { learning } from '../stores/learning.js';
import { canStart, loadTemplate, phrases } from '../templates.js';
import { count } from '../usage.js';
import { daysSinceArrival } from '../funnel.js';
import { askSeen } from '../ask-ledger.js';
import { ASK, localDay, pickWeekSong, weekSongAskDue, weekSongNotNow, weekSongNow, weekSongTotal, weekSongWhole } from '../week-song.js';
import { fittingPart } from '../whatsnext.js';

/**
 * Up to three songs, each with the part that fits the singer (`range`, else around the note they found, `home`): songs
 * they can start come first, then the season's (carols in December), then the easiest. Pure.
 */
export function weekSongChoices({ songs = [], range = null, home = null, startable = () => true, at = Date.now() }) {
    const around = range ?? (Number.isFinite(home) ? { low: Math.round(home) - 5, high: Math.round(home) + 7 } : null);
    if (!around) return [];
    const today = localDay(at);
    const inSeason = (song) => !!song.season?.until && song.season.until >= today;
    const level = { beginner: 0, intermediate: 1, advanced: 2 };
    return songs
        .filter((song) => song.parts?.length)
        .map((song) => ({ song, part: fittingPart(song, around) }))
        .filter((c) => c.part && startable(c.song))
        .sort((a, b) => Number(inSeason(b.song)) - Number(inSeason(a.song)) || (level[a.song.difficulty] ?? 3) - (level[b.song.difficulty] ?? 3))
        .slice(0, 3);
}

export const WeekSong = {
    components: { Icon },
    // panel (Home's plan, option B, Hillel 2026-12-20: "lots of dead space"): the ask fills step 2's place, its head, its songs
    // as rows (the part at the row's end) and Not now quiet in its foot; answered, it says so (done) and gives the place back.
    props: { panel: Boolean },
    emits: ['done'],
    setup: () => ({ catalogue }),
    data: () => ({ picked: weekSongNow(), answered: false }),
    template: `
        <div v-if="panel" :data-week-song-ask="ask ? '' : null" :data-loading="ask ? null : ''" :aria-busy="ask ? null : 'true'">
            <template v-if="!ask"><div data-plan-head><span data-skel="eyebrow" aria-hidden="true"></span><span data-skel="title" aria-hidden="true"></span><span data-skel="line" aria-hidden="true"></span></div><div data-plan-band></div><div data-plan-foot></div></template>
            <template v-else>
            <div data-plan-head>
                <p class="t-section flex items-center gap-2.5"><span class="grid size-[1.625rem] shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-muted text-muted" aria-hidden="true" data-plan-mark><Icon name="note" :size="13" /></span>{{ t('home.plan.kind.weekSong') }}</p>
                <h2 id="week-song-title" class="mt-3 text-xl font-semibold leading-tight text-cream md:text-2xl">{{ t('home.weekSong.ask') }}</h2>
                <p class="mt-1.5 text-muted">{{ choices.length >= 3 ? t('home.weekSong.why') : t('home.weekSong.whyFew') }}</p>
            </div>
            <div data-plan-band>
                <ul class="mt-4 space-y-2" aria-labelledby="week-song-title">
                    <li v-for="c in choices" :key="c.song.id"><button type="button" class="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line px-4 py-2.5 text-start hover:bg-raised" :data-week-song-pick="c.song.id" @click="pick(c)"><span class="min-w-0 flex-1 truncate font-semibold text-cream" translate="no">{{ c.song.title }}</span><span class="shrink-0 text-sm text-muted" translate="no">{{ c.part.name }}</span></button></li>
                </ul>
            </div>
            <div data-plan-foot><button type="button" class="btn-ghost btn-sm mt-4 -ms-3" data-week-song-not @click="notNow">{{ t('common.notNow') }}</button></div>
            </template>
        </div>
        <section v-else-if="ask" class="mb-5 space-y-3 rounded-2xl border border-line p-4" aria-labelledby="week-song-title" data-week-song-ask>
            <div>
                <h2 id="week-song-title" class="font-semibold text-cream">{{ t('home.weekSong.ask') }}</h2>
                <p v-if="choices.length >= 3" class="t-hint mt-1">{{ t('home.weekSong.why') }}</p>
            </div>
            <div class="flex flex-wrap gap-2">
                <button v-for="c in choices" :key="c.song.id" type="button" class="btn-secondary btn-sm" translate="no" :data-week-song-pick="c.song.id" @click="pick(c)">{{ t('home.weekSong.option', { title: c.song.title, part: c.part.name }) }}</button>
            </div>
            <button type="button" class="link-quiet tap-44 text-sm" data-week-song-not @click="notNow">{{ t('common.notNow') }}</button>
        </section>
        <p v-else-if="picked" class="mb-4 text-sm text-cream" translate="no" data-week-song-line>{{ line }}</p>`,
    computed: {
        choices() {
            const progress = learning.progress ?? {};
            return weekSongChoices({ songs: catalogue.list, range: progress.range ?? null, home: progress.home, startable: (song) => canStart(song, !!account.me) });
        },
        /** "Amazing Grace, Alto · phrase 1 of 4." (the next phrase; the count once the song is read), or every phrase in. */
        line() {
            const { title, partName: part, phrase = 0, total } = this.picked;
            if (weekSongWhole(this.picked)) return t('home.weekSong.lineWhole', { title, part });
            const n = phrase + 1;
            return Number.isInteger(total) ? t('home.weekSong.line', { title, part, n: Math.min(n, total), total }) : t('home.weekSong.lineStart', { title, part, n });
        },
        ask() {
            return !this.answered && !this.picked && weekSongAskDue({ days: daysSinceArrival() }) && this.choices.length > 0;
        },
    },
    created() {
        this.readTotal();
        if (!catalogue.loaded) loadCatalogue().catch((error) => console.info('The library was not read for the week song', error?.message ?? error));
    },
    watch: {
        // A panel with no song to offer once the library is in (none in range): it gives the place back.
        'catalogue.loaded': {
            immediate: true,
            handler(loaded) {
                if (this.panel && loaded && !this.ask) this.$emit('done');
            },
        },
        ask: {
            immediate: true,
            handler(shown) {
                if (!shown) return;
                count('week_song_shown');
                askSeen(ASK); // the day's one ask: install, reminders and the account wait for tomorrow
            },
        },
    },
    methods: {
        pick(choice) {
            pickWeekSong(choice);
            count('week_song_pick');
            const days = daysSinceArrival();
            if (Number.isInteger(days) && days >= 1 && days <= 6) count(`week_song_pick:d${days}`); // the pick's arrival day
            this.picked = weekSongNow();
            this.readTotal();
            this.$emit('done');
        },
        /** The picked song's phrase count, read once (the song's file, which Sing reads next anyway) for the line's "of 4". */
        async readTotal() {
            const kept = this.picked;
            if (!kept || Number.isInteger(kept.total)) return;
            try {
                weekSongTotal(kept.song, phrases(await loadTemplate(kept.song))?.length ?? null);
                this.picked = weekSongNow();
            } catch (error) {
                console.info('The week song\'s phrases were not read', error?.message ?? error);
            }
        },
        notNow() {
            weekSongNotNow();
            count('week_song_not');
            this.answered = true;
            this.$emit('done');
        },
    },
};

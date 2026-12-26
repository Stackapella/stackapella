// The people (contract: admin.people.*, admin.securityEvents.list?user=, admin.audit.list?user=):
// everyone with an account, searched by name, handle or email, filtered (suspended, plan, 18 or over,
// beta singer or store tester) and sorted (newest, last active); and a person's page with what the
// API sends about them (never their recordings or songs), what was done about them, their recent
// sign-in events, and the
// changes Hillel can make: suspend and unsuspend, the trust level, recovering a lost sign-in, a
// refund of Plus bought on the web, and the store tester mark. Each change goes through the
// ChangeSheet (a reason for the audit log, the sudo note), titled with exactly what it does.

import { api, ApiError, call } from '../api.js';
import { formatDate, formatNumber, locale, t, tk } from '../i18n.js';
import { EmptyState, Field, Notice, StatusChip } from '../components/form.js';
import { Icon } from '../components/icon.js';
import { toast } from '../components/ui.js';
import { navigate, route } from '../router.js';
import { ChangeSheet, errorsFrom, LoadFailed, loadInto, refused, when } from './common.js';
import { EVENTS as EVENT_LABELS } from './safety.js';
import { copyText } from './singers.js';
import { account } from '../stores/account.js';

const SUSPENDED = [
    { value: '', label: tk('admin.people.filter.everyone') },
    { value: '0', label: tk('admin.people.filter.active') },
    { value: '1', label: tk('admin.people.filter.suspended') },
];
const PLANS = [
    { value: '', label: tk('admin.people.filter.anyPlan') },
    { value: 'plus', label: tk('admin.people.filter.plus') },
    { value: 'free', label: tk('admin.people.filter.free') },
];
const AGES = [
    { value: '', label: tk('admin.people.filter.anyAge') },
    { value: '1', label: tk('admin.people.filter.adult') },
    { value: '0', label: tk('admin.people.filter.under18') },
];
const ROLES = [
    { value: '', label: tk('admin.people.filter.anyRole') },
    { value: 'singer', label: tk('admin.people.filter.singer') },
    { value: 'tester', label: tk('admin.people.filter.tester') },
];
const SORTS = [
    { value: 'newest', label: tk('admin.people.sort.newest') },
    { value: 'active', label: tk('admin.people.sort.active') },
    { value: 'choirs', label: tk('admin.people.sort.choirs') },
];
// What they've used (admin.people.list `uses`): AI choir (made, asked for or joined one), or Fly the Song (a flight kept or shared).
const USES = [
    { value: '', label: tk('admin.people.filter.anyUse') },
    { value: 'choir', label: tk('admin.people.filter.choir') },
    { value: 'flight', label: tk('admin.people.filter.flight') },
];
// How Plus came: the billing state's own sources.
const SOURCES = { stripe: tk('admin.people.source.stripe'), apple: tk('admin.people.source.apple'), google: tk('admin.people.source.google'), coach: tk('admin.people.source.coach'), invoice: tk('admin.people.source.invoice'), school: tk('admin.people.source.school'), choir: tk('admin.people.source.choir'), demo: tk('admin.people.source.demo') };
const TRUST = [0, 1, 2, 3];
// What the server says when it refuses a change, for this screen's own refusals.
const REFUSALS = { staff_account: tk('admin.people.refused.staff'), email_taken: tk('admin.people.refused.emailTaken'), no_payment: tk('admin.people.refused.noPayment'), email_unverified: tk('admin.people.refused.emailUnverified'), import_blocked: tk('admin.people.refused.importBlocked') };

const day = (time) => (time ? formatDate(time, { dateStyle: 'medium' }) : '');
// The list's columns: Person, Plan, Joined (and from where), Last active, Activity, Status (a fixed last column, so a chip
// never moves the others). A table from 1024 px, Activity given the room (Hillel, 2026-11-28: "i cant read the activity
// column"; the UX review); narrower, each person is a card.
const COLUMNS = 'lg:grid-cols-[minmax(10rem,1fr)_5.5rem_8rem_7.5rem_minmax(14rem,1.6fr)_9rem]';
const SUMMARY_COUNTRIES = 8;

/** A country (its two letters, as Cloudflare names it) as its flag and its name in the admin's language, or "Not known". */
function countryOf(code) {
    if (!code || !/^[A-Z]{2}$/.test(code)) return t('admin.people.countryUnknown');
    const flag = String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
    let name = code;
    try {
        name = new Intl.DisplayNames([locale.lang], { type: 'region' }).of(code) ?? code;
    } catch (error) {
        console.info('No country names here', error?.message ?? error);
    }
    return `${flag} ${name}`;
}

/** A date as short as it can be on one line: Today, Yesterday, "Oct 28", or "Oct 28, 2025" from another year. */
function shortDay(time, now = new Date()) {
    if (!time) return '';
    const date = new Date(time);
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000);
    if (days === 0) return t('admin.people.today');
    if (days === 1) return t('admin.people.yesterday');
    return formatDate(date, date.getFullYear() === now.getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * The list's plan: Free, Plus, or "Plus until Jan 8" when it's set to end (cancelled, or never renewing); the year only
 * when the day is most of a year off. The page says how it came.
 */
export function listPlan(person, now = new Date()) {
    const { plus, endsAt } = person.plan;
    if (!plus) return t('admin.people.free');
    if (!endsAt) return t('admin.people.plus');
    const far = new Date(endsAt) - now > 300 * 86400000;
    // The date stays on one line in the narrow column.
    return t('admin.people.plusUntil', { date: formatDate(endsAt, { month: 'short', day: 'numeric', ...(far ? { year: 'numeric' } : {}) }).replaceAll(' ', '\u00a0') });
}

// The person's numbers, by the name the server sends them under.
// A person's numbers, said as a strip: each number's words (plural by count), and a yes as a chip.
const STRIP = { choirs: tk('admin.people.strip.choirs'), courses: tk('admin.people.strip.courses'), failed: tk('admin.people.strip.failed'), flights: tk('admin.people.strip.flights'), flightsShared: tk('admin.people.strip.flightsShared'), joined: tk('admin.people.strip.joined'), led: tk('admin.people.strip.led'), lessons: tk('admin.people.strip.lessons'), member: tk('admin.people.strip.member'), public: tk('admin.people.strip.public'), shares: tk('admin.people.strip.shares'), songs: tk('admin.people.strip.songs'), stars: tk('admin.people.strip.stars'), takes: tk('admin.people.strip.takes') };
const YES_WORDS = { lendsVoice: tk('admin.people.stat.lendsVoice'), savedVoice: tk('admin.people.stat.savedVoice') };
// The person page's areas, in this order.
const AREAS = { learning: tk('admin.people.area.learning'), singing: tk('admin.people.area.singing'), choir: tk('admin.people.area.choir'), groups: tk('admin.people.area.groups') };
// What someone did last, as the stats name it.
const LAST_THINGS = { practice: tk('admin.people.last.practice'), take: tk('admin.people.last.take'), song: tk('admin.people.last.song'), share: tk('admin.people.last.share'), choir: tk('admin.people.last.choir'), flight: tk('admin.people.last.flight'), sign_in: tk('admin.people.last.sign_in') };
// A row's features in one fixed order, so each sits in the same place on every row (Hillel, 2026-11-23: "easy to
// glance/parse"; 2026-11-28: "i cant read the activity column"): AI choir, Fly the Song's flights, then learning, then singing (takes are those
// sung outside the game). Each is the
// number, bold, and its word, as the person page's strip says them.
const ACTIVITY = [
    ['choirs', tk('admin.people.act.choirs'), tk('admin.people.act.choirsWord')], // said as AI, plainly
    ['flights', tk('admin.people.act.flights'), tk('admin.people.strip.flights')],
    ['lessonsDone', tk('admin.people.act.lessons'), tk('admin.people.strip.lessons')],
    ['coursesStarted', tk('admin.people.act.courses'), tk('admin.people.strip.courses')],
    ['songs', tk('admin.people.act.songs'), tk('admin.people.strip.songs')],
    ['takes', tk('admin.people.act.takes'), tk('admin.people.strip.takes')],
    ['shares', tk('admin.people.act.shares'), tk('admin.people.strip.shares')],
];

/** A row's activity as items, every one above zero in the fixed order: `[{ key, n, word }]`. Pure, for its test. */
export function activityItems(person) {
    const s = person.stats;
    if (!s) return [];
    return ACTIVITY.filter(([key]) => (s[key] ?? 0) > 0).map(([key, , word]) => ({ key, n: s[key], word }));
}

/**
 * The same, said as a sentence (the row's accessible text and its test): "3 AI choirs · 57 lessons · 214 takes".
 * Empty with no stats; "Nothing yet" with all at zero.
 */
export function activityOf(person) {
    if (!person.stats) return '';
    const said = ACTIVITY.filter(([key]) => (person.stats[key] ?? 0) > 0).map(([key, words]) => t(words, { count: person.stats[key] }));
    return said.length ? said.join(' · ') : t('admin.people.act.none');
}

/** Under Last active, what they last did there: "Practised · Nov 27" (the date says when they were last seen). */
function lastThing(person) {
    const last = person.stats?.lastActivity;
    return last && LAST_THINGS[last.kind] ? t('admin.people.lastThing', { thing: t(LAST_THINGS[last.kind]), when: shortDay(last.at) }) : '';
}

/** The weekly goal's streak, two weeks or more, closing the activity strip. */
const streakOf = (person) => (person.stats?.streakWeeks > 1 ? person.stats.streakWeeks : 0);

/** A person's status as chips: suspended, staff, a store tester, an address not yet verified. */
function chipsOf(person) {
    const chips = [];
    if (person.suspendedAt) chips.push({ tone: 'bad', label: t('admin.people.chip.suspended') });
    if (person.staff) chips.push({ tone: 'info', label: t('admin.people.chip.staff', { role: person.staff }) });
    if (person.storeTesterSince) chips.push({ tone: 'good', label: t('admin.people.chip.tester') });
    if (person.betaSinger) chips.push({ tone: 'info', label: t('admin.people.chip.singer') });
    if (person.adult === false) chips.push({ tone: 'warn', label: t('admin.people.chip.under18') });
    if (!person.emailVerified) chips.push({ tone: 'warn', label: t('admin.people.chip.unverified') });
    return chips;
}

/** The page's plan: Free, or Plus and how it came, with the day it ends ("Plus until") or the day it renews, never mixed up. */
export function planOf({ plan }) {
    if (!plan.plus) return t('admin.people.free');
    const said = plan.endsAt ? t('admin.people.plusUntil', { date: day(plan.endsAt) }) : t('admin.people.plus');
    const via = SOURCES[plan.source] ? t('admin.people.via', { plan: said, source: t(SOURCES[plan.source]) }) : said;
    return plan.renewsAt ? t('admin.people.renews', { plan: via, date: day(plan.renewsAt) }) : via;
}

/** 18 or over, under 18, or not given. */
function ageOf(person) {
    return person.adult === true ? t('admin.people.adult') : person.adult === false ? t('admin.people.under18') : t('admin.people.ageUnknown');
}

const PeopleList = {
    components: { EmptyState, Icon, LoadFailed, StatusChip },
    data: () => ({ people: null, cursor: null, failed: false, loadingMore: false, q: '', suspended: '', plan: '', adult: '', role: '', uses: '', sort: 'newest', country: '', countries: null, newsEmails: null }),
    setup: () => ({ SUSPENDED, PLANS, AGES, ROLES, SORTS, COLUMNS, chipsOf, listPlan, shortDay, activityItems, streakOf, lastThing, countryOf, formatNumber, when }),
    template: `
        <section class="space-y-6" aria-labelledby="people-h">
            <div>
                <h1 id="people-h" class="t-title text-cream">{{ t('admin.people.title') }}</h1>
                <p class="mt-1 text-muted">{{ t('admin.people.intro') }}</p>
            </div>
            <section v-if="countries && countries.length" aria-labelledby="countries-h" class="space-y-2" data-countries>
                <h2 id="countries-h" class="text-sm font-semibold text-muted">{{ t('admin.people.byCountry') }}</h2>
                <ul class="flex flex-wrap gap-2">
                    <li v-for="c in topCountries" :key="c.country ?? 'none'">
                        <button v-if="c.country" type="button" class="filter-chip" :aria-pressed="country === c.country" @click="pickCountry(c.country)">{{ countryOf(c.country) }} <b class="ms-1">{{ formatNumber(c.people) }}</b></button>
                        <span v-else class="chip min-h-8 px-3 text-[0.84375rem]">{{ countryOf(null) }} <b class="ms-1">{{ formatNumber(c.people) }}</b></span>
                    </li>
                </ul>
            </section>
            <p v-if="newsEmails" class="text-sm text-muted" data-news-people>{{ t('admin.people.newsEmails', { count: newsEmails }) }}</p>
            <form class="flex flex-wrap items-end gap-3" role="search" @submit.prevent="load()">
                <label class="min-w-0 flex-1 text-sm text-muted">{{ t('admin.people.search') }}
                    <input v-model.trim="q" type="search" class="input mt-1 w-full" :placeholder="t('admin.people.searchHint')" />
                </label>
                <button type="submit" class="btn-secondary">{{ t('admin.people.find') }}</button>
                <div class="flex basis-full flex-wrap gap-3">
                    <label v-for="f in filters" :key="f.name" class="text-sm text-muted">{{ t(f.label) }}
                        <select v-model="$data[f.name]" class="input mt-1" @change="load()">
                            <option v-for="o in f.options" :key="o.value" :value="o.value">{{ o.plain ? o.label : t(o.label) }}</option>
                        </select>
                    </label>
                </div>
            </form>
            <LoadFailed v-if="failed" :message="failed" @retry="load()" />
            <p v-else-if="!people" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <EmptyState v-else-if="!people.length" icon="list" :title="t('admin.people.none')" />
            <!-- One grid for the header and every row, so the columns line up whatever a row holds; a phone stacks each row as a card, each value with its label. -->
            <div v-else class="overflow-hidden rounded-2xl border border-line" data-people>
                <div class="hidden gap-x-4 border-b border-line bg-panel px-4 py-2 t-section lg:grid" :class="COLUMNS" aria-hidden="true">
                    <span>{{ t('admin.people.col.person') }}</span><span>{{ t('admin.people.plan') }}</span><span>{{ t('admin.people.joinedLabel') }}</span><span>{{ t('admin.people.lastActiveLabel') }}</span><span>{{ t('admin.people.col.activity') }}</span><span>{{ t('admin.people.col.status') }}</span>
                </div>
                <ul class="divide-y divide-line">
                    <li v-for="person in people" :key="person.id">
                        <a :href="'/admin/people/' + person.id" class="grid grid-cols-2 gap-x-4 gap-y-2 px-4 py-3 text-sm hover:bg-raised lg:items-center lg:gap-y-0" :class="COLUMNS" @click.prevent="open(person)">
                            <span class="col-span-2 min-w-0 lg:col-span-1">
                                <span v-if="person.name" class="block truncate text-base font-semibold text-cream" :title="person.name" translate="no">{{ person.name }}</span>
                                <span v-else class="block text-base text-muted">{{ t('admin.people.noName') }}</span>
                                <span class="block truncate text-muted" :title="person.email" translate="no">{{ person.email }}</span>
                            </span>
                            <span><span class="block text-xs text-muted lg:sr-only">{{ t('admin.people.plan') }}</span><span class="text-cream" data-person-plan>{{ listPlan(person) }}</span><span v-if="person.plan.choir" class="block text-muted" data-person-choir-plan>{{ t('admin.people.choirPlan') }}</span></span>
                            <span class="min-w-0"><span class="block text-xs text-muted lg:sr-only">{{ t('admin.people.joinedLabel') }}</span><span class="block whitespace-nowrap text-cream">{{ shortDay(person.createdAt) }}</span><span v-if="'country' in person" class="block truncate text-muted" :title="countryOf(person.country)">{{ countryOf(person.country) }}</span></span>
                            <!-- Last active, and what they did then, so the date says what it means. -->
                            <span class="min-w-0"><span class="block text-xs text-muted lg:sr-only">{{ t('admin.people.lastActiveLabel') }}</span><span class="block whitespace-nowrap text-cream">{{ (person.lastActiveAt ?? person.lastSignInAt) ? shortDay(person.lastActiveAt ?? person.lastSignInAt) : t('admin.people.never') }}</span><span v-if="lastThing(person)" class="block truncate text-muted" :title="lastThing(person)" data-person-last>{{ lastThing(person) }}</span></span>
                            <!-- Activity: every count above zero in one fixed order, the number bold and its word quiet, wrapping, never cut off. -->
                            <span class="col-span-2 min-w-0 lg:col-span-1"><span class="block text-xs text-muted lg:sr-only">{{ t('admin.people.col.activity') }}</span>
                                <span class="flex flex-wrap gap-x-3 gap-y-0.5" data-person-activity>
                                    <span v-for="a in activityItems(person)" :key="a.key" class="whitespace-nowrap" :data-activity="a.key"><b class="font-semibold tabular-nums text-cream">{{ formatNumber(a.n) }}</b> <span class="text-muted">{{ t(a.word, { count: a.n }) }}</span></span>
                                    <span v-if="streakOf(person)" class="whitespace-nowrap" data-activity="streak"><b class="font-semibold tabular-nums text-cream">{{ t('admin.people.strip.weeks', { weeks: formatNumber(streakOf(person)) }) }}</b> <span class="text-muted">{{ t('admin.people.strip.streak') }}</span></span>
                                    <span v-if="person.stats && !activityItems(person).length && !streakOf(person)" class="text-muted">{{ t('admin.people.act.none') }}</span>
                                </span>
                            </span>
                            <span class="col-span-2 flex flex-wrap gap-1.5 lg:col-span-1"><span class="sr-only">{{ t('admin.people.col.status') }}</span><StatusChip v-for="c in chipsOf(person)" :key="c.label" :tone="c.tone" :label="c.label" /></span>
                        </a>
                    </li>
                </ul>
            </div>
            <button v-if="cursor" type="button" class="btn-secondary" :disabled="loadingMore" @click="load(true)">{{ t('admin.loadMore') }}</button>
        </section>`,
    computed: {
        topCountries() {
            const known = (this.countries ?? []).filter((c) => c.country).slice(0, SUMMARY_COUNTRIES);
            const unknown = (this.countries ?? []).find((c) => !c.country);
            return unknown ? [...known, unknown] : known;
        },
        filters() {
            return [
            { name: 'suspended', label: tk('admin.people.filter.label'), options: SUSPENDED },
            { name: 'plan', label: tk('admin.people.filter.planLabel'), options: PLANS },
            { name: 'adult', label: tk('admin.people.filter.ageLabel'), options: AGES },
            { name: 'role', label: tk('admin.people.filter.roleLabel'), options: ROLES },
            { name: 'uses', label: tk('admin.people.filter.usesLabel'), options: USES },
            { name: 'country', label: tk('admin.people.filter.countryLabel'), options: [{ value: '', label: t('admin.people.filter.anyCountry'), plain: true }, ...(this.countries ?? []).filter((c) => c.country).map((c) => ({ value: c.country, label: countryOf(c.country), plain: true }))] },
            { name: 'sort', label: tk('admin.people.sort.label'), options: SORTS },
            ];
        },
    },
    created() {
        this.load();
        this.loadCountries();
    },
    methods: {
        async loadCountries() {
            try {
                const { data, newsEmails } = await api.admin.people.countries();
                this.countries = data;
                this.newsEmails = newsEmails ?? null;
            } catch (error) {
                console.warn('The countries did not load', error);
                this.countries = [];
            }
        },
        pickCountry(code) {
            this.country = this.country === code ? '' : code;
            this.load();
        },
        load(more = false) {
            const query = { q: this.q, suspended: this.suspended, plan: this.plan, adult: this.adult, role: this.role, uses: this.uses, country: this.country, sort: this.sort === 'newest' ? '' : this.sort };
            const asked = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
            return loadInto(this, 'people', () => api.admin.people.list({ ...asked, cursor: more ? this.cursor : undefined }), { more });
        },
        open(person) {
            navigate(`/admin/people/${person.id}`);
        },
    },
};

const PersonPage = {
    components: { ChangeSheet, Field, Icon, LoadFailed, Notice, StatusChip },
    props: { id: { type: String, required: true }, me: { type: Object, required: true } },
    data: () => ({ person: null, failed: null, events: null, audit: null, sheet: null, busy: false, errors: null, level: '', email: '', amount: '', copiedGiven: null, songFile: null, songFileName: '', rights: { confirmedBy: '', confirmedAt: '', wording: '', source: '' } }),
    setup: () => ({ TRUST, EVENT_LABELS, AREAS, chipsOf, planOf, ageOf, countryOf, day, when }),
    template: `
        <section class="space-y-6" aria-labelledby="person-h">
            <a href="/admin/people" class="btn-ghost btn-sm -ms-3" @click.prevent="back"><Icon name="back" :size="16" /> {{ t('admin.people.title') }}</a>
            <LoadFailed v-if="failed" :message="failed" @retry="load" />
            <p v-else-if="!person" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <template v-else>
                <div class="flex flex-wrap items-start gap-3">
                    <div class="min-w-0 flex-1">
                        <h1 id="person-h" class="t-title text-cream" translate="no">{{ person.name }}</h1>
                        <p class="mt-1 text-muted" translate="no">{{ person.email }}<span v-if="person.handle"> · @{{ person.handle }}</span></p>
                    </div>
                    <span class="flex flex-wrap gap-1.5"><StatusChip v-for="c in chipsOf(person)" :key="c.label" :tone="c.tone" :label="c.label" /></span>
                </div>
                <dl class="grid gap-x-6 gap-y-4 rounded-2xl border border-line p-5 sm:grid-cols-2" data-person>
                    <div><dt class="text-sm text-muted">{{ t('admin.people.email') }}</dt><dd class="text-cream">{{ person.emailVerified ? t('admin.people.verified') : t('admin.people.notVerified') }}<span v-if="person.appleRelay"> · {{ t('admin.people.appleRelay') }}</span></dd></div>
                    <div><dt class="text-sm text-muted">{{ t('admin.people.signsIn') }}</dt><dd class="text-cream">{{ methods }}</dd></div>
                    <div><dt class="text-sm text-muted">{{ t('admin.people.joinedLabel') }}</dt><dd class="text-cream">{{ when(person.createdAt) }}</dd></div>
                    <div v-if="'country' in person"><dt class="text-sm text-muted">{{ t('admin.people.country') }}</dt><dd class="text-cream">{{ countryOf(person.country) }}</dd></div>
                    <div><dt class="text-sm text-muted">{{ t('admin.people.lastInLabel') }}</dt><dd class="text-cream">{{ person.lastSignInAt ? when(person.lastSignInAt) : t('admin.people.neverIn') }}</dd></div>
                    <div v-if="person.lastActiveAt"><dt class="text-sm text-muted">{{ t('admin.people.lastActiveLabel') }}</dt><dd class="text-cream">{{ when(person.lastActiveAt) }}</dd></div>
                    <div><dt class="text-sm text-muted">{{ t('admin.people.plan') }}</dt><dd class="text-cream">{{ planOf(person) }}</dd></div>
                    <div v-if="'adult' in person"><dt class="text-sm text-muted">{{ t('admin.people.age') }}</dt><dd class="text-cream">{{ ageOf(person) }}</dd></div>
                    <div v-if="person.betaSinger"><dt class="text-sm text-muted">{{ t('admin.people.beta') }}</dt><dd class="text-cream">{{ t('admin.people.betaSinger') }}</dd></div>
                    <div><dt class="text-sm text-muted">{{ t('admin.people.trust') }}</dt><dd class="text-cream">{{ t('admin.people.trustLevel', { level: person.trustLevel }) }}<span v-if="person.trustOverride !== null" class="text-muted"> · {{ t('admin.people.setByHand') }}<template v-if="person.trustNote">: {{ person.trustNote }}</template></span></dd></div>
                    <div v-if="person.storeTesterSince"><dt class="text-sm text-muted">{{ t('admin.people.testerSince') }}</dt><dd class="text-cream">{{ day(person.storeTesterSince) }}</dd></div>
                    <div v-if="person.suspendedAt"><dt class="text-sm text-muted">{{ t('admin.people.suspendedSince') }}</dt><dd class="text-cream">{{ when(person.suspendedAt) }}</dd></div>
                    <div v-if="person.heardFrom || person.ref"><dt class="text-sm text-muted">{{ t('admin.people.heardFrom') }}</dt><dd class="text-cream" translate="no">{{ [person.heardFrom, person.ref].filter(Boolean).join(' · ') }}</dd></div>
                </dl>

                <!-- Their numbers by area (Hillel, 2026-11-23: "easy to glance/parse"): Learning, Singing, AI choir, Groups, each
                     a small caps label over its tiles; a zero or a no isn't shown, nor an area with nothing in it. -->
                <section v-if="statAreas.length || lastLine" class="space-y-3" aria-labelledby="activity-h" data-person-stats>
                    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <h2 id="activity-h" class="text-lg font-bold text-cream">{{ t('admin.people.activityTitle') }}</h2>
                        <p v-if="lastLine" class="text-sm text-muted" data-person-last>{{ lastLine }}</p>
                    </div>
                    <!-- One strip an area (the coordinator's review: glanceable, not a wall of tiles): its small caps label, then
                         each number bold with its words quiet, wrapping as needed; a yes is a small chip in the strip. -->
                    <div v-for="area in statAreas" :key="area.key" class="space-y-1.5" :data-person-area="area.key">
                        <h3 class="t-section">{{ t(AREAS[area.key]) }}</h3>
                        <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-cream">
                            <template v-for="(entry, i) in area.items" :key="entry.key">
                                <span v-if="i" class="text-subtle" aria-hidden="true">·</span>
                                <span v-if="entry.chip" class="chip-tag" :data-person-stat="entry.key">{{ entry.chip }}</span>
                                <span v-else class="whitespace-nowrap" :data-person-stat="entry.key"><b class="font-semibold tabular-nums">{{ entry.n }}</b> <span class="text-muted">{{ entry.words }}</span></span>
                            </template>
                        </p>
                    </div>
                </section>

                <section class="space-y-3" aria-labelledby="actions-h">
                    <h2 id="actions-h" class="text-lg font-bold text-cream">{{ t('admin.people.actions') }}</h2>
                    <Notice v-if="person.staff" tone="info">{{ t('admin.people.staffNote') }}</Notice>
                    <div class="flex flex-wrap gap-2">
                        <template v-if="!person.staff">
                            <button v-if="!person.suspendedAt" type="button" class="btn-secondary btn-sm text-record" @click="openSheet('suspend')">{{ t('admin.people.suspend') }}</button>
                            <button v-else type="button" class="btn-secondary btn-sm" @click="openSheet('unsuspend')">{{ t('admin.people.unsuspend') }}</button>
                        </template>
                        <button type="button" class="btn-secondary btn-sm" @click="openSheet('trust')">{{ t('admin.people.setTrust') }}</button>
                        <button v-if="!person.staff" type="button" class="btn-secondary btn-sm" @click="openSheet('recover')">{{ t('admin.people.recover') }}</button>
                        <button v-if="person.plan.source === 'stripe'" type="button" class="btn-secondary btn-sm" @click="openSheet('refund')">{{ t('admin.people.refund') }}</button>
                        <button type="button" class="btn-secondary btn-sm" @click="openSheet('boards')">{{ t('admin.people.boardsReset') }}</button>
                        <!-- A partner's song, given to this person as their own private song (docs/partner-songs.md). -->
                        <button type="button" class="btn-secondary btn-sm" data-give-song @click="openSheet('song')">{{ t('admin.people.giveSong') }}</button>
                        <button type="button" class="btn-secondary btn-sm" @click="openSheet('tester')">{{ person.storeTesterSince ? t('admin.people.testerOff') : t('admin.people.testerOn') }}</button>
                    </div>
                </section>

                <!-- The songs staff gave them (admin.people.show "given": ours, never their own private songs), each with
                     the link to send them, newest first. -->
                <section v-if="givenSongs.length" class="space-y-3" aria-labelledby="given-h" data-given-songs>
                    <h2 id="given-h" class="text-lg font-bold text-cream">{{ t('admin.people.song.givenTitle') }}</h2>
                    <div v-for="song in givenSongs" :key="song.id" class="card space-y-2 p-4" data-given-song>
                        <p><span class="font-semibold text-cream">{{ song.title }}</span> <span class="text-sm text-muted">{{ song.givenBy ? t('admin.people.song.givenBy', { when: when(song.givenAt), name: song.givenBy.name }) : t('admin.people.song.givenOn', { when: when(song.givenAt) }) }}</span></p>
                        <div class="flex flex-wrap items-center gap-2">
                            <label class="sr-only" :for="'given-' + song.id">{{ t('admin.people.song.linkLabel', { title: song.title }) }}</label>
                            <input :id="'given-' + song.id" :value="song.link" readonly class="input min-w-0 flex-1 font-mono text-sm" data-given-link @focus="$event.target.select()">
                            <button type="button" class="btn-secondary btn-sm" data-copy-given @click="copyGiven(song)"><Icon :name="copiedGiven === song.id ? 'check' : 'list'" :size="16" /> {{ copiedGiven === song.id ? t('admin.copied') : t('admin.singers.copyLink') }}</button>
                        </div>
                    </div>
                    <p class="help">{{ t('admin.people.song.linkHelp') }}</p>
                </section>

                    <p v-if="['apple', 'google'].includes(person.plan.source)" class="text-sm text-muted">{{ t('admin.people.storeRefund') }}</p>

                <section class="space-y-3" aria-labelledby="audit-h">
                    <h2 id="audit-h" class="text-lg font-bold text-cream">{{ t('admin.people.audit') }}</h2>
                    <p v-if="!audit" class="text-sm text-muted" role="status">{{ t('admin.loading') }}</p>
                    <p v-else-if="!audit.length" class="text-sm text-muted">{{ t('admin.people.noAudit') }}</p>
                    <ul v-else class="divide-y divide-line rounded-2xl border border-line" data-person-audit>
                        <li v-for="e in audit" :key="e.id" class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                            <span class="min-w-0"><code class="tabular-nums text-xs text-cream" translate="no">{{ e.action }}</code><span v-if="e.reason" class="ms-2 text-muted" translate="no">{{ e.reason }}</span></span>
                            <span class="text-muted">{{ e.actor ? e.actor.name + ' · ' : '' }}{{ when(e.createdAt) }}</span>
                        </li>
                    </ul>
                </section>

                <section class="space-y-3" aria-labelledby="events-h">
                    <h2 id="events-h" class="text-lg font-bold text-cream">{{ t('admin.people.events') }}</h2>
                    <p v-if="!events" class="text-sm text-muted" role="status">{{ t('admin.loading') }}</p>
                    <p v-else-if="!events.length" class="text-sm text-muted">{{ t('admin.people.noEvents') }}</p>
                    <ul v-else class="divide-y divide-line rounded-2xl border border-line">
                        <li v-for="e in events" :key="e.id" class="flex flex-wrap justify-between gap-2 px-4 py-2.5 text-sm"><span class="text-cream">{{ EVENT_LABELS[e.type] ? t(EVENT_LABELS[e.type]) : t('admin.events.other') }}</span><span class="text-muted">{{ when(e.createdAt) }}</span></li>
                    </ul>
                </section>

                <ChangeSheet v-if="sheet" :title="sheetTitle" :told="sheet === 'suspend' || (sheet === 'trust' && (level === '0' || level === '1'))" :me="me" :busy="busy" :errors="errors" :fields="['level', 'email', 'amountCents', 'song', 'rights.confirmedBy', 'rights.confirmedAt', 'rights.wording', 'rights.source']" :reasoned="sheet !== 'tester' && sheet !== 'song'" :needs-sudo="sheet !== 'tester'" @close="sheet = null" @confirm="confirm">
                    <p class="text-cream">{{ sheetBody }}</p>
                    <Field v-if="sheet === 'trust'" :label="t('admin.people.trust')" :error="errors?.level" v-slot="f">
                        <select :id="f.id" v-model="level" class="input w-full" :aria-describedby="f.describedby">
                            <option value="">{{ t('admin.people.trustEarned') }}</option>
                            <option v-for="n in TRUST" :key="n" :value="String(n)">{{ t('admin.people.trustLevel', { level: n }) }}</option>
                        </select>
                    </Field>
                    <Field v-if="sheet === 'recover'" :label="t('admin.people.newEmail')" :help="t('admin.people.newEmailHelp')" :error="errors?.email" required v-slot="f">
                        <input :id="f.id" v-model.trim="email" type="email" required class="input w-full" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                    </Field>
                    <!-- Give a song: the arranger's file, then the rights confirmation as the partner wrote it. -->
                    <template v-if="sheet === 'song'">
                        <Field :label="t('admin.people.song.file')" :help="songFile ? t('admin.people.song.picked', { title: songFile.title ?? '', name: songFileName }) : t('admin.people.song.fileHelp')" :error="errors?.song" required v-slot="f">
                            <input :id="f.id" type="file" accept=".json,application/json" class="input w-full" :aria-describedby="f.describedby" data-song-file @change="pickSong" />
                        </Field>
                        <Field :label="t('admin.people.song.confirmedBy')" :help="t('admin.people.song.confirmedByHelp')" :error="errors?.['rights.confirmedBy']" required v-slot="f">
                            <input :id="f.id" v-model.trim="rights.confirmedBy" required maxlength="200" class="input w-full" :aria-describedby="f.describedby" data-rights-by />
                        </Field>
                        <Field :label="t('admin.people.song.confirmedAt')" :error="errors?.['rights.confirmedAt']" required v-slot="f">
                            <input :id="f.id" v-model="rights.confirmedAt" type="date" required class="input w-full" :aria-describedby="f.describedby" data-rights-at />
                        </Field>
                        <Field :label="t('admin.people.song.wording')" :help="t('admin.people.song.wordingHelp')" :error="errors?.['rights.wording']" required v-slot="f">
                            <textarea :id="f.id" v-model.trim="rights.wording" rows="3" required maxlength="2000" class="input w-full" :aria-describedby="f.describedby" data-rights-wording></textarea>
                        </Field>
                        <Field :label="t('admin.people.song.source')" :help="t('admin.people.song.sourceHelp')" :error="errors?.['rights.source']" required v-slot="f">
                            <input :id="f.id" v-model.trim="rights.source" required maxlength="300" class="input w-full" :aria-describedby="f.describedby" data-rights-source />
                        </Field>
                    </template>
                    <Field v-if="sheet === 'refund'" :label="t('admin.people.amount')" :help="t('admin.people.amountHelp')" :error="errors?.amountCents" required v-slot="f">
                        <input :id="f.id" v-model.trim="amount" type="text" inputmode="decimal" required class="input w-full" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                    </Field>
                </ChangeSheet>
            </template>
        </section>`,
    computed: {
        /** Songs given, each with a link to send: the API's /t/<id>, made whole on this host when it's a path. */
        givenSongs() {
            return (this.person?.given ?? []).map((song) => ({ ...song, link: song.url.startsWith('/') ? location.origin + song.url : song.url }));
        },
        /** What they did last, beside the Activity heading. */
        lastLine() {
            const v = this.person?.stats?.lastActivity;
            if (!v?.at) return '';
            return LAST_THINGS[v.kind] ? t('admin.people.lastThing', { thing: t(LAST_THINGS[v.kind]), when: shortDay(v.at) }) : shortDay(v.at);
        },
        /** The person's numbers by area, each only when the server sends it and it isn't zero (counts and totals, never contents). */
        statAreas() {
            const s = this.person?.stats ?? {};
            const counts = this.person?.counts ?? {};
            const choir = s.choir ?? {};
            // Groups: led and in, from the stats; an older server's single count otherwise.
            const groups = typeof s.groups === 'object' && s.groups ? s.groups : { member: s.groups ?? counts.groups };
            // A strip item (the coordinator's review: glanceable): a bold number and its quiet words, none at zero; a yes as a chip.
            const item = (key, value, words, show = (v) => formatNumber(v)) => (value ? { key, n: show(value), words: typeof words === 'function' ? words(value) : t(words, { count: value }) } : null);
            const yes = (key, value, words) => (value ? { key, chip: t(words) } : null);
            const areas = [
                { key: 'learning', items: [
                    item('lessonsDone', s.lessonsDone, STRIP.lessons),
                    item('coursesStarted', s.coursesStarted, STRIP.courses),
                    item('stars', s.stars, STRIP.stars),
                    item('level', s.level, () => t('admin.people.strip.xp', { xp: formatNumber(s.xp ?? 0) }), (v) => t('admin.people.strip.level', { level: formatNumber(v) })),
                    item('streakWeeks', s.streakWeeks, () => t('admin.people.strip.streak'), (v) => t('admin.people.strip.weeks', { weeks: formatNumber(v) })),
                    item('practiceMinutes', s.practiceMinutes?.total, () => t('admin.people.strip.practice', { total: formatNumber(s.practiceMinutes.total) }), () => t('admin.people.strip.min', { minutes: formatNumber(s.practiceMinutes.lastWeek ?? 0) })),
                ] },
                { key: 'singing', items: [
                    item('flights', s.flights, STRIP.flights),
                    item('songs', s.songs, STRIP.songs),
                    item('takes', s.takes, STRIP.takes),
                    item('shares', s.shares, STRIP.shares),
                    item('flightsShared', s.flightsShared, STRIP.flightsShared), // of the shares just said, so never a second number for them
                    item('publicHarmonies', s.publicHarmonies ?? counts.publicHarmonies, STRIP.public),
                    item('storageBytes', s.storageBytes, () => t('admin.people.strip.stored'), (v) => formatNumber(v / 1e6, { maximumFractionDigits: 1, style: 'unit', unit: 'megabyte' })),
                    yes('lendsVoice', s.lendsVoice, YES_WORDS.lendsVoice),
                ] },
                { key: 'choir', items: [
                    item('choirMade', choir.made, STRIP.choirs),
                    item('choirFailed', choir.failed, STRIP.failed),
                    item('choirJoined', choir.joined, STRIP.joined),
                    item('partMinutes', choir.partMinutes, () => (choir.since ? t('admin.people.strip.partMinutesSince', { date: shortDay(choir.since) }) : t('admin.people.strip.partMinutes')), (v) => formatNumber(v, { maximumFractionDigits: 1 })),
                    yes('savedVoice', choir.savedVoice, YES_WORDS.savedVoice),
                ] },
                { key: 'groups', items: [item('groupsLed', groups.led, STRIP.led), item('groupsMember', groups.member, STRIP.member)] },
            ];
            return areas.map((area) => ({ ...area, items: area.items.filter(Boolean) })).filter((area) => area.items.length);
        },
        methods() {
            const m = this.person?.methods ?? {};
            const names = [m.google && 'Google', m.apple && 'Apple', m.eventSchedule && 'Event Schedule', m.password && t('admin.people.password')].filter(Boolean); // i18n-ignore: brand names
            return names.join(', ') || t('admin.people.noMethod');
        },
        sheetTitle() {
            const name = this.person?.name ?? '';
            return {
                suspend: t('admin.people.sheet.suspend', { name }),
                unsuspend: t('admin.people.sheet.unsuspend', { name }),
                trust: t('admin.people.sheet.trust', { name }),
                recover: t('admin.people.sheet.recover', { name }),
                refund: t('admin.people.sheet.refund', { name }),
                boards: t('admin.people.sheet.boards', { name }),
                tester: this.person?.storeTesterSince ? t('admin.people.sheet.testerOff', { name }) : t('admin.people.sheet.testerOn', { name }),
                song: t('admin.people.sheet.song', { name }),
            }[this.sheet];
        },
        sheetBody() {
            return {
                suspend: t('admin.people.sheet.suspendBody'),
                unsuspend: t('admin.people.sheet.unsuspendBody'),
                trust: t('admin.people.sheet.trustBody'),
                recover: t('admin.people.sheet.recoverBody'),
                refund: t('admin.people.sheet.refundBody'),
                boards: t('admin.people.sheet.boardsBody'),
                tester: this.person?.storeTesterSince ? t('admin.people.sheet.testerOffBody') : t('admin.people.sheet.testerOnBody'),
                song: t('admin.people.sheet.songBody'),
            }[this.sheet];
        },
    },
    watch: {
        id: { handler: 'load', immediate: true },
    },
    methods: {
        back() {
            navigate('/admin/people');
        },
        async copyGiven(song) {
            if (await copyText(song.link)) this.copiedGiven = song.id;
        },
        async load() {
            this.failed = null;
            this.person = null;
            this.copiedGiven = null;
            this.events = null;
            this.audit = null;
            try {
                this.person = (await api.admin.people.show(this.id)).data;
            } catch (error) {
                refused(error);
                this.failed = error instanceof ApiError && error.code === 'not_found' ? t('admin.people.notFound') : t('admin.requestFailed');
                return;
            }
            const [audit, events] = await Promise.allSettled([api.admin.audit.list({ user: this.id }), api.admin.securityEvents.list({ user: this.id })]);
            if (audit.status === 'rejected') console.warn('The audit entries did not load', audit.reason);
            if (events.status === 'rejected') console.warn('The sign-in events did not load', events.reason);
            this.audit = audit.status === 'fulfilled' ? audit.value.data.slice(0, 10) : [];
            this.events = events.status === 'fulfilled' ? events.value.data.slice(0, 10) : [];
        },
        openSheet(name) {
            this.errors = null;
            this.level = this.person.trustOverride === null ? '' : String(this.person.trustOverride);
            this.email = '';
            this.amount = '';
            this.songFile = null;
            this.songFileName = '';
            this.rights = { confirmedBy: '', confirmedAt: new Date().toISOString().slice(0, 10), wording: '', source: '' };
            this.sheet = name;
        },
        /** The arranger's template file, read here and sent as it is (the server checks it). */
        async pickSong(event) {
            const file = event.target.files?.[0];
            this.songFile = null;
            this.songFileName = file?.name ?? '';
            if (!file) return;
            try {
                const song = JSON.parse(await file.text());
                if (!song || typeof song !== 'object' || Array.isArray(song)) throw new SyntaxError('not a template');
                this.songFile = song;
                if (this.errors?.song) this.errors = { ...this.errors, song: undefined };
            } catch (error) {
                console.info('The song file was unreadable', error?.message ?? error);
                this.errors = { ...(this.errors ?? {}), song: [t('admin.people.song.unreadable')] };
            }
        },
        async confirm(reason) {
            const id = this.person.id;
            const people = api.admin.people;
            this.busy = true;
            this.errors = null;
            try {
                const request = {
                    suspend: () => people.suspend(id, { reason }),
                    unsuspend: () => people.unsuspend(id, { reason }),
                    trust: () => people.trust.update(id, { level: this.level === '' ? null : Number(this.level), note: reason }),
                    recover: () => people.recover(id, { email: this.email, reason }),
                    refund: () => people.refund(id, { amountCents: Math.round(Number(this.amount.replace(',', '.')) * 100), note: reason }),
                    tester: () => people.storeTester.update(id, { tester: !this.person.storeTesterSince }),
                    boards: () => call('admin.boards.reset', { params: { id }, body: { reason } }),
                    song: () => people.giveSong(id, { song: this.songFile, rights: { ...this.rights } }),
                }[this.sheet];
                if (this.sheet === 'song' && !this.songFile) {
                    this.errors = { song: [t('admin.people.song.noFile')] };
                    return;
                }
                const answer = (await request()).data;
                if (this.sheet === 'song') {
                    toast(t('admin.people.song.given', { title: answer.title, name: this.person.name ?? '' }));
                    // At the top of Songs given, with its link for the "your tracks are ready" email (an app page, so the app's address).
                    const given = { id: answer.id, title: answer.title, url: `/t/${answer.id}`, givenAt: new Date().toISOString(), givenBy: account.me ? { id: account.me.id, name: account.me.name } : null };
                    this.person = { ...this.person, given: [given, ...(this.person.given ?? []).filter((song) => song.id !== answer.id)] };
                    this.$nextTick(() => document.getElementById('given-' + answer.id)?.focus()); // in view and selected, ready to copy
                    this.songFile = null;
                } else if (this.sheet === 'refund' || this.sheet === 'boards') {
                    toast(this.sheet === 'refund' ? t('admin.people.refunded') : t('admin.people.boardsRemoved'));
                } else {
                    this.person = answer;
                    toast(t('admin.saved'));
                }
                this.sheet = null;
            } catch (error) {
                const fields = errorsFrom(error);
                if (fields) this.errors = fields;
                else if (error instanceof ApiError && REFUSALS[error.code]) this.errors = { refusal: [t(REFUSALS[error.code])] }; // said under the form
                else {
                    this.errors = {};
                    refused(error);
                }
            } finally {
                this.busy = false;
            }
        },
    },
};

export const PeopleSection = {
    components: { PeopleList, PersonPage },
    props: { me: { type: Object, required: true } },
    setup: () => ({ route }),
    template: `<PersonPage v-if="route.params.id" :id="route.params.id" :me="me" /><PeopleList v-else />`,
};

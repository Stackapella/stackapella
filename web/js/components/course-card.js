// A course as a card, and the courses by group (Hillel's design, 2026-12-07: shots-review/designs-2026-12-07/courses-page):
// Home's Courses and More courses on the Learn hub. A course this account can open is the whole card, one link: its name, its
// line in full, and a foot with its length (or how far you've got, or Done) and the way in, Start, Continue or Sing again with an arrow. A course
// still to come is a dashed outline with Coming soon. No buttons on either, so the screen's one primary stays its own.

import { courseGroup, groupCourses } from '../courses.js';
import { inLanguage, localized, t, tk } from '../i18n.js';
import { navigate } from '../router.js';
import { session as tabStorage } from '../storage.js';
import { PART_COLORS } from '../theme.js';
import { Icon } from './icon.js';
import { FilterChips } from './library-filters.js';

/** Each group's heading (js/courses.js COURSE_GROUPS), on Home's open list and on Learn. */
export const GROUP_TITLES = { skills: tk('courses.group.skills'), harmony: tk('courses.group.harmony'), styles: tk('courses.group.styles') };

/** Each group's colour, so a course's dot says its category (Hillel, 2026-12-07); a course's own page keeps its own.
 * Orange, green and blue in every theme (the themes repaint the eight: the fourth and sixth are both blue in graphite). */
const GROUP_COLORS = { skills: PART_COLORS[0], harmony: PART_COLORS[2], styles: PART_COLORS[5] };
export const groupColor = (key) => GROUP_COLORS[key];
export const courseColor = (entry) => GROUP_COLORS[courseGroup(entry)];

/** What each group is, quietly beside its heading. */
const GROUP_BLURBS = { skills: tk('courses.blurb.skills'), harmony: tk('courses.blurb.harmony'), styles: tk('courses.blurb.styles') };

export const CourseCard = {
    components: { Icon },
    // `summary`: courseSummary(), or null while its lessons are still coming; `soon`: a course still to come.
    props: { entry: { type: Object, required: true }, summary: { type: Object, default: null }, soon: Boolean, preview: Boolean },
    setup: () => ({ localized }),
    template: `
        <a v-if="!soon" :href="href" class="card-interactive flex h-full md:min-h-[9.875rem] flex-col gap-2 p-5 pb-4.5" :aria-label="[localized(entry.title), ...(finished ? [t('courses.done')] : []), action].join(', ')" @click.prevent="navigate(href)">
            <span class="flex items-start justify-between gap-3">
                <span class="min-w-0 text-[1.0625rem] font-semibold leading-snug tracking-tight text-cream" translate="no" :lang="english ? 'en' : null" data-course-name>{{ localized(entry.title) }}</span>
                <!-- Not yet in the person's language (docs/languages-plan.md): its English, said plainly, never half translated. -->
                <span v-if="preview || english" class="flex shrink-0 flex-wrap justify-end gap-1"><span v-if="preview" class="chip">{{ t('courses.preview') }}</span><span v-if="english" class="chip" data-in-english>{{ t('courses.inEnglish') }}</span></span>
            </span>
            <span class="text-sm leading-normal text-pretty text-muted" translate="no" :lang="english ? 'en' : null" data-course-line>{{ localized(entry.line) }}</span>
            <span class="@container mt-auto block pt-2.5" data-course-foot>
                <span v-if="summary?.started && !finished" class="mb-2.5 block h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true" data-course-progress><span class="block h-full rounded-full" :style="{ width: percent + '%', backgroundColor: colour }"></span></span>
                <span class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[0.8125rem] leading-snug" data-course-foot-row>
                    <span v-if="finished" class="flex items-center gap-1.5 text-muted" data-course-done><Icon name="check" :size="14" class="shrink-0" :style="{ color: paintInk(colour) }" />{{ t('courses.done') }}</span>
                    <span v-else class="flex items-center gap-2 tabular-nums text-muted"><span class="size-1.5 shrink-0 rounded-full" :style="{ backgroundColor: colour }" aria-hidden="true" data-course-dot></span><span v-if="summary?.started" class="@min-[15rem]:hidden">{{ t('courses.progressShort', { done: summary.done, total: summary.total }) }}</span><span :class="summary?.started ? '@max-[15rem]:hidden' : ''">{{ length }}</span></span>
                    <span class="go font-semibold text-accent-strong" data-course-status>{{ action }}</span>
                </span>
            </span>
        </a>
        <div v-else class="flex h-full md:min-h-[9.875rem] flex-col gap-2 rounded-[var(--radius-card)] border border-dashed border-line p-5 pb-4.5" aria-disabled="true">
            <span class="text-[1.0625rem] font-semibold leading-snug tracking-tight text-cream/80" translate="no" data-course-name>{{ localized(entry.title) }}</span>
            <span class="text-sm leading-normal text-pretty text-muted" translate="no" data-course-line>{{ localized(entry.line) }}</span>
            <span class="mt-auto flex pt-2.5"><span class="chip text-muted" data-course-status>{{ t('courses.soon') }}</span></span>
        </div>`,
    computed: {
        /** The course isn't in the person's language yet: shown in English with a chip. */
        english() {
            return !inLanguage(this.entry.title);
        },
        href() {
            return '/learn/c/' + this.entry.id;
        },
        colour() {
            return this.paint(courseColor(this.entry));
        },
        percent() {
            return this.summary.total ? Math.round((this.summary.done / this.summary.total) * 100) : 0;
        },
        /** Every lesson of it sung. */
        finished() {
            return !!this.summary?.total && this.summary.done === this.summary.total;
        },
        /** "16 lessons", or once started "3 of 16 lessons" ("3 of 16" in a narrow card, so its foot stays one row); nothing until its lessons are in. */
        length() {
            if (!this.summary) return '';
            return this.summary.started ? t('courses.progress', { done: this.summary.done, total: this.summary.total }) : t('courses.lessons', { count: this.summary.total });
        },
        /** The way in: Sing again once finished, Continue once started, else Start (every course is free: Hillel, 2026-11-06). */
        action() {
            if (this.finished) return t('courses.again');
            return this.summary?.started ? t('courses.continue') : t('courses.start');
        },
    },
    methods: { navigate },
};

/**
 * Every course by group: the filter chips (All, then each group with how many are open), and under them a heading a group with
 * its courses along their path, those still to come last. Nine to a group: three across, or one column, never two with a
 * ninth alone (Hillel, 2026-11-08). The chip chosen is kept for this tab.
 */
export const CourseGroups = {
    components: { CourseCard, FilterChips },
    // `cards`: the courses (js/courses.js courseStanding); `list`: the list's id, which its toggle controls.
    props: { cards: { type: Array, required: true }, list: { type: String, required: true }, preview: Boolean },
    setup: () => ({ GROUP_TITLES, GROUP_BLURBS, groupColor }),
    data: (vm) => ({ chosen: tabStorage.get('stackapella.courseFilter.' + vm.list) || null }),
    template: `
        <div class="min-w-0 space-y-6">
            <FilterChips v-if="open" hook="course-filter" :chips="chips" :chosen="shown.length < groups.length ? chosen : null" :all="t('courses.filter.all')" :total="open" :label="t('courses.filter.groups')" @choose="choose" />
            <div :id="list" class="space-y-10">
                <section v-for="g in shown" :key="g.key" class="min-w-0" :aria-labelledby="list + '-' + g.key" :data-course-group="g.key">
                    <div class="mb-4 flex items-start gap-2.5 border-b border-line pb-3" data-course-heading>
                        <span class="mt-[0.4rem] size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: paint(groupColor(g.key)) }" aria-hidden="true"></span>
                        <div class="flex min-w-0 flex-wrap items-baseline gap-x-3"><h3 :id="list + '-' + g.key" class="t-group">{{ t(GROUP_TITLES[g.key]) }}</h3><p class="text-sm text-muted">{{ t(GROUP_BLURBS[g.key]) }}</p></div>
                    </div>
                    <ul class="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-3">
                        <li v-for="c in g.cards" :key="c.entry.id" class="min-w-0" :data-course-card="c.entry.id" :data-course-row="here(c) ? c.entry.id : null" :data-course-soon="here(c) ? null : c.entry.id">
                            <CourseCard :entry="c.entry" :summary="c.summary" :soon="!here(c)" :preview="preview" />
                        </li>
                    </ul>
                </section>
            </div>
        </div>`,
    computed: {
        groups() {
            const byId = new Map(this.cards.map((c) => [c.entry.id, c]));
            return groupCourses(this.cards.map((c) => c.entry)).map(({ key, entries }) => {
                const cards = entries.map((e) => byId.get(e.id));
                return { key, open: cards.filter(this.here).length, cards: [...cards.filter(this.here), ...cards.filter((c) => !this.here(c))] };
            });
        },
        /** The groups drawn: the chip's, or every one. */
        shown() {
            const one = this.groups.filter((g) => g.key === this.chosen);
            return this.open && one.length ? one : this.groups;
        },
        open: (vm) => vm.groups.reduce((sum, g) => sum + g.open, 0),
        chips() {
            return this.groups.map((g) => ({ key: g.key, words: t(GROUP_TITLES[g.key]), count: g.open, color: this.paint(groupColor(g.key)) }));
        },
    },
    methods: {
        /** Open to this account, and its lessons here (or on their way). */
        here: (c) => c.open && !c.missing,
        choose(key) {
            this.chosen = key;
            tabStorage.set('stackapella.courseFilter.' + this.list, key ?? '');
        },
    },
};

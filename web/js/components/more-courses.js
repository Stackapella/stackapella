// "More courses" on the Learn hub (docs/plus-courses-build-plan.md, 2.2): the courses you've started first, as cards with how
// far you got and Continue; then every course by group, as Home's open list has them (course-card.js CourseGroups: Hillel's
// design, 2026-12-07). Cards are links, so the hub's own Continue stays its one primary. Shows nothing when no course is open
// to this account (everyone but staff, until launch).

import { groupCourses, courseStanding, courseVisible } from '../courses.js';
import { account } from '../stores/account.js';
import { learning, loadLearning, loadPlusCourses } from '../stores/learning.js';
import { CourseCard, CourseGroups } from './course-card.js';

export const MoreCourses = {
    components: { CourseCard, CourseGroups },
    template: `
        <section v-if="cards.some((c) => c.summary)" class="space-y-5" :aria-label="t('courses.more')" data-more-courses>
            <div>
                <h2 class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl font-bold tracking-tight text-cream">{{ t('courses.more') }}<span v-if="preview" class="chip text-sm font-semibold tracking-normal" data-courses-preview>{{ t('courses.preview') }}</span></h2>
                <p class="text-sm text-muted">{{ t('courses.moreLine') }}</p>
            </div>
            <!-- Yours: started courses, with how far you got. -->
            <ul v-if="started.length" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" :aria-label="t('courses.yours')" data-courses-started>
                <li v-for="c in started" :key="c.entry.id" class="min-w-0" :data-course="c.entry.id">
                    <CourseCard :entry="c.entry" :summary="c.summary" :preview="preview" />
                </li>
            </ul>
            <CourseGroups list="learn-courses-list" :cards="cards" />
        </section>`,
    created() {
        loadLearning();
        loadPlusCourses();
    },
    computed: {
        /** Before launch only staff see the courses: the heading says it's a preview. */
        preview: () => !!account.me?.staff && account.me?.plusCourses !== true,
        /** Every course along the paths, with how far it got; one whose lessons never came is as one still to come. */
        cards() {
            return groupCourses(learning.catalogue)
                .flatMap((g) => g.entries)
                .map((entry) => courseStanding(entry, learning.courses[entry.id], learning.progress, { open: courseVisible(entry, account.me, account.config, account.loaded), missing: learning.coursesLoaded }));
        },
        started() {
            return this.cards.filter((c) => c.started && c.summary);
        },
    },
};

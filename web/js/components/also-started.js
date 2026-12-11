// One path's "Also started" line (components/one-path.js; Hillel, 2026-12-10: for everyone, plan or not): a started extra
// course to carry on with, one quiet line. On its own, so Home shows it without the rest of One path (the app prefetch
// budget, 2026-12-11).
import { localized, t } from '../i18n.js';
import { courseSummary, courseVisible } from '../courses.js';
import { learning, loadPlusCourses } from '../stores/learning.js';
import { account } from '../stores/account.js';

/** "Also started: Vibrato, lesson 3 of 8": a started extra course, one quiet line (Hillel, 2026-12-10: for everyone). */
export const AlsoStarted = {
    props: { carry: { type: Object, required: true } },
    emits: ['open'],
    template: `<p class="text-sm text-muted" data-also-started>{{ parts[0] }}<a :href="'/learn/c/' + carry.id" class="link font-semibold" translate="no" @click.prevent="$emit('open')">{{ carry.title }}</a>{{ parts[1] ?? '' }}</p>`,
    computed: {
        // The title is a link inside the sentence, wherever the language puts it.
        parts: (vm) => t('onePath.alsoStarted', { title: '\u0000', line: vm.carry.line }).split('\u0000'),
    },
};

/** A started extra course to carry on with (not finished), as `{ id, title, line }`, or null. */
export async function startedCourse() {
    await loadPlusCourses().catch((error) => console.warn('Courses not loaded', error));
    for (const entry of learning.catalogue ?? []) {
        const course = learning.courses[entry.id];
        if (!course || !courseVisible(entry, account.me, account.config, account.loaded)) continue;
        const s = courseSummary(course, learning.progress);
        if (s.started && s.done < s.total) return { id: entry.id, title: localized(course.title), line: t('onePath.carryLine', { place: s.done + 1, total: s.total }) };
    }
    return null;
}

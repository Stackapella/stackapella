// A way back for everyone (docs/coming-back-plan.md, Now 1): at lesson 1's end, under the result, "Tomorrow: your note in
// the chord again. About a minute." and "Add tomorrow to my calendar"; on the wall, the same link beside Send myself the
// link, on phones too and no longer under Not now. The link opens Morning or Evening (the wall's existing choices), and
// the entry is made on the device (js/next-up.js addTomorrowFrom), nothing going through us. Counted cal_tomorrow_shown and
// cal_tomorrow_tap by place (l1, wall), and cal_at by the time chosen. Quiet links in both skins, never a button of its
// own: the end card's Next lesson and the wall's account stay the one primary.

import { addTomorrowFrom } from '../next-up.js';
import { count } from '../usage.js';

export const TomorrowCalendar = {
    props: {
        lessonId: { type: String, required: true }, // the lesson the entry opens (tomorrow's)
        place: { type: String, required: true, validator: (v) => ['l1', 'wall'].includes(v) },
        line: Boolean, // lesson 1's end: what tomorrow holds, above the link
        free: { type: Boolean, default: true }, // the free course's entry title; another course's keeps its lesson's
        center: Boolean, // centred on a phone, at the start from md (lesson 1's end, under its centred result)
        card: Boolean, // the lesson page's wall, inside its quiet way out: a card naming the reminder and what it adds
    },
    data: () => ({ choosing: false, added: false }),
    template: `
        <div v-if="card" class="card flex min-h-11 flex-col items-start justify-center gap-1 p-4 text-left" data-tomorrow :data-place="place">
            <span v-if="added" class="text-sm text-muted" role="status" data-tomorrow-added>{{ t('courses.wall.tomorrowAdded') }}</span>
            <button v-else-if="!choosing" type="button" class="flex w-full flex-col items-start gap-1 text-left" data-calendar @click="choosing = true"><span class="font-semibold text-cream">{{ t('courses.wall.remind') }}</span><span class="text-sm text-muted">{{ t('courses.wall.remindDetail') }}</span></button>
            <template v-else>
                <span class="font-semibold text-cream">{{ t('courses.wall.remindWhen') }}</span>
                <span class="flex flex-wrap gap-x-4 text-sm">
                    <button type="button" class="link inline-flex min-h-11 items-center" data-calendar-at="morning" @click="add('morning')">{{ t('courses.wall.morning') }}</button>
                    <button type="button" class="link inline-flex min-h-11 items-center" data-calendar-at="evening" @click="add('evening')">{{ t('courses.wall.evening') }}</button>
                </span>
            </template>
        </div>
        <div v-else class="space-y-1 text-sm" data-tomorrow :data-place="place">
            <p v-if="line" class="text-muted" data-tomorrow-line>{{ t('courses.wall.tomorrowLine') }}</p>
            <p class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="center ? 'justify-center md:justify-start' : ''">
                <slot />
                <span v-if="added" class="inline-flex min-h-11 items-center text-muted" role="status" data-tomorrow-added>{{ t('courses.wall.tomorrowAdded') }}</span>
                <button v-else-if="!choosing" type="button" class="link inline-flex min-h-11 items-center" data-calendar @click="choosing = true">{{ t('courses.wall.calendar') }}</button>
                <template v-else>
                    <span class="text-muted">{{ t('courses.wall.calendar') }}:</span>
                    <button type="button" class="link inline-flex min-h-11 items-center" data-calendar-at="morning" @click="add('morning')">{{ t('courses.wall.morning') }}</button>
                    <button type="button" class="link inline-flex min-h-11 items-center" data-calendar-at="evening" @click="add('evening')">{{ t('courses.wall.evening') }}</button>
                </template>
            </p>
        </div>`,
    mounted() {
        count(`cal_tomorrow_shown:${this.place}`);
    },
    methods: {
        add(when) {
            addTomorrowFrom(this.place, this.lessonId, when, this.free);
            this.added = true;
        },
    },
};

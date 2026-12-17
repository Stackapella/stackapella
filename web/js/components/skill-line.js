// One measured skill and one next exercise (the consultant's UX review, item 6): progress said as something measured
// across the singer's recent takes ("On pitch 72% across your last 5 takes."), with the one
// exercise that works on what they show most ("Next: Reaching the high notes, in today's workout"). The same words in both skins:
// no stars, XP or streaks (docs/skins-plan.md). Nothing until there are two scored takes to read.

import { formatNumber, t, tk } from '../i18n.js';
import { navigate } from '../router.js';
import { learning } from '../stores/learning.js';
import { weakSpot } from '../workout.js';
import { inFirstWeek } from './voice-care.js';
import { compare, dayOne } from '../chord-again.js';
import { count } from '../usage.js';
import { local } from '../storage.js';
import { Eyebrow } from './lesson-ui.js';

const RECENT = 5;
const WHAT = {
    flatHigh: tk('home.workout.insight.flatHigh'), sharpHigh: tk('home.workout.insight.sharpHigh'), flatOverall: tk('home.workout.insight.flatOverall'), sharpOverall: tk('home.workout.insight.sharpOverall'),
    scoops: tk('home.workout.insight.scoops'), late: tk('home.workout.insight.late'), early: tk('home.workout.insight.early'), wavering: tk('home.workout.insight.wavering'),
};
const STEADY = tk('home.workout.focusWhat');

/** The recent takes' measure: `{ percent, count, insight }`, or null under two scored takes. Pure, for its test. */
export function measuredSkill(recent = []) {
    const takes = recent.filter((take) => typeof take?.percent === 'number').slice(0, RECENT);
    if (takes.length < 2) return null;
    const percent = Math.round(takes.reduce((sum, take) => sum + take.percent, 0) / takes.length);
    return { percent, count: takes.length, insight: weakSpot(takes) };
}

/**
 * The first week's measure (docs/first-week-plan.md, change 3): your note in a chord, the newest result after day one
 * against day one, `{ seconds, first, up }`, or null (outside week one, or nothing to compare yet). Pure.
 */
export function chordChange(list = [], firstWeek = true) {
    if (!firstWeek) return null;
    const first = dayOne(list);
    const latest = [...list].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    if (!first || !latest || latest.date === first.date) return null;
    return { seconds: latest.inTuneSeconds, first: first.inTuneSeconds, up: compare(latest, first) === 'up' };
}

const SHOWN = 'stackapella.skillUpShown'; // the day skill_up_shown was last counted

export const SkillLine = {
    components: { Eyebrow },
    computed: {
        skill: () => measuredSkill(learning.progress?.recent ?? []),
        chord: () => chordChange(learning.progress?.chordAgain ?? [], inFirstWeek()),
        next() {
            const insight = this.skill?.insight;
            return t(insight && WHAT[insight] ? WHAT[insight] : STEADY);
        },
    },
    methods: {
        open: () => navigate('/workout'),
    },
    watch: {
        // The change said (once a day, a daily total): skill_up_shown.
        chord: {
            immediate: true,
            handler(change) {
                const today = new Date().toDateString();
                if (!change?.up || local.get(SHOWN) === today) return;
                local.set(SHOWN, today);
                count('skill_up_shown');
            },
        },
    },
    template: `
        <section v-if="skill || chord" class="space-y-2 rounded-2xl border border-line p-4 text-start" aria-labelledby="skill-line-title" data-skill-line :data-insight="skill?.insight || null">
            <Eyebrow id="skill-line-title" tag="h3" tone="muted">{{ t('skillLine.title') }}</Eyebrow>
            <!-- Week one: the change in harmony terms, against day one (never worse); after it, on pitch across recent takes. -->
            <p v-if="chord" class="text-cream" data-skill-measure data-skill-chord>{{ chord.up ? t('skillLine.chordUp', { seconds: formatNumber(chord.seconds), first: formatNumber(chord.first) }) : t('skillLine.chordNow', { seconds: formatNumber(chord.seconds) }) }}</p>
            <p v-else class="text-cream" data-skill-measure>{{ t('skillLine.onPitch', { percent: formatNumber(skill.percent), count: skill.count }) }}</p>
            <p class="flex flex-wrap items-center gap-x-3 text-sm text-muted">{{ t('skillLine.next', { what: next }) }} <button type="button" class="link tap-44 font-semibold" data-skill-next @click="open">{{ t('skillLine.go') }}</button></p>
        </section>`,
    setup: () => ({ formatNumber }),
};

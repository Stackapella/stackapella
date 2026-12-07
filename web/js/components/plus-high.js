// Plus's pushed offers (docs/plus-sales-plan.md, section 6): the offers we push, unlike a tap on something locked, share
// one ask, `plus_high`, within asks.js's caps (one ask a day across every kind; a Not now puts them all away for 14
// days; three end them). Each shows once on a device, never on the day the device arrived, never to a guest, Plus or a
// self-hosted install. Counted as the Plus sheet by surface (plus_sheet_shown:<surface>, plus_sheet_tap:<surface>).
//   - choir_first: after the first AI choir song played to its end, on the next visit, on Home or a choir song's page,
//     never on a visit where the choir ask showed (the coordinator, 2026-11-28). On Home it goes before every other ask of
//     that day (Hillel, 2026-12-07): it used to wait for the account, and any ask due by then had the day.
//   - course_end: at a song course's last lesson's end, as that end's one secondary, in Share's place that day.

import { t, tk } from '../i18n.js';
import { navigate } from '../router.js';
import { askDue, askNotNow, askSeen, holdDay } from '../asks.js';
import { arrivedToday } from '../funnel.js';
import { local, session } from '../storage.js';
import { account, selfHosted } from '../stores/account.js';
import { isPlus, tracksSold } from '../stores/plan.js';
import { count } from '../usage.js';
import { keepNext } from './plus-moment.js';

const SHOWN = 'stackapella.plusHigh'; // { <surface>: when it showed }, on this device
const HEARD = 'stackapella.choirFirstHeard'; // the first AI choir song played to its end here: '1'
const HEARD_HERE = 'stackapella.choirHeardThisVisit'; // this visit (tab) heard it: '1'
const ASK_UP = 'stackapella.choirAskThisVisit'; // this visit showed the choir ask: '1'

function shown() {
    try {
        return JSON.parse(local.get(SHOWN) ?? '{}') ?? {};
    } catch {
        return {};
    }
}

/**
 * Whether the pushed offer `surface` may show now: once a device, within the ask caps, for a signed-in free account.
 * `maybe`: before the account has loaded, as if there may be one.
 */
export function plusHighDue(surface, { maybe = false } = {}) {
    if ((!account.me && (!maybe || account.loaded)) || isPlus() || selfHosted() || arrivedToday()) return false;
    return !shown()[surface] && askDue('plus_high');
}

/** It's on screen: the day's ask taken, and never again on this device. */
export function plusHighShown(surface) {
    askSeen('plus_high');
    local.set(SHOWN, JSON.stringify({ ...shown(), [surface]: Date.now() }));
    count('plus_sheet_shown');
    count(`plus_sheet_shown:${surface}`);
}

/** The first AI choir song played to its end on this device (Hear yourself as a choir's Listen). */
export function choirHeard() {
    local.set(HEARD, '1');
    session.set(HEARD_HERE, '1');
}

/** The choir ask showed on this visit: choir_first waits for another. */
export function choirAskShown() {
    session.set(ASK_UP, '1');
}

/** choir_first is due: the first choir song heard on an earlier visit, and no choir ask on this one. */
export function choirFirstDue({ maybe = false } = {}) {
    return local.get(HEARD) === '1' && session.get(HEARD_HERE) !== '1' && session.get(ASK_UP) !== '1' && plusHighDue('choir_first', { maybe });
}

/**
 * choir_first on Home, first of the day's asks: the day kept for it as Home opens, then, once `ready` (the account) is in,
 * taken if it's due or given back. Resolves with whether to show it.
 */
export async function choirFirstOnHome(ready) {
    const release = choirFirstDue({ maybe: true }) ? holdDay('plus_high') : () => {};
    try {
        await ready;
    } catch (error) {
        console.info('No account read for the Plus offer', error?.message ?? error);
        return false;
    } finally {
        release();
    }
    const due = choirFirstDue();
    if (due) askSeen('plus_high'); // at once, before anything else can take the day
    return due;
}

const WORDS = {
    choir_first: { title: tk('plus.high.choirFirst.title'), text: tk('plus.high.choirFirst.text') },
    course_end: { title: tk('plus.high.courseEnd.titlePlus'), text: tk('plus.high.courseEnd.text'), tracksTitle: tk('plus.high.courseEnd.title'), tracks: tk('plus.high.courseEnd.tracks') },
};

/**
 * A pushed offer in place: a quiet card with its words, Get Plus and Not now (never a pop-up over what they came for).
 * `surface`: choir_first or course_end; `song`: the song's name, for course_end; `next`: where Plus comes back to.
 */
export const PlusHighCard = {
    props: { surface: { type: String, required: true }, song: { type: String, default: '' }, next: { type: String, default: '' } },
    emits: ['close'],
    template: `
        <section class="card space-y-3 p-5" :aria-labelledby="'plus-high-' + surface" data-plus-high :data-moment="surface">
            <h2 :id="'plus-high-' + surface" class="text-lg font-semibold text-cream">{{ t(surface === 'course_end' && tracks ? words.tracksTitle : words.title) }}</h2>
            <p class="text-cream/85">{{ text }}</p>
            <div class="flex flex-wrap gap-3">
                <button type="button" class="btn-secondary" data-plus-go @click="go">{{ t('plus.subscribe') }}</button>
                <button type="button" class="tap-44 btn-ghost btn-sm" data-plus-high-not-now @click="notNow">{{ t('common.notNow') }}</button>
            </div>
        </section>`,
    computed: {
        words() {
            return WORDS[this.surface];
        },
        tracks: () => tracksSold(),
        text() {
            if (this.surface === 'course_end') return t(this.tracks ? this.words.tracks : this.words.text, { song: this.song });
            return t(this.words.text);
        },
    },
    created() {
        plusHighShown(this.surface);
    },
    methods: {
        go() {
            count('plus_sheet_tap');
            count(`plus_sheet_tap:${this.surface}`);
            if (this.next) keepNext(this.next, this.surface);
            navigate('/plus?from=' + encodeURIComponent(this.surface));
        },
        notNow() {
            askNotNow('plus_high');
            this.$emit('close');
        },
    },
};

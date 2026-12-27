// The part page's Plus line (docs/plus-sales-plan.md, section 3, moment `part_page`; behind tracks_plus, which the page
// says by rendering the line at all): once the whole part has played through, one quiet line takes the place of the offer
// under Take your part with you (the one action, to the app's practice track export for that part), with Not now.
// The app's one-ask rules hold (js/ask-ledger.js, the ask `plus_high`): one ask a day, a Not now puts every ask away,
// three end them. Never on the device's first day here: that day is kept on this device and never sent. Counted
// anonymously as pp_plus_shown, pp_plus_tap and ask_plus_high_not. Beside it, Take your part with you (watchTake), the button always there while
// tracks_plus is on. Tested in tests/flows/part_plus.py.

import { whenHuman } from '../automated.js';

// Few requests (the part page's speed budget, site_integration): the page loads this only while tracks_plus is on, the
// ask ledger (js/ask-ledger.js) only once the part has played through, and the counts go as the page's own do.
const ledger = () => import('../ask-ledger.js');

/** An anonymous count, as the page's part_play goes (counts.create, for a person only). */
function countAnon(kind) {
    whenHuman(() => navigator.sendBeacon?.('/api/counts', new Blob([JSON.stringify({ events: [{ kind }], signedIn: false })], { type: 'application/json' })));
}

export const ASK = 'plus_high';
const FIRST_DAY = 'stk-first-day'; // the first day this device opened a part page (YYYY-MM-DD, local)
const THROUGH = 0.8; // "played through": heard at least this share of the part, in one or more plays

const today = (now = Date.now()) => new Date(now - new Date(now).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Whether this device first came on an earlier day; today is kept as its first day the first time. */
export function cameBefore(now = Date.now()) {
    try {
        const first = localStorage.getItem(FIRST_DAY);
        if (!first) localStorage.setItem(FIRST_DAY, today(now));
        return !!first && first < today(now);
    } catch (error) {
        console.info('This device\'s first day here could not be read', error?.name); // i18n-ignore: no storage, so no line
        return false;
    }
}

/**
 * Watches `lane` (the part player's) and shows `line` once the part has played through, when the ask may show.
 * `before`: whether this device came on an earlier day, read as the page opened. `settled(shown)` hears of every end, once
 * the line is up or isn't going to be (the page's way into Fly the Song goes after it, never over it: part-fly.js).
 */
export function watchPartPlus(lane, line, { before = cameBefore(), settled = () => {} } = {}) {
    if (!lane?.on || !line) return;
    let heard = 0;
    let last = null;
    let shown = false;
    lane.on('time', ({ seconds, duration, ends = duration }) => {
        // Only time heard moving forward counts (a seek or a restart adds nothing).
        if (last !== null && seconds > last && seconds - last < 1) heard += seconds - last;
        last = seconds;
        line.dataset.duration = String(ends ?? 0);
    });
    lane.on('state', ({ playing }) => {
        if (!playing) last = null;
    });
    lane.on('ended', () => {
        last = null;
        ask().catch((error) => console.warn('The Plus line could not be offered', error)).then(() => settled(!line.hidden)); // i18n-ignore
    });
    async function ask() {
        const duration = Number(line.dataset.duration) || 0;
        if (shown || !before || !duration || heard < duration * THROUGH) return;
        shown = true; // one look a page, whatever the ledger says
        const { askAllowed, askSeen, readLedger } = await ledger();
        if (!askAllowed(ASK, readLedger())) return;
        offer(line, false);
        askSeen(ASK);
        countAnon('pp_plus_shown');
    }
    // The button is the one action: a tap while the line shows is the line's.
    line.closest('[data-pp-take]')?.querySelector('[data-pp-take-go]')?.addEventListener('click', () => {
        if (!line.hidden) countAnon('pp_plus_tap');
    });
    line.querySelector('[data-pp-plus-not]')?.addEventListener('click', async () => {
        (await ledger()).askNotNow(ASK);
        countAnon('ask_plus_high_not');
        offer(line, true);
    });
}

/** The line in the offer's place (`back`: false), or the offer back (true): never both under the button. */
function offer(line, back) {
    line.hidden = back;
    const said = line.closest('[data-pp-take]')?.querySelector('[data-pp-take-offer]');
    if (said) said.hidden = !back;
}

/**
 * Take your part with you (tracks_plus on): the button under the player and its offer, always there while the switch is
 * on. Counted as shown once a person is on the page (pp_take_shown) and when tapped (pp_take_tap).
 */
export function watchTake(box) {
    if (!box) return;
    countAnon('pp_take_shown');
    box.querySelector('[data-pp-take-go]')?.addEventListener('click', () => countAnon('pp_take_tap'));
}

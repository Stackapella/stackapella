// Where a guest's take is (docs/guest-storage-plan.md): the line under Just recorded, once with the account and then without;
// the browser asked again to keep what's here once the app is installed, never in Firefox; and browsers by their own names.
import { createApp, h, nextTick, reactive } from 'vue';
import { JustRecorded } from '/js/components/sing/recorded.js';
import { otherThanSafari } from '/js/components/install.js';
import { askToKeep } from '/js/install-prompt.js';
import { local } from '/js/storage.js';
import { formatNumber, t } from '/js/i18n.js';
import { paint, paintInk, paintText } from '/js/colors.js';
import { assert, test } from './harness.js';

const SAID = 'stackapella.saidAccountKeeps';
const words = (key) => t(key).replaceAll('**', '');

/** Just recorded with these `props`, on a device that has said nothing yet: `body({ props, line, account })`. */
async function review(props, body) {
    const had = local.get(SAID);
    local.remove(SAID);
    const signUps = [];
    const shown = reactive({ partName: 'Alto', outcome: { part: { id: 'p1', takeId: 't1', offsetSeconds: 0 }, first: true }, guest: true, ...props });
    const box = document.body.appendChild(document.createElement('div'));
    const app = createApp({ render: () => h(JustRecorded, { ...shown, onSignUp: () => signUps.push(1) }) });
    Object.assign(app.config.globalProperties, { t, formatNumber, paint, paintInk, paintText }); // as main.js gives them
    app.mount(box);
    try {
        await body({ props: shown, signUps, line: () => box.querySelector('[data-review-saved]').textContent.trim(), account: () => box.querySelector('[data-review-account]') });
    } finally {
        app.unmount();
        box.remove();
        if (had === null) local.remove(SAID);
        else local.set(SAID, had);
    }
}

test('guest line: a guest\'s first take says where it is and that an account keeps a copy, the next ones only where', () => review({}, async ({ props, line, account, signUps }) => {
    assert(line() === words('sing.review.savedHereFirst'), line());
    account().click();
    assert(signUps.length === 1, 'the words "free account" open the sign-up');
    await nextTick();
    assert(line() === words('sing.review.savedHereFirst'), 'and it stays while the page does');
    props.outcome = { part: { id: 'p1', takeId: 't2', offsetSeconds: 0 }, first: false };
    await nextTick();
    assert(line() === t('sing.review.savedHere') && !account(), line());
}));

test('guest line: a take that isn\'t saved says that alone, and the line comes with the save', () => review({ outcome: { part: { id: 'p1', takeId: 't1', unsaved: true, offsetSeconds: 0 }, first: true } }, async ({ props, line, account }) => {
    assert(line() === t('studio.unsaved.row') && !account() && !local.get(SAID), line());
    props.outcome.part.unsaved = false;
    await nextTick();
    assert(line() === words('sing.review.savedHereFirst'), line());
}));

test('guest line: after a song\'s first line it\'s only where the take is, and isn\'t used up; someone signed in reads what they always did', async () => {
    await review({ taste: true }, async ({ line, account }) => assert(line() === t('sing.review.savedHere') && !account() && !local.get(SAID), line()));
    await review({ guest: false }, async ({ line, account }) => assert(line() === t('sing.review.saved') && !account() && !local.get(SAID), line()));
});

test('install: the browser is asked again to keep what\'s here once there are songs, never in Firefox nor when it does already', async () => {
    let asked = 0;
    const storage = { persist: true, persisted: async () => false };
    const base = { agent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36', storage, songs: async () => ['p1'], ask: async () => ++asked > 0 };
    assert((await askToKeep(base)) === true && asked === 1, 'asked');
    for (const no of [{ agent: 'Mozilla/5.0 (Macintosh; rv:145.0) Gecko/20100101 Firefox/145.0' }, { songs: async () => [] }, { storage: { persist: true, persisted: async () => true } }, { storage: undefined, agent: 'x Firefox/1' }]) {
        assert((await askToKeep({ ...base, ...no })) === null && asked === 1, JSON.stringify(no));
    }
    assert((await askToKeep({ ...base, songs: async () => { throw new Error('No storage'); } })) === null, 'and a failure is nothing to anyone');
});

test('install: Chrome, Firefox and an app\'s own browser on an iPhone aren\'t called Safari', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    for (const other of ['CriOS/142.0 Mobile/15E148 Safari/604.1', 'FxiOS/145.0 Mobile/15E148 Safari/605.1.15', 'Mobile/15E148 Instagram 350.0.0']) assert(otherThanSafari(`${iphone} ${other}`, 5), other);
    assert(!otherThanSafari(`${iphone} Version/18.6 Mobile/15E148 Safari/604.1`, 5), 'an iPhone\'s Safari');
    assert(!otherThanSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15'), 'a Mac\'s');
});

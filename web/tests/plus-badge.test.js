// The Plus badge and early access (docs/plus-value-plan.md, feature 11): who is offered Show my Plus badge, and when
// Settings offers Try new features early (never while there's nothing to try, but always to turn it off).
import { api } from '/js/api.js';
import { account } from '/js/stores/account.js';
import { badgeOffered, setBadge } from '/js/stores/plan.js';
import { EARLY_FEATURES, earlyFeatures, earlyOffered } from '/js/components/early-access.js';
import { assert, test } from './harness.js';

/** Runs `check` as `me`, with auth.config's early access as `names`, then puts everything back. */
async function as(me, names, check) {
    const before = { me: account.me, config: account.config };
    try {
        account.me = me;
        account.config = { ...(before.config ?? {}), selfHosted: false, earlyAccess: names };
        await check();
    } finally {
        account.me = before.me;
        account.config = before.config;
    }
}

const PLUS = { plan: 'plus', isAdult: true, hideProfile: false, showPlusBadge: true, earlyAccess: false };

test('the Plus badge is offered on Plus, 18 and over, while their name shows', async () => {
    const offered = (me) => as(me, [], () => (offered.is = badgeOffered())).then(() => offered.is);
    assert((await offered({ ...PLUS })) === true, 'Plus');
    assert((await offered({ ...PLUS, plan: 'free' })) === false, 'the free plan');
    assert((await offered({ ...PLUS, isAdult: false })) === false, 'under 18, or never said');
    assert((await offered({ ...PLUS, hideProfile: true })) === false, 'Anonymous has no badge');
    assert((await offered(null)) === false, 'a guest');
});

test('the Plus badge is put back when it is not saved', () => as({ ...PLUS }, [], async () => {
    const update = api.account.update;
    try {
        let seen = null;
        api.account.update = async () => {
            seen = account.me.showPlusBadge;
            throw new Error('offline');
        };
        const failed = await setBadge(false).then(() => false, () => true);
        assert(seen === false, 'shown at once');
        assert(failed && account.me.showPlusBadge === true, 'then put back');
    } finally {
        api.account.update = update;
    }
}));

test('early access is offered only while there is something to try, or to turn it off', async () => {
    await as({ ...PLUS }, [], () => assert(!earlyOffered(), 'nothing to try'));
    await as({ ...PLUS, earlyAccess: true }, [], () => assert(earlyOffered(), 'on: the way to turn it off'));
    await as({ ...PLUS }, ['new_thing'], () => assert(!earlyOffered() && earlyFeatures().length === 0, "a feature this app doesn't know is never offered"));
    EARLY_FEATURES.new_thing = 'earlyAccess.title';
    try {
        await as({ ...PLUS }, ['new_thing', 'later'], () => assert(earlyOffered() && earlyFeatures().join() === 'new_thing', 'one to try'));
        await as({ ...PLUS, plan: 'free' }, ['new_thing'], () => assert(earlyOffered(), 'a free singer may ask for it (the Plus sheet)'));
        await as(null, ['new_thing'], () => assert(!earlyOffered(), 'never a guest'));
    } finally {
        delete EARLY_FEATURES.new_thing;
    }
});

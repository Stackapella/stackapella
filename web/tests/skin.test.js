// One look since 2026-12-24 (js/theme-boot.js; docs/one-look-plan.md): <html data-skin> is "serious" whatever a device kept, with the
// person's own light or dark and color. And its one switch, Stars and badges (js/stores/appearance.js): on, but for a device where
// game mode was turned off by hand, and a choice always wins over a guess.
import { assert, test } from './harness.js';

const html = document.documentElement;
const KEYS = ['stackapella.appearance', 'stackapella.rewards', 'stackapella.appearanceSynced', 'stackapella.appearanceUnsent', 'stackapella.newHere', 'stackapella.arcadeRetired'];

async function boot() {
    if (window.stackapellaTheme?.choose) return window.stackapellaTheme;
    await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/js/theme-boot.js';
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
    });
    return window.stackapellaTheme;
}

/** A device that kept only this, put back as it was after. */
async function device(kept, body) {
    const theme = await boot();
    const was = KEYS.map((key) => [key, localStorage.getItem(key)]);
    const put = (key, value) => (value == null ? localStorage.removeItem(key) : localStorage.setItem(key, value));
    try {
        for (const key of KEYS) put(key, kept[key] ? JSON.stringify(kept[key]) : null);
        document.cookie = kept.cookie ? `sa_theme=${encodeURIComponent(JSON.stringify(kept.cookie))}; path=/` : 'sa_theme=; path=/; max-age=0';
        theme.apply();
        await body(theme);
    } finally {
        for (const [key, value] of was) put(key, value);
        document.cookie = 'sa_theme=; path=/; max-age=0';
        theme.apply();
    }
}
let copies = 0;
/** The appearance store as a page opening on this device reads it: its own copy of the module. */
const opened = () => import(`/js/stores/appearance.js?one-look-${++copies}`);

test('one look: whatever was stored, calm, in its own light or dark and color, and what was stored is kept', async () => {
    const look = () => `${html.dataset.skin} ${html.dataset.theme}`;
    await device({ 'stackapella.appearance': { skin: 'game', mode: 'light', gameMode: 'dark', colour: 'midnight', at: 5 } }, (theme) => {
        assert(look() === 'serious midnight-light', `game mode on the device: ${look()}`);
        theme.choose({ mode: 'dark' });
        assert(look() === 'serious midnight-dark' && theme.chosen().skin === 'game', `its light or dark still changes: ${look()} ${JSON.stringify(theme.chosen())}`);
    });
    await device({ cookie: { skin: 'game', gameMode: 'dark', mode: 'light', at: 9 } }, () => assert(look() === 'serious warm-light', `game mode in the site's cookie: ${look()}`));
    const auto = matchMedia('(prefers-color-scheme: dark)').matches ? 'graphite-dark' : 'warm-light';
    await device({ 'stackapella.appearance': { skin: 'game', gameMode: 'dark', at: 5 } }, () => assert(look() === `serious ${auto}`, `never a light or dark in calm: the device's (${auto}), got ${look()}`));
    await device({}, () => assert(look() === `serious ${auto}`, `nothing stored: ${look()}`));
    await device({ 'stackapella.appearance': { skin: 'nonsense', mode: 'light' } }, () => assert(look() === 'serious warm-light', look()));
});

test('theme: of two sa_theme cookies, the newest choice wins, not the first listed', async () => {
    await device({}, (theme) => {
        try {
            // Two cookies of one name: a path-scoped one stands in for the older host-only one (both readable here).
            document.cookie = 'sa_theme=' + encodeURIComponent(JSON.stringify({ mode: 'light', at: 100 })) + '; path=/tests';
            document.cookie = 'sa_theme=' + encodeURIComponent(JSON.stringify({ mode: 'dark', at: 900 })) + '; path=/';
            assert(document.cookie.split('; ').filter((c) => c.startsWith('sa_theme=')).length === 2, 'both cookies there');
            assert(theme.chosen().mode === 'dark', `the newest: ${JSON.stringify(theme.chosen())}`);
            document.cookie = 'sa_theme=' + encodeURIComponent(JSON.stringify({ mode: 'light', at: 2000 })) + '; path=/tests';
            assert(theme.chosen().mode === 'light', 'the newer one, whichever is listed first');
        } finally {
            document.cookie = 'sa_theme=; path=/tests; max-age=0';
        }
    });
});

test('appearance: signed in, a choice made since the device and the account last agreed wins; else the account', async () => {
    const { accountOrDevice } = await import('/js/stores/appearance.js');
    const light = { mode: 'light' };
    const dark = { mode: 'dark' };
    assert(accountOrDevice({ ...dark, at: 500 }, dark, 100) === 'same', 'the same look: nothing to do');
    assert(accountOrDevice({ ...dark, skin: 'game', at: 500 }, { ...dark, skin: 'serious' }, 100) === 'same', 'an old skin is no difference');
    assert(accountOrDevice({ ...light, at: 500 }, dark, 100) === 'device', 'changed on the site after they agreed: the device wins');
    assert(accountOrDevice({ ...light, at: 50 }, dark, 100) === 'account', 'the account changed since (on another device): the account wins');
    assert(accountOrDevice({ ...light, at: 500 }, dark, null) === 'account', 'never agreed: the account, as a new device');
    assert(accountOrDevice({ ...light, at: 500 }, { mode: 'system' }, null) === 'device', 'but an account that says nothing gives way to a choice');
});

test('stars and badges: on for everyone, off only where game mode was turned off by hand; a choice always wins over a guess', async () => {
    const { rewardsFrom, rewardsGuess } = await import('/js/stores/appearance.js');
    assert(rewardsGuess({}) && rewardsGuess(null) && rewardsGuess({ mode: 'dark' }) && rewardsGuess({ skin: 'game' }), 'on');
    assert(!rewardsGuess({ skin: 'serious' }), 'off where it was turned off');
    // (kept here, the guess, the account's)
    assert(rewardsFrom(null, true, null) === 'same', 'on by default tells the account nothing');
    assert(rewardsFrom(null, false, null) === 'device', 'a device that said no tells an account with no answer');
    assert(rewardsFrom(null, false, true) === 'account' && rewardsFrom(null, true, false) === 'account', 'and never one that has an answer');
    assert(rewardsFrom({ on: false, sent: false }, true, true) === 'device', 'a tap not sent yet goes');
    assert(rewardsFrom({ on: true, sent: true }, true, false) === 'account', 'changed on another device since');
    assert(rewardsFrom({ on: false, sent: true }, true, null) === 'same', 'an answer that went to one account never goes to another');
});

test('stars and badges: what a device opens with, and what turning them on or off keeps', async () => {
    await device({}, async () => assert((await opened()).rewards(), 'a new device: on'));
    await device({ 'stackapella.appearance': { skin: 'game', mode: 'dark', at: 1 } }, async () => {
        const a = await opened();
        assert(a.rewards() && a.hadArcade() && !a.game(), 'game mode before: on, and no arcade');
    });
    await device({ 'stackapella.appearance': { skin: 'serious', at: 1 } }, async () => {
        const a = await opened();
        assert(!a.rewards() && !a.rewardsChosen() && !a.hadArcade(), 'turned off before: off, as a guess');
        await a.setRewards(true);
        assert(a.rewards() && a.rewardsChosen(), 'turned on');
        assert((await opened()).rewards(), 'and still on at the next visit, whatever the old skin says');
    });
});

test('stars and badges: a device in game mode whose account says "serious" keeps them on until someone chooses', async () => {
    // The account's old skin was a guess's guess: only its own answer (appearance.rewards) can turn them off here.
    await device({ 'stackapella.appearance': { skin: 'game', mode: 'dark', at: 1 } }, async () => {
        const a = await opened();
        a.adoptAccountAppearance({ mode: 'dark', skin: 'serious', rewards: null });
        assert(a.rewards() && !a.rewardsChosen(), 'an account with only the old skin: still on, nothing chosen');
        a.adoptAccountAppearance({ mode: 'dark', skin: 'serious', rewards: false });
        assert(!a.rewards() && a.rewardsChosen(), 'its own no: off');
    });
    // The other way round: a site that adopted the account's "serious" into this device's choice reads as a no, and one tap undoes it.
    await device({ 'stackapella.appearance': { skin: 'serious', mode: 'dark', at: 1 } }, async () => {
        const a = await opened();
        a.adoptAccountAppearance({ mode: 'dark', skin: 'game', rewards: true });
        assert(a.rewards(), 'the account said yes: on, over the device\'s guess');
    });
});

test('new here: owed once to someone who had stars, never to a newcomer, to game mode, or once chosen', async () => {
    const fresh = () => import(`/js/new-here.js?one-look-${++copies}`);
    const had = { lessons: { a: { stars: 3 }, b: { stars: 2 } }, courses: { ear: { lessons: { c: { stars: 1 } } } }, badges: { firstNote: 1 } };
    await device({}, async () => {
        const n = await fresh();
        assert(JSON.stringify(n.earned(had)) === '{"stars":6,"badges":1}', JSON.stringify(n.earned(had)));
        n.readStars({ lessons: {} });
        n.readStars(had);
        assert(!n.newHereDue(), 'a newcomer, whose first stars come later: nothing owed');
    });
    await device({}, async () => {
        const n = await fresh();
        n.readStars(had);
        assert(n.newHereDue(), 'had stars, never shown them: owed');
        n.newHereSaid();
        n.readStars(had);
        assert(!n.newHereDue(), 'once');
    });
});

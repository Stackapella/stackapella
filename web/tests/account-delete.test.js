// Before an account is deleted, what isn't on this device is brought down or named (js/views/settings.js, js/stores/cloud.js bringAllHere): however the line
// behaves meanwhile, the account is never deleted in the same press as a check that failed, and always in the next one.
import * as db from '/js/db.js';
import { useTransport } from '/js/api.js';
import { mockFetch } from '/js/api-mock.js';
import { QUIET } from '/js/silence.js';
import { account } from '/js/stores/account.js';
import { SettingsView } from '/js/views/settings.js';
import { assert, test } from './harness.js';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const FAR = {
    projects: [{ id: 'far', title: 'Far away', version: 1, binnedAt: null }],
    parts: [{ id: 'far-1', projectId: 'far', name: 'Alto', version: 1, currentTakeId: 'far-take', settings: {} }],
    takes: [{ id: 'far-take', partId: 'far-1', status: 'ready', url: 'data:audio/flac,', sampleRate: 48000 }],
};

/** The dialog, open, for an account that has `songs`. `pull(n)`: what the nth look gets instead, if anything. `press` is Delete my account. */
async function dialog(songs, pull, body) {
    const { me } = account;
    const { question } = QUIET;
    const sent = [];
    let looks = 0;
    useTransport(async (url, init) => {
        if (init?.operation === 'account.delete') {
            sent.push('delete');
            return json(500, { code: 'server_error' }); // it got through, which is all that's asked here
        }
        if (init?.operation === 'projects.shared') return json(200, { data: [], meta: { nextCursor: null } });
        if (init?.operation === 'sync.pull') return (await pull(++looks)) ?? json(200, { data: songs, meta: { more: false, cursor: 'c1' } });
        return json(404, { code: 'not_found' });
    });
    db.useDatabase('stackapella-test-account-delete');
    for (const store of ['projects', 'parts', 'audio', 'outbox', 'meta']) for (const key of await db.keys(store)) await db.remove(store, key);
    account.me = { id: 'ann-delete', name: 'Ann' };
    await db.put('meta', 'ann-delete', 'owner');
    const view = { ...SettingsView.methods, busy: null, left: null, bringing: null, deleting: false, confirmDelete: true, deletePassword: '', errors: {}, notice: {}, refusals: {} };
    try {
        await body({ view, sent, press: () => view.deleteAccount() });
    } finally {
        QUIET.question = question;
        account.me = me;
        await new Promise((resolve) => setTimeout(resolve, 200)); // what the app asks by itself as they go is answered here
        useTransport(mockFetch); // as the other tests have it
        db.useDatabase('stackapella');
    }
}
const names = (view) => view.left?.songs.map(({ title }) => title).join();
const lost = () => Promise.reject(new TypeError('Failed to fetch'));

test('deleting an account: with all of it on this device it goes at once; with a song that can\'t come down it\'s named first, and goes in the next press', async () => {
    await dialog({ projects: [], parts: [], takes: [] }, () => null, async ({ view, sent, press }) => {
        await press();
        assert(sent.length === 1 && !view.left, `nothing missing: ${sent}, ${names(view)}`);
    });
    await dialog(FAR, () => null, async ({ view, sent, press }) => {
        await press();
        assert(!sent.length && names(view) === 'Far away', `named: ${sent}, ${names(view)}`);
        await press();
        assert(sent.length === 1, 'they\'ve been told: it goes');
    });
});

test('deleting an account: a look at what\'s here that fails, or is never answered, isn\'t a yes: they\'re told it isn\'t known, and the next press deletes', async () => {
    for (const [how, pull] of [['failed', lost], ['never answered', () => new Promise(() => {})]]) {
        await dialog(FAR, pull, async ({ view, sent, press }) => {
            QUIET.question = 150;
            await press();
            assert(!sent.length && view.left?.unknown && !view.busy, `${how}: ${sent}, ${JSON.stringify(view.left)}, ${view.busy}`);
            await press();
            assert(sent.length === 1, `${how}: they've been told: it goes`);
        });
    }
});

test('deleting an account: songs that were found missing stay named when the look after bringing them fails', async () => {
    await dialog(FAR, (n) => (n > 1 ? lost() : null), async ({ view, sent, press }) => {
        await press();
        assert(!sent.length && names(view) === 'Far away' && !view.left.unknown, `${sent}, ${names(view)}`);
        await press();
        assert(sent.length === 1, 'they\'ve been told: it goes');
    });
});

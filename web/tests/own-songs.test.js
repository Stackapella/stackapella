// Every state a song of your own can be in, against everything that can happen to it (js/stores/templates.js, js/backup.js), as
// one table: the real store against accounts that keep songs as the server does. What a cell says is what's true once it has
// happened and the app has synced; the rules are in docs/architecture.md, "Whose a take is, when people share a device".
import * as db from '/js/db.js';
import { mockFetch } from '/js/api-mock.js';
import { useTransport } from '/js/api.js';
import { makeBackup, readBackup, restoreBackup } from '/js/backup.js';
import { copyOf } from '/js/creator.js';
import { account } from '/js/stores/account.js';
import { claimMine, deleteTemplate, disownMine, forgetMine, isImport, loadDraft, loadMine, mine, ownRecord, draftOwner, putAway, saveDraft, saveTemplate, setVisibility } from '/js/stores/templates.js';
import { notTheirs } from '/js/choir-take-state.js';
import { deviceSummary } from '/js/device.js';
import { madeHere, songsAway } from '/js/sync.js';
import { assert, test } from './harness.js';

let ANN = { id: 'ann-0', name: 'Ann' }; // a new account for each cell: a deleted one never comes back
const BEN = { id: 'ben', name: 'Ben' };
let anns = 0;
const DEVICE = 'stackapella-test-own-songs';
const until = async (so) => {
    for (const end = Date.now() + 5000; !(await so()) && Date.now() < end; ) await new Promise((resolve) => setTimeout(resolve, 2));
};
const fresh = async (name) => {
    db.useDatabase(name);
    for (const store of ['templates', 'templateDrafts', 'audio', 'projects', 'parts', 'learning', 'meta']) for (const key of await db.keys(store)) await db.remove(store, key);
};

/** Everything as it was: once what the app asks by itself as someone signs in or out has been answered here. */
async function over(was) {
    account.me = was;
    await new Promise((resolve) => setTimeout(resolve, 200));
    useTransport(mockFetch); // as the other tests have it
    db.useDatabase('stackapella');
}

/** The accounts, each with its songs (OwnTemplates.php: an id that's deleted or another's is never taken, a copy needs its original, an import says who confirmed it). */
function theServer() {
    const songs = new Map(); // id -> { id, owner, version, visibility, template, imported, by, gone }
    const server = { songs, offline: false, full: false, during: null, confirmed: [], refused: 0 };
    const json = (status, answer) => new Response(status === 204 ? null : JSON.stringify(answer), { status, headers: { 'Content-Type': 'application/json' } });
    const item = ({ owner, template, gone, by, ...said }) => ({ libraryOptIn: false, ...said });
    server.answer = async (url, { method = 'GET', body } = {}) => {
        const me = account.me?.id;
        const id = decodeURIComponent(url.split('/api/templates/')[1]?.split('?')[0] ?? '');
        if (!url.includes('/api/templates/')) return json(404, { code: 'not_found' }); // the account's own questions as someone signs in
        if (server.offline) throw new TypeError('Failed to fetch');
        const during = method === 'GET' && id === 'mine' ? server.during : null;
        if (during) {
            server.during = null;
            await during();
        }
        const song = songs.get(id);
        const own = song && song.owner === me && !song.gone;
        const no = () => (server.refused++, json(404, { code: 'not_found' }));
        if (id === 'mine') return json(200, { data: [...songs.values()].filter((one) => one.owner === me && !one.gone).map(item), meta: { nextCursor: null } });
        if (method === 'GET') return own ? json(200, { data: { ...item(song), template: song.template } }) : no();
        if (method === 'DELETE') {
            if (own) song.gone = true; // one that's gone, or isn't theirs, is no fault (OwnTemplates.php, delete)
            return json(204);
        }
        const change = JSON.parse(body);
        if (method === 'PATCH') {
            if (!own) return no();
            song.visibility = change.visibility ?? song.visibility;
            return json(200, { data: item(song) });
        }
        if (song && !own) return no();
        const from = change.copiedFrom ? songs.get(change.copiedFrom) : null;
        if (change.copiedFrom && (!from || from.gone || from.owner !== me)) return no();
        if (song && change.template.version <= song.version) return JSON.stringify(change.template) === JSON.stringify(song.template) ? json(200, { data: item(song) }) : json(409, { code: 'version_exists' });
        if (!song && server.full) return json(403, { code: 'template_limit' });
        if (change.rightsConfirmed) server.confirmed.push(me);
        const by = song?.by ?? (change.rightsConfirmed ? me : from?.by);
        songs.set(id, { id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), owner: me, version: change.template.version, visibility: change.visibility, template: change.template, ...(by ? { imported: true, by } : {}) });
        return json(200, { data: item(songs.get(id)) });
    };
    return server;
}

/** One song of Ann's, on her device: what a state makes and an event does is done through this. */
async function hers(grace) {
    const server = theServer();
    useTransport(server.answer);
    account.me = null;
    await fresh(DEVICE);
    ANN = { id: `ann-${++anns}`, name: 'Ann' };
    account.me = { ...ANN };
    await db.put('meta', ANN.id, 'owner'); // as js/sync.js leaves it
    const it = { server, id: null, newest: 'Song', sheet: false, undo: null };
    const offline = async (work) => {
        server.offline = true;
        await work();
        server.offline = false;
    };
    const now = async () => (await db.all('templates')).find((one) => one.template.title.startsWith('Song'));
    Object.assign(it, {
        offline,
        now,
        make: async (options = {}) => {
            const song = copyOf(grace, 'Song'); // (a copy is of its song's text only: `copiedFrom` says of which)
            it.id = song.id;
            it.sheet = !!options.source || !!options.sheet;
            await saveTemplate(song, options);
        },
        /** Changed on this device by whoever is here, with the line gone. */
        edit: async (title) => {
            it.newest = title;
            const before = Date.now();
            await until(() => Date.now() > before); // later than what was changed there: a backup's song takes the place of an older one only
            const { template } = await now();
            await offline(() => saveTemplate({ ...template, title }));
        },
        /** Changed on another device of hers. */
        editThere: (title) => {
            const song = server.songs.get(it.id);
            Object.assign(song, { updatedAt: new Date().toISOString(), version: song.version + 1, template: { ...song.template, title, version: song.version + 1 } });
        },
        deleteThere: () => void (server.songs.get(it.id).gone = true),
        delete: async () => {
            it.undo = await deleteTemplate((await now()).id);
        },
        /** The Undo's time is over, with the account not told (the app was closed). */
        over: async () => db.put('templates', { ...(await now()), undoUntil: 0 }),
        put: async (change) => db.put('templates', { ...(await now()), ...change }),
        sync: async () => {
            await loadMine();
            await loadMine();
        },
        /** Someone signs in after `was` (js/sync.js, moveIn): then what the app does. */
        signsIn: async (who, was) => {
            if (was) await db.put('meta', was, 'owner');
            account.me = { ...who };
            await loadMine(); // Home asks before the last one's songs are out of the way
            if (was) await forgetMine(was);
            await db.put('meta', who.id, 'owner');
            await it.sync();
        },
        signsOut: async () => {
            account.me = null;
            await loadMine();
            const waits = async () => (await db.all('templates')).filter((one) => !one.deleted).length === mine.list.length;
            await until(waits);
        },
        /** Ann deletes her account (stores/cloud.js, accountDeleted): the server's copies go with it. */
        accountGoes: async () => {
            await disownMine(ANN.id, true);
            for (const [id, song] of server.songs) if (song.owner === ANN.id) server.songs.delete(id);
            await it.signsOut();
            await disownMine(ANN.id);
        },
        /** Her backup, put back on a device that has nothing. */
        restoreAs: async (who) => {
            const file = new Uint8Array(await (await makeBackup()).arrayBuffer());
            await fresh(`${DEVICE}-2`);
            it.undo = null;
            account.me = who && { ...who };
            await loadMine();
            await restoreBackup(await readBackup(file));
        },
        /** What's so now, in a few words. */
        said: async () => {
            const is = (song) => song.template.title.startsWith('Song');
            const me = account.me?.id;
            const shown = mine.list.filter(is);
            const there = [...server.songs.values()].filter((song) => is(song) && song.owner === me && !song.gone);
            const kept = (await db.all('templates')).filter(is);
            for (const song of [...shown, ...there]) if (it.sheet && !isImport(song)) return 'an import called an ordinary song';
            if (server.confirmed.some((who) => who !== ANN.id)) return 'confirmed in another\'s name';
            const away = kept.filter((song) => !song.deleted && notTheirs(song, me)).length;
            if (shown.length > 1 || there.length > 1 || away > 1) return `${shown.length} shown, ${there.length} there, ${away} put away`;
            const [one] = shown;
            const refused = server.refused;
            const rests = () => JSON.stringify([mine.list.map(({ id, pending, template }) => [id, pending, template.title]), [...server.songs.values()].map(({ id, version, gone }) => [id, version, gone])]);
            const before = rests();
            if (me) await it.sync();
            if (server.refused > refused) return 'asked for in vain, over and over';
            if (rests() !== before) return `not at rest: ${before}, then ${rests()}`;
            const old = [...shown, ...there].find((song) => song.template.title !== it.newest);
            const lost = `${old ? ` (${old.template.title})` : ''}${shown.length && away ? ', and one put away' : ''}`;
            if (one && there.length) return `${one.id !== there[0].id ? 'two ids' : one.pending ? 'waits' : one.id === it.id ? 'saved' : 'saved as new'}${lost}`;
            if (one) return `here only${lost}`;
            if (there.length) return `there only${lost}`;
            return kept.length ? (kept[0].deleted ? 'deletion waits' : 'put away') : 'gone';
        },
    });
    return it;
}

/** Made while no one was signed in, on the device Ann had last. */
const signedOut = async (it, options) => {
    account.me = null;
    await it.make(options);
    account.me = { ...ANN };
};
const SHEET = { source: 'sheet-music', rights: 'own-arrangement' };
const STATES = {
    'never sent': async (it) => it.offline(() => it.make()),
    'never sent, an import': async (it) => it.offline(() => it.make(SHEET)),
    'never sent, an import from before the app kept who confirmed it': async (it) => {
        await it.offline(() => it.make(SHEET));
        await it.put({ accountId: undefined, confirmedBy: undefined });
    },
    'never sent, from before songs said whose they are': async (it) => {
        await it.offline(() => it.make());
        await it.put({ accountId: undefined });
    },
    'made with no one signed in': async (it) => signedOut(it),
    'made with no one signed in, an import': async (it) => signedOut(it, SHEET),
    'made with no one signed in, then hers, with no line': async (it) => {
        await signedOut(it);
        await it.offline(() => it.sync());
    },
    'made with no one signed in, then hers, with no room': async (it) => {
        await signedOut(it);
        it.server.full = true;
        await it.sync();
        assert((await it.now()).state === 'limit', 'refused');
        it.server.full = false; // she has Plus since, or deleted one
    },
    'made with no one signed in, an import, then hers, with no room': async (it) => {
        await signedOut(it, SHEET);
        it.server.full = true;
        await it.sync();
        it.server.full = false;
    },
    'never sent, a copy of a song of hers': async (it) => {
        const original = copyOf(it.grace, 'The original');
        await saveTemplate(original);
        await it.offline(() => it.make({ copiedFrom: original.id }));
    },
    'never sent, a copy of a song of hers that was deleted there': async (it) => {
        const original = copyOf(it.grace, 'The original');
        await saveTemplate(original);
        await it.offline(() => it.make({ copiedFrom: original.id }));
        it.server.songs.get(original.id).gone = true;
    },
    'never sent, a copy of an import': async (it) => {
        const original = copyOf(it.grace, 'The original');
        await saveTemplate(original, SHEET);
        await it.offline(() => it.make({ copiedFrom: original.id, sheet: true }));
    },
    saved: async (it) => it.make(),
    'saved, an import': async (it) => it.make(SHEET),
    'saved, from before songs said whose they are': async (it) => {
        await it.make();
        await it.put({ accountId: undefined });
    },
    'saved, an import, from before songs said whose they are': async (it) => {
        await it.make(SHEET);
        await it.put({ accountId: undefined, confirmedBy: undefined });
    },
    'changed here': async (it) => {
        await it.make();
        await it.edit('Song, changed');
    },
    'changed here, an import': async (it) => {
        await it.make(SHEET);
        await it.edit('Song, changed');
    },
    'changed here, from before songs said whose they are': async (it) => {
        await it.make();
        await it.edit('Song, changed');
        await it.put({ accountId: undefined });
    },
    'changed there': async (it) => {
        await it.make();
        it.editThere((it.newest = 'Song, changed there'));
    },
    'changed here and there': async (it) => {
        await it.make();
        it.editThere('Song, changed there');
        await it.edit('Song, changed');
    },
    'deleted here, Undo showing': async (it) => {
        await it.make();
        await it.delete();
    },
    'deleted here, Undo over': async (it) => {
        await it.make();
        await it.delete();
        await it.over();
    },
    'deleted here and there': async (it) => {
        await it.make();
        await it.delete();
        await it.over();
        it.deleteThere();
    },
    'deleted there': async (it) => {
        await it.make();
        it.deleteThere();
    },
    'changed here, deleted there': async (it) => {
        await it.make();
        await it.edit('Song, changed');
        it.deleteThere();
    },
    'changed here, deleted there, an import': async (it) => {
        await it.make(SHEET);
        await it.edit('Song, changed');
        it.deleteThere();
    },
    'changed here, deleted there, an import confirmed on another device': async (it) => {
        await it.make(SHEET);
        await it.edit('Song, changed');
        await it.put({ source: undefined, rights: undefined, confirmedBy: undefined, imported: true });
        it.deleteThere();
    },
    'put back after its Undo\'s time, still there': async (it) => {
        await it.make();
        await it.delete();
        await it.over();
        await it.undo();
    },
    'put back after its Undo\'s time, deleted there': async (it) => {
        await it.make();
        await it.delete();
        await it.over();
        it.deleteThere();
        await it.undo();
    },
};

/** What happens, each from the state as it's made. A deleted song can't be edited, and only one that's deleted has an Undo. */
const EVENTS = {
    'she syncs': async (it) => it.sync(),
    'edited in the middle of a sync': async (it) => {
        if (it.undo && !(await it.now())?.askedToGo) return '·';
        let saving = null;
        it.server.during = async () => {
            const { template, askedToGo } = await it.now();
            if (!askedToGo) return it.edit('Song, edited meanwhile');
            // This save goes up with a sync, which can't be this one: not waited for by the line.
            it.newest = 'Song, edited meanwhile';
            saving = saveTemplate({ ...template, title: it.newest });
            return until(async () => (await it.now()).template.title === it.newest);
        };
        await it.sync();
        await saving;
    },
    'deleted, the account told, then Undo': async (it) => {
        if (!it.undo || (await it.now())?.askedToGo) await it.delete();
        if (await it.now()) await it.over();
        await it.sync();
        await it.undo();
        await it.sync();
    },
    'Undo at once': async (it) => {
        if (!it.undo || (await it.now())?.askedToGo) await it.delete();
        await it.undo();
        await it.sync();
    },
    'she signs out': async (it) => it.signsOut(),
    'Ben signs in': async (it) => {
        await it.signsOut();
        await it.signsIn(BEN, ANN.id);
    },
    'and Ann is back': async (it) => {
        await EVENTS['Ben signs in'](it);
        await it.signsOut();
        await it.signsIn(ANN, 'ben');
    },
    'her account is deleted': async (it) => it.accountGoes(),
    'and Ben signs in': async (it) => {
        await it.accountGoes();
        await it.signsIn(BEN, ANN.id);
    },
    'or it\'s changed first': async (it) => {
        await it.accountGoes();
        if (!(await it.now())) return '·';
        await it.edit('Song, changed since');
        await it.signsIn(BEN, ANN.id);
    },
    'and Undo is pressed only then': async (it) => {
        if ((await it.now())?.deleted !== true) await it.delete();
        await it.accountGoes();
        await it.undo();
        await it.signsIn(BEN, ANN.id);
    },
    'her backup, by her': async (it) => {
        await it.restoreAs(ANN);
        await it.sync();
    },
    'after it was deleted': async (it) => {
        if (it.server.songs.has(it.id)) it.deleteThere();
        await it.restoreAs(ANN);
        await it.sync();
    },
    'her backup, by Ben': async (it) => {
        await it.restoreAs(BEN);
        await it.sync();
    },
    'signed out, then Ben': async (it) => {
        await it.restoreAs(null);
        await it.signsIn(BEN);
    },
    'signed out, then her': async (it) => {
        await it.restoreAs(null);
        await it.signsIn(ANN);
    },
    'signed out, where Cat was last, then her': async (it) => {
        await it.restoreAs(null);
        await it.signsIn(ANN, 'cat');
    },
    'signed out, changed, then Ben': async (it) => {
        await it.restoreAs(null);
        if (!(await it.now())) return '·';
        await it.edit('Song, changed since');
        await it.signsIn(BEN);
    },
    'signed out, deleted, then Ben': async (it) => {
        await it.restoreAs(null);
        if (!(await it.now())) return '·';
        await it.delete();
        await it.signsIn(BEN);
    },
    'signed out, deleted, then her': async (it) => {
        await it.restoreAs(null);
        if (!(await it.now())) return '·';
        await it.delete();
        if (await it.now()) await it.over();
        await it.signsIn(ANN);
    },
    'saved from her editor once Ben is here': async (it) => {
        const open = await it.now();
        if (!open || open.deleted) return '·';
        await it.signsOut();
        await it.signsIn(BEN, ANN.id);
        it.newest = 'Song, from the editor';
        await saveTemplate({ ...open.template, title: it.newest }, { editing: true, sheet: isImport(open), whose: open.accountId ?? ANN.id });
    },
    'and she is back': async (it) => {
        if ((await EVENTS['saved from her editor once Ben is here'](it)) === '·') return '·';
        await it.signsOut();
        await it.signsIn(ANN, 'ben');
    },
};

/**
 * What's so in the end, in six lines for each state:
 * 1. on her own device: she syncs | edited in the middle of a sync | deleted, the account told, then Undo | Undo at once
 * 2. a device people share: she signs out | Ben signs in | and Ann is back
 * 3. her account is deleted: no one signed in | and Ben signs in | or it's changed first, and then he does | or it was deleted just before, and Undo comes after
 * 4. her backup on another device, put back by her | by her, after the account deleted the song | by Ben
 * 5. put back with no one signed in: then Ben signs in | then she does | she does, where Cat was signed in last | it's changed, then Ben | it's deleted, then
 *    Ben | it's deleted, then she does
 * 6. an editor of hers, saved once Ben is here | and she is back
 *
 * saved: here, and in the account of whoever is signed in. As new: under a new id (the account never takes a deleted one, or another's, again).
 * Saved, and one put away: Ben has the song by now, as it was no one's, and what Ann had open is kept as a song of hers.
 * Deleted with its account, and put back by Undo after, it's changed since, so it's a new song of no account.
 * Here only: shown on this device, in no account of theirs. Put away: on the device, not shown. There only: in the account, deleted here with
 * its Undo still showing. Gone: nowhere, for whoever is here. (Song): as this device last had it, without a change it never heard of, or (line 6) without
 * hers. A dot: it can't happen. Changed here and there, the one made here is the newer version, and the other device's is under it (as before).
 *
 * In every cell there's also at most one of the song here and one in the account, with the last change; one from sheet music is never called an ordinary song,
 * nor confirmed by anyone but Ann; and two more syncs change nothing and are refused nothing.
 */
const TABLE = {
    'never sent': [
        'saved | saved | saved | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'never sent, an import': [
        'saved | saved | saved | saved',
        'here only | put away | saved',
        'here only | here only | here only | here only',
        'saved | saved | here only',
        'here only | saved | saved | here only | gone | gone',
        'put away | saved',
    ],
    'never sent, an import from before the app kept who confirmed it': [
        'saved | saved | saved | saved',
        'here only | here only | here only',
        'here only | here only | here only | here only',
        'here only | here only | here only',
        'here only | here only | here only | here only | gone | gone',
        'put away | here only',
    ],
    'never sent, from before songs said whose they are': [
        'saved | saved | saved | saved',
        'here only | saved | gone',
        'here only | saved | saved | saved as new',
        'saved | saved | saved',
        'saved | saved | saved | saved | gone | gone',
        'saved (Song), and one put away | saved as new',
    ],
    'made with no one signed in': [
        'saved | saved | saved | saved',
        'here only | saved | gone',
        'here only | saved | saved | saved as new',
        'saved | saved | saved',
        'saved | saved | saved | saved | gone | gone',
        'saved (Song), and one put away | saved as new',
    ],
    'made with no one signed in, an import': [
        'saved | saved | saved | saved',
        'here only | here only | here only',
        'here only | here only | here only | here only',
        'here only | here only | here only',
        'here only | here only | here only | here only | gone | gone',
        'put away | here only',
    ],
    'made with no one signed in, then hers, with no line': [
        'saved | saved | saved | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'made with no one signed in, then hers, with no room': [
        'saved | saved | saved | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'made with no one signed in, an import, then hers, with no room': [
        'saved | saved | saved | saved',
        'here only | put away | saved',
        'here only | here only | here only | here only',
        'saved | saved | here only',
        'here only | saved | saved | here only | gone | gone',
        'put away | saved',
    ],
    'never sent, a copy of a song of hers': [
        'saved | saved | saved | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'never sent, a copy of a song of hers that was deleted there': [
        'saved | saved | saved | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'never sent, a copy of an import': [
        'saved | saved | saved | saved',
        'here only | put away | saved',
        'here only | here only | here only | here only',
        'saved | saved | here only',
        'here only | saved | saved | here only | gone | gone',
        'put away | saved',
    ],
    saved: [
        'saved | saved | saved as new | saved',
        'here only | gone | saved',
        'here only | put away | saved as new | saved as new',
        'saved | saved as new | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'saved, an import': [
        'saved | saved | saved as new | saved',
        'here only | gone | saved',
        'here only | put away | here only | here only',
        'saved | saved as new | here only',
        'here only | saved | saved | here only | gone | gone',
        'put away | saved',
    ],
    'saved, from before songs said whose they are': [
        'saved | saved | saved as new | saved',
        'here only | gone | saved',
        'here only | put away | saved as new | saved as new',
        'saved | saved as new | saved as new',
        'saved as new | saved | saved | saved as new | deletion waits | gone',
        'put away | saved',
    ],
    'saved, an import, from before songs said whose they are': [
        'saved | saved | saved as new | saved',
        'here only | gone | saved',
        'here only | put away | here only | here only',
        'saved | here only | here only',
        'here only | saved | saved | here only | deletion waits | gone',
        'put away | saved',
    ],
    'changed here': [
        'saved | saved | saved as new | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved as new | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'changed here, an import': [
        'saved | saved | saved as new | saved',
        'here only | put away | saved',
        'here only | here only | here only | here only',
        'saved | saved as new | here only',
        'here only | saved | saved | here only | gone | gone',
        'put away | saved',
    ],
    'changed here, from before songs said whose they are': [
        'saved | saved | saved as new | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved as new | saved as new',
        'saved as new | saved | saved | saved as new | deletion waits | gone',
        'put away | saved',
    ],
    'changed there': [
        'saved | saved | saved as new (Song) | saved',
        'here only (Song) | gone | saved',
        'here only (Song) | put away | saved as new | saved as new (Song)',
        'saved | saved as new (Song) | saved as new (Song)',
        'saved as new (Song) | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'changed here and there': [
        'saved | saved | saved as new | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved as new | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'deleted here, Undo showing': [
        'there only | · | saved as new | saved',
        'deletion waits | deletion waits | there only',
        'gone | gone | · | saved as new',
        'saved | gone | gone',
        'gone | saved | saved | · | · | ·',
        '· | ·',
    ],
    'deleted here, Undo over': [
        'gone | · | saved as new | saved',
        'deletion waits | deletion waits | gone',
        'gone | gone | · | saved as new',
        'saved | gone | gone',
        'gone | saved | saved | · | · | ·',
        '· | ·',
    ],
    'deleted here and there': [
        'gone | · | saved as new | saved as new',
        'deletion waits | deletion waits | gone',
        'gone | gone | · | saved as new',
        'gone | gone | gone',
        'gone | gone | gone | · | · | ·',
        '· | ·',
    ],
    'deleted there': [
        'gone | saved as new | saved as new | saved as new',
        'here only | gone | gone',
        'here only | put away | saved as new | saved as new',
        'saved as new | saved as new | saved as new',
        'saved as new | saved as new | saved as new | saved as new | gone | gone',
        'put away | saved as new',
    ],
    'changed here, deleted there': [
        'saved as new | saved as new | saved as new | saved as new',
        'here only | put away | saved as new',
        'here only | saved as new | saved as new | saved as new',
        'saved as new | saved as new | saved as new',
        'saved as new | saved as new | saved as new | saved as new | gone | gone',
        'put away | saved as new',
    ],
    'changed here, deleted there, an import': [
        'saved as new | saved as new | saved as new | saved as new',
        'here only | put away | saved as new',
        'here only | here only | here only | here only',
        'saved as new | saved as new | here only',
        'here only | saved as new | saved as new | here only | gone | gone',
        'put away | saved as new',
    ],
    'changed here, deleted there, an import confirmed on another device': [
        'here only | here only | here only | here only',
        'here only | put away | here only',
        'here only | here only | here only | here only',
        'here only | here only | here only',
        'here only | here only | here only | here only | gone | gone',
        'put away | here only',
    ],
    'put back after its Undo\'s time, still there': [
        'saved | saved | saved as new | saved',
        'here only | put away | saved',
        'here only | saved as new | saved as new | saved as new',
        'saved | saved as new | saved as new',
        'saved as new | saved | saved | saved as new | gone | gone',
        'put away | saved',
    ],
    'put back after its Undo\'s time, deleted there': [
        'saved as new | saved as new | saved as new | saved as new',
        'here only | put away | saved as new',
        'here only | saved as new | saved as new | saved as new',
        'saved as new | saved as new | saved as new',
        'saved as new | saved as new | saved as new | saved as new | gone | gone',
        'put away | saved as new',
    ],
};

test('own songs: every state a song can be in, against everything that can happen to it', async () => {
    const was = account.me;
    const grace = await (await fetch('/templates/amazing-grace.json')).json();
    const found = {};
    try {
        for (const [state, make] of Object.entries(STATES)) {
            found[state] = {};
            for (const [event, happens] of Object.entries(EVENTS)) {
                const it = await hers(grace);
                it.grace = grace;
                await make(it);
                found[state][event] = (await happens(it)) ?? (await it.said());
            }
        }
    } finally {
        await over(was);
    }
    const wrong = Object.keys(STATES).flatMap((state) => {
        const cells = (TABLE[state] ?? []).flatMap((line) => line.split(' | '));
        return Object.keys(EVENTS).map((event, i) => (found[state][event] === cells[i] ? null : `${state} | ${event}: ${found[state][event]}, not ${cells[i]}`)).filter(Boolean);
    });
    assert(!wrong.length, wrong.join('\n'));

});

/** `body(it)`, on her device, with one song as `state` makes it. */
const withHers = (state, body) => async () => {
    const was = account.me;
    const grace = await (await fetch('/templates/amazing-grace.json')).json();
    try {
        const it = await hers(grace);
        it.grace = grace;
        await STATES[state](it);
        await body(it);
    } finally {
        await over(was);
    }
};

for (const [state, sheet, wants] of [['deleted there', false, 'saved as new'], ['deleted there', true, 'here only'], ['deleted there', null, 'here only']]) {
    test(`own songs: saved from an editor that was open as it was deleted there (from sheet music: ${sheet}), it's ${wants}, asked for once`, withHers(state, async (it) => {
        const { template } = await it.now();
        await it.sync();
        assert(!(await it.now()), 'gone from here too');
        it.newest = 'Song, from the editor';
        it.sheet = sheet === true;
        await saveTemplate({ ...template, title: it.newest }, { editing: true, sheet });
        const at = it.server.refused;
        await it.sync();
        assert((await it.said()) === wants && at === 0 && it.server.refused === 0, `${await it.said()}, refused ${it.server.refused}`);
    }));
}

test('own songs: who may open it, and Delete, find a song by the id it had before it came back as a new one', withHers('changed here, deleted there', async (it) => {
    const old = it.id;
    await it.sync();
    assert((await setVisibility(old, 'unlisted'))?.visibility === 'unlisted' && ownRecord(old)?.visibility === 'unlisted', 'its link on');
    await it.sync();
    assert([...it.server.songs.values()].find((song) => !song.gone).visibility === 'unlisted', 'there too');
    const undo = await deleteTemplate(old);
    assert(undo && !mine.list.length, 'deleted');
    await undo();
    assert(mine.list.length === 1, 'and back');
}));

test('own songs: a copy of an import that stays on this device stays here too, and a tab of hers that saves one late never has it confirmed by Ben', withHers('saved, an import', async (it) => {
    await it.edit('Song, changed');
    await it.accountGoes();
    await it.signsIn(BEN, ANN.id);
    const { id, template } = await it.now();
    await saveTemplate(copyOf(template, 'A copy'), { copiedFrom: id, sheet: true });
    account.me = { ...ANN };
    await it.offline(() => saveTemplate(copyOf(template, 'Late'), SHEET));
    account.me = { ...BEN };
    await it.sync();
    assert(![...it.server.songs.values()].some((song) => song.owner === 'ben') && String(it.server.confirmed) === ANN.id, JSON.stringify([[...it.server.songs.values()].map((song) => song.template.title), it.server.confirmed]));
    assert(mine.list.length === 2 && mine.list.every(isImport), 'the two are here, as sheet music');
    assert((await db.all('templates')).some((one) => one.template.title === 'Late' && one.accountId === ANN.id && one.confirmedBy === ANN.id), 'and hers is put away, with what she confirmed');
}));

test('own songs: a draft is whose it was begun as, however often it saves itself; once that account is deleted, or it is put back from a backup, whoever has it goes on with it', withHers('saved', async (it) => {
    const song = copyOf(it.grace, 'From a draft');
    const draft = { id: 'draft', template: song, accountId: ANN.id };
    await saveDraft(draft);
    const file = new Uint8Array(await (await makeBackup()).arrayBuffer());
    await it.signsOut();
    await it.signsIn(BEN, ANN.id);
    await saveDraft(draft);
    const hers = await saveTemplate(song, { whose: await draftOwner('draft') });
    assert(putAway(hers) && !mine.list.length && ![...it.server.songs.values()].some((one) => one.owner === 'ben'), 'kept as hers');
    await disownMine(ANN.id);
    await saveDraft(draft); // an editor open in another tab
    assert((await draftOwner('draft')) === null, 'no one\'s');
    await fresh(`${DEVICE}-2`);
    await restoreBackup(await readBackup(file));
    assert((await draftOwner('draft')) === 'ben', 'his who put it back');
}));

test('own songs: a saved one is put away, not taken off, as someone else signs in after a sign-out nobody asked for; her account says what becomes of it once she\'s back', withHers('saved', async (it) => {
    const { id } = await it.now();
    account.me = null; // the session just ended
    await forgetMine(ANN.id, false);
    account.me = { ...ANN, id: 'ben', name: 'Ben' };
    await loadMine();
    assert((await db.get('templates', id))?.accountId === ANN.id && !mine.list.some((one) => one.id === id), 'here, and hidden from him');
    account.me = { ...ANN };
    await it.sync();
    assert(mine.list.some((one) => one.id === id), 'back with her');
    it.deleteThere();
    await it.sync();
    assert(!(await db.get('templates', id)), 'deleted there meanwhile: gone here');
}));

test('own songs: one written with no one signed in, and a draft, are whose who signs in next also if they sign out at once', withHers('saved', async (it) => {
    account.me = null;
    const song = copyOf(it.grace, 'Written signed out');
    await saveTemplate(song);
    await saveDraft({ id: 'draft', template: song, accountId: null });
    await claimMine('ben');
    assert(!(await db.get('templates', song.id)).accountId && !(await draftOwner('draft')), 'signed out by then: still no one\'s');
    account.me = { ...ANN, id: 'ben', name: 'Ben' };
    await claimMine('ben'); // as the device becomes his (js/sync.js, moveIn); then he signs out
    assert((await db.get('templates', song.id)).accountId === 'ben' && (await draftOwner('draft')) === 'ben', 'his');
    account.me = { ...ANN };
    await claimMine('ben');
    await loadMine();
    assert(!mine.list.some(({ id }) => id === song.id) && !mine.drafts.length && ![...it.server.songs.values()].some((one) => one.template.title === 'Written signed out'), 'not whoever comes after him');
}));

test('own songs: her account deleted and the page closed before the browser was told: opened again as hers, nothing of what\'s no one\'s goes back to her', withHers('saved', async (it) => {
    account.me = null;
    const song = copyOf(it.grace, 'Written signed out');
    await saveTemplate(song);
    await saveDraft({ id: 'draft', template: song, accountId: null });
    await db.put('meta', [ANN.id], 'gone');
    account.me = { ...ANN }; // as the browser has it, until the server answers
    await claimMine(ANN.id);
    assert(!(await db.get('templates', song.id)).accountId && !(await draftOwner('draft')), 'hers again');
    account.me = { ...ANN, id: 'ben', name: 'Ben' };
    await claimMine('ben');
    assert((await db.get('templates', song.id)).accountId === 'ben' && (await draftOwner('draft')) === 'ben', 'the next one\'s');
}));

test('own songs: her drafts follow her songs: out of the list and not opened once Ben is here, out of his backup, and there again when she is back; one begun signed out is hers from her first sync', withHers('saved', async (it) => {
    const song = copyOf(it.grace, 'From a draft');
    account.me = null;
    await saveDraft({ id: 'draft', template: song, accountId: null });
    account.me = { ...ANN };
    assert(mine.drafts.length === 1, 'listed signed out, and as she signs in');
    await it.offline(() => it.sync());
    assert((await draftOwner('draft')) === ANN.id, 'hers');
    await it.signsOut();
    account.me = { ...BEN };
    assert(!mine.drafts.length, 'out of the list at once');
    await it.signsIn(BEN, ANN.id);
    await saveDraft({ id: 'draft', template: song, accountId: ANN.id }); // her editor, still open
    assert(!mine.drafts.length && (await loadDraft('draft')) === null, 'not listed, nor opened');
    const backup = await readBackup(new Uint8Array(await (await makeBackup()).arrayBuffer()));
    assert(!backup.index.records.templateDrafts.length, 'not in his backup');
    await it.signsOut();
    await it.signsIn(ANN, 'ben');
    assert(mine.drafts.length === 1 && (await loadDraft('draft'))?.template.title === 'From a draft', 'hers again');
}));

test('own songs: saved from an editor in the middle of a sync, a song that has left the device goes up with it', withHers('saved', async (it) => {
    const { template } = await it.now();
    await db.remove('templates', it.id);
    it.server.during = async () => {
        await db.remove('templates', it.id);
        it.newest = 'Song, from the editor';
        it.saving = saveTemplate({ ...template, title: it.newest }, { editing: true, sheet: false });
        await until(async () => !!(await it.now()));
    };
    await loadMine();
    await it.saving;
    assert(!(await it.now()).pending && (await it.said()) === 'saved', await it.said());
}));

test('own songs: an old import deleted by her, and put back by Undo once Ben is here, is never confirmed by him', withHers('never sent, an import from before the app kept who confirmed it', async (it) => {
    await it.delete();
    await it.signsOut();
    await it.signsIn(BEN, ANN.id);
    assert((await it.undo()) === null, 'not his');
    await it.sync();
    assert(!it.server.confirmed.length && (await it.said()) === 'put away', await it.said());
}));

test('own songs: a draft from before drafts said whose they are, of a song Ann had saved, is put away as hers; another of the same age is whoever is next', withHers('saved', async (it) => {
    await saveDraft({ id: 'of hers', editing: it.id, template: (await it.now()).template });
    await saveDraft({ id: 'new', template: copyOf(it.grace, 'New') });
    account.me = null;
    await it.signsIn(BEN, ANN.id); // before a sync of hers
    assert((await draftOwner('of hers')) === ANN.id && (await draftOwner('new')) === 'ben', `${await draftOwner('of hers')}, ${await draftOwner('new')}`);
    assert(mine.drafts.map((draft) => draft.id).join() === 'new', 'one listed');
}));

test('own songs: Storage, and Delete everything on this device, count her drafts among the songs put away: one alone, and one of a song that is put away too, once', withHers('changed here', async (it) => {
    const away = async () => {
        const [written, drafts, summary] = [await db.all('templates'), await db.all('templateDrafts'), await deviceSummary(account.me?.id ?? null)];
        return [songsAway([], account.me?.id ?? null, [], madeHere(written, drafts)), summary.away, summary.drafts].join();
    };
    await saveDraft({ id: 'of hers', editing: it.id, accountId: ANN.id, template: (await it.now()).template });
    assert((await away()) === '0,0,1', `her own: ${await away()}`);
    await it.signsOut();
    await it.signsIn(BEN, ANN.id);
    await saveDraft({ id: 'his', accountId: 'ben', template: copyOf(it.grace, 'His') });
    assert((await away()) === '1,1,1', `the song and its draft: ${await away()}`);
    await saveDraft({ id: 'alone', accountId: ANN.id, template: copyOf(it.grace, 'Alone') });
    assert((await away()) === '2,2,1', `and one alone: ${await away()}`);
}));

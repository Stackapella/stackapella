// The creator's plain parts (js/creator.js) and the person's own templates on the device
// (js/stores/templates.js): lines placed on the bar grid with their pickup, the melody's words and
// phrases, copies, import and export, and saving versions and drafts.
import { copyOf, fixFor, melodyFromLines, newTemplate, partOf, phrasesOf, placeLine, readImport, sectionFrom, exportFile } from '/js/creator.js';
import * as db from '/js/db.js';
import { useTransport } from '/js/api.js';
import { mockFetch, mockWanted } from '/js/api-mock.js';
import { account } from '/js/stores/account.js';
import { deleteTemplate, discardDraft, disownMine, forgetMine, loadDraft, loadMine, mine, ownTemplate, saveDraft, saveTemplate, setVisibility } from '/js/stores/templates.js';
import { songsAway, songsDeleted } from '/js/sync.js';
import { DELETED } from '/js/choir-take-state.js';
import { loadTemplate, validateTemplate } from '/js/templates.js';
import { assert, test } from './harness.js';

const notes = (list) => list.map(([beat, length, pitch]) => ({ beat, length, pitch }));

test('creator: a line keeps its place in the bar, moved to start after the line before', () => {
    // Sung with its pickup in the lead-in bar (beat 3 of 0 to 4), its downbeat at 4.
    const line = notes([[3, 1, 62], [4, 2, 67], [6, 2, 71]]);
    const first = placeLine(line, { after: 0, perBar: 4 });
    assert(first[0].beat === 3 && first[1].beat === 4, JSON.stringify(first));
    // The next line, sung the same way, goes after beat 8 and keeps its pickup on a beat 4.
    const next = placeLine(line, { after: 8, perBar: 4 });
    assert(next[0].beat === 11 && next[1].beat === 12, JSON.stringify(next));
    // A line without a pickup, on its downbeat: the lead-in bar's silence is closed up.
    const plain = placeLine(notes([[4, 4, 60]]), { after: 0, perBar: 4 });
    assert(plain[0].beat === 0, JSON.stringify(plain));
});

test('creator: the melody from the lines starts at beat 0, with its pickup, words and a phrase a line', () => {
    const lines = [
        { notes: notes([[2, 1, 62], [3, 2, 67], [5, 1, 71]]), lyrics: ['A-', 'maz-', 'ing'] },
        { notes: notes([[3, 3, 67]]), lyrics: ['grace,'] },
    ];
    const { notes: melody, pickupBeats, phrases } = melodyFromLines(lines, '3/4');
    assert(pickupBeats === 1, `pickup ${pickupBeats}`);
    assert(melody[0].beat === 0 && melody[0].br && melody[0].lyric === 'A-', JSON.stringify(melody[0]));
    assert(melody[3].br && melody[3].lyric === 'grace,' && melody[3].beat === 4, JSON.stringify(melody[3]));
    assert(JSON.stringify(phrases) === '[[0,4],[4,7]]', JSON.stringify(phrases));
    const template = { ...newTemplate({ tempo: 80, timeSignature: '3/4' }), title: 'Test', pickupBeats, sections: sectionFrom(phrases, 'Verse', 7), parts: [partOf('soprano', 'Soprano', melody, { melody: true })] };
    validateTemplate(template);
    assert(JSON.stringify(phrasesOf(template)) === JSON.stringify(phrases), 'phrases come back from the lines');
});

test('creator: a copy has a new id at version 1; export and import come back the same', async () => {
    const song = await (await fetch('/templates/amazing-grace.json')).json();
    const copy = copyOf(song, 'My Grace');
    assert(copy.id !== song.id && /^[a-f0-9-]{36}$/.test(copy.id) && copy.version === 1 && copy.title === 'My Grace', JSON.stringify([copy.id, copy.version]));
    validateTemplate(copy);
    const { blob, name } = exportFile(copy);
    assert(name === 'my-grace.stackapella.json', name);
    const back = readImport(await blob.text());
    assert(JSON.stringify(back.template) === JSON.stringify(copy), 'the same template');
    // A clash gets a new id; a broken file says what's wrong and can still be opened; not JSON is unreadable.
    assert(readImport(await blob.text(), { taken: () => true }).template.id !== copy.id, 'a new id');
    const broken = readImport(JSON.stringify({ ...copy, parts: [{ ...copy.parts[0], guide: { type: 'notes', notes: [{ beat: 2, length: 1, pitch: 60 }, { beat: 1, length: 1, pitch: 60 }] } }] }));
    assert(broken.problems?.some((p) => p.includes('starts before the previous note ends')) && broken.template, JSON.stringify(broken.problems));
    assert(readImport('not json').unreadable && readImport('{"a":1}').unreadable, 'unreadable');
});

test('creator: own templates save on the device, a change after the account has it is a new version, drafts come and go, and a discard undoes', async () => {
    await new Promise((resolve) => {
        const request = indexedDB.deleteDatabase('stackapella-test-templates');
        request.onsuccess = request.onerror = resolve;
    });
    db.useDatabase('stackapella-test-templates');
    const song = await (await fetch('/templates/amazing-grace.json')).json();
    const copy = copyOf(song, 'Ours');
    await saveTemplate(copy);
    await loadMine({ fresh: true });
    assert(mine.list.length === 1 && mine.list[0].state === 'device' && mine.list[0].visibility === 'private', JSON.stringify(mine.list.map((r) => r.state)));
    // Not on the account yet: a change replaces version 1.
    await saveTemplate({ ...copy, title: 'Ours again' });
    assert((await ownTemplate(copy.id)).version === 1, 'still version 1');
    // Once the account has version 1, a change is version 2.
    await db.put('templates', { ...(await db.get('templates', copy.id)), savedVersion: 1, pending: false });
    await saveTemplate({ ...copy, title: 'Ours, version 2' });
    const own = await ownTemplate(copy.id);
    assert(own.version === 2 && own.title === 'Ours, version 2', `${own.version} ${own.title}`);
    // loadTemplate finds it on the device.
    assert((await loadTemplate(copy.id)).title === 'Ours, version 2', 'loadTemplate');
    await saveDraft({ id: 'draft-1', step: 'words', template: copy, lines: [{ text: 'Amazing grace', notes: [{ beat: 0, length: 1, pitch: 60 }] }] });
    assert(mine.drafts[0].id === 'draft-1' && (await loadDraft('draft-1')).step === 'words', 'a draft');
    const before = JSON.stringify(await loadDraft('draft-1'));
    const undo = await discardDraft('draft-1');
    assert(!mine.drafts.length && !(await loadDraft('draft-1')), 'discarded');
    // Undo puts it back exactly: the same record, its sung lines and its time.
    await undo();
    assert(JSON.stringify(await loadDraft('draft-1')) === before && mine.drafts[0]?.id === 'draft-1', 'undone, as it was');
    assert((await discardDraft('draft-1')) && (await discardDraft('draft-1')) === null, 'nothing left to undo the second time');
    await deleteTemplate(copy.id);
    assert(!mine.list.length && !(await ownTemplate(copy.id)), 'deleted');
    db.useDatabase('stackapella');
});

test("creator: a template the account refuses (422) says why once, and waits for a change instead of going again", async () => {
    await new Promise((resolve) => {
        const request = indexedDB.deleteDatabase('stackapella-test-refused');
        request.onsuccess = request.onerror = resolve;
    });
    db.useDatabase('stackapella-test-refused');
    const signedInAs = account.me;
    account.me = { id: 'ac1', name: 'Ada' };
    let saves = 0;
    useTransport(async (url, init = {}) => {
        const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
        if (init.method === 'PUT' && url.includes('/api/templates/')) {
            saves++;
            return json(422, { message: 'Unprocessable Content.', code: 'validation_failed', errors: { template: ['chord 9: beats must be ascending, from 0, inside the song'] } });
        }
        if (url.includes('/api/templates/mine')) return json(200, { data: [], meta: { nextCursor: null } });
        return json(404, { message: 'Not found', code: 'not_found' });
    });
    try {
        const song = await (await fetch('/templates/amazing-grace.json')).json();
        const copy = copyOf(song, 'Refused');
        const record = await saveTemplate(copy);
        assert(saves === 1 && record.state === 'invalid' && record.invalid.reasons[0].startsWith('chord 9'), JSON.stringify([saves, record.state, record.invalid]));
        await loadMine({ fresh: true });
        await new Promise((resolve) => setTimeout(resolve, 50));
        assert(saves === 1, `sent again unchanged: ${saves}`);
        await saveTemplate({ ...copy, title: 'Refused, put right' });
        assert(saves === 2, `a change goes again: ${saves}`);
    } finally {
        account.me = signedInAs;
        useTransport((...args) => (mockWanted() ? mockFetch(...args) : fetch(...args))); // as api.js has it
        db.useDatabase('stackapella');
    }
});

/** `body(server)` signed in on a device of its own, against an account that keeps songs as the server does (OwnTemplates.php, SaveTemplateRequest.php). */
async function withAccount(name, body) {
    await new Promise((resolve) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = request.onerror = resolve;
    });
    db.useDatabase(name);
    const was = account.me;
    account.me = { id: 'ac1', name: 'Ada' };
    const server = { songs: new Map(), gone: new Set(), asked: [], holdDelete: null, during: null };
    const json = (status, answer) => new Response(status === 204 ? null : JSON.stringify(answer), { status, headers: { 'Content-Type': 'application/json' } });
    useTransport(async (url, { method = 'GET', body: sent } = {}) => {
        const id = decodeURIComponent(url.split('/api/templates/')[1]?.split('?')[0] ?? '');
        server.asked.push(`${method} ${id}`);
        // What the person does while this request is out: it's asked once, and the answer is what the account says after.
        const during = server.during?.on === `${method} ${id === 'mine' ? id : 'song'}` ? server.during : null;
        if (during) {
            server.during = null;
            await during.does();
        }
        if (id === 'mine') return json(200, { data: [...server.songs.values()].map(({ template, ...item }) => item), meta: { nextCursor: null } });
        if (method === 'DELETE') {
            await server.holdDelete;
            if (server.songs.delete(id)) server.gone.add(id);
            return json(204);
        }
        if (method === 'PUT') {
            const change = JSON.parse(sent);
            if (!/^[0-9a-f-]{36}$/.test(change.changeId ?? '') || change.template?.id !== id || !['private', 'unlisted'].includes(change.visibility ?? 'private')) return json(422, { code: 'validation_failed', errors: { template: ['required'] } });
            if (server.gone.has(id)) return json(404, { code: 'not_found' });
            const imported = change.source === 'sheet-music' && change.rightsConfirmed === true;
            server.songs.set(id, { id, version: change.template.version, visibility: change.visibility, libraryOptIn: false, template: change.template, ...(imported ? { imported } : {}) });
            return json(200, { data: server.songs.get(id) });
        }
        const song = server.songs.get(id);
        return song ? json(200, { data: song }) : json(404, { code: 'not_found' });
    });
    try {
        await body(server);
    } finally {
        account.me = was;
        useTransport((...args) => (mockWanted() ? mockFetch(...args) : fetch(...args))); // as api.js has it
        db.useDatabase('stackapella');
    }
}
/** The Undo's time is over, for what's marked deleted here (as another tab, or an app from before `undoUntil`, would have it). */
const undoOver = async (id) => db.put('templates', { ...(await db.get('templates', id)), undoUntil: 0 });

test('creator: a sync while Undo shows never tells the account, and undone, the song is still here and there', () => withAccount('stackapella-test-undo', async (server) => {
    const copy = copyOf(await (await fetch('/templates/amazing-grace.json')).json(), 'Mine');
    await saveTemplate(copy);
    assert(server.songs.has(copy.id), 'on the account');
    const undo = await deleteTemplate(copy.id);
    await loadMine();
    assert(server.songs.has(copy.id) && !mine.list.length, `gone here, not there yet: ${server.asked}`);
    assert((await undo()) === copy.id, 'under its own id');
    await loadMine();
    assert(mine.list.length === 1 && mine.list[0].id === copy.id && mine.list[0].state === 'saved' && server.songs.size === 1 && !server.gone.size, 'here and there');
    // Not undone: the next sync after its time tells the account.
    await deleteTemplate(copy.id);
    await undoOver(copy.id);
    await loadMine();
    assert(!server.songs.size && !(await db.get('templates', copy.id)), 'gone here and there');
}));

test('creator: undone after the account deleted it, the song comes back as a new one, here and there', () => withAccount('stackapella-test-undo-late', async (server) => {
    const song = await (await fetch('/templates/amazing-grace.json')).json();
    const copy = copyOf(song, 'Mine');
    await saveTemplate(copy, { copiedFrom: song.id });
    const undo = await deleteTemplate(copy.id);
    await undoOver(copy.id);
    await loadMine(); // another tab's sync, say
    assert(server.gone.has(copy.id) && !(await db.get('templates', copy.id)), 'the account has deleted it');
    const id = await undo();
    await loadMine();
    await loadMine();
    assert(id !== copy.id && mine.list.length === 1 && mine.list[0].id === id && mine.list[0].state === 'saved', JSON.stringify(mine.list.map((r) => [r.id, r.state])));
    assert(server.songs.size === 1 && server.songs.get(id)?.template.title === 'Mine' && (await ownTemplate(id)).id === id, 'and on the account');
}));

test('creator: undone after a deletion whose answer was lost, the song comes back with its hum; still there, it stays as it is', () => withAccount('stackapella-test-undo-lost', async (server) => {
    const copy = copyOf(await (await fetch('/templates/amazing-grace.json')).json(), 'Hummed');
    await saveTemplate(copy);
    await db.put('audio', { hum: true }, `hum:${copy.id}`);
    // Its time over, asked to go, and the request never got there: undone, it's as it was.
    const first = await deleteTemplate(copy.id);
    await undoOver(copy.id);
    await first();
    await loadMine();
    assert(mine.list[0]?.id === copy.id && !(await db.get('templates', copy.id)).askedToGo, 'as it was');
    // The account did it, and the answer was lost.
    const second = await deleteTemplate(copy.id);
    await undoOver(copy.id);
    server.songs.delete(copy.id);
    server.gone.add(copy.id);
    await second();
    await loadMine();
    const [back] = mine.list;
    assert(mine.list.length === 1 && back.id !== copy.id && back.state === 'saved' && server.songs.has(back.id), JSON.stringify(mine.list.map((r) => [r.id, r.state])));
    for (const end = Date.now() + 5000; await db.get('audio', `hum:${copy.id}`); await new Promise((resolve) => setTimeout(resolve, 10))) if (Date.now() > end) break;
    assert((await db.get('audio', `hum:${back.id}`))?.hum && !(await db.get('audio', `hum:${copy.id}`)), 'its hum with it');
}));

test('creator: an Undo tapped once another account is here never puts the song in that one', () => withAccount('stackapella-test-undo-other', async (server) => {
    const copy = copyOf(await (await fetch('/templates/amazing-grace.json')).json(), "Ada's");
    await saveTemplate(copy);
    const undo = await deleteTemplate(copy.id);
    await db.remove('templates', copy.id); // forgetMine, as the next one signs in
    account.me = { id: 'ac2', name: 'Bo' };
    server.asked.length = 0;
    const back = await undo();
    const [kept] = await db.all('templates');
    assert(back === null && !mine.list.length && kept?.accountId === 'ac1' && !server.asked.some((one) => one.startsWith('PUT')), `it waits for Ada: ${server.asked}`);
}));

test('creator: deleted on one device and changed on another, the song comes back as a new one, once, and its old id still leads to it', () => withAccount('stackapella-test-changed-here', async (server) => {
    const copy = copyOf(await (await fetch('/templates/amazing-grace.json')).json(), 'Mine');
    await saveTemplate(copy);
    server.songs.delete(copy.id); // the other device
    server.gone.add(copy.id);
    await saveTemplate({ ...copy, title: 'Mine, changed' });
    assert(!mine.list.some((r) => r.state === 'invalid'), 'nothing alarming');
    await loadMine();
    await loadMine();
    const [back] = mine.list;
    assert(mine.list.length === 1 && back.id !== copy.id && back.state === 'saved' && server.songs.size === 1 && server.songs.get(back.id).template.title === 'Mine, changed', JSON.stringify(mine.list.map((r) => [r.id, r.state])));
    // A page or a draft that still says the old id: the same song, saved to once more, and no second one.
    assert((await ownTemplate(copy.id)).id === back.id, 'found by its old id');
    await saveTemplate({ ...copy, title: 'Mine, from a draft' });
    await loadMine();
    assert(mine.list.length === 1 && server.songs.size === 1 && server.songs.get(back.id).template.title === 'Mine, from a draft' && server.songs.get(back.id).version === back.template.version + 1, JSON.stringify([...server.songs.values()].map((one) => [one.id, one.version])));
    // Not changed here, it goes from here too.
    server.songs.delete(back.id);
    await loadMine();
    assert(!mine.list.length, 'gone');
}));

test('creator: another account signs in while a sync brings a song back: it waits on the device for its own', () => withAccount('stackapella-test-undo-switch', async (server) => {
    const copy = copyOf(await (await fetch('/templates/amazing-grace.json')).json(), "Ada's");
    await saveTemplate(copy);
    const undo = await deleteTemplate(copy.id);
    await undoOver(copy.id);
    let answer;
    server.holdDelete = new Promise((resolve) => (answer = resolve));
    const syncing = loadMine();
    while (!server.asked.some((one) => one.startsWith('DELETE'))) await new Promise((resolve) => setTimeout(resolve, 5));
    await undo();
    account.me = { id: 'ac2', name: 'Bo' };
    server.asked.length = 0;
    answer();
    await syncing;
    await loadMine();
    const [kept] = await db.all('templates');
    assert(!server.asked.some((one) => one.startsWith('PUT')) && !server.songs.size && kept?.accountId === 'ac1' && kept.pending && !mine.list.length, `${server.asked} ${kept?.accountId}`);
    account.me = { id: 'ac1', name: 'Ada' };
    await loadMine();
    assert(server.songs.size === 1 && mine.list.length === 1 && mine.list[0].state === 'saved', 'and goes to it');
}));

/** One of Ada's songs, saved to her account, as `change` leaves its record on the device. */
async function adasSong(title, change = {}) {
    const copy = copyOf(await (await fetch('/templates/amazing-grace.json')).json(), title);
    await saveTemplate(copy);
    await db.put('templates', { ...(await db.get('templates', copy.id)), ...change });
    return copy;
}
/** An edit that reaches the device and no further: another tab's, saved as the line is gone. */
const editHere = async (id, title) => {
    const now = await db.get('templates', id);
    await db.put('templates', { ...now, template: { ...now.template, title, version: now.savedVersion >= now.template.version ? now.template.version + 1 : now.template.version }, pending: true, updatedAt: Date.now() });
};
const titles = (server) => JSON.stringify([mine.list.map((r) => [r.template.title, r.state, r.pending]), [...server.songs.values()].map((one) => [one.template.title, one.version])]);
const isOnly = (server, title) => mine.list.length === 1 && mine.list[0].template.title === title && !mine.list[0].pending && server.songs.size === 1 && [...server.songs.values()][0].template.title === title;

for (const [what, setUp, on] of [
    ['one from before songs said whose they are, as the account lists its songs', async () => adasSong('Mine', { accountId: undefined }), 'GET mine'],
    ['one the account says more of (its state), as it lists its songs', async () => adasSong('Mine', { state: 'offline' }), 'GET mine'],
    ['one put back by an Undo, as the account lists its songs', async () => adasSong('Mine', { askedToGo: true }), 'GET mine'],
    ['one gone from the account with a change that waits', async (server) => {
        const copy = await adasSong('Mine');
        await editHere(copy.id, 'Mine, changed');
        server.songs.delete(copy.id);
        server.gone.add(copy.id);
        return copy;
    }, 'GET mine'],
    ['one gone from the account with nothing that waits', async (server) => {
        const copy = await adasSong('Mine');
        server.songs.delete(copy.id);
        server.gone.add(copy.id);
        return copy;
    }, 'GET mine'],
    ['one with a newer version on the account, as that comes down', async (server) => {
        const copy = await adasSong('Mine');
        const there = server.songs.get(copy.id);
        server.songs.set(copy.id, { ...there, version: 2, template: { ...there.template, version: 2, title: 'From the other device' } });
        return copy;
    }, 'GET song'],
    ['one that waits, as it goes up', async () => {
        const copy = await adasSong('Mine');
        await editHere(copy.id, 'Mine, changed');
        return copy;
    }, 'PUT song'],
    ['another song, as a deletion goes', async (server) => {
        const [copy, other] = [await adasSong('Mine'), await adasSong('Another')];
        await deleteTemplate(other.id);
        await undoOver(other.id);
        return copy;
    }, 'DELETE song'],
]) {
    test(`creator: a song edited in the middle of a sync keeps the edit, here and on the account: ${what}`, () => withAccount('stackapella-test-edit-meanwhile', async (server) => {
        const copy = await setUp(server);
        let done = false;
        server.during = { on, does: async () => ((done = true), editHere(copy.id, 'Edited meanwhile')) };
        await loadMine();
        assert(done, 'edited in the middle of it');
        assert(mine.list.some((r) => r.template.title === 'Edited meanwhile'), `here: ${titles(server)}`);
        await loadMine();
        await loadMine();
        assert(isOnly(server, 'Edited meanwhile'), titles(server));
    }));
}

test('creator: a song deleted while its first save is on its way is deleted on the account too, and Undo keeps it', () => withAccount('stackapella-test-deleted-meanwhile', async (server) => {
    for (const undone of [false, true]) {
        const copy = copyOf(await (await fetch('/templates/amazing-grace.json')).json(), 'Mine');
        let undo;
        server.during = { on: 'PUT song', does: async () => (undo = await deleteTemplate(copy.id)) };
        await saveTemplate(copy);
        assert(!mine.list.length && server.songs.size === 1, `gone here: ${titles(server)}`);
        if (undone) assert((await undo()) === copy.id, 'back');
        else await undoOver(copy.id);
        await loadMine();
        assert(undone ? isOnly(server, 'Mine') : !server.songs.size && !(await db.all('templates')).length, `undone ${undone}: ${titles(server)}`);
    }
}));

test('creator: a song that waits for its account is put away while someone else is signed in, and is there again when its own is back', () => withAccount('stackapella-test-put-away', async (server) => {
    const [waits, saved] = [await adasSong("Ada's, changed", { accountId: undefined }), await adasSong("Ada's, saved")];
    await editHere(waits.id, "Ada's, changed here");
    await db.put('templates', { ...(await db.get('templates', waits.id)), id: 'no-ones', template: { ...waits, id: 'no-ones', title: "No one's" }, savedVersion: 0 });
    const theirs = server.songs;
    account.me = { id: 'ac2', name: 'Bo' };
    server.songs = new Map();
    server.asked.length = 0;
    await forgetMine('ac1'); // as js/sync.js moveIn does
    const kept = await db.get('templates', waits.id);
    assert(kept?.accountId === 'ac1' && kept.template.title === "Ada's, changed here" && !(await db.get('templates', saved.id)), 'put away, and what is safe in the account is off the device');
    assert(mine.list.map((r) => r.id).join() === 'no-ones' && (await ownTemplate(waits.id)) === null && songsAway([], 'ac2', [], await db.all('templates')) === 1, `not shown, and counted: ${mine.list.map((r) => r.template.title)}`);
    const file = await saveTemplate({ ...waits, title: 'A file of the same id' });
    assert(file.id !== waits.id && !file.was, 'a song of its own');
    await deleteTemplate(file.id);
    server.asked.length = 0;
    assert((await setVisibility(waits.id, 'unlisted')) === null && (await deleteTemplate(waits.id)) === null, 'not to be changed');
    await loadMine();
    assert(JSON.stringify(await db.get('templates', waits.id)) === JSON.stringify(kept) && server.asked.filter((one) => one.startsWith('PUT')).join() === 'PUT no-ones', `never sent: ${server.asked}`);
    account.me = null; // signing out alone moves nothing
    for (const end = Date.now() + 5000; !mine.list.some((r) => r.id === waits.id) && Date.now() < end; ) await new Promise((resolve) => setTimeout(resolve, 5));
    assert(mine.list.some((r) => r.id === waits.id), 'shown with no one signed in');
    server.songs = theirs;
    account.me = { id: 'ac1', name: 'Ada' };
    await forgetMine('ac2');
    await loadMine();
    assert(server.songs.get(waits.id)?.template.title === "Ada's, changed here" && mine.list.length === 2 && mine.list.every((r) => r.state === 'saved'), titles(server));
}));

test('creator: once its account is deleted, a song that never reached it is no one\'s again, and goes to the next one who signs in', () => withAccount('stackapella-test-disowned', async (server) => {
    const [never, changed, saved] = [await adasSong('Never there', { savedVersion: 0, pending: true }), await adasSong('Changed'), await adasSong('Saved')];
    await editHere(changed.id, 'Changed here');
    await db.put('templates', { ...(await db.get('templates', never.id)), id: 'bos', accountId: 'ac2' });
    for (const id of server.songs.keys()) server.gone.add(id);
    server.gone.delete(never.id);
    server.songs.clear();
    await disownMine('ac1', true);
    assert((await db.get('templates', 'bos'))?.accountId === 'ac2', 'another account\'s is as it was');
    account.me = { id: 'ac2', name: 'Bo' };
    await forgetMine('ac1');
    await db.remove('templates', 'bos');
    await loadMine();
    assert(mine.list.map((r) => r.template.title).sort().join() === 'Changed here,Never there' && mine.list.every((r) => r.state === 'saved' && r.accountId === 'ac2'), JSON.stringify(mine.list.map((r) => [r.template.title, r.state, r.accountId])));
    assert(!(await db.get('templates', saved.id)) && (await ownTemplate(changed.id))?.title === 'Changed here', 'the one it had is a new song, found by its old id');
}));

test('creator: a deleted account\'s song that was all saved stays on the device: put away while someone is signed in, shown while no one is, and no one\'s once that is decided', () => withAccount('stackapella-test-kept-deleted', async (server) => {
    const saved = await adasSong('Saved', { accountId: undefined }); // from before songs said whose they are
    server.gone.add(saved.id);
    server.songs.clear();
    for (const time of [1, 2]) await disownMine('ac1', time === 1); // twice, as the app does (stores/cloud.js, accountDeleted)
    for (const me of ['ac2', 'ac3']) {
        account.me = null;
        await loadMine();
        for (const end = Date.now() + 5000; !mine.list.length && Date.now() < end; ) await new Promise((resolve) => setTimeout(resolve, 5));
        assert(mine.list.length === 1 && mine.list[0].template.title === 'Saved' && mine.list[0].accountId === DELETED && (await ownTemplate(saved.id))?.title === 'Saved', `shown before ${me}: ${titles(server)}`);
        account.me = { id: me, name: 'Bo' };
        await forgetMine('ac1');
        await disownMine(DELETED);
        await loadMine();
        const made = await db.all('templates');
        assert(!mine.list.length && made.length === 1 && !server.songs.size && (await ownTemplate(saved.id)) === null, `put away for ${me}: ${titles(server)}`);
        assert(songsDeleted([], [], me, made) === 1 && songsAway([], me, [], made) === 1 && songsDeleted([], [], null, made) === 0, 'counted');
    }
    await disownMine(DELETED, false, true); // SAVED_GO_ON
    await loadMine();
    assert(isOnly(server, 'Saved') && !server.songs.has(saved.id) && mine.list[0].accountId === 'ac3', `theirs who is here: ${titles(server)}`);
}));

test('creator: undone while the deletion is on its way, the song comes back too; an import only with its confirmed rights', () => withAccount('stackapella-test-undo-meanwhile', async (server) => {
    const song = await (await fetch('/templates/amazing-grace.json')).json();
    const mineToo = copyOf(song, 'From paper');
    await saveTemplate(mineToo, { source: 'sheet-music', rights: 'own-arrangement' });
    const undo = await deleteTemplate(mineToo.id);
    await undoOver(mineToo.id);
    let answer;
    server.holdDelete = new Promise((resolve) => (answer = resolve));
    const syncing = loadMine();
    while (!server.asked.some((one) => one.startsWith('DELETE'))) await new Promise((resolve) => setTimeout(resolve, 5));
    await undo();
    answer();
    await syncing;
    await loadMine();
    const [back] = mine.list;
    assert(mine.list.length === 1 && back.state === 'saved' && server.songs.get(back.id)?.imported === true, JSON.stringify([back?.state, [...server.songs.values()].map((s) => s.imported)]));
    // An import whose confirmation is on another device: kept here, never sent as a song of the ordinary kind.
    const record = await db.get('templates', back.id);
    const { source, rights, ...without } = record;
    await db.put('templates', { ...without, imported: true });
    const again = await deleteTemplate(back.id);
    await undoOver(back.id);
    await loadMine();
    await again();
    await loadMine();
    assert(mine.list.length === 1 && mine.list[0].template.title === 'From paper' && !server.songs.size, 'here, and not there');
}));

test('creator: the first note drawn into a part that isn\'t there yet adds the part (Write it; 31\'s port)', async () => {
    const { withNotes } = await import('/js/creator.js');
    const empty = { id: 'draft', key: 'C', timeSignature: '4/4', pickupBeats: 0, tempo: 90, sections: [], parts: [] };
    const next = withNotes(empty, 'soprano', [{ beat: 0, length: 1, pitch: 67 }]);
    const soprano = next.parts.find((p) => p.key === 'soprano');
    assert(soprano && soprano.guide.notes.length === 1 && soprano.melody === true, 'the soprano, with its note, the tune');
    const alto = withNotes(next, 'alto', [{ beat: 0, length: 1, pitch: 60 }]).parts.find((p) => p.key === 'alto');
    assert(alto && !alto.melody && alto.name === 'Alto', 'a second part is not the tune');
});

test('creator: a progression in the other mode resets the key, and the key step chooses again (31\'s port)', async () => {
    const { ChordsStep, ChordsKeyStep } = await import('/js/components/create/chords.js');
    let emitted = null;
    const vm = { draft: { template: { key: 'G', tempo: 90, timeSignature: '4/4' }, keyChosen: true, keyMidi: 55 }, $emit: (_, fields) => (emitted = fields) };
    ChordsStep.methods.choose.call(vm, { id: 'sad', name: 'x', bars: [['i']], mode: 'minor' });
    assert(emitted.template.key === 'Am' && emitted.keyChosen === false && emitted.keyMidi === null, 'the placeholder key, not chosen');
    ChordsStep.methods.choose.call({ ...vm, draft: { ...vm.draft, template: { ...vm.draft.template, key: 'D' } } }, { id: 'pop', name: 'x', bars: [['I']], mode: 'major' });
    assert(emitted.keyChosen === undefined, 'the same mode keeps the key chosen');
    assert(!ChordsKeyStep.template.includes('v-if="!range"'), 'the voice chooser stays, so a voice picked can be changed');
});

test('creator: a note worth a listen gets a safe fix (an octave slip back, a note outside the key into it), else none', () => {
    const G = { tonic: 7, minor: false };
    const at = (pitches) => pitches.map((pitch, i) => ({ beat: i, length: 1, pitch }));
    const slip = fixFor(at([67, 83, 69]), 1, G); // G4, B5, A4: the B an octave up
    assert(slip?.pitch === 71 && slip.reason === 'octave', `the slip: ${JSON.stringify(slip)}`);
    const low = fixFor(at([67, 57, 69]), 1, G); // A3 between G4 and A4: up an octave
    assert(low?.pitch === 69 && low.reason === 'octave', `the low slip: ${JSON.stringify(low)}`);
    const sharp = fixFor(at([67, 68, 71]), 1, G); // G#4 in G major: either way is in the key, toward B4 goes up
    assert(sharp?.pitch === 69 && sharp.reason === 'key', `out of the key, going up: ${JSON.stringify(sharp)}`);
    const down = fixFor(at([67, 68, 64]), 1, G); // the next note below: G
    assert(down?.pitch === 67, `out of the key, going down: ${JSON.stringify(down)}`);
    assert(fixFor(at([67, 69, 71]), 1, G) === null, 'an A in G, with its neighbours close: nothing to fix');
    assert(fixFor(at([69, 71, 72]), 2, { tonic: 9, minor: true }) === null, 'C in A minor is in the key');
    assert(fixFor(at([69, 68, 69]), 1, { tonic: 9, minor: true }) === null, 'the raised seventh in A minor stays');
});

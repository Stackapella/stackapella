// The backup file (js/backup.js): everything only on this device out as a ZIP and back in on another,
// added to what's there. In the tests' own databases, never the person's.
import * as db from '/js/db.js';
import { backupName, makeBackup, readBackup, restoreBackup } from '/js/backup.js';
import { loadProjects, openProject, projects, readsStaff } from '/js/stores/projects.js';
import { account } from '/js/stores/account.js';
import { deviceSummary } from '/js/device.js';
import { assert, test } from './harness.js';

async function fresh(name) {
    await new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
    db.useDatabase(name);
}

const lesson = (stars, at) => ({ stars, bestPercent: stars * 30, at });

test('backup: songs, takes, progress and course takes come back on another device, added to its own', async () => {
    try {
        await fresh('stackapella-backup-a');
        const take = Float32Array.from({ length: 4800 }, (_, i) => 0.5 * Math.sin(i / 9));
        await db.put('projects', { id: 'song-1', title: 'Kept', updatedAt: 100 });
        await db.put('projects', { id: 'song-2', title: 'Older here', updatedAt: 100 });
        await db.put('parts', { id: 'part-1', projectId: 'song-1', name: 'Lead', peaks: Float32Array.of(0.1, 0.5), frames: 4800, sampleRate: 48000 });
        await db.putAudio('part-1', take);
        await db.put('learning', { lessons: { a: lesson(3, 5), b: lesson(1, 5) }, xp: { total: 40, days: {} } }, 'progress');
        await db.put('learning', { line: [1, 2] }, 'course:a');
        await db.putAudio('course:a', take.slice(0, 480));
        const blob = await makeBackup(new Date(2026, 9, 31));
        assert(backupName(new Date(2026, 9, 31)) === 'stackapella-backup-2026-10-31.zip', backupName(new Date(2026, 9, 31)));

        await fresh('stackapella-backup-b');
        await db.put('projects', { id: 'song-2', title: 'Newer here', updatedAt: 200 });
        await db.put('learning', { lessons: { b: lesson(3, 9), c: lesson(2, 9) }, xp: { total: 10, days: {} } }, 'progress');
        const restored = await restoreBackup(await readBackup(new Uint8Array(await blob.arrayBuffer())));
        assert(restored.songs === 1 && restored.lessons === 2, `brought back ${JSON.stringify(restored)}`);
        assert((await db.get('projects', 'song-1'))?.title === 'Kept', 'the song');
        assert((await db.get('projects', 'song-2')).title === 'Newer here', 'a newer copy here is kept');
        const part = await db.get('parts', 'part-1');
        assert(part.peaks instanceof Float32Array && part.peaks.length === 2, 'the part, peaks as they were');
        const back = await db.getAudio('part-1');
        assert(back?.length === 4800 && Math.abs(back[100] - take[100]) < 1e-4, 'the take, sample for sample');
        const progress = await db.get('learning', 'progress');
        assert(progress.lessons.a.stars === 3 && progress.lessons.b.stars === 3 && progress.lessons.c.stars === 2 && progress.xp.total === 40, 'progress merged, the best of each');
        assert((await db.get('learning', 'course:a'))?.line?.length === 2 && (await db.getAudio('course:a'))?.length === 480, 'the course take and its line');
    } finally {
        db.useDatabase('stackapella');
    }
});

test('backup: a take in the file is one still to go up, whatever account it was on; a friend\'s song stays as it was', async () => {
    try {
        await fresh('stackapella-backup-a');
        const synced = (id, projectId) => ({ id, projectId, takeId: `${id}-take`, syncedTakeId: `${id}-take`, takeWaiting: 'storage_limit', takeRefused: { id: `${id}-take` }, backFor: `${id}-take`, version: 3, frames: 480, sampleRate: 48000 });
        await db.put('projects', { id: 'own', title: 'Own', version: 5, accountId: 'ann', updatedAt: 100 });
        await db.put('projects', { id: 'theirs', title: 'Theirs', version: 5, shared: { role: 'singer' }, updatedAt: 100 });
        await db.put('parts', synced('sung', 'own'));
        await db.put('parts', synced('silent', 'own'));
        await db.put('parts', synced('friend', 'theirs'));
        for (const id of ['sung', 'friend']) await db.putAudio(id, new Float32Array(480).fill(0.25));
        const blob = await makeBackup();
        await fresh('stackapella-backup-b');
        await restoreBackup(await readBackup(new Uint8Array(await blob.arrayBuffer())));
        const [sung, silent, friend] = await Promise.all(['sung', 'silent', 'friend'].map((id) => db.get('parts', id)));
        assert(sung.syncedTakeId === null && !sung.takeWaiting && !sung.takeRefused && !sung.backFor && sung.takeId === 'sung-take', JSON.stringify(sung));
        assert(silent.syncedTakeId === 'silent-take' && friend.syncedTakeId === 'friend-take', 'nothing to send for these');
        assert(!('accountId' in (await db.get('projects', 'own'))), 'whose it was');
    } finally {
        db.useDatabase('stackapella');
    }
});

test('backup: another account\'s songs, and one on its way out or back, are in no list, open nowhere and go in no backup; the device\'s delete counts them', async () => {
    const was = account.me;
    try {
        await fresh('stackapella-backup-a');
        for (const [id, more] of [['his', { accountId: 'ben' }], ['no-ones', {}], ['hers', { accountId: 'ann' }], ['leaving', { accountId: 'ann', awayFor: { account: 'ann', outbox: [] } }], ['coming', { accountId: 'ben', awayFor: { account: 'ben', outbox: [] } }], ['friends', { shared: { role: 'singer' }, awayFor: { account: 'ann', outbox: [] } }]]) {
            await db.put('projects', { id, title: id, createdAt: 1, updatedAt: 1, ...more });
            await db.put('parts', { id: `${id}-part`, projectId: id, order: 1, name: 'Alto', frames: 480, sampleRate: 48000 });
        }
        await db.put('meta', { project: {}, parts: [], outbox: [] }, 'away:ann:gone');
        await db.put('meta', { project: {}, parts: [], outbox: [] }, 'away:deleted-account:theirs');
        account.me = { id: 'ben' };
        await loadProjects();
        assert(String(projects.all.map((song) => song.id).sort()) === 'his,no-ones', `listed: ${projects.all.map((song) => song.id)}`);
        assert(!(await openProject('hers')) && !(await openProject('leaving')) && !(await openProject('coming')) && (await openProject('his')), 'opened');
        const saved = await readBackup(new Uint8Array(await (await makeBackup()).arrayBuffer()));
        const text = JSON.stringify(saved.records ?? saved.data ?? saved);
        assert(text.includes('no-ones-part') && !/hers|leaving|coming|friends/.test(text), text.slice(0, 400));
        assert((await deviceSummary('ben')).away === 3, `his count: ${(await deviceSummary('ben')).away}`);
        assert((await deviceSummary('ben')).fromDeleted === 1 && (await deviceSummary(null)).fromDeleted === 1, 'a deleted account\'s, on their own');
        assert((await deviceSummary(null)).away === 4, `signed out: ${(await deviceSummary(null)).away}`);
        assert((await readsStaff('none')) === false, 'their view');
    } finally {
        account.me = was;
        db.useDatabase('stackapella');
        await loadProjects();
    }
});

test('backup: put back over another account\'s copy that\'s still on its way out, that copy stays as it is, and the rest of the file comes', async () => {
    try {
        await fresh('stackapella-backup-a');
        const file = (id, title) => ({ id, title, updatedAt: 500 });
        for (const id of ['stuck', 'other']) {
            await db.put('projects', file(id, 'From the file'));
            await db.put('parts', { id: `${id}-part`, projectId: id, name: 'Alto', frames: 480, sampleRate: 48000 });
            await db.putAudio(`${id}-part`, new Float32Array(480).fill(0.5));
        }
        const blob = await makeBackup();
        await fresh('stackapella-backup-b');
        const hers = { id: 'stuck', title: 'Hers', updatedAt: 100, accountId: 'ann', awayFor: { account: 'ann', outbox: [{ key: 'part:stuck-part' }] } };
        await db.put('projects', hers);
        await db.put('parts', { id: 'stuck-part', projectId: 'stuck', name: 'Hers', takeId: 'only-here', frames: 480, sampleRate: 48000 });
        await db.putAudio('stuck-part', new Float32Array(480).fill(0.25));
        const restored = await restoreBackup(await readBackup(new Uint8Array(await blob.arrayBuffer())));
        assert(restored.songs === 1 && (await db.get('projects', 'other'))?.title === 'From the file', `brought back ${restored.songs}`);
        assert(JSON.stringify(await db.get('projects', 'stuck')) === JSON.stringify(hers) && (await db.get('parts', 'stuck-part')).takeId === 'only-here', 'hers, as it was');
        assert(Math.abs((await db.getAudio('stuck-part'))[9] - 0.25) < 1e-3, 'and its sound');
    } finally {
        db.useDatabase('stackapella');
    }
});

test('backup: a take that\'s only in the file, put back in a friend\'s song, is said to be of whoever puts it back; with no one signed in, that\'s said later', async () => {
    const was = account.me;
    try {
        await fresh('stackapella-backup-a');
        await db.put('projects', { id: 'theirs', title: 'Theirs', version: 5, shared: { role: 'singer', owner: { id: 'cat', name: 'Cat' } }, updatedAt: 100 });
        const sung = { projectId: 'theirs', version: 3, frames: 480, sampleRate: 48000, createdBy: { id: 'ann', name: 'Ann' }, sungBy: 'ann' };
        await db.put('parts', { ...sung, id: 'new', takeId: 'new-take', syncedTakeId: 'old-take', keptTakes: [{ takeId: 'k1', synced: false, by: 'ann', frames: 480 }, { takeId: 'k2', synced: true, by: 'ann', frames: 480 }] });
        await db.put('parts', { ...sung, id: 'sent', takeId: 'sent-take', syncedTakeId: 'sent-take' });
        for (const id of ['new', 'sent']) await db.putAudio(id, new Float32Array(480).fill(0.25));
        const blob = await makeBackup();
        for (const me of ['ben', null]) {
            await fresh('stackapella-backup-b');
            account.me = me && { id: me, name: 'Ben' };
            await restoreBackup(await readBackup(new Uint8Array(await blob.arrayBuffer())));
            const [one, sent] = [await db.get('parts', 'new'), await db.get('parts', 'sent')];
            assert(one.sungBy === me && one.keptTakes[0].by === me && one.keptTakes[1].by === null && sent.sungBy === null, `${me}: ${JSON.stringify([one, sent])}`);
            assert((await db.get('projects', 'theirs')).restored === !me, `${me}: ${JSON.stringify(await db.get('projects', 'theirs'))}`);
        }
    } finally {
        account.me = was;
        db.useDatabase('stackapella');
    }
});

test('backup: a song of another account\'s says whose it was, and which of it a friend sang; put back in its own, there\'s nothing to say', async () => {
    const was = account.me;
    try {
        await fresh('stackapella-backup-a');
        await db.put('projects', { id: 'own', title: 'Own', version: 5, accountId: 'ann', updatedAt: 100 });
        const sung = { projectId: 'own', version: 3, frames: 480, sampleRate: 48000 };
        await db.put('parts', { ...sung, id: 'hers', takeId: 'h', syncedTakeId: 'h', createdBy: null });
        await db.put('parts', { ...sung, id: 'cats', takeId: 'c', syncedTakeId: 'c', createdBy: { id: 'cat', name: 'Cat' } });
        await db.put('parts', { ...sung, id: 'over', takeId: 'o', syncedTakeId: null, sungBy: 'ann', createdBy: { id: 'cat', name: 'Cat' } });
        for (const id of ['hers', 'cats', 'over']) await db.putAudio(id, new Float32Array(480).fill(0.25));
        account.me = { id: 'ann', name: 'Ann' };
        const blob = await makeBackup();
        // The last: a file from before songs said whose they are.
        for (const [me, restored, cats, older] of [['ann', false, null], ['ben', 'ann', 'cat'], [null, 'ann', 'cat'], ['ann', true, 'cat', true]]) {
            await fresh('stackapella-backup-b');
            account.me = me && { id: me, name: me };
            const file = await readBackup(new Uint8Array(await blob.arrayBuffer()));
            if (older) for (const song of file.index.records.projects) delete song.accountId;
            await restoreBackup(file);
            const song = await db.get('projects', 'own');
            const by = await Promise.all(['hers', 'cats', 'over'].map(async (id) => (await db.get('parts', id)).sungBy));
            assert(song.restored === restored && (song.accountId ?? null) === me && JSON.stringify(by) === JSON.stringify([null, cats, null]), `${me}: ${song.restored}, ${JSON.stringify(by)}`);
        }
    } finally {
        account.me = was;
        db.useDatabase('stackapella');
    }
});

test('backup: a file that is not one, or from a newer app, is refused', async () => {
    const codeOf = (promise) => promise.then(() => null, (error) => error.code);
    assert((await codeOf(readBackup(new TextEncoder().encode('hello')))) === 'not_backup', 'any other file');
    const { zip } = await import('/js/zip.js');
    const newer = zip([{ name: 'stackapella-backup.json', bytes: new TextEncoder().encode(JSON.stringify({ app: 'stackapella', kind: 'backup', format: 99, records: {} })) }]);
    assert((await codeOf(readBackup(new Uint8Array(await newer.arrayBuffer())))) === 'newer_backup', 'a newer format');
});

test('backup: a song of one\'s own from another account\'s backup is a new song of whoever restores it, once; another account\'s that waits here is neither kept in a backup nor replaced', async () => {
    const was = account.me;
    const song = (id, title, more = {}) => ({ id, template: { id, title, version: 2 }, visibility: 'private', savedVersion: 2, pending: false, state: 'saved', deleted: false, updatedAt: 500, ...more });
    try {
        await fresh('stackapella-backup-a');
        account.me = { id: 'ann', name: 'Ann' };
        for (const record of [song('hers', 'Hers', { accountId: 'ann' }), song('waits', 'From the file', { accountId: 'ann' }), song('bens', "Ben's", { accountId: 'ben' })]) await db.put('templates', record);
        const blob = await makeBackup();
        await fresh('stackapella-backup-b');
        account.me = { id: 'ben', name: 'Ben' };
        const waiting = song('waits', 'Waits for Ann', { accountId: 'ann', pending: true, updatedAt: 100 });
        await db.put('templates', waiting);
        for (const time of [1, 2]) {
            await restoreBackup(await readBackup(new Uint8Array(await blob.arrayBuffer())));
            const [back, ...more] = (await db.all('templates')).filter((record) => record.id !== 'waits');
            assert(!more.length && back.template.title === 'Hers' && back.id !== 'hers' && back.template.id === back.id && !back.accountId && back.savedVersion === 0 && back.pending, `time ${time}: ${JSON.stringify([back, ...more])}`);
            assert(JSON.stringify(await db.get('templates', 'waits')) === JSON.stringify(waiting), 'what waits here stays');
        }
        account.me = { id: 'ann', name: 'Ann' };
        await restoreBackup(await readBackup(new Uint8Array(await blob.arrayBuffer())));
        assert((await db.get('templates', 'waits')).template.title === 'From the file', 'her own is as in the file');
    } finally {
        account.me = was;
        db.useDatabase('stackapella');
    }
});

// Day one's note (js/day-one-note.js): kept on this device for the first week's card, and gone 14 days after it was kept,
// when anything reads it, including the app's open (js/funnel.js arrive) when the card is never opened.
import { assert, test } from './harness.js';
import { dayOneNote, keepDayOne } from '/js/day-one-note.js';
import { arrive } from '/js/funnel.js';
import { get, put, remove } from '/js/db.js';
import { local } from '/js/storage.js';

const DAY = 86400000;
const clip = { samples: new Float32Array([0.1, -0.1, 0.2]), sampleRate: 48000 };

async function aside(run) {
    const note = await get('meta', 'dayOneNote').catch(() => null);
    const funnel = local.get('stackapella.funnel');
    try {
        await remove('meta', 'dayOneNote');
        await run();
    } finally {
        await remove('meta', 'dayOneNote');
        if (note) await put('meta', note, 'dayOneNote');
        if (funnel === null) local.remove('stackapella.funnel');
        else local.set('stackapella.funnel', funnel);
    }
}

test('day one note: kept on this device, still there on day 13, gone 14 days after it was kept', () =>
    aside(async () => {
        const at = Date.parse('2026-11-20T18:00:00Z');
        await keepDayOne(clip, 60, at);
        assert((await dayOneNote(at + 13 * DAY))?.note === 60, 'day 13: kept');
        assert((await dayOneNote(at + 14 * DAY)) === null, 'day 14: gone');
        assert((await get('meta', 'dayOneNote')) == null, 'deleted, not just hidden');
    }));

test('day one note: the app opening on day 14 or later deletes it, the first week card unopened', () =>
    aside(async () => {
        const kept = Date.now() - 15 * DAY;
        await keepDayOne(clip, 60, kept);
        local.set('stackapella.funnel', JSON.stringify({ arrived: new Date(kept).toISOString().slice(0, 10), dayOne: 'note' }));
        arrive({ query: new URLSearchParams() });
        let left = true;
        for (let i = 0; i < 40 && left; i++) {
            await new Promise((r) => setTimeout(r, 25));
            left = (await get('meta', 'dayOneNote')) != null;
        }
        assert(!left, 'gone after the open');
    }));

test('day one note: an open in the first week keeps it', () =>
    aside(async () => {
        const kept = Date.now() - 3 * DAY;
        await keepDayOne(clip, 62, kept);
        local.set('stackapella.funnel', JSON.stringify({ arrived: new Date(kept).toISOString().slice(0, 10), dayOne: 'note' }));
        arrive({ query: new URLSearchParams() });
        await new Promise((r) => setTimeout(r, 200));
        assert((await get('meta', 'dayOneNote'))?.note === 62, 'still kept on day 3');
    }));

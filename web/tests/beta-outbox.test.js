// Beta takes on their way to Hillel (js/beta-outbox.js): a take is sent as from the song's start.
import { alignedTake, discard, enqueue, sentBefore } from '/js/beta-outbox.js';
import { assert, test } from './harness.js';

test('beta outbox: a take recorded from the start is sent as it is', () => {
    const take = new Float32Array([1, 2, 3]);
    assert(alignedTake(take, { offsetSeconds: 0, nudgeSeconds: 0, sampleRate: 48000 }) === take, 'unchanged');
});

test('beta outbox: a take recorded later is padded with silence, to the frame', () => {
    const out = alignedTake(new Float32Array([1, 2]), { offsetSeconds: 0.5, nudgeSeconds: 0.25, sampleRate: 8 });
    assert(out.length === 8 && out[5] === 0 && out[6] === 1 && out[7] === 2, Array.from(out).join());
});

test('beta outbox: a take nudged earlier loses what came before the start', () => {
    const out = alignedTake(new Float32Array([1, 2, 3, 4]), { offsetSeconds: 0, nudgeSeconds: -0.25, sampleRate: 8 });
    assert(out.length === 2 && out[0] === 3, Array.from(out).join());
});

test('beta outbox: the same sound sent before is known again, another take of the part is not', async () => {
    const id = `test-${crypto.randomUUID()}`;
    const take = Float32Array.from({ length: 480 }, (_, i) => Math.sin(i / 9) / 3);
    assert((await sentBefore(id, take)) === null, 'never sent');
    const kept = await enqueue({ assignmentId: id, templateId: 'x', partKey: 'soprano', templateVersion: 1, key: 'C', samples: take, sampleRate: 48000, latencyFrames: 0, device: '', mic: '' });
    try {
        assert((await sentBefore(id, take.slice())) > 0, 'in line to go');
        assert((await sentBefore(id, take.map((v) => v * 0.9))) === null, 'another take');
        assert((await sentBefore(`${id}-other`, take)) === null, 'another part');
    } finally {
        await discard(kept);
    }
    assert((await sentBefore(id, take)) === null, 'taken out before it went');
});

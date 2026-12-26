// A part's earlier takes, kept on the device: where the sound of one is, and what its part says of it (js/stores/projects.js, js/sync.js).

/** Where a kept take's audio is (the audio store, beside the parts' current takes). */
export const keptKey = (takeId) => `take:${takeId}`;

/** A part's current take as a kept one: its id, whether the account has it, and how to play and show it. */
export function keptFrom(part) {
    return {
        takeId: part.takeId ?? crypto.randomUUID(),
        synced: !!part.takeId && part.takeId === part.syncedTakeId,
        by: part.sungBy, // who sang it, while it's only here; null: no one was signed in
        recordedAt: part.recordedAt ?? part.updatedAt ?? null,
        frames: part.frames,
        sampleRate: part.sampleRate,
        framesPerPeak: part.framesPerPeak ?? null,
        peaks: part.peaks ?? null,
        offsetSeconds: part.offsetSeconds ?? 0,
        score: part.score ?? null,
    };
}

// Kept warm-ups' merge (js/warmup.js), on its own so course.js's progress merge, on every first screen, doesn't bring the
// warm-up builder with it (the app prefetch budget, 2026-12-26). Pure.

export const NAME_LENGTH = 40; // a warm-up's name, at most

/**
 * Kept warm-ups from two places (this device and the account, or two devices) as one list: by code,
 * the newer of keeping and removing wins (a removal is kept as `removedAt`, so another device's copy
 * can't bring it back), newest first, at most 40 entries with the removed ones. Pure.
 */
export function mergeWarmups(mine = [], theirs = []) {
    const stamp = (w) => Math.max(w.keptAt ?? 0, w.removedAt ?? 0);
    const byCode = new Map();
    for (const w of [...(theirs ?? []), ...(mine ?? [])]) {
        if (typeof w?.code !== 'string') continue;
        const had = byCode.get(w.code);
        if (!had || stamp(w) >= stamp(had)) byCode.set(w.code, { code: w.code, name: String(w.name ?? '').slice(0, NAME_LENGTH), keptAt: w.keptAt ?? 0, ...(w.removedAt ? { removedAt: w.removedAt } : {}) });
    }
    return [...byCode.values()].sort((a, b) => stamp(b) - stamp(a)).slice(0, 40);
}

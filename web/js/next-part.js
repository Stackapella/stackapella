// The next part of your song (docs/build-plan-2026-11-23.md, section 4; Hillel's yes, 2026-11-26; behind `next_part`):
// a song with some of its parts sung by you names the next one to sing, on Home's song card, and opens Sing on it over
// your own kept parts, with Hear it first (the first week's harmony line's shape, change 5). Pure, for the tests.
//
// Which part: one you haven't sung, the one that fits your range at the song's key as it stands (your kept takes fix
// the key, so no key shift is offered); else one that fits an octave off; else the closest; between equals, the
// song's own order. With no range known, or one too narrow to judge, the first part you haven't sung.

/** A range narrower than a fifth (one note found, say) doesn't say what fits (as Sing's FIT_SPAN). */
export const FIT_SPAN = 7;

/** Semitones of `low`..`high` outside the singer's range. */
const outside = (singer, low, high) => Math.max(0, singer.low - low) + Math.max(0, high - singer.high);

/**
 * The part to sing next: `{ key, fits }`, or null when nothing's sung yet or every part is.
 * - `parts`: the song's parts in its order, `{ key, range: { low, high } | null }` (the catalogue's or the template's).
 * - `sung`: the part keys with your takes (stores/projects.js yourParts).
 * - `range`: your range `{ low, high }` (MIDI), or null.
 * - `transpose`: the song's key move, in semitones, as the project has it.
 * `fits` is true only when the part sits inside your range at the song's key.
 */
export function nextPart({ parts, sung, range = null, transpose = 0 }) {
    const open = (parts ?? []).filter((p) => p?.key && !sung.includes(p.key));
    if (!sung.length || !open.length) return null;
    if (!range || range.high - range.low < FIT_SPAN) return { key: open[0].key, fits: false };
    const ranked = open.map((part, order) => {
        if (!part.range) return { part, order, rank: Infinity };
        const at = (octave) => outside(range, part.range.low + transpose + octave, part.range.high + transpose + octave);
        const plain = at(0);
        const octaveOff = Math.min(at(-12), at(12));
        return { part, order, rank: plain === 0 ? 0 : octaveOff === 0 ? 1 : 2 + plain };
    });
    ranked.sort((a, b) => a.rank - b.rank || a.order - b.order);
    return { key: ranked[0].part.key, fits: ranked[0].rank === 0 };
}

/** A song reaching `n` parts sung (2 to 8), for the parts_n:<n> count; else null. */
export const partsCountKind = (n) => (n >= 2 && n <= 8 ? `parts_n:${n}` : null);

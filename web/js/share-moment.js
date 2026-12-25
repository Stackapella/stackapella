// When a lesson offers its Share (docs/design-rules.md, "Sharing in lessons"; Hillel: "provide options to share while
// doing lessons to help with organic growth, don't make it annoying"): only at an earned, proud moment, and at most once a
// session (this tab's visit). The first moment that asks claims the session's one invitation; the same moment asking again
// (its screen redrawn) keeps it; any other moment that session gets none. Nothing here sends or keeps anything about who.

import { session } from './storage.js';
import { claimOffer } from './ask-ledger.js';

const KEY = 'stackapella.shareMoment';

/**
 * Whether moment `id` (a lesson's end, a unit's, a Then and now) may offer Share: the session's first to ask, or the one that
 * did, and only while the offers' shared budget (ask-ledger.js claimOffer) has room on `screen` and in the session.
 */
export function claimShare(id, screen = id) {
    const held = session.get(KEY);
    if (held !== null && held !== undefined && held !== id) return false;
    if (!claimOffer(`share:${id}`, screen)) return false;
    if (held === null || held === undefined) session.set(KEY, id);
    return true;
}

/** For the tests: the session as new. */
export function forgetShare() {
    session.remove(KEY);
}

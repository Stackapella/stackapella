// Which songs Send it to someone offers (components/gift-card.js has the card and the sheet): small, so the song sheet
// (components/song-sheet.js) can ask without carrying the card drawing on Home's first screen.

import { account } from './stores/account.js';

/** The song sheet's way in (Start, then the gift waits in Share), kept for the tab: a song id, never a name. */
export const GIFT_INTENT = 'stackapella.giftFor';

/** Whether Send it to someone is on here. */
export const giftsOn = () => !!account.config?.gifts;

/** A song's gift kind (birthday, carol or hanukkah) when the server offers it here, else null. */
export function giftKind(templateId) {
    if (!giftsOn() || !templateId) return null;
    return (account.config?.giftSongs ?? []).find((song) => song.id === templateId)?.kind ?? null;
}

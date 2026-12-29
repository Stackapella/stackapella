// Whether Play along is offered, apart from its chords and diagrams (play-along.js): Home asks only this.

import { account } from './stores/account.js';

/** The switch: Play along is offered at all (auth.config playAlong, the play_along switch; staff first). */
export const playAlongOffered = () => !!account.config?.playAlong;

// The song sheet's Play along, and a ?play= link's (this tab only, a song id): Sing opens that song in the whole-song way, Words view.
export const PLAY_INTENT = 'stackapella.playAlongFor';

// The song of a ?play= link, read as the app loads: the address loses both (play-along.js, Home's openLinked), in either order.
const asked = new URLSearchParams(location.search);
let linkSong = asked.has('play') ? asked.get('song') : null;

/** Whether this tab came by a link to play this song (?song=amazing-grace&play=ukulele): true once. */
export function cameToPlay(song) {
    if (!linkSong || linkSong !== song) return false;
    linkSong = null;
    return true;
}

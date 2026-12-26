// Whether Play along is offered, apart from its chords and diagrams (play-along.js): Home asks only this.

import { account } from './stores/account.js';

/** The switch: Play along is offered at all (auth.config playAlong, the play_along switch; staff first). */
export const playAlongOffered = () => !!account.config?.playAlong;

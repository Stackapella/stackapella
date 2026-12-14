// Our host's clips in beginner unit 1 (docs/human-voice-plan.md): the hello, and every other there. Held while the first song's
// launch was read, then on (Hillel, 2026-12-14: "Lets make Daneilla's new audio live now, i don't mind about not comparing
// stats"), as every other unit and course plays its clips once accepted. ?hello=1 still opens lesson 1 on the screen that has
// the hello (Hear it first) in a tab; with the switch on, ?hello=0 no longer holds them: read as the app starts. The site's lesson pages have the same hold: server/config/beta.php unit_one_voices.

import { session } from './storage.js';

/** The one switch. */
export const UNIT_1_VOICES = true;
const PREVIEW = 'stackapella.hello'; // this tab previews them: '1'

const asked = new URLSearchParams(location.search).get('hello');
if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');

/** Whether this tab previews them. */
export const helloPreview = () => session.get(PREVIEW) === '1';

export const unit1VoicesOn = () => UNIT_1_VOICES || helloPreview();

// Our host's clips in beginner unit 1 (docs/human-voice-plan.md): the hello, and every other there. An accepted take is live at
// once, so they're held until 12-18, two days after the first song's launch and past the reads of 12-13 and 12-15;
// every other unit and course plays its clips as they're accepted. ?hello=1 previews them in a tab, with lesson 1's first
// screen that has the hello, and 0 stops: read as the app starts, so a link to any screen will do. The site's lesson pages have the same hold: server/config/beta.php unit_one_voices.

import { session } from './storage.js';

/** The one switch. */
export const UNIT_1_VOICES = false;
const PREVIEW = 'stackapella.hello'; // this tab previews them: '1'

const asked = new URLSearchParams(location.search).get('hello');
if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');

/** Whether this tab previews them. */
export const helloPreview = () => session.get(PREVIEW) === '1';

export const unit1VoicesOn = () => UNIT_1_VOICES || helloPreview();

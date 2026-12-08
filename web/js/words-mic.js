// On your own in Sing's Words and Staff views opens the mic, so the lane over them shows your voice (Hillel's yes, 2026-12-08).
// Off until it's been tried on an iPhone, with and without Bluetooth (the mic opening can change the sound there);
// ?wordsmic=1 previews it in a tab, and 0 stops. Read as the app starts, so a link to any screen will do.

import { session } from './storage.js';

/** The one switch. */
export const WORDS_MIC = false;
const PREVIEW = 'stackapella.wordsMic'; // this tab previews it: '1'
const REFUSED = 'stackapella.wordsMicNo'; // this tab said no to the mic for singing along: '1'

const asked = new URLSearchParams(location.search).get('wordsmic');
if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');

export const wordsMicOn = () => WORDS_MIC || session.get(PREVIEW) === '1';

/** Someone who said no isn't asked again in this tab just for singing along: the song plays on as it did before. */
export const micRefused = () => session.get(REFUSED) === '1';
export const refuseMic = () => session.set(REFUSED, '1');

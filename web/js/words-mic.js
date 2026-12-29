// On your own in Sing's Words and Staff views opens the mic, so the lane over them shows your voice (Hillel's yes, 2026-12-08).
// On for everyone since 2026-12-29 (Hillel: "everything possible live now"). Still to be heard on an iPhone, with and without
// Bluetooth: the mic opening can change the sound there, as it does in Notes.

import { session } from './storage.js';

/** The one switch. */
export const WORDS_MIC = true;
const REFUSED = 'stackapella.wordsMicNo'; // this tab said no to the mic for singing along: '1'

export const wordsMicOn = () => WORDS_MIC;

/** Someone who said no isn't asked again in this tab just for singing along: the song plays on as it did before. */
export const micRefused = () => session.get(REFUSED) === '1';
export const refuseMic = () => session.set(REFUSED, '1');

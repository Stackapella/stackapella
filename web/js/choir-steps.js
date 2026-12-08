// The AI choir's steps up to a take, for its funnel (anonymous daily totals; docs/growth, ai-voice 2026-12-03): oc_step:signin,
// :terms, :email (the stop that asks them to confirm it), :headphones, :ready (the first-note step) and :take, each once a
// device a local day as it's shown; a step skipped (signed in, terms agreed) sends nothing. oc_step:signed_in is once a
// device: one that saw the sign-in card has come back signed in, whatever the day. What's kept here is only whether.

import { dayOf } from './course.js';
import { local } from './storage.js';
import { count } from './usage.js';

const key = (step) => `stackapella.ocStep.${step}`;
const SIGN_IN_SEEN = 'stackapella.ocSignInSeen';

/** `step` is on screen: counted once a device a day. */
export function stepShown(step) {
    if (step === 'signin' && !local.get(key('signed_in'))) local.set(SIGN_IN_SEEN, '1');
    const today = dayOf();
    if (local.get(key(step)) === today) return;
    local.set(key(step), today);
    count(`oc_step:${step}`);
}

/** The AI choir's page opened by someone signed in: counted once, on a device that had shown its sign-in card. */
export function signedInShown() {
    if (!local.get(SIGN_IN_SEEN) || local.get(key('signed_in'))) return;
    local.set(key('signed_in'), '1');
    local.remove(SIGN_IN_SEEN);
    count('oc_step:signed_in');
}

/** A take begun: counted only where the first-note step showed today (so :take is out of :ready), however often they sing. */
export function takeBegun() {
    if (local.get(key('ready')) === dayOf()) stepShown('take');
}

// The home page's Play answers from the moment it can be seen. Its handlers come with two modules (js/public/mixer.js, the player;
// js/public/landing.js, the big buttons that press the player's own), after the page is drawn, and a press before then was
// lost. So this small plain script runs in the head, before there is a button (pages/landing.blade.php):
// - a press before the player is up is kept: the page says it's loading at once, and sound is let in inside the press itself, as
//   browsers ask; mixer.js carries it out as it comes up (take). A second press takes it back, as one does while the voices load;
// - a big button's press before landing.js is up (data-lnf-ready on the root) presses the player's own;
// - then it stays out of the way.
// Tested in tests/early-press.test.js and tests/flows/landing_page.py.
(() => {
    let context = null; // the page's AudioContext, once a press has made it: the player takes it over
    let kept = null; // the player's root, while a press waits for it
    let loaded = false; // the page is whole: a player that isn't up by now won't come, so nothing is kept for it

    function letSoundIn() {
        try {
            if ('audioSession' in navigator) navigator.audioSession.type = 'playback';
            context ??= new AudioContext({ latencyHint: 'playback' });
            context.resume().catch((error) => console.warn('Sound waits for the next press', error)); // i18n-ignore
        } catch (error) {
            console.warn('The player will make its sound itself', error); // i18n-ignore
        }
    }
    function keep(root) {
        kept = root;
        root?.setAttribute('data-loading', '');
    }
    function letGo() {
        kept?.removeAttribute('data-loading');
        kept = null;
    }

    document.addEventListener('click', (event) => {
        const button = event.target.closest?.('[data-lnf-play], [data-play]');
        const root = button?.closest('[data-player]');
        if (!root) return;
        const up = root.hasAttribute('data-ready');
        if (up && (button.matches('[data-play]') || root.hasAttribute('data-lnf-ready'))) return; // its own handler has it
        event.stopPropagation(); // this press is answered here, once
        if (up) root.querySelector('[data-play]')?.click();
        else if (kept) letGo();
        else if (!loaded) {
            letSoundIn();
            keep(root);
        }
    }, true);
    // Every module has run by now. A player that isn't up couldn't load: the page stops saying it's coming.
    window.addEventListener('load', () => {
        loaded = true;
        letGo();
    });

    window.stackapellaPress = {
        /** For the player at `root`, as it comes up: { context, pressed }, the sound a press let in (or null), and whether to play now. */
        take(root) {
            const pressed = kept === root;
            if (pressed) letGo();
            return { context, pressed };
        },
    };
})();

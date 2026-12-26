// A public page's buttons and fields answer from the moment they can be seen. What answers them comes with the page's modules, after the page
// is drawn, and a tap before then was lost. So this small plain script runs in the head, before there is a button (public/layout.blade.php,
// pages/landing.blade.php, site/your-choir.blade.php). Until every module of the page has run:
// - a tap on a button that the server drew is kept, and made again for the button's own script. It's marked busy meanwhile. Tapped twice, it
//   is made once; of several, each in its order, as the chips of a row expect. Links, menus and a form's own Send work by themselves;
// - a button that sounds (data-play or data-sounds) has its sound let in inside the tap itself, as browsers ask: voices.js and mixer.js take
//   it over (sound). Only the last of them is made again, as one thing sounds at a time, and a second tap on it takes it back, as while any
//   player loads (docs/design-rules.md, "Every play control loads the same way");
// - words typed, a choice picked or a slider moved is told again to the script that reads it, and a form with no address of its own waits;
// - Share and Copy are made again too. The browser may refuse them once the tap is old (some seconds): then nothing is shared, as before.
// A button that a script drew has its answer already, so it's left alone, and nothing is kept once the modules have run.
//
// The home page's Play has a rule of its own, as the whole page waits for its player: a press before the player is up is kept, and the page
// says it's loading at once; mixer.js carries it out as it comes up (take). A second press takes it back, as one does while the voices load.
// A big button's press before landing.js is up (data-lnf-ready on the root) presses the player's own.
// Tested in tests/early-press.test.js, tests/flows/landing_page.py and tests/flows/courses_filters.py.
(() => {
    const FIELDS = 'input, select, textarea';
    let context = null; // the page's AudioContext, once a tap has made it: what plays first takes it over
    let kept = null; // the home's player, while a press waits for it
    let loaded = false; // the page is whole: a player that isn't up by now won't come, so nothing is kept for it
    let up = document.readyState !== 'loading'; // the modules have run: every control answers for itself
    let drawn = null; // the server's own controls, once the page is read and before the first module runs
    const taps = new Set(); // the buttons to press again, in order
    const told = new Map(); // a field, and what happened to it: 'input', 'change'
    let sent = null; // the form to send again

    function letSoundIn(latencyHint) {
        try {
            if ('audioSession' in navigator) navigator.audioSession.type = 'playback';
            context ??= new AudioContext({ latencyHint });
            context.resume().catch((error) => console.warn('Sound waits for the next press', error)); // i18n-ignore
        } catch (error) {
            console.warn('The player will make its sound itself', error); // i18n-ignore
        }
    }
    function handOver() {
        const mine = context;
        context = null;
        return mine;
    }
    function keep(root) {
        kept = root;
        root?.setAttribute('data-loading', '');
    }
    function letGo() {
        kept?.removeAttribute('data-loading');
        kept = null;
    }

    /** The home's Play: true when this press is that. */
    function home(event) {
        const button = event.target.closest?.('[data-lnf-play], [data-play]');
        const root = button?.closest('[data-lnf][data-player]');
        if (!root) return false;
        const ready = root.hasAttribute('data-ready');
        if (ready && (button.matches('[data-play]') || root.hasAttribute('data-lnf-ready'))) return true; // its own handler has it
        event.stopPropagation(); // this press is answered here, once
        if (ready) root.querySelector('[data-play]')?.click();
        else if (kept) letGo();
        else if (!loaded) {
            letSoundIn('playback');
            keep(root);
        }
        return true;
    }

    const waits = (control) => !up && !!control && (!drawn || drawn.has(control));
    const sounds = (button) => button.matches('[data-play], [data-sounds]');
    function forget(button) {
        taps.delete(button);
        button.removeAttribute('aria-busy');
    }

    document.addEventListener('click', (event) => {
        if (home(event)) return;
        const button = event.target.closest?.('button[type="button"]');
        if (!waits(button)) return;
        event.stopPropagation(); // it's made again, whole, when there's someone to hear it
        if (sounds(button)) {
            if (taps.has(button)) return forget(button);
            letSoundIn('interactive');
            for (const other of [...taps].filter(sounds)) forget(other);
        }
        taps.delete(button); // tapped again: once, and last
        taps.add(button);
        button.setAttribute('aria-busy', 'true');
    }, true);
    for (const type of ['input', 'change']) {
        document.addEventListener(type, ({ target }) => {
            if (target.matches?.(FIELDS) && waits(target)) told.set(target, (told.get(target) ?? new Set()).add(type));
        }, true);
    }
    document.addEventListener('submit', (event) => {
        if (!waits(event.target) || event.target.hasAttribute('action') || event.target.method === 'dialog') return;
        event.preventDefault(); // with no address it would only load the page again, and lose what was picked
        event.stopPropagation();
        sent = event.target;
    }, true);

    // The page is read, and no module has run: these are the server's.
    document.addEventListener('readystatechange', () => {
        if (document.readyState === 'interactive') drawn = new WeakSet(document.querySelectorAll(`button, form, ${FIELDS}`));
    });
    // Every module has run (one that couldn't load, too: its button then does nothing, as before). On the window, so after any script's own.
    window.addEventListener('DOMContentLoaded', () => {
        up = true;
        for (const [field, types] of told) for (const type of types) field.dispatchEvent(new Event(type, { bubbles: true }));
        for (const button of [...taps]) {
            forget(button);
            button.click();
        }
        sent?.requestSubmit?.();
        told.clear();
        sent = null;
    });
    // A player that isn't up couldn't load: the page stops saying it's coming. A sound nobody took is closed.
    window.addEventListener('load', () => {
        loaded = true;
        letGo();
        handOver()?.close();
    });

    window.stackapellaPress = {
        /** For the player at `root`, as it comes up: { context, pressed }, the sound a press let in (or null), and whether to play now. */
        take(root) {
            const pressed = !!kept && kept === root;
            if (pressed) letGo();
            return { context: root.matches('[data-lnf]') ? handOver() : null, pressed };
        },
        /** The sound a tap let in, once, for what plays because of it; null when there is none. */
        sound: handOver,
    };
})();

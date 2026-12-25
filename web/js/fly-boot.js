// Fly the Song opens on its own paper, never on the app's frame (Hillel, 2026-12-22: "we shouldn't see the other stuff"). The
// service worker answers every address with one page, so the page itself has to know, before it first paints, that this address is the
// game's: this runs first in its head, a classic script, as theme-boot.js. It lays one sheet of the game's paper over everything (the
// waiting logo, a loading frame, the theme's dark ground) and sends for what's painted on it while the game loads (js/fly-paper.js),
// which no other address loads. js/main.js lays the same sheet when the game is opened from inside the app and lifts it when it's left; the
// game (js/views/kite.js) takes it away once its own picture is there. The messages for an app that can't start stand on it (js/boot-watch.js,
// js/old-browser.js), so it's written in old JavaScript.
(function () {
    var PAPER = '#fcf8ee'; // the bare sheet the live picture is painted on (js/flight-world/paper.js)
    var root = document.documentElement;
    var sheet = null;
    var bar = null; // the browser bar's color before
    var on = false;
    var ENOUGH = 12000; // bytes: enough to tell a line by, and here before the app's modules are sent for
    var QUICK = 200; // bytes in a millisecond, of a line shared with the page's other first files (so about 4 megabits a second): a slower one has no room for a picture
    var waits = false; // the song's watercolor hasn't been sent for
    // The browser's own record of what has loaded holds 250 files unless told: the opening counts them (js/fly-paper.js), from inside the app too.
    if (window.performance && performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(1000);

    function lay() {
        if (on) return;
        on = true;
        api.song = null; // the address says which
        api.first = true;
        unroll();
        root.style.background = PAPER;
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            bar = { color: meta.getAttribute('content'), light: meta.getAttribute('data-light'), dark: meta.getAttribute('data-dark') };
            // Named for both modes, so theme-boot.js keeps it.
            meta.setAttribute('content', PAPER);
            meta.setAttribute('data-light', PAPER);
            meta.setAttribute('data-dark', PAPER);
        }
        if (api.paint) return api.paint(sheet);
        if (document.querySelector('script[data-fly-painter]')) return;
        // Small, and what's seen first: before the app's modules. The song's own watercolor comes too where the line has room for it; on a slow one the game's files
        // have it to themselves, and its script is sent for once the start is there (another song's cards show theirs).
        send('/js/fly-paper.js');
        waits = true;
        line(function (quick) {
            if (quick) painted();
        });
    }
    function painted() {
        if (waits) send('/js/fly-song-painting.js');
        waits = false;
    }
    /** Tells `then` whether the line is a quick one, by how the page's first files came: once, as soon as enough of them have. A browser that can't say is taken to be. */
    function line(then) {
        if (!window.PerformanceObserver || !window.PerformanceResourceTiming || !('encodedBodySize' in window.PerformanceResourceTiming.prototype)) return then(true);
        var bytes = 0;
        var from = Infinity;
        var to = 0;
        var watch = new PerformanceObserver(function (list) {
            list.getEntries().forEach(function (file) {
                if (bytes >= ENOUGH || !file.encodedBodySize || !file.responseStart) return;
                bytes += file.encodedBodySize;
                from = Math.min(from, file.responseStart);
                to = Math.max(to, file.responseEnd);
            });
            if (bytes < ENOUGH) return;
            watch.disconnect();
            then(bytes > QUICK * (to - from));
        });
        watch.observe({ type: 'resource', buffered: true });
    }
    function send(src) {
        var script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.setAttribute('fetchpriority', 'high');
        script.setAttribute('data-fly-painter', '');
        document.head.appendChild(script);
    }
    /** A bare sheet under the game, with nothing painted on it yet. */
    function unroll() {
        sheet = document.createElement('div');
        sheet.setAttribute('data-fly-paper', '');
        sheet.setAttribute('aria-hidden', 'true');
        // Over the app and its bars, under the game itself (z-index 40).
        sheet.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:39;overflow:hidden;background:' + PAPER;
        root.appendChild(sheet);
        api.laidAt = Date.now();
        api.taken = false;
        api.under = null;
        api.underAt = null;
        api.hushed = false;
        api.made = 0;
    }
    /**
     * The same paper once more inside the game, for `song`: every new land is washed in on it as the first was. One still down for another song goes
     * softly under the new one, so songs chosen quickly end on the last one's own light painting.
     */
    function again(song) {
        if (!on || (sheet && api.song === song)) return;
        var before = sheet;
        api.first = false;
        api.song = song;
        hush(); // the one before's line
        unroll();
        if (before) {
            var mine = sheet;
            var gone = function () { if (before.parentNode) before.parentNode.removeChild(before); };
            var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (still || !mine.animate) gone();
            else mine.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease' }).finished.then(gone, gone);
        }
        if (api.paint) api.paint(sheet);
        if (api.chosen) api.chosen(sheet, song); // js/fly-song-painting.js
    }
    /** Nothing more is laid on it: the light painting already there (js/fly-paper.js), or null, and the waiting line gone. */
    function take() {
        api.taken = true;
        api.covered = !!(api.covers && api.covers()); // the song's own watercolor is over it (js/fly-song-painting.js), and washed away from a live one that's whole
        hush();
        return api.under || null;
    }
    /** The start card is there: the waiting line goes, and never comes. */
    function hush() {
        api.hushed = true;
        if (api.quiet) api.quiet(); // js/fly-paper.js
        if (api.wash) api.wash(); // js/fly-song-painting.js
        painted();
    }
    /** How much of the live picture is made, 0 to 1 (js/kite-watercolor.js watercolorSceneSoon): the light painting fills in by it. */
    function making(k) {
        api.made = Math.max(api.made, k);
        if (api.filled) api.filled();
    }
    /** The live picture is there: the sheet has done its work. The page stays the paper's color round it. */
    function done() {
        hush();
        if (sheet) sheet.parentNode.removeChild(sheet);
        sheet = null;
    }
    /** The game is left: the page is the app's again. */
    function lift() {
        if (!on) return;
        on = false;
        done();
        root.style.background = '';
        var meta = document.querySelector('meta[name="theme-color"]');
        if (!meta || !bar) return;
        ['light', 'dark'].forEach(function (mode) {
            // On the game's own address the server named them for the game (AppMeta::FLY_THEME), so they go with it.
            if (opened || bar[mode] === null) meta.removeAttribute('data-' + mode);
            else meta.setAttribute('data-' + mode, bar[mode]);
        });
        if (!opened) meta.setAttribute('content', bar.color);
        opened = false;
        if (window.stackapellaTheme) window.stackapellaTheme.apply(); // the theme's own color, whichever is on now
    }

    var api = { color: PAPER, lay: lay, again: again, take: take, hush: hush, making: making, made: 0, files: null, done: done, lift: lift, sheet: function () { return sheet; }, on: function () { return on; } };
    window.stackapellaPaper = api;
    var opened = /^\/fly-the-song\/?$/.test(location.pathname); // the visit began here
    if (opened) {
        lay();
        // Kept by the service worker, the page has only the app's name: a screen reader says this one while the game loads.
        if (document.title === 'Stackapella') document.title = 'Fly the Song · Stackapella'; // i18n-ignore: the game's name; js/screen-name.js names it in the page's language
    }
})();

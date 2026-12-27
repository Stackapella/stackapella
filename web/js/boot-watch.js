// The app that never starts (Hillel's PH-eve check, 2026-11-02): when Vue or another of the app's modules can't load
// (the CDN unreachable, a dropped connection), the module graph fails without a word and the page stays blank. main.js
// marks itself started on its first line, which only runs once every import has loaded; if that hasn't happened a moment
// after the page's load event, main.js is asked for once more, and then this says so, calmly, with Reload, and an email and the
// site's help for when Reload doesn't fix it. A classic script in old JavaScript, its words English
// only (the translations load with the app); an old browser without import maps is old-browser.js's to explain.
(function () {
    var script = window.HTMLScriptElement;
    if (!script || typeof script.supports !== 'function' || !script.supports('importmap')) return;

    // Counted, anonymous, once a page each (boot_failed, boot_again, boot_reset): how often the app fails to start, starts on a second asking, and the way back
    // is taken (the PWA update pass's watch, 2026-11-14). A beacon to our own server, nothing about who.
    // As js/automated.js does for the app: never for a robot, and only once someone has pressed, typed, touched or wheeled
    // (held till then; a page closed untouched sends nothing).
    var touched = false;
    var held = [];
    function onInput(event) {
        if (!event.isTrusted || touched) return;
        touched = true;
        var now = held;
        held = [];
        for (var i = 0; i < now.length; i++) send(now[i]);
    }
    ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (kind) { window.addEventListener(kind, onInput, { capture: true, passive: true }); });
    function count(kind, now) {
        if (navigator.webdriver === true) return; // a robot counts nothing (js/automated.js)
        if (now || touched || window.__stackapellaPerson) send(kind);
        else held.push(kind);
    }
    function send(kind) {
        try { if (navigator.sendBeacon) navigator.sendBeacon('/api/counts', new Blob([JSON.stringify({ events: [{ kind: kind }], signedIn: false })], { type: 'application/json' })); } catch (error) { if (window.console) console.info('Not counted', kind); }
    }

    // Online, the app's worker and its kept copies go first, so the reload comes whole from the network: sw.js serves a page
    // its build's kept files, and a broken copy would only load again (the PWA update pass, 2026-11-14). Offline they
    // stay, for the app to open without a connection.
    function fromTheNetwork() {
        if (!navigator.onLine || !navigator.serviceWorker || !window.caches) { location.reload(); return; }
        navigator.serviceWorker.getRegistrations()
            .then(function (all) { return Promise.all(all.filter(function (r) { var w = r.active || r.waiting || r.installing; return w && w.scriptURL.indexOf('/sw.js') !== -1; }).map(function (r) { return r.unregister(); })); })
            .then(function () { return caches.keys(); })
            .then(function (keys) { return Promise.all(keys.filter(function (k) { return k.indexOf('stackapella-') === 0; }).map(function (k) { return caches.delete(k); })); })
            .then(function () { location.reload(); }, function () { location.reload(); });
    }

    // The page is leaving by itself (recoverMixed's reload, or startAgain's): until it's gone nothing else acts, so there's never a
    // second reload, nor the screen shown and counted for a start that then works. Still here after a while: the screen after all.
    var LEAVING_MS = 15000;
    var leaving = false;
    function leave() {
        leaving = true;
        setTimeout(function () { leaving = false; couldntLoad(); }, LEAVING_MS);
    }

    // Two builds' modules met (Sentry JAVASCRIPT-G, 2026-11-29: a new dialogs.js beside an old stores/plan.js, "Importing
    // binding name 'tracksSold' is not found"): an import names something its module doesn't export. Only the network's
    // one whole build mends that, so the page goes there at once, by itself, once a tab (a second time in ten minutes
    // shows the screen below instead, with Reload). Safari, Chrome and Firefox each word it their own way.
    var MIXED = /Importing binding name|does not provide an export named|import not found|ambiguous indirect export/i;
    var RECOVERED = 'stackapella.mixedRecovered';
    function recoverMixed(message) {
        if (!MIXED.test(String(message || ''))) return false;
        if (leaving) return true;
        try {
            var last = Number(sessionStorage.getItem(RECOVERED) || 0);
            if (Date.now() - last < 10 * 60 * 1000) return false;
            sessionStorage.setItem(RECOVERED, String(Date.now()));
        } catch (error) {
            return false; // no tab storage: nothing to stop a loop, so the screen's Reload is the way
        }
        count('boot_mixed', true);
        leave();
        fromTheNetwork();
        return true;
    }
    window.stackapellaRecoverMixed = recoverMixed; // js/lazy.js, for a view imported later
    window.addEventListener('error', function (event) { recoverMixed(event && (event.message || (event.error && event.error.message))); });

    // The start asked for once more, by itself, before anyone is told (2026-12-27). On a page its worker serves, Chrome now and
    // then cancels a few of main.js's modules, all at one instant, a moment after asking for them; one missing stops the
    // whole start, and the same files come when they're asked for again. The address is exactly the same, so a start that's only
    // slow is joined, and main.js never runs twice.
    // Safari keeps a failed module for the page's life (seen in WebKit; Firefox not tried), so there it fails again at once,
    // and one plain reload is the way: once a tab in ten minutes, never offline, and only when the page answers. Then the screen.
    var RELOADED = 'stackapella.startReloaded';
    var SETTLE_MS = 200; // asked for in the very instant the others are being cancelled, it can fail with them (seen 1 ms later)
    var AGAIN_MS = 15000; // the second asking with no answer at all: the screen, taken away if the app starts after all
    var PAGE_MS = 5000; // the page's own answer, before a reload
    var again = false;
    function controller() { return navigator.serviceWorker ? navigator.serviceWorker.controller : null; }
    var workerAtStart = controller();
    function mainScript() { return document.querySelector('script[type="module"][src$="/js/main.js"]'); }
    function startAgain(failed) { // `failed`: the script's own error event; none from the check, which only knows it hasn't started
        if (again || leaving || window.stackapellaStarted) return;
        again = true;
        setTimeout(function () { askAgain(failed); }, SETTLE_MS);
        setTimeout(couldntLoad, AGAIN_MS);
    }
    function askAgain(failed) {
        if (leaving || window.stackapellaStarted) return;
        var first = mainScript();
        if (!first) { couldntLoad(); return; }
        // Another worker took over meanwhile (a new build's): what's missing would come from it, beside the old build's files.
        if (controller() !== workerAtStart) { reloadOnce(); return; }
        var next = document.createElement('script');
        next.type = 'module';
        next.src = first.src;
        next.onload = function () {
            if (!window.stackapellaStarted) { couldntLoad(); return; } // its code itself is broken: a reload wouldn't mend it
            var box = document.querySelector('[data-boot-failed]');
            if (box) { box.parentNode.removeChild(box); document.getElementById('app').hidden = false; }
            if (failed) count('boot_again'); // how often the second asking helps
        };
        next.onerror = reloadOnce;
        document.head.appendChild(next);
    }
    // One reload, or the screen. The page is asked for first (its path alone, so no code in its address is sent twice): with the line
    // gone and no worker, a reload would put the browser's own error page where ours has Reload, an email and the help.
    function reloadOnce() {
        if (!navigator.onLine || !window.fetch || reloadedLately()) { couldntLoad(); return; }
        var waiting = true;
        function answer(good) {
            if (!waiting) return;
            waiting = false;
            if (leaving || window.stackapellaStarted || document.querySelector('[data-boot-failed]')) return; // never from under the screen
            if (!good || !markReloaded()) { couldntLoad(); return; }
            leave();
            location.reload();
        }
        setTimeout(function () { answer(false); }, PAGE_MS);
        fetch(location.pathname, { cache: 'no-store' }).then(function (response) { answer(response.ok); }, function () { answer(false); });
    }
    function reloadedLately() {
        try {
            return Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) < 10 * 60 * 1000;
        } catch (error) {
            return true; // no tab storage: nothing to stop a loop
        }
    }
    function markReloaded() {
        try {
            sessionStorage.setItem(RELOADED, String(Date.now()));
            return true;
        } catch (error) {
            return false;
        }
    }
    // A file that didn't come is said at once, by the script itself (this file runs before it); the check below is the net.
    if (mainScript()) mainScript().addEventListener('error', startAgain);

    function couldntLoad() {
        if (leaving || window.stackapellaStarted || document.querySelector('[data-boot-failed]')) return;
        // At once, while the page is seen: the person this failed for is the one most likely to leave untouched, so
        // waiting for a touch would hide the very failures this counts (backend and the coordinator, 2026-11-14).
        if (document.visibilityState === 'visible') count('boot_failed', true);
        var theme = document.documentElement.getAttribute('data-theme') || '';
        var paper = window.stackapellaPaper && window.stackapellaPaper.on(); // Fly the Song's: light, whatever the theme (js/fly-boot.js)
        if (paper) window.stackapellaPaper.take();
        var dark = !paper && (theme ? theme.indexOf('light') === -1 : true);
        var box = document.createElement('main');
        box.setAttribute('data-boot-failed', '');
        box.setAttribute('role', 'alert');
        var app = document.getElementById('app');
        if (app) app.hidden = true; // the waiting logo (index.html) goes, so it never sits over this
        box.style.cssText = 'position:relative;z-index:40;max-width:32rem;margin:0 auto;padding:4rem 1.5rem;line-height:1.5;font-family:Figtree,-apple-system,system-ui,sans-serif;color:' + (dark ? '#ffffff' : '#211a15');
        var title = document.createElement('h1');
        title.appendChild(document.createTextNode("Stackapella couldn't load")); // i18n-ignore: the app's translations never load here
        title.style.cssText = 'font-size:1.75rem;font-weight:800;margin:0 0 1rem';
        var line = document.createElement('p');
        line.appendChild(document.createTextNode('Check your connection, then reload the page.')); // i18n-ignore: the app's translations never load here
        line.style.cssText = 'font-size:1.125rem;margin:0 0 1.5rem;color:' + (dark ? '#cfcfcf' : '#5c5249');
        var button = document.createElement('button');
        button.type = 'button';
        button.appendChild(document.createTextNode('Reload')); // i18n-ignore: the app's translations never load here
        button.style.cssText = 'font:inherit;font-weight:700;font-size:1.125rem;padding:0.75rem 1.5rem;border-radius:999px;border:0;cursor:pointer;background:' + (dark ? '#ffffff' : '#211a15') + ';color:' + (dark ? '#000000' : '#ffffff');
        var reset = false;
        button.onclick = function () {
            if (!reset) { reset = true; count('boot_reset'); }
            fromTheNetwork();
        };
        // The way to us when Reload doesn't fix it (docs/feedback-plan.md): an email, with the build in its subject, and the
        // site's help. A link only, so a mail app or the help opens; nothing is sent from here.
        var still = document.createElement('p');
        still.style.cssText = 'font-size:1rem;margin:2rem 0 0;color:' + (dark ? '#cfcfcf' : '#5c5249');
        var linkStyle = 'color:inherit;text-decoration:underline;text-underline-offset:3px;display:inline-block;padding:0.75rem 0';
        var build = servedBuild();
        var mail = document.createElement('a');
        mail.setAttribute('data-boot-mail', '');
        mail.href = 'mailto:contact@stackapella.com?subject=' + encodeURIComponent("Stackapella won't load" + (build ? ' (build ' + build + ')' : '')); // i18n-ignore: the app's translations never load here
        mail.appendChild(document.createTextNode('Still not working? Email contact@stackapella.com')); // i18n-ignore: the app's translations never load here
        mail.style.cssText = linkStyle;
        var help = document.createElement('a');
        help.setAttribute('data-boot-help', '');
        help.href = siteBase() + '/help';
        help.rel = 'noopener';
        help.appendChild(document.createTextNode('Help')); // i18n-ignore: the app's translations never load here
        help.style.cssText = linkStyle + ';margin-inline-start:1.5rem';
        still.appendChild(mail);
        still.appendChild(help);
        box.appendChild(title);
        box.appendChild(line);
        box.appendChild(button);
        box.appendChild(still);
        document.body.appendChild(box);
    }

    // The build this page's files came from (its worker's sw.js?build=, as js/sw-update.js's servedBuild), or '' when
    // the network served it.
    function servedBuild() {
        try {
            var controller = navigator.serviceWorker && navigator.serviceWorker.controller;
            var build = controller ? new URL(controller.scriptURL).searchParams.get('build') : null;
            return build && build !== 'dev' ? build : '';
        } catch (error) {
            return '';
        }
    }
    // The public site's address, as js/hosts.js's publicSiteUrl finds it: the shell's public-url meta, else the app host
    // without its "app.", else this host (one host for both).
    function siteBase() {
        var meta = document.querySelector('meta[name="public-url"]');
        if (meta && meta.content) return new URL(meta.content, location.href).origin;
        var host = location.hostname;
        if (host.indexOf('app.') === 0) return location.protocol + '//' + host.slice(4) + (location.port ? ':' + location.port : '');
        return location.origin;
    }

    // A moment past the load event: a started app has set its mark well before then.
    window.addEventListener('load', function () { setTimeout(function () { startAgain(null); }, 3000); });
})();

// What Fly the Song's paper shows while the game loads (js/fly-boot.js lays the sheet and loads this, on the game's address alone): a first
// light painting of the song's own world, which fills in as the game really arrives (a tester, passed on by Hillel, 2026-12-23: "show loading
// progress on game landing"). First a breath of the whole of it, then its washes, one after another from the sky down to the land: each file that has
// come and each piece of the live picture that's made lays a little more, and nothing else does. The live picture is painted over it (js/views/kite.js,
// flight-world/paper.js uLaid), so it never has to match it. Quick loads hardly see it. After a moment, one quiet line. Everything here moves by
// opacity alone, which stays smooth while the page is busy loading.
(function () {
    var AFTER = 350; // ms on bare paper before the light painting: sooner than that and the live one is as good as here
    var COMES = 1500; // the breath of it, the sky first
    var AMOUNT = 0.62; // how much of the whole painting there is: thin paint
    var BREATH = 0.3; // and of that, how much is there before anything is laid
    var WASH = 900; // ms for a wash to take up what's been laid
    var SLOW = 2500; // ms before the quiet line
    // The washes, from the first to the last: left, top, width and height in hundredths of the sheet, each soft to its edge.
    var WASHES = [[-30, -22, 85, 58], [38, -24, 92, 56], [2, 2, 96, 44], [-34, 20, 88, 44], [46, 24, 90, 42], [4, 36, 92, 40], [-32, 50, 90, 44], [42, 54, 92, 44], [-6, 68, 78, 56], [40, 74, 92, 52]];
    // What the game needs before its picture can be made: js/preload.js's list of its modules (api.files), and these from the CDN, as many times a module's size.
    var LIBRARIES = { 'vue.esm-browser.prod.js': 12, 'three.core.min.js': 20, 'three.module.min.js': 20 };
    var FILES = 0.7; // of the painting is laid by the files, the rest by the live picture as it's made
    // kite.painting (locales/*.json; tests/fly-paper.test.js keeps them the same): the app's translations aren't here yet.
    var WORDS = { en: 'Painting the sky', es: 'Pintando el cielo' }; // i18n-ignore: as above

    // Which world a song opens on (js/flight-world/worlds.js worldFor), written by tool/fly_paper.py; any other song has the valley.
    // fly_paper.py: begin
    var WORLDS = {
        blossom: 'sakura-sakura',
        evening: 'abide-with-me all-through-the-night brahms-lullaby der-mond-ist-aufgegangen o-sacred-head-now-wounded when-i-survey-the-wondrous-cross',
        fair: 'are-you-sleeping arroz-con-leche for-hes-a-jolly-good-fellow happy-birthday hey-ho-nobody-home las-mananitas londons-burning los-pollitos-dicen oh-how-lovely row-row-row three-blind-mice voice-capture white-coral-bells',
        harvest: 'come-ye-thankful-people now-thank-we-all-our-god praise-to-the-lord we-gather-together',
        highlands: 'annie-laurie auld-lang-syne comin-thro-the-rye danny-boy loch-lomond red-red-rose will-ye-no-come-back-again ye-banks-and-braes',
        hills: 'adir-hu adon-olam caro-mio-ben echad-mi-yodea ein-keloheinu eliyahu-hanavi ki-lo-naeh lecha-dodi maoz-tzur oy-chanukah oyfn-pripetchik rozhinkes-mit-mandlen shema-yisrael shoshanat-yaakov tzur-mishelo',
        mountains: 'ach-herr-lass-dein-lieb-engelein all-we-like-sheep america-the-beautiful ave-maria-arcadelt ave-verum-corpus befiehl-du-deine-wege behold-the-lamb-of-god cantique-de-jean-racine confutatis-mozart dies-irae-mozart god-so-loved-the-world-stainer hallelujah-chorus he-watching-over-israel herzliebster-jesu how-lovely-are-the-messengers ich-bins-ich-sollte-bussen if-ye-love-me jesu-joy-of-mans-desiring joyful-joyful-we-adore-thee lacrimosa-mozart locus-iste o-haupt-voll-blut-und-wunden ode-to-joy panis-angelicus rex-tremendae-mozart sicut-cervus since-by-man-came-death surely-he-hath-borne-our-griefs the-lord-bless-you wenn-ich-einmal-soll-scheiden wer-hat-dich-so-geschlagen wie-lieblich-sind-deine-wohnungen worthy-is-the-lamb',
        prairie: 'home-on-the-range keep-on-the-sunny-side red-river-valley star-spangled-banner',
        river: 'balm-in-gilead battle-hymn-of-the-republic deep-river didnt-my-lord-deliver-daniel every-time-i-feel-the-spirit ezekiel-saw-the-wheel go-down-moses guide-me-o-thou-great-redeemer lift-every-voice michael-row shall-we-gather shenandoah shorty-george-blues steal-away swing-low wade-in-the-water were-you-there',
        sea: 'asleep-in-the-deep blow-boys-blow blow-the-man-down bully-in-the-alley crown-him-with-many-crowns drunken-sailor haul-away-joe haul-on-the-bowline la-paloma leave-her-johnny skye-boat-song spanish-ladies the-water-is-wide with-cat-like-tread',
        spring: 'all-glory-laud-and-honour christ-the-lord-is-risen-today now-is-the-month-of-maying the-strife-is-oer thine-be-the-glory',
        starlit: 'twinkle-twinkle-little-star',
        town: 'daisy-bell down-by-the-old-mill-stream let-me-call-you-sweetheart sweet-adeline',
        winter: 'and-the-glory-of-the-lord angels-from-the-realms-of-glory angels-we-have-heard-on-high away-in-a-manger christians-awake coventry-carol deck-the-halls ding-dong-merrily-on-high el-cant-dels-ocells for-unto-us-a-child-is-born god-rest-ye good-christian-men-rejoice good-king-wenceslas hark-the-herald i-saw-three-ships in-dulci-jubilo in-the-bleak-midwinter it-came-upon-the-midnight-clear jingle-bells joy-to-the-world noche-de-paz o-come-all-ye-faithful o-come-o-come-emmanuel o-holy-night o-little-town-of-bethlehem once-in-royal-davids-city pastores-a-belen riu-riu-chiu see-amid-the-winters-snow shchedryk silent-night the-first-noel the-holly-and-the-ivy the-twelve-days-of-christmas unto-us-is-born-a-son we-three-kings what-child-is-this while-shepherds-watched',
    };
    // fly_paper.py: end

    function song() {
        var asked = /[?&]song=([a-z0-9-]{1,120})(?:&|$)/.exec(location.search);
        if (asked) return asked[1];
        // Someone's flight to sing with, or one of their own come back to, whose song is known only once it's opened: no other song's name and picture stand for it.
        if (/[?&](?:with|flown)=/.test(location.search)) return null;
        return 'twinkle-twinkle-little-star'; // as js/flight-songs.js FIRST_SONG
    }
    function world(of) {
        var name = String(of || '').replace(/-uk$/, '');
        for (var key in WORLDS) if ((' ' + WORLDS[key] + ' ').indexOf(' ' + name + ' ') !== -1) return key;
        return 'valley';
    }
    function language() {
        var asked = /[?&]lang=([a-z]{2})/.exec(location.search);
        var kept = null;
        try {
            kept = localStorage.getItem('stackapella.lang');
        } catch (error) {
            kept = null; // no storage here: the page's own language decides
        }
        return (asked && asked[1]) || (kept || document.documentElement.lang || 'en').slice(0, 2);
    }
    function layer(tag, css) {
        var el = document.createElement(tag);
        el.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;' + css;
        return el;
    }
    function fade(el, ms, late, to) {
        if (!el.animate) return (el.style.opacity = to);
        el.animate([{ opacity: 0 }, { opacity: to }], { duration: ms, delay: late, easing: 'cubic-bezier(0.3, 0, 0.4, 1)', fill: 'both' });
    }

    // The files that have come, by the browser's own record of them: nothing is asked for to know it.
    var come = {};
    var needed = null;
    var whole = 0;
    var arrived = 0;
    var begun = false; // a picture has been started on this page, so all its files are here
    function key(address) {
        var url = new URL(address, location.href);
        return url.origin === location.origin ? url.pathname : url.pathname.split('/').pop();
    }
    /** How much of what the game needs is here, 0 to 1. */
    function here() {
        if (!needed && api.files) {
            needed = Object.assign({}, LIBRARIES);
            api.files.forEach(function (file) { needed[file] = 1; });
            for (var file in needed) {
                whole += needed[file];
                if (come[file]) arrived += needed[file];
            }
        }
        return whole ? arrived / whole : 0;
    }
    function note(entries) {
        entries.forEach(function (entry) {
            var file = key(entry.name);
            if (come[file] || entry.responseStatus >= 400) return;
            come[file] = true;
            if (needed && needed[file]) arrived += needed[file];
        });
        if (api.filled) api.filled();
    }

    /** The painting on `sheet`: a breath of all of it, and its washes, laid by `fill(0 to 1)`. */
    function painting(image, still) {
        var paints = layer('div', 'opacity:' + AMOUNT);
        var copy = function (css) {
            var el = image.cloneNode();
            el.alt = '';
            el.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;max-width:none;' + css;
            return el;
        };
        var takes = 'opacity:0;transition:opacity ' + (still ? 300 : WASH) + 'ms ease-out';
        var breath = copy('opacity:0');
        paints.appendChild(breath);
        fade(breath, COMES, 0, BREATH);
        var washes = WASHES.map(function (at) {
            var soft = 'radial-gradient(closest-side, #000 12%, rgba(0, 0, 0, 0.86) 32%, rgba(0, 0, 0, 0.5) 56%, rgba(0, 0, 0, 0.16) 80%, transparent)'; // i18n-ignore: styles
            var wash = document.createElement('div');
            wash.style.cssText = 'position:absolute;overflow:hidden;left:' + at[0] + '%;top:' + at[1] + '%;width:' + at[2] + '%;height:' + at[3] + '%;' + takes;
            wash.style.webkitMaskImage = wash.style.maskImage = soft;
            // The same painting in the same place, seen through this wash alone.
            wash.appendChild(copy('left:' + (-at[0] / at[2]) * 100 + '%;top:' + (-at[1] / at[3]) * 100 + '%;width:' + 1e4 / at[2] + '%;height:' + 1e4 / at[3] + '%;opacity:1;transition:opacity 1600ms ease-in-out'));
            paints.appendChild(wash);
            return wash;
        });
        var all = copy(takes); // the last of it, over their seams
        paints.appendChild(all);
        var wet = null;
        return {
            el: paints,
            fill: function (k) {
                washes.forEach(function (wash, i) {
                    var laid = Math.max(0, Math.min(1, (k * (WASHES.length + 0.6) - i) / 1.6)); // each begins before the last is done
                    wash.style.opacity = laid;
                    if (laid > 0 && laid < 1) wet = wash;
                });
                all.style.opacity = Math.max(0, (k - 0.6) / 0.4);
            },
            /** The wash being laid is still wet, and glistens a little: alive while a large file is on its way, and saying nothing of how far it is. */
            glisten: function (on) {
                washes.forEach(function (wash) { wash.firstChild.style.opacity = on && wash === wet ? 0.6 : 1; });
            },
        };
    }

    function paint(sheet) {
        if (api.first && api.opens) api.opens(sheet, song()); // the song's own watercolor over it (js/fly-song-painting.js)
        var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var tall = window.innerHeight > window.innerWidth;
        var image = new Image();
        image.fetchPriority = 'high';
        image.src = '/icons/fly/under/' + world(api.song || song()) + '-' + (tall ? 'tall' : 'wide') + '.webp';
        var mine = function () { return api.sheet() === sheet; };
        var from = begun ? 1 : here(); // opened from inside the app, some of it is here already: what's counted is what's waited for
        var laid = 0;
        var picture = null;
        var line = null;
        var said = null;
        api.filled = function () {
            if (!mine() || api.taken) return;
            if (api.made > 0) begun = true;
            var files = begun || from >= 1 ? 1 : (here() - from) / (1 - from); // it's being made: all its files are here
            var share = from >= 1 ? 0 : FILES; // another land, with everything here: all of it is the picture's
            laid = Math.max(laid, Math.min(1, share * files + (1 - share) * api.made)); // never back
            if (picture) picture.fill(laid);
            if (said) said.setAttribute('aria-valuenow', Math.floor(laid * 10) * 10);
        };
        /** The line and what a screen reader is told both go: the start card says what's waited for. */
        api.quiet = function () {
            if (said && said.parentNode) said.parentNode.removeChild(said);
            said = null;
            if (!line) return;
            var gone = line;
            var out = function () { if (gone.parentNode) gone.parentNode.removeChild(gone); };
            line = null;
            gone.removeAttribute('data-fly-slow');
            if (still || !gone.animate) out();
            else gone.animate([{ opacity: getComputedStyle(gone).opacity }, { opacity: 0 }], { duration: 90, fill: 'both' }).finished.then(out, out); // gone before the start button is seen over it
        };
        var waiting = function () { return mine() && !api.hushed && !document.querySelector('[data-kite-intro], [data-boot-failed], [data-old-browser]'); };
        if (waiting()) {
            // Said, not shown, beside the sheet, which a screen reader passes over.
            said = document.createElement('div');
            var how = { role: 'progressbar', 'aria-label': WORDS[language()] || WORDS.en, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'data-fly-progress': '' }; // i18n-ignore: attributes
            for (var name in how) said.setAttribute(name, how[name]);
            said.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
            document.documentElement.appendChild(said);
        }
        image.decode().then(function () {
            setTimeout(function () {
                if (!mine() || api.taken) return;
                picture = painting(image, still);
                sheet.insertBefore(picture.el, sheet.firstChild); // under the line, if that came first
                picture.el.getBoundingClientRect(); // laid out bare first, so its washes come softly
                api.filled();
                // The live picture takes it up as it begins, so there's no change to see: what it is and how much of it is there.
                api.under = { image: image, amount: AMOUNT };
                api.underAt = Date.now(); // the start card gives it a moment to itself
                if (still) return;
                var on = false;
                var wetting = setInterval(function () { // for the picture, never audio
                    if (!mine() || api.taken) return clearInterval(wetting);
                    picture.glisten((on = !on));
                }, 1600);
            }, Math.max(0, AFTER - (Date.now() - api.laidAt)));
        }, function () {
            if (window.console) console.info('The light painting did not load: the paper waits bare'); // the live one comes all the same
        });
        setTimeout(function () {
            if (!waiting()) return;
            line = layer('p', 'top:auto;bottom:max(64px, 12vh);height:auto;margin:0;padding:0 24px;box-sizing:border-box;text-align:center;color:#3b2c2a;opacity:0;font:600 18px/1.4 Figtree,-apple-system,system-ui,sans-serif'); // i18n-ignore: styles
            line.setAttribute('data-fly-slow', '');
            var slip = document.createElement('span'); // on a little of the paper itself, so it's read over any painting
            slip.style.cssText = 'display:inline-block;padding:6px 16px;border-radius:14px;background:' + api.color;
            slip.appendChild(document.createTextNode(WORDS[language()] || WORDS.en));
            line.appendChild(slip);
            sheet.appendChild(line);
            fade(line, 900, 0, 1);
        }, Math.max(0, SLOW - (Date.now() - api.laidAt))); // a wait for the page, never audio
    }

    var api = window.stackapellaPaper;
    api.words = WORDS;
    api.worldOf = function (id) { return world(id); };
    api.paint = paint;
    api.asked = song;
    api.waits = function () { return WORDS[language()] || WORDS.en; };
    if (window.PerformanceObserver) {
        try {
            new PerformanceObserver(function (list) { note(list.getEntries()); }).observe({ type: 'resource', buffered: true });
        } catch (error) {
            if (window.console) console.info('The files are not counted here: the painting fills in as the picture is made', error);
        }
    }
    if (api.sheet() && !api.taken) paint(api.sheet());
})();

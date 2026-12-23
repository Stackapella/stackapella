// What Fly the Song's paper shows while the game loads (js/fly-boot.js lays the sheet and loads this, on the game's address alone): its
// grain, then a first light painting of the song's own world, the sky before the land, as a painter lays an underpainting. The live
// picture is painted over it (js/views/kite.js, flight-world/paper.js uLaid), so it never has to match it. Quick loads never see it.
// After a long wait, one quiet line. Everything here moves by opacity alone, which stays smooth while the page is busy loading.
(function () {
    var AFTER = 350; // ms on bare paper before the light painting: sooner than that and the live one is as good as here
    var SKY = 1500;
    var LAND = 1800;
    var AMOUNT = 0.62; // how much of it there is: thin paint
    var SLOW = 9000; // ms before the quiet line
    // kite.painting (locales/*.json; tests/fly-paper.test.js keeps them the same): the app's translations aren't here yet.
    var WORDS = { en: 'Painting the sky', es: 'Pintando el cielo' }; // i18n-ignore: as above

    // Which world a song opens on (js/flight-world/worlds.js worldFor), written by tool/fly_paper.py; any other song has the valley.
    // fly_paper.py: begin
    var WORLDS = {
        blossom: 'sakura-sakura',
        evening: 'abide-with-me all-through-the-night brahms-lullaby o-sacred-head-now-wounded when-i-survey-the-wondrous-cross',
        fair: 'are-you-sleeping for-hes-a-jolly-good-fellow happy-birthday hey-ho-nobody-home las-mananitas londons-burning oh-how-lovely row-row-row three-blind-mice voice-capture white-coral-bells',
        harvest: 'come-ye-thankful-people now-thank-we-all-our-god praise-to-the-lord we-gather-together',
        highlands: 'annie-laurie auld-lang-syne comin-thro-the-rye danny-boy loch-lomond red-red-rose will-ye-no-come-back-again ye-banks-and-braes',
        hills: 'adir-hu adon-olam caro-mio-ben echad-mi-yodea ein-keloheinu eliyahu-hanavi ki-lo-naeh lecha-dodi maoz-tzur oy-chanukah oyfn-pripetchik rozhinkes-mit-mandlen shema-yisrael shoshanat-yaakov tzur-mishelo',
        mountains: 'ach-herr-lass-dein-lieb-engelein ave-verum-corpus befiehl-du-deine-wege cantique-de-jean-racine dies-irae-mozart god-so-loved-the-world-stainer hallelujah-chorus herzliebster-jesu ich-bins-ich-sollte-bussen if-ye-love-me jesu-joy-of-mans-desiring lacrimosa-mozart locus-iste o-haupt-voll-blut-und-wunden ode-to-joy panis-angelicus sicut-cervus the-lord-bless-you wenn-ich-einmal-soll-scheiden wer-hat-dich-so-geschlagen wie-lieblich-sind-deine-wohnungen',
        prairie: 'home-on-the-range keep-on-the-sunny-side red-river-valley',
        river: 'balm-in-gilead deep-river didnt-my-lord-deliver-daniel every-time-i-feel-the-spirit ezekiel-saw-the-wheel go-down-moses lift-every-voice michael-row shall-we-gather shenandoah shorty-george-blues steal-away swing-low wade-in-the-water were-you-there',
        sea: 'asleep-in-the-deep blow-boys-blow blow-the-man-down bully-in-the-alley drunken-sailor haul-away-joe haul-on-the-bowline la-paloma leave-her-johnny skye-boat-song spanish-ladies the-water-is-wide with-cat-like-tread',
        spring: 'all-glory-laud-and-honour christ-the-lord-is-risen-today now-is-the-month-of-maying the-strife-is-oer thine-be-the-glory',
        starlit: 'twinkle-twinkle-little-star',
        town: 'daisy-bell down-by-the-old-mill-stream let-me-call-you-sweetheart sweet-adeline',
        winter: 'and-the-glory-of-the-lord angels-from-the-realms-of-glory angels-we-have-heard-on-high away-in-a-manger christians-awake coventry-carol deck-the-halls ding-dong-merrily-on-high el-cant-dels-ocells for-unto-us-a-child-is-born god-rest-ye good-christian-men-rejoice good-king-wenceslas hark-the-herald i-saw-three-ships in-dulci-jubilo in-the-bleak-midwinter it-came-upon-the-midnight-clear jingle-bells joy-to-the-world noche-de-paz o-come-all-ye-faithful o-come-o-come-emmanuel o-holy-night o-little-town-of-bethlehem once-in-royal-davids-city pastores-a-belen riu-riu-chiu see-amid-the-winters-snow shchedryk silent-night the-first-noel the-holly-and-the-ivy the-twelve-days-of-christmas unto-us-is-born-a-son we-three-kings what-child-is-this while-shepherds-watched',
    };
    // fly_paper.py: end

    function song() {
        var asked = /[?&]song=([a-z0-9-]{1,120})(?:&|$)/.exec(location.search);
        if (asked) return asked[1];
        // As js/flight-songs.js FIRST_SONG, and NEXT_SONG once a flight is finished.
        try {
            if ((JSON.parse(localStorage.getItem('stackapella.flight')) || {}).finished) return 'amazing-grace';
        } catch (error) {
            return 'twinkle-twinkle-little-star'; // no storage here: a first flight
        }
        return 'twinkle-twinkle-little-star';
    }
    function world(of) {
        var name = of.replace(/-uk$/, '');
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

    function paint(sheet) {
        var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var tall = window.innerHeight > window.innerWidth;
        var image = new Image();
        image.fetchPriority = 'high';
        image.src = '/icons/fly/under/' + world(api.song || song()) + '-' + (tall ? 'tall' : 'wide') + '.webp';
        var here = function () { return api.sheet() === sheet; };
        image.decode().then(function () {
            setTimeout(function () {
                if (!here() || api.taken) return;
                var paints = layer('div', 'opacity:' + AMOUNT);
                var whole = image.cloneNode();
                whole.alt = '';
                whole.style.cssText = layer('i', 'opacity:0').style.cssText;
                var sky = whole.cloneNode();
                sky.style.webkitMaskImage = sky.style.maskImage = 'linear-gradient(#000 22%, transparent 58%)';
                paints.appendChild(whole);
                if (!still) paints.appendChild(sky);
                sheet.appendChild(paints);
                if (!still) fade(sky, SKY, 0, 1);
                fade(whole, LAND, still ? 0 : 800, 1);
                // The live picture takes it up as it begins, so there's no change to see: what it is and how much of it is there.
                api.under = { image: image, amount: AMOUNT };
                api.underAt = Date.now(); // the start card gives it a moment to itself
            }, Math.max(0, AFTER - (Date.now() - api.laidAt)));
        }, function () {
            if (window.console) console.info('The light painting did not load: the paper waits bare'); // the live one comes all the same
        });
        setTimeout(function () {
            if (!here() || api.hushed || document.querySelector('[data-boot-failed], [data-old-browser]')) return;
            var line = layer('p', 'top:auto;bottom:max(64px, 12vh);height:auto;margin:0;padding:0 24px;box-sizing:border-box;text-align:center;color:#3b2c2a;opacity:0;font:600 18px/1.4 Figtree,-apple-system,system-ui,sans-serif'); // i18n-ignore: styles
            line.setAttribute('data-fly-slow', '');
            line.appendChild(document.createTextNode(WORDS[language()] || WORDS.en));
            sheet.appendChild(line);
            fade(line, 900, 0, 1);
        }, Math.max(0, SLOW - (Date.now() - api.laidAt))); // a wait for the page, never audio
    }

    var api = window.stackapellaPaper;
    api.words = WORDS;
    api.worldOf = function (id) { return world(id); };
    api.paint = paint;
    if (api.sheet() && !api.taken) paint(api.sheet());
})();
